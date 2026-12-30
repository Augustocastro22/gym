# Configurar Supabase para la app del gimnasio

Se hace una sola vez, en supabase.com. Toma unos 10 minutos.

## 1. Crear el proyecto

1. En supabase.com, **New project**.
2. Nombre: `gym`. Región: **South America (São Paulo)**, la más cercana.
3. Contraseña de la base: tocá **Generate a password** y guardala en algún lado. La app no la usa.
4. Plan **Free**. Crear y esperar un par de minutos a que termine.

## 2. Crear las tablas

1. Menú de la izquierda: **SQL Editor** → **New query**.
2. Pegar todo el contenido de [`schema.sql`](schema.sql) y tocar **Run**.
3. Tiene que decir "Success. No rows returned".

> **Pendiente (18/12/2026).** El plan gratis solo deja editar los mails si se conecta un servicio de mail propio (SMTP). El mail por defecto trae un link, sin código, así que este paso no se puede hacer sin eso. Ver "Por decidir" en `IDEA.md`.

## 3. Que el mail traiga un código

Por defecto Supabase manda un link. La app necesita el código de números.

1. Menú: **Authentication** → **Emails** (en algunas versiones, **Email Templates**).
2. Abrir la plantilla **Magic Link**, y después hacer lo mismo con **Confirm signup**.
3. En las dos, reemplazar el asunto y el contenido por esto y guardar:

   Asunto:

   ```
   Tu código para Gym
   ```

   Contenido:

   ```html
   <h2>Tu código para entrar a Gym</h2>
   <p style="font-size: 28px; font-weight: bold; letter-spacing: 4px">{{ .Token }}</p>
   <p>Vence en una hora. Si no lo pediste, ignorá este mail.</p>
   ```

El servicio de mail gratis de Supabase solo manda a los emails de los miembros del proyecto. Entrá en la app con el mismo email de tu cuenta de Supabase. Eso además hace que nadie más pueda crearse una cuenta.

## 4. Pasar la dirección y la clave pública

1. Menú: **Project Settings** → **API Keys** (o **Data API**).
2. Copiar:
   - **Project URL**: algo como `https://abcdefgh.supabase.co`.
   - **Publishable key** (empieza con `sb_publishable_`). Si no aparece, la **anon public**.
3. Van en `src/data/cloudConfig.ts`.

Esa clave está hecha para ir dentro de la app y es pública. **Nunca** usar la **secret key** ni la **service_role**: esas dan acceso a todo.

## Si un día la app dice que no puede sincronizar

El plan gratis pausa el proyecto después de una semana sin uso. Los datos no se pierden y la app sigue andando en el celular. Para reactivarlo: entrar a supabase.com, abrir el proyecto y tocar **Restore project**.
