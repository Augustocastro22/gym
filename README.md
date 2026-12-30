# Gym

App web para el celular para registrar entrenamientos: peso y repeticiones de cada serie, rutinas, meta de días por semana y avance por ejercicio.

App: https://gymrats-app.vercel.app/

- Los datos se guardan en el celular (IndexedDB). Cada persona entra con su usuario y sus datos se sincronizan con la nube.
- Funciona sin conexión y se puede agregar a la pantalla de inicio.

## Empezar a trabajar

Hace falta Node 22.

```
git clone https://github.com/Augustocastro22/gym.git
cd gym
npm install
npm run dev     # http://localhost:5173
npm test        # pruebas
npm run build   # revisa tipos y compila
```

No hace falta ninguna clave. Para trabajar sin cuenta, crear un archivo `.env.local` con `VITE_SIN_NUBE=1`: la app no pide usuario y guarda todo en el navegador.

Para proponer cambios: crear una rama y abrir un pull request. **Cada cambio que llega a `main` se publica solo** en Vercel, si pasan las pruebas (`vercel.json`), y también en GitHub Pages (`.github/workflows/deploy.yml`). Vercel arma además una vista previa de cada rama.

## Qué leer

- [IDEA.md](IDEA.md): objetivo, decisiones tomadas y lo que falta decidir.
- [CLAUDE.md](CLAUDE.md): cómo está hecha la app y las reglas de los datos.
- [supabase/CONFIGURAR.md](supabase/CONFIGURAR.md): cómo se configura la nube.

## Cuidado con los datos

La app publicada ya tiene datos reales guardados en un celular. No cambiar la dirección publicada, el nombre de la base (`gym-tracker`) ni su esquema sin una migración de Dexie con su prueba (`src/data/migration.test.ts`).

## La nube

Todo se guarda primero en el celular y se sincroniza con Supabase. En desarrollo la app apunta al mismo proyecto que la publicada: lo que se carga con una cuenta es real. Para probar, usar `VITE_SIN_NUBE=1`.
