// Navegación por el hash de la URL (#/entreno/<id>), así el botón "atrás" del celular funciona.
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'workout'; id: string }
  | { name: 'exercises' }
  | { name: 'exercise'; id: string }
  | { name: 'account' }
  | { name: 'routines'; created: string[] } // recién creadas, para ofrecer compartirlas
  | { name: 'routine'; id: string; joinId?: string } // 'nueva' para crear; joinId: un día de la rutina a la que se suma
  | { name: 'import' }
  | { name: 'shared'; code: string }; // rutina que mandó otra persona

/** Un enlace mal copiado puede traer un % suelto, que decodeURIComponent no acepta. */
function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode);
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
      return { name: 'routines', created: parts[1]?.split(',') ?? [] };
    case 'rutina':
      return parts[1] ? { name: 'routine', id: parts[1], ...(parts[2] ? { joinId: parts[2] } : {}) } : { name: 'routines', created: [] };
    case 'importar':
      return { name: 'import' };
    case 'compartida':
      return { name: 'shared', code: parts[1] ?? '' };
    default:
      return { name: 'home' };
  }
}

/** Dirección de esta app (GitHub Pages, Vercel o desarrollo). */
export const appUrl = () => new URL(import.meta.env.BASE_URL, window.location.origin).href;

export const sharedPath = (code: string) => `/compartida/${code}`;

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
