// Dirección y clave pública del proyecto de Supabase (Project Settings → API).
// La clave pública ("publishable" o "anon") está hecha para ir en la app: lo que protege
// los datos son los permisos de supabase/schema.sql. Nunca poner acá la clave secreta.
// Para desarrollar sin cuenta: VITE_SIN_NUBE=1 en .env.local (la app no pide usuario y no sube nada).

const off = Boolean(import.meta.env.VITE_SIN_NUBE);

export const SUPABASE_URL = off ? '' : 'https://yimwlrqmimmlpfpuwxwy.supabase.co';
export const SUPABASE_KEY = off ? '' : 'sb_publishable_fzWP0TIPbPINHGNV6Cl7Kw_hFqnYkQQ';
