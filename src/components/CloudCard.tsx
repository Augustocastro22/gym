import { useEffect, useState } from 'react';
import { requestSync, sendCode, signOut, useCloud, verifyCode, type CloudState } from '../data/cloud';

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

/** Cuenta en la nube: entrar con un código por email, ver si está todo subido, salir. */
export function CloudCard() {
  const cloud = useCloud();
  const [, tick] = useState(0);

  // Para que "hace 2 min" se mantenga al día.
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  if (cloud.status === 'off') return null;
  if (cloud.status === 'loading') {
    return (
      <section className="card">
        <h2 className="section-title">Nube</h2>
        <p className="muted">Conectando…</p>
      </section>
    );
  }
  if (cloud.status === 'signed-out') return <SignIn />;

  const status = statusText(cloud);
  return (
    <section className="card">
      <h2 className="section-title">Nube</h2>
      <p>
        Entraste como <strong>{cloud.email}</strong>. Todo lo que cargás se guarda también en la nube, y lo ves en
        cualquier celular donde entres con este email.
      </p>
      <p className={`small ${status.error ? 'error-text' : 'muted'}`} role="status">
        {status.text}
      </p>
      <button className="secondary big" onClick={() => requestSync()} disabled={cloud.status === 'syncing'}>
        Sincronizar ahora
      </button>
      <button
        className="link small"
        onClick={() => {
          if (confirm('¿Salir de la cuenta en este celular? Tus datos quedan guardados acá y en la nube.')) void signOut();
        }}
      >
        Salir de la cuenta
      </button>
    </section>
  );
}

function SignIn() {
  const [email, setEmail] = useState(() => localStorage.getItem('gym-last-email') ?? '');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const codeOk = /^\d{6,10}$/.test(code.replace(/\D/g, ''));

  async function send() {
    if (!emailOk || busy) return;
    setBusy(true);
    setError(null);
    try {
      await sendCode(email);
      localStorage.setItem('gym-last-email', email.trim());
      setSentTo(email.trim());
      setCode('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!sentTo || !codeOk || busy) return;
    setBusy(true);
    setError(null);
    try {
      await verifyCode(sentTo, code);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="section-title">Nube</h2>
      {!sentTo ? (
        <>
          <p>
            Entrá con tu email para guardar todo también en la nube. Te mandamos un código, sin contraseña. Lo hacés una
            sola vez en cada celular.
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="tu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-label="Email"
            />
            <button className="primary big" type="submit" disabled={!emailOk || busy}>
              {busy ? 'Mandando…' : 'Mandarme el código'}
            </button>
          </form>
        </>
      ) : (
        <>
          <p>
            Te mandamos un código a <strong>{sentTo}</strong>. Escribilo acá (si no llega, mirá en spam).
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <input
              className="code-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label="Código"
              autoFocus
            />
            <button className="primary big" type="submit" disabled={!codeOk || busy}>
              {busy ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
          <div className="row-between">
            <button className="link small" onClick={() => setSentTo(null)}>
              Cambiar el email
            </button>
            <button className="link small" onClick={send} disabled={busy}>
              Mandar otro código
            </button>
          </div>
        </>
      )}
      {error && <p className="message error">{error}</p>}
    </section>
  );
}
