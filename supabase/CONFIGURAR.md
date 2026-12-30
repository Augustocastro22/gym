# Supabase para la app del gimnasio

Proyecto **gym** (organización "Gym", plan gratis, São Paulo): https://supabase.com/dashboard/project/yimwlrqmimmlpfpuwxwy

## Qué está configurado (30/12/2026)

- **Tabla y permisos:** `schema.sql`, corrido en SQL Editor. Se puede volver a correr sin romper nada. Cada usuario ve y cambia solo lo suyo.
- **Entrar con email y contraseña:** activado, con confirmación del email por un link.
- **Direcciones permitidas** (Authentication → URL Configuration): GitHub Pages, Vercel y `http://localhost:5173`. Si la app se publica en otra dirección, hay que sumarla ahí.
- **Dirección y clave pública** en `src/data/cloudConfig.ts`. Esa clave está hecha para ir en la app. **Nunca** poner la *secret key* ni la *service_role*.

## Quién puede crear una cuenta

El servicio de mail gratis de Supabase solo manda a los emails de los miembros de la organización "Gym". Como hay que confirmar el email, en la práctica nadie más puede crearse una cuenta. Para que entre otra persona: invitarla en Organization → Team, o conectar un servicio de mail propio (Authentication → Emails → SMTP Settings).

## Activar "Entrar con Google"

La app ya está preparada: el botón aparece solo cuando Google queda activado en Supabase.

1. En https://console.cloud.google.com crear un proyecto y completar la pantalla de consentimiento (tipo **External**).
2. En **Clients**, crear un cliente OAuth de tipo **Web application** con esta dirección de retorno:
   `https://yimwlrqmimmlpfpuwxwy.supabase.co/auth/v1/callback`
3. En Supabase, Authentication → Sign In / Providers → **Google**: activarlo y pegar el *Client ID* y el *Client Secret*. El secreto va solo ahí, nunca en el código.

## Si la app dice que no puede sincronizar

El plan gratis pausa el proyecto después de una semana sin uso. Los datos no se pierden y la app sigue andando en el celular. Para reactivarlo: abrir el proyecto en supabase.com y tocar **Resume project**.
