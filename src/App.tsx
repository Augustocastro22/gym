import { useEffect, useState } from 'react';
import { useRoute, go, sharedPath } from './router';
import { peekPendingShare, savePendingShare, takePendingShare } from './lib/pendingShare';
import { Home } from './screens/Home';
import { WorkoutScreen } from './screens/Workout';
import { Exercises } from './screens/Exercises';
import { ExerciseDetail } from './screens/ExerciseDetail';
import { Account } from './screens/Account';
import { Login } from './screens/Login';
import { useCloud } from './data/cloud';
import { Routines } from './screens/Routines';
import { RoutineEdit } from './screens/RoutineEdit';
import { ImportRoutine } from './screens/ImportRoutine';
import { SharedRoutineScreen } from './screens/SharedRoutine';

// Pantallas con su propio botón para guardar o terminar: sin barra inferior.
const FULL_SCREEN = new Set(['workout', 'routine', 'import', 'shared']);

export function App() {
  const route = useRoute();
  const cloud = useCloud();
  // El link del mail de confirmación abre el navegador, no la app agregada a la pantalla de inicio.
  const [confirmed, setConfirmed] = useState(
    // Si el link venció, Supabase vuelve con un error: ahí no hay nada confirmado.
    () => /[?&]confirmado=/.test(window.location.search) && !/error=/.test(window.location.href),
  );

  // Si se abrió un enlace con una rutina sin la cuenta abierta, espera y se muestra al entrar
  // (la vuelta de Google pierde el hash de la dirección).
  const sharedCode = route.name === 'shared' ? route.code : null;
  const signedOut = cloud.status === 'signed-out';
  const ready = !confirmed && !signedOut && cloud.status !== 'loading' && !cloud.firstSync;
  useEffect(() => {
    if (signedOut && sharedCode) savePendingShare(sharedCode);
    if (!ready) return;
    const pending = takePendingShare();
    if (pending && sharedCode === null) window.location.replace(`#${sharedPath(pending)}`);
  }, [signedOut, ready, sharedCode]);

  if (confirmed) {
    return (
      <main>
        <div className="screen">
          <h1>Email confirmado</h1>
          <p>Tu cuenta ya está lista. Volvé a la app en tu pantalla de inicio y entrá con tu contraseña.</p>
          <button
            className="secondary big"
            onClick={() => {
              window.history.replaceState(null, '', window.location.pathname);
              setConfirmed(false);
            }}
          >
            Seguir en este navegador
          </button>
        </div>
      </main>
    );
  }

  // Cada persona entra con su usuario. Con la cuenta ya abierta en el celular, anda también sin internet.
  if (signedOut) return <Login sharedRoutine={sharedCode !== null || peekPendingShare() !== null} />;
  if (cloud.status === 'loading' || cloud.firstSync) {
    return (
      <main>
        <div className="screen login">
          <h1>Gym</h1>
          <p className="muted" role="status">
            {cloud.firstSync ? 'Trayendo tus datos…' : 'Abriendo…'}
          </p>
        </div>
      </main>
    );
  }

  return (
    <>
      <main>
        {route.name === 'home' && <Home />}
        {route.name === 'workout' && <WorkoutScreen key={route.id} id={route.id} />}
        {route.name === 'exercises' && <Exercises />}
        {route.name === 'exercise' && <ExerciseDetail key={route.id} id={route.id} />}
        {route.name === 'account' && <Account />}
        {route.name === 'routines' && <Routines created={route.created} />}
        {route.name === 'routine' && <RoutineEdit key={route.id} id={route.id} joinId={route.joinId} />}
        {route.name === 'import' && <ImportRoutine />}
        {route.name === 'shared' && <SharedRoutineScreen key={route.code} code={route.code} />}
      </main>
      {!FULL_SCREEN.has(route.name) && (
        <nav className="tabbar">
          <button className={route.name === 'home' ? 'active' : ''} onClick={() => go('/')}>
            Inicio
          </button>
          <button className={route.name === 'routines' ? 'active' : ''} onClick={() => go('/rutinas')}>
            Rutinas
          </button>
          <button
            className={route.name === 'exercises' || route.name === 'exercise' ? 'active' : ''}
            onClick={() => go('/ejercicios')}
          >
            Avance
          </button>
          <button className={route.name === 'account' ? 'active' : ''} onClick={() => go('/cuenta')}>
            Cuenta
          </button>
        </nav>
      )}
    </>
  );
}
