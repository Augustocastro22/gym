import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { flush, useCloud } from '../data/cloud';
import { previewShared, saveShared } from '../data/db';
import { equipmentOf, guessEquipment } from '../data/equipment';
import { groupLabel, groupsLabel } from '../data/types';
import { decodeRoutine, type SharedItem, type SharedRoutine } from '../lib/shareLink';
import { go } from '../router';

const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function targetText(i: SharedItem): string {
  if (i.sets && i.reps) return `${i.sets} × ${i.reps}`;
  if (i.sets) return `${i.sets} series`;
  return i.reps ? `${i.reps} rep.` : '';
}

/** Rutina que mandó otra persona. Se revisa acá y solo se guarda si se toca el botón. */
export function SharedRoutineScreen({ code }: { code: string }) {
  const [shared, setShared] = useState<SharedRoutine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    decodeRoutine(code).then(
      (r) => current && setShared(r),
      (e: Error) => current && setError(e.message),
    );
    return () => {
      current = false;
    };
  }, [code]);

  const preview = useLiveQuery(async () => (shared ? previewShared(shared) : undefined), [shared]);

  async function save() {
    if (!shared || busy) return;
    setBusy(true);
    setError(null);
    try {
      setSavedId((await saveShared(shared)).id);
    } catch (e) {
      console.error(e);
      setError('No se pudo guardar la rutina. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  if (savedId) return <Saved id={savedId} />;

  return (
    <div className="screen">
      <header className="top">
        <div className="top-title">
          <h1>Te compartieron una rutina</h1>
        </div>
      </header>

      {error && <p className="message error">{error}</p>}
      {!shared && !error && <p className="muted">Abriendo la rutina…</p>}

      {shared && preview && (
        <>
          <div>
            <h2 className="shared-name">{shared.name}</h2>
            <span className="muted">
              {shared.items.length} {shared.items.length === 1 ? 'ejercicio' : 'ejercicios'}
              {shared.groups.length > 0 && ` · ${groupsLabel(shared.groups)}`}
            </span>
          </div>

          <ol className="routine-items">
            {shared.items.map((item, n) => {
              const own = preview.exercises[n];
              const type = own ? equipmentOf(own) : (item.equipment ?? guessEquipment(item.name));
              return (
                <li key={n} className="card">
                  <div className="shared-item">
                    <EquipmentIcon type={type} />
                    <span>
                      <strong>{own?.name ?? item.name}</strong>
                      {!own && (
                        <span className="accent small block">Nuevo: se agrega a tus ejercicios ({groupLabel(item.group)})</span>
                      )}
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

          {preview.saved && (
            <p className="message">
              {preview.changed
                ? `Ya tenés guardada esta rutina como «${preview.saved.name}», pero no es igual a la del enlace.`
                : 'Ya tenés guardada esta rutina.'}
            </p>
          )}
          {preview.saved && (
            <button className="primary big" onClick={() => go(`/rutina/${preview.saved!.id}`)}>
              Ver la que tengo
            </button>
          )}
          {(!preview.saved || preview.changed) && (
            <button className={`${preview.saved ? 'secondary' : 'primary'} big`} onClick={save} disabled={busy}>
              {preview.saved ? 'Guardar también esta' : 'Guardar en mis rutinas'}
            </button>
          )}
        </>
      )}

      {(shared || error) && (
        <button className="link" onClick={() => go('/')}>
          {error || preview?.saved ? 'Ir al inicio' : 'No guardarla'}
        </button>
      )}
    </div>
  );
}

/**
 * En iPhone los enlaces abren el navegador, que tiene los datos aparte de la app de la pantalla de inicio:
 * la rutina llega a la app por la nube. Por eso se sube en el momento y se avisa cuándo se puede cerrar.
 */
function Saved({ id }: { id: string }) {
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
      <p>Ya está en tus rutinas. La podés elegir al empezar un entrenamiento.</p>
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
      <button className="secondary big" onClick={() => go(`/rutina/${id}`)}>
        Revisarla o cambiarla
      </button>
    </div>
  );
}
