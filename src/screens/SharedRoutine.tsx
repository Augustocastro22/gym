import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { flush, useCloud } from '../data/cloud';
import { previewShared, saveSharedDays, type SharedPreview } from '../data/db';
import { equipmentOf, guessEquipment } from '../data/equipment';
import { daysLabel } from '../data/plans';
import { groupLabel, groupsLabel } from '../data/types';
import { openShared } from '../lib/share';
import { isTimeText } from '../lib/duration';
import type { SharedItem, SharedRoutine } from '../lib/shareLink';
import { go } from '../router';

const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function targetText(i: SharedItem): string {
  if (i.sets && i.reps) return `${i.sets} × ${i.reps}`;
  if (i.sets) return `${i.sets} series`;
  return i.reps && !isTimeText(i.reps) ? `${i.reps} rep.` : i.reps;
}

/** Rutina que mandó otra persona, con uno o varios días. Se revisa acá y solo se guarda si se toca el botón. */
export function SharedRoutineScreen({ code }: { code: string }) {
  const [days, setDays] = useState<SharedRoutine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setError(null);
    openShared(code).then(
      (d) => current && setDays(d),
      (e: Error) => current && setError(e.message),
    );
    return () => {
      current = false;
    };
  }, [code, attempt]);

  const previews = useLiveQuery(async () => (days ? Promise.all(days.map(previewShared)) : undefined), [days]);

  if (savedIds) return <Saved ids={savedIds} />;

  const several = !!days && days.length > 1;
  const missing = days?.filter((_, n) => previews && !previews[n].saved) ?? [];
  const changed = days?.filter((_, n) => previews?.[n].changed) ?? [];
  const own = previews?.find((p) => p.saved)?.saved;

  /** Los que faltan se suman a la rutina que ya se tenía. Si además hay cambiados, va todo como otra rutina. */
  async function save(withChanged: boolean) {
    if (!days || !previews || busy) return;
    setBusy(true);
    setError(null);
    try {
      const toSave = days.filter((_, n) => !previews[n].saved || (withChanged && previews[n].changed));
      setSavedIds((await saveSharedDays(toSave, withChanged ? undefined : own?.id)).map((r) => r.id));
    } catch (e) {
      console.error(e);
      setError('No se pudo guardar la rutina. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen">
      <header className="top">
        <div className="top-title">
          <h1>Te compartieron una rutina</h1>
        </div>
      </header>

      {error && <p className="message error">{error}</p>}
      {!days && error && (
        <button className="secondary big" onClick={() => setAttempt((n) => n + 1)}>
          Probar de nuevo
        </button>
      )}
      {!days && !error && <p className="muted">Abriendo la rutina…</p>}

      {days && previews && (
        <>
          {several ? (
            <>
              <p className="muted">
                Son {daysLabel(days.length)}. Tocá uno para ver los ejercicios.
              </p>
              {days.map((d, n) => (
                <details key={n} className="card shared-day">
                  <summary>
                    <span>
                      <strong>{d.name}</strong>
                      <span className="muted small block">{summary(d)}</span>
                      {previews[n].saved && (
                        <span className="accent small block">
                          {previews[n].changed ? 'Lo tenés, pero no es igual al del enlace' : 'Ya lo tenés'}
                        </span>
                      )}
                    </span>
                  </summary>
                  <Items day={d} preview={previews[n]} />
                </details>
              ))}
            </>
          ) : (
            <>
              <div>
                <h2 className="shared-name">{days[0].name}</h2>
                <span className="muted">{summary(days[0])}</span>
              </div>
              <Items day={days[0]} preview={previews[0]} />
            </>
          )}

          {own && missing.length === 0 && (
            <p className="message">
              {changed.length === 0
                ? 'Ya tenés guardada esta rutina.'
                : several
                  ? 'Ya tenés guardada esta rutina, pero no es igual a la del enlace.'
                  : `Ya tenés guardada esta rutina como «${own.name}», pero no es igual a la del enlace.`}
            </p>
          )}
          {missing.length > 0 ? (
            <button className="primary big" onClick={() => save(false)} disabled={busy}>
              {own ? `Guardar ${missing.length === 1 ? 'el día' : `los ${daysLabel(missing.length)}`} que me ${missing.length === 1 ? 'falta' : 'faltan'}` : 'Guardar en mis rutinas'}
            </button>
          ) : (
            own && (
              <button className="primary big" onClick={() => go(several ? '/rutinas' : `/rutina/${own.id}`)}>
                Ver la que tengo
              </button>
            )
          )}
          {changed.length > 0 && (
            <button className="secondary big" onClick={() => save(true)} disabled={busy}>
              {missing.length > 0 ? 'Guardar también los que cambiaron' : 'Guardar también esta'}
            </button>
          )}
        </>
      )}

      {(days || error) && (
        <button className="link" onClick={() => go('/')}>
          {error || (own && missing.length === 0) ? 'Ir al inicio' : 'No guardarla'}
        </button>
      )}
    </div>
  );
}

const summary = (d: SharedRoutine) =>
  `${d.items.length} ${d.items.length === 1 ? 'ejercicio' : 'ejercicios'}${d.groups.length > 0 ? ` · ${groupsLabel(d.groups)}` : ''}`;

function Items({ day, preview }: { day: SharedRoutine; preview: SharedPreview }) {
  return (
    <ol className="routine-items">
      {day.items.map((item, n) => {
        const own = preview.exercises[n];
        const type = own ? equipmentOf(own) : (item.equipment ?? guessEquipment(item.name));
        return (
          <li key={n} className="card">
            <div className="shared-item">
              <EquipmentIcon type={type} />
              <span>
                <strong>{own?.name ?? item.name}</strong>
                {!own && <span className="accent small block">Nuevo: se agrega a tus ejercicios ({groupLabel(item.group)})</span>}
                {own && own.name.toLocaleLowerCase('es') !== item.name.toLocaleLowerCase('es') && (
                  <span className="muted small block">En la rutina figura como «{item.name}»</span>
                )}
              </span>
              <span className="shared-target">{targetText(item)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * En iPhone los enlaces abren el navegador, que tiene los datos aparte de la app de la pantalla de inicio:
 * la rutina llega a la app por la nube. Por eso se sube en el momento y se avisa cuándo se puede cerrar.
 */
function Saved({ ids }: { ids: string[] }) {
  const cloudOff = useCloud().status === 'off';
  const [uploaded, setUploaded] = useState<boolean | null>(null);
  useEffect(() => {
    void flush().then(setUploaded);
  }, []);

  return (
    <div className="screen">
      <header className="top">
        <div className="top-title">
          <h1>Rutina guardada</h1>
        </div>
      </header>
      <p>Ya está en tus rutinas. {ids.length > 1 ? 'Al empezar un entrenamiento elegís qué día te toca.' : 'La podés elegir al empezar un entrenamiento.'}</p>
      {!cloudOff && !isInstalled() && (
        <p className="message" role="status">
          {uploaded === null && 'Subiéndola a tu cuenta… No cierres esta página todavía.'}
          {uploaded === true &&
            'También quedó en tu cuenta. Si usás la app desde la pantalla de inicio, abrila con el mismo usuario y va a aparecer sola.'}
          {uploaded === false &&
            'Todavía no se pudo subir a tu cuenta. Cuando haya internet, abrí de nuevo esta página para que llegue a la app de tu pantalla de inicio.'}
        </p>
      )}
      <button className="primary big" onClick={() => go('/rutinas')}>
        Ver mis rutinas
      </button>
      {ids.length === 1 && (
        <button className="secondary big" onClick={() => go(`/rutina/${ids[0]}`)}>
          Revisarla o cambiarla
        </button>
      )}
    </div>
  );
}
