// Navegación por el hash de la URL (#/entreno/<id>), así el botón "atrás" del celular funciona.
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'workout'; id: string }
  | { name: 'exercises' }
  | { name: 'exercise'; id: string }
  | { name: 'account' }
  | { name: 'routines' }
  | { name: 'routine'; id: string } // 'nueva' para crear
  | { name: 'import' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'entreno':
      return parts[1] ? { name: 'workout', id: parts[1] } : { name: 'home' };
    case 'ejercicios':
      return { name: 'exercises' };
    case 'ejercicio':
      return parts[1] ? { name: 'exercise', id: parts[1] } : { name: 'exercises' };
    case 'cuenta':
      return { name: 'account' };
    case 'rutinas':
      return { name: 'routines' };
    case 'rutina':
      return parts[1] ? { name: 'routine', id: parts[1] } : { name: 'routines' };
    case 'importar':
      return { name: 'import' };
    default:
      return { name: 'home' };
  }
}

export function go(path: string): void {
  window.location.hash = path;
}

export function back(fallback = '/'): void {
  if (window.history.length > 1) window.history.back();
  else go(fallback);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
