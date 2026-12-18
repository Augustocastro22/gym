import { useRoute, go } from './router';
import { Home } from './screens/Home';
import { WorkoutScreen } from './screens/Workout';
import { Exercises } from './screens/Exercises';
import { ExerciseDetail } from './screens/ExerciseDetail';
import { BackupScreen } from './screens/Backup';

export function App() {
  const route = useRoute();

  return (
    <>
      <main>
        {route.name === 'home' && <Home />}
        {route.name === 'workout' && <WorkoutScreen key={route.id} id={route.id} />}
        {route.name === 'exercises' && <Exercises />}
        {route.name === 'exercise' && <ExerciseDetail key={route.id} id={route.id} />}
        {route.name === 'backup' && <BackupScreen />}
      </main>
      {route.name !== 'workout' && (
        <nav className="tabbar">
          <button className={route.name === 'home' ? 'active' : ''} onClick={() => go('/')}>
            Inicio
          </button>
          <button
            className={route.name === 'exercises' || route.name === 'exercise' ? 'active' : ''}
            onClick={() => go('/ejercicios')}
          >
            Avance
          </button>
          <button className={route.name === 'backup' ? 'active' : ''} onClick={() => go('/copia')}>
            Copia
          </button>
        </nav>
      )}
    </>
  );
}
