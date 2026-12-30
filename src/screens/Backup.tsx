import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CloudCard } from '../components/CloudCard';
import { useCloud } from '../data/cloud';
import { exportBackup, getMeta, importBackup, setMeta } from '../data/db';
import { toLocalDate, formatShort, today } from '../lib/dates';

export function BackupScreen() {
  const lastBackup = useLiveQuery(() => getMeta('lastBackupAt').then((v) => v ?? null));
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const inCloud = Boolean(useCloud().email);

  async function save() {
    setMessage(null);
    const data = await exportBackup();
    const name = `gym-copia-${today()}.json`;
    const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        // En el celular abre el menú para compartir: Drive, mail, WhatsApp…
        await navigator.share({ files: [file], title: 'Copia de Gym' });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      }
      await setMeta('lastBackupAt', new Date().toISOString());
      setMessage({ text: `Copia guardada: ${data.sets.length} series en total.` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage({ text: 'No se pudo guardar la copia.', error: true });
    }
  }

  async function load(file: File) {
    setMessage(null);
    try {
      const data = JSON.parse(await file.text());
      const r = await importBackup(data);
      setMessage({
        text:
          r.added + r.updated === 0
            ? 'La copia no tenía nada nuevo.'
            : `Listo: ${r.added} registros nuevos y ${r.updated} actualizados.`,
      });
    } catch (e) {
      setMessage({
        text: e instanceof SyntaxError ? 'El archivo no es una copia de esta app.' : (e as Error).message,
        error: true,
      });
    }
  }

  return (
    <div className="screen">
      <header className="top">
        <h1>Tus datos</h1>
      </header>

      <CloudCard />

      <h2 className="section-title">Copia de seguridad</h2>
      <section className="card">
        <p>
          {inCloud
            ? 'Tus datos ya están en la nube. La copia es un respaldo extra, en un archivo.'
            : 'Tus datos se guardan solo en este celular. Si lo cambiás o se borran los datos del navegador, los recuperás con una copia.'}
        </p>
        <p className="muted small">
          {lastBackup ? `Última copia: ${formatShort(toLocalDate(new Date(lastBackup)))}` : 'Todavía no hiciste ninguna copia.'}
        </p>
        <button className="primary big" onClick={save}>
          Guardar copia
        </button>
      </section>

      <section className="card">
        <p>Cargar una copia suma lo que tenga a lo que ya hay en el celular. No borra nada.</p>
        <button className="secondary big" onClick={() => fileInput.current?.click()}>
          Cargar copia
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) load(f);
            e.target.value = '';
          }}
        />
      </section>

      {message && <p className={`message ${message.error ? 'error' : ''}`}>{message.text}</p>}
    </div>
  );
}
