import { useState } from 'react';
import { flush, requestSync, signOut, useCloud, type CloudState } from '../data/cloud';
import { go } from '../router';

function statusText(s: CloudState): string {
  switch (s.status) {
    case 'syncing':
      return 'Guardando…';
    case 'offline':
      return 'Sin conexión. Lo que cargues se guarda en la nube cuando vuelva internet.';
    case 'error':
      return s.error ?? 'No se pudo guardar en la nube.';
    default:
      return 'Tus datos están guardados.';
  }
}

/** Con qué usuario se entró, y salir. Sincroniza sola: solo se ofrece reintentar si algo falló. */
export function Account() {
  const cloud = useCloud();
  const [leaving, setLeaving] = useState(false);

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

  const failed = cloud.status === 'error';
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
            <strong>{cloud.email}</strong>
          </p>
          <p className={`small ${failed ? 'error-text' : 'muted'}`} role="status">
            {statusText(cloud)}
          </p>
          {failed && (
            <button className="secondary big" onClick={() => requestSync()} disabled={leaving}>
              Reintentar
            </button>
          )}
          <button className="link small" onClick={exit} disabled={leaving}>
            {leaving ? 'Saliendo…' : 'Salir de la cuenta'}
          </button>
        </section>
      )}
    </div>
  );
}
