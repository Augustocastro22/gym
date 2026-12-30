import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { fetchPhoto } from '../data/cloud';
import { getPhoto, setPhoto } from '../data/db';
import { catalogOf } from '../data/defaults';
import { equipmentOf } from '../data/equipment';
import type { Exercise } from '../data/types';
import { shrinkPhoto } from '../lib/photo';
import { EquipmentIcon } from './EquipmentIcon';
import { Sheet } from './Sheet';

/** Dirección del dibujo de un ejercicio de los que trae la app, si tiene. */
function artUrl(exercise: Exercise): string | null {
  const art = catalogOf(exercise)?.art;
  return art ? `${import.meta.env.BASE_URL}ejercicios/${art}.svg` : null;
}

export const hasImage = (e: Exercise) => !!e.photoId || !!artUrl(e);

export function ImageIcon({ size = 24 }: { size?: number }) {
  return (
    <svg className="image-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m4 18 5.5-4.5 3 2.5 3.5-4 4.5 5" />
    </svg>
  );
}

/** Botón que abre la imagen del ejercicio. Sirve en cualquier pantalla: el panel lo maneja solo. */
export function ExerciseImageButton({ exercise }: { exercise: Exercise }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="image-button" onClick={() => setOpen(true)} aria-label={`Ver la imagen de ${exercise.name}`}>
        <ImageIcon />
      </button>
      {open && <ExerciseImageSheet exercise={exercise} onClose={() => setOpen(false)} />}
    </>
  );
}

/** La imagen en chico: la foto propia, el dibujo quieto o, si no hay o no se pudo bajar, con qué se hace. Al tocarla se abre. */
export function ExerciseThumb({ exercise }: { exercise: Exercise }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const photoId = exercise.photoId;
  const photo = useLiveQuery(async () => (photoId ? await getPhoto(photoId) : undefined), [photoId]);
  const art = artUrl(exercise);
  return (
    <>
      <button className="thumb" onClick={() => setOpen(true)} aria-label={`Ver la imagen de ${exercise.name}`}>
        {photo?.bytes ? (
          <BytesImage bytes={photo.bytes} type={photo.type} alt="" />
        ) : art && !failed ? (
          <img src={art.replace('.svg', '.mini.svg')} alt="" onError={() => setFailed(true)} />
        ) : (
          <EquipmentIcon type={equipmentOf(exercise)} size={30} />
        )}
      </button>
      {open && <ExerciseImageSheet exercise={exercise} onClose={() => setOpen(false)} />}
    </>
  );
}

/** La imagen del ejercicio en grande, y agregar, cambiar o sacar la foto propia. */
export function ExerciseImageSheet({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const art = artUrl(exercise);
  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {exercise.photoId && <OwnPhoto key={exercise.photoId} id={exercise.photoId} name={exercise.name} />}
      {art && <Drawing url={art} name={exercise.name} />}
      {!art && !exercise.photoId && <p className="muted">Este ejercicio todavía no tiene imagen. Podés agregarle una foto.</p>}
      <PhotoButtons
        labels={exercise.photoId ? ['Sacar otra', 'Elegir otra'] : ['Sacar una foto', 'Elegir una foto']}
        onPhoto={(photo) => setPhoto(exercise.id, photo)}
      />
      {exercise.photoId && (
        <button
          className="link danger"
          onClick={() => confirm('¿Quitar tu foto de este ejercicio?') && void setPhoto(exercise.id, null)}
        >
          Quitar mi foto
        </button>
      )}
    </Sheet>
  );
}

function Drawing({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="muted">Para ver el dibujo la primera vez hace falta internet. Después queda guardado en el celular.</p>;
  return (
    <figure className="exercise-figure">
      <img src={url} alt={`Cómo se hace ${name}`} onError={() => setFailed(true)} />
      <figcaption className="muted">
        Dibujo:{' '}
        <a href="https://github.com/bryllim/workout-guide" target="_blank" rel="noreferrer">
          Bryl Lim
        </a>{' '}
        y{' '}
        <a href="https://github.com/everkinetic/data" target="_blank" rel="noreferrer">
          Everkinetic
        </a>
        , adaptado ·{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noreferrer">
          CC BY-SA 4.0
        </a>
      </figcaption>
    </figure>
  );
}

/** Foto propia. Si se agregó en otro celular, se baja la primera vez que se mira. */
function OwnPhoto({ id, name }: { id: string; name: string }) {
  const photo = useLiveQuery(() => getPhoto(id).then((p) => p ?? null), [id]);
  const [missing, setMissing] = useState(false);
  const absent = photo === null;
  useEffect(() => {
    if (!absent) return;
    let current = true;
    fetchPhoto(id).then(
      (ok) => current && setMissing(!ok),
      () => current && setMissing(true),
    );
    return () => {
      current = false;
    };
  }, [id, absent]);

  if (photo?.bytes) return <BytesImage bytes={photo.bytes} type={photo.type} alt={`Tu foto de ${name}`} />;
  return <p className="muted">{missing ? 'Tu foto todavía no se pudo bajar. Probá de nuevo con internet.' : 'Buscando tu foto…'}</p>;
}

function BytesImage({ bytes, type, alt }: { bytes: ArrayBuffer; type: string; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([bytes], { type }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes, type]);
  return url ? <img className="own-photo" src={url} alt={alt} /> : null;
}

export interface NewPhoto {
  bytes: ArrayBuffer;
  type: string;
}

/** Para un ejercicio que todavía no se creó: elegir la foto y verla antes de guardar. */
export function PhotoField({ value, onChange }: { value: NewPhoto | null; onChange: (p: NewPhoto | null) => void }) {
  return (
    <div className="stack">
      <span className="small">Foto (opcional)</span>
      {value && <BytesImage bytes={value.bytes} type={value.type} alt="La foto elegida" />}
      <PhotoButtons labels={value ? ['Sacar otra', 'Elegir otra'] : ['Sacar una foto', 'Elegir una foto']} onPhoto={onChange} />
      {value && (
        <button className="link danger" onClick={() => onChange(null)}>
          Quitar la foto
        </button>
      )}
    </div>
  );
}

// Dos botones y no uno: en muchos Android, elegir una imagen no ofrece la cámara.
function PhotoButtons({ labels, onPhoto }: { labels: [string, string]; onPhoto: (p: NewPhoto) => void | Promise<void> }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function use(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      await onPhoto(await shrinkPhoto(file));
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const input = (ref: typeof camera, capture: boolean) => (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      {...(capture ? { capture: 'environment' as const } : {})}
      hidden
      onChange={(e) => {
        void use(e.target.files?.[0]);
        e.target.value = '';
      }}
    />
  );

  return (
    <>
      <div className="photo-buttons">
        <button className="secondary" disabled={busy} onClick={() => camera.current?.click()}>
          {busy ? 'Guardando…' : labels[0]}
        </button>
        <button className="secondary" disabled={busy} onClick={() => gallery.current?.click()}>
          {labels[1]}
        </button>
      </div>
      {input(camera, true)}
      {input(gallery, false)}
      {error && <p className="message error">No se pudo usar esa imagen. Probá con otra.</p>}
    </>
  );
}
