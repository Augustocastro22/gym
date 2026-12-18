import { useEffect, useState } from 'react';
import { today } from './dates';

/** Fecha de hoy; se actualiza al volver a la app (por si quedó abierta de un día para otro). */
export function useToday(): string {
  const [t, setT] = useState(today);
  useEffect(() => {
    const refresh = () => setT(today());
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, []);
  return t;
}
