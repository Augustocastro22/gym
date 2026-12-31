# Supabase para la app del gimnasio

Proyecto **gym** (organización "Gym", plan gratis, São Paulo): https://supabase.com/dashboard/project/yimwlrqmimmlpfpuwxwy

## Qué está configurado (30/12/2026)

- **Tabla y permisos:** `schema.sql`, corrido en SQL Editor. Se puede volver a correr sin romper nada. Cada usuario ve y cambia solo lo suyo.
- **Entrar con email y contraseña:** activado, con confirmación del email por un link.
- **Direcciones permitidas** (Authentication → URL Configuration): la principal es `https://gymrats-app.vercel.app/`; también están `gym-zeta-jade.vercel.app`, GitHub Pages y `http://localhost:5173`. Si la app se publica en otra dirección, hay que sumarla ahí.
- **Dirección y clave pública** en `src/data/cloudConfig.ts`. Esa clave está hecha para ir en la app. **Nunca** poner la *secret key* ni la *service_role*.

## Fotos de los ejercicios (30/12/2026)

Las fotos propias se guardan en Storage, en la carpeta privada `exercise-photos`, que crea `supabase/schema.sql`. Ya está corrido (comprobado el 30/12/2026: la carpeta existe). En un proyecto nuevo, pegar todo el archivo en **SQL Editor → New query** y tocar **Run**. Se puede volver a correr entero: no borra datos.

El plan gratis da 1 GB para archivos y 5 GB de descarga por mes. Cada foto pesa como mucho unos 200 KB (con el bucket no deja subir más de 1 MB), así que entran unas 5000.

## Rutinas compartidas (30/12/2026)

Los enlaces cortos usan la tabla `shared_links` y las funciones `share_link` y `open_link`, que crea `schema.sql`. **Falta volver a correr el archivo** en SQL Editor para que existan. Hasta entonces la app sigue mandando el enlace largo.

## Quién puede crear una cuenta

El servicio de mail gratis de Supabase solo manda a los emails de los miembros de la organización "Gym". Como hay que confirmar el email, en la práctica nadie más puede crearse una cuenta con contraseña. Para que entre otra persona, lo más simple es Google (ver abajo). Para que use contraseña: invitarla en Organization → Team, lo que le da acceso al proyecto, o conectar un servicio de mail propio (Authentication → Emails → SMTP Settings).

## Entrar con Google

Activado el 30/12/2026. El botón de la app aparece solo mientras Google esté activado en Supabase.

- **Google Cloud:** proyecto "Gym app" (`gym-app-519313`), en la cuenta personal del dueño: https://console.cloud.google.com/auth/overview?project=gym-app-519313
- **Cliente:** "Supabase gym", tipo aplicación web, con esta dirección de retorno: `https://yimwlrqmimmlpfpuwxwy.supabase.co/auth/v1/callback`
- **Supabase:** Authentication → Sign In / Providers → **Google**, con el *Client ID* y el *Client Secret*. El secreto va solo ahí, nunca en el código.
- **Quién puede entrar:** cualquiera con cuenta de Google (en producción desde el 30/12/2026). Para limitarlo a una lista: Google Cloud → **Público → Volver al modo de prueba**.
- **Página de privacidad:** Google exige una, y es `public/privacidad.html`. Si cambia qué datos se guardan, actualizarla. No agregar logo ni pedir más permisos en Google Cloud sin necesidad: ahí sí hay que pasar una verificación.

## Si la app dice que no puede sincronizar

El plan gratis pausa el proyecto después de una semana sin uso. Los datos no se pierden y la app sigue andando en el celular. Para reactivarlo: abrir el proyecto en supabase.com y tocar **Resume project**.
