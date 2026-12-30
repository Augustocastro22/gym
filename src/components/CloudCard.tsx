import { useEffect, useState } from 'react';
import { requestSync, signIn, signInWithGoogle, signOut, signUp, useCloud, type CloudState } from '../data/cloud';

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

/** Cuenta en la nube: entrar o crearla, ver si está todo subido, salir. */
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
  if (cloud.status === 'signed-out') return <SignIn google={cloud.google === true} />;

  const status = statusText(cloud);
  return (
    <section className="card">
      <h2 className="section-title">Nube</h2>
      <p>
        Entraste como <strong>{cloud.email}</strong>. Todo lo que cargás se guarda también en la nube, y lo ves en
        cualquier celular donde entres con esta cuenta.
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

const MIN_PASSWORD = 8;

function SignIn({ google }: { google: boolean }) {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState(() => localStorage.getItem('gym-last-email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordOk = password.length >= (creating ? MIN_PASSWORD : 1);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const submit = () =>
    run(async () => {
      if (!emailOk || !passwordOk) return;
      localStorage.setItem('gym-last-email', email.trim());
      if (!creating) return signIn(email, password);
      if (await signUp(email, password)) {
        setConfirmSentTo(email.trim());
        setCreating(false);
      }
    });

  return (
    <section className="card">
      <h2 className="section-title">Nube</h2>
      {confirmSentTo ? (
        <p className="message">
          Te mandamos un mail a <strong>{confirmSentTo}</strong>. Tocá el link para confirmar tu cuenta (si no llega,
          mirá en spam) y después volvé acá y entrá con tu contraseña.
        </p>
      ) : (
        <p>Entrá para guardar todo también en la nube. Lo hacés una sola vez en cada celular.</p>
      )}

      {google && (
        <button className="secondary big" onClick={() => run(signInWithGoogle)} disabled={busy}>
          Entrar con Google
        </button>
      )}

      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          type="email"
          name="email"
          inputMode="email"
          autoComplete="username"
          placeholder="tu@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Email"
        />
        <input
          type="password"
          name="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          placeholder={creating ? `Contraseña (${MIN_PASSWORD} caracteres o más)` : 'Contraseña'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-label="Contraseña"
        />
        <button className="primary big" type="submit" disabled={!emailOk || !passwordOk || busy}>
          {busy ? 'Un momento…' : creating ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>

      <button
        className="link small"
        onClick={() => {
          setCreating(!creating);
          setError(null);
        }}
      >
        {creating ? 'Ya tengo cuenta' : 'Crear una cuenta'}
      </button>
      {error && <p className="message error">{error}</p>}
    </section>
  );
}
