import { useState } from 'react';
import { useRoute, go } from './router';
import { Home } from './screens/Home';
import { WorkoutScreen } from './screens/Workout';
import { Exercises } from './screens/Exercises';
import { ExerciseDetail } from './screens/ExerciseDetail';
import { BackupScreen } from './screens/Backup';
import { Routines } from './screens/Routines';
import { RoutineEdit } from './screens/RoutineEdit';
import { ImportRoutine } from './screens/ImportRoutine';

// Pantallas con su propio botón para guardar o terminar: sin barra inferior.
const FULL_SCREEN = new Set(['workout', 'routine', 'import']);

export function App() {
  const route = useRoute();
  // El link del mail de confirmación abre el navegador, no la app agregada a la pantalla de inicio.
  const [confirmed, setConfirmed] = useState(
    // Si el link venció, Supabase vuelve con un error: ahí no hay nada confirmado.
    () => /[?&]confirmado=/.test(window.location.search) && !/error=/.test(window.location.href),
  );

  if (confirmed) {
    return (
      <main>
        <div className="screen">
          <h1>Email confirmado</h1>
          <p>Tu cuenta ya está lista. Volvé a la app en tu pantalla de inicio y entrá con tu contraseña desde Datos.</p>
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

  return (
    <>
      <main>
        {route.name === 'home' && <Home />}
        {route.name === 'workout' && <WorkoutScreen key={route.id} id={route.id} />}
        {route.name === 'exercises' && <Exercises />}
        {route.name === 'exercise' && <ExerciseDetail key={route.id} id={route.id} />}
        {route.name === 'backup' && <BackupScreen />}
        {route.name === 'routines' && <Routines />}
        {route.name === 'routine' && <RoutineEdit key={route.id} id={route.id} />}
        {route.name === 'import' && <ImportRoutine />}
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
          <button className={route.name === 'backup' ? 'active' : ''} onClick={() => go('/copia')}>
            Datos
          </button>
        </nav>
      )}
    </>
  );
}
