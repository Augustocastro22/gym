# Gym

App web para el celular para registrar entrenamientos: peso y repeticiones de cada serie, meta de días por semana y avance por ejercicio.

App: https://augustocastro22.github.io/gym/

- Los datos se guardan solo en el celular (IndexedDB). Desde la pestaña "Copia" se guarda y se vuelve a cargar una copia de seguridad.
- Funciona sin conexión y se puede agregar a la pantalla de inicio.

## Desarrollo

```
npm install
npm run dev     # http://localhost:5173
npm test
npm run build
```

Cada cambio que se sube a `main` se publica solo en GitHub Pages (`.github/workflows/deploy.yml`).

La idea y las decisiones están en [IDEA.md](IDEA.md).
