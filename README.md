# Gym

App web para el celular para registrar entrenamientos: peso y repeticiones de cada serie, rutinas, meta de días por semana y avance por ejercicio.

App: https://augustocastro22.github.io/gym/

- Los datos se guardan en el celular (IndexedDB). Desde la pestaña "Datos" se guarda y se vuelve a cargar una copia de seguridad.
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

No hace falta ninguna clave: sin configurar la nube, la app funciona completa y guarda todo en el navegador.

Para proponer cambios: crear una rama y abrir un pull request. **Cada cambio que llega a `main` se publica solo** (`.github/workflows/deploy.yml` corre las pruebas y publica en GitHub Pages).

## Qué leer

- [IDEA.md](IDEA.md): objetivo, decisiones tomadas y lo que falta decidir.
- [CLAUDE.md](CLAUDE.md): cómo está hecha la app y las reglas de los datos.
- [supabase/CONFIGURAR.md](supabase/CONFIGURAR.md): cómo se configura la nube.

## Cuidado con los datos

La app publicada ya tiene datos reales guardados en un celular. No cambiar la dirección publicada, el nombre de la base (`gym-tracker`) ni su esquema sin una migración de Dexie con su prueba (`src/data/migration.test.ts`).

## Estado de la nube

La sincronización con Supabase está programada y probada contra un servidor simulado, pero **no está conectada**: falta decidir cómo se entra a la cuenta (ver "Por decidir" en IDEA.md) y completar `src/data/cloudConfig.ts`. Mientras esté vacío, la app no muestra nada sobre la nube.
