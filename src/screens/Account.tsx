import { useEffect, useState } from 'react';
import { flush, requestSync, signOut, useCloud, type CloudState } from '../data/cloud';
import { go } from '../router';

function ago(iso: string): string {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

function statusText(s: CloudState): { text: string; error?: boolean } {
  switch (s.status) {
    case 'syncing':
      return { text: 'Sincronizando…' };
    case 'synced':
      return { text: `Todo guardado en la nube${s.lastSync ? ` · ${ago(s.lastSync)}` : ''}.` };
    case 'offline':
      return { text: 'Sin conexión. Lo que cargues se sube solo cuando vuelva internet.' };
    case 'error':
      return { text: s.error ?? 'No se pudo sincronizar.', error: true };
    default:
      return { text: '' };
  }
}

/** Con qué usuario se entró, si está todo guardado en la nube, y salir. */
export function Account() {
  const cloud = useCloud();
  const [leaving, setLeaving] = useState(false);
  const [, tick] = useState(0);

  // Para que "hace 2 min" se mantenga al día.
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  async function exit() {
    if (!confirm('¿Salir de tu cuenta en este celular? Tus datos quedan guardados en la nube.')) return;
    setLeaving(true);
    try {
      const saved = await flush();
      if (!saved && !confirm('No se pudo subir lo último que cargaste. Si salís ahora, se puede perder. ¿Salir igual?')) return;
      await signOut();
      go('/');
    } finally {
      setLeaving(false);
    }
  }

  const status = statusText(cloud);
  return (
    <div className="screen">
      <header className="top">
        <h1>Tu cuenta</h1>
      </header>
      {cloud.status === 'off' ? (
        <p className="muted">La nube está apagada: los datos quedan solo en este navegador.</p>
      ) : (
        <section className="card">
          <p>
            Entraste como <strong>{cloud.email}</strong>. Lo que cargás se guarda en tu cuenta, y lo ves en cualquier
            celular donde entres con ella.
          </p>
          <p className={`small ${status.error ? 'error-text' : 'muted'}`} role="status">
            {status.text}
          </p>
          <button className="secondary big" onClick={() => requestSync()} disabled={leaving || cloud.status === 'syncing'}>
            Sincronizar ahora
          </button>
          <button className="link small" onClick={exit} disabled={leaving}>
            {leaving ? 'Saliendo…' : 'Salir de la cuenta'}
          </button>
        </section>
      )}
    </div>
  );
}
