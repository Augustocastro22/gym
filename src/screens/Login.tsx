import { useState } from 'react';
import { signIn, signInWithGoogle, signUp, useCloud } from '../data/cloud';

const MIN_PASSWORD = 8;

/** Lo primero que se ve si no hay una cuenta abierta en este celular. */
export function Login({ sharedRoutine = false }: { sharedRoutine?: boolean }) {
  const google = useCloud().google !== false;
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
    <main>
      <div className="screen login">
        <h1>Gym</h1>
        {sharedRoutine && (
          <p className="message">Te compartieron una rutina. Entrá con tu usuario y la vas a ver.</p>
        )}
        {confirmSentTo ? (
          <p className="message">
            Te mandamos un mail a <strong>{confirmSentTo}</strong>. Tocá el link para confirmar tu cuenta (si no llega,
            mirá en spam) y después volvé acá y entrá con tu contraseña.
          </p>
        ) : (
          <p className="muted">Entrá con tu usuario para registrar tus entrenamientos y ver tu avance.</p>
        )}

        {google && (
          <>
            <button className="primary big" onClick={() => run(signInWithGoogle)} disabled={busy}>
              Entrar con Google
            </button>
            <p className="muted small">o con tu email</p>
          </>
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
          <button
            className={`${google ? 'secondary' : 'primary'} big`}
            type="submit"
            disabled={!emailOk || !passwordOk || busy}
          >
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
        <p className="muted small">
          <a className="link" href={`${import.meta.env.BASE_URL}privacidad.html`}>Privacidad</a>
        </p>
      </div>
    </main>
  );
}
