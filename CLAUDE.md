# App de seguimiento del gimnasio

- Leer `IDEA.md` antes de proponer o construir algo: tiene el objetivo, lo ya definido y lo que falta decidir.
- Cuando se tome una decisión, anotarla en `IDEA.md` en "Lo que ya sabemos", con la fecha.
- Responder en español.

## Estado

Primera versión armada (17/12/2026): meta semanal, carga serie por serie y avance por ejercicio (historial y gráfico de volumen). Desde el 30/12/2026 pide usuario al abrir y no hay copia de seguridad en archivo.

Dirección principal: https://gymrats-app.vercel.app (Vercel, proyecto `gym`; `gym-zeta-jade.vercel.app` es la misma app). También en https://augustocastro22.github.io/gym/ (GitHub Pages, repositorio público `Augustocastro22/gym`), que fue la primera. Cada push a `main` corre las pruebas y publica en las dos (`vercel.json` y `.github/workflows/deploy.yml`). La app compila con base `/gym/`; en desarrollo y en Vercel (variable `VERCEL`) usa `/`.

El usuario guarda datos reales en su celular atados a la dirección (al 30/12/2026, en la de GitHub Pages, hasta que se pase a la de Vercel): no apagar ni cambiar ninguna de las dos sin que lo confirme, ni cambiar el nombre de la base (`gym-tracker`) ni su esquema sin una migración de Dexie (`this.version(2)...`).

## Cómo está hecha

- App web (PWA) con React, TypeScript y Vite. Funciona sin conexión gracias al service worker de `vite-plugin-pwa`.
- Datos en el celular con IndexedDB (Dexie). `src/data/db.ts` es la única parte que lee y guarda datos: para pasar a la nube se cambia ese archivo.
- Reglas de los datos (no romperlas, son para poder sumar la nube): id único generado en el celular (`src/lib/ids.ts`), `createdAt` y `updatedAt` en cada registro, y `deleted: 1` en vez de borrar.
- Los ejercicios y combinaciones iniciales están en `src/data/defaults.ts` (`CATALOG`: nombre, otros nombres y dibujo), con id fijo `seed-...`. El id sale del nombre: para cambiar un nombre ya publicado hay que conservar el id. `ensureDefaults()` los carga una vez (marca en `meta`); si se agregan más, subir `SEED_VERSION` en `db.ts`. No carga uno que la persona ya creó con otro nombre. Llevan una fecha fija vieja (`SEED_DATE`) para que un celular nuevo no pise en la nube lo que se cambió.
- Nombres repetidos (30/12/2026): `otherNames()` junta los del catálogo con `Exercise.aliases` (los que agregó o aprendió la persona). `betterName()` detecta uno creado a mano que la app ya conoce; `nameSuggestions()` lo ofrece en Avance y nunca se cambia solo. `mergeExercises()` pasa series y rutinas al que queda y deja `mergedInto` en el otro, y `tidyExercises()` lo repite con lo que llegue después de otro celular. Pruebas en `exercises.test.ts`.
- Imágenes (30/12/2026): `src/components/ExerciseImage.tsx` (botón y panel, se usan en cualquier pantalla).
  - Cada dibujo tiene su miniatura quieta (`<dibujo>.mini.svg`), que usa `ExerciseThumb` en el entrenamiento.
  - Dibujos en `public/ejercicios/`, hechos con `npm run dibujos -- <copia de workout-guide>`. Son CC BY-SA 4.0: no sacar el crédito del panel ni `LICENCIA.txt`. No van en la descarga inicial (`globIgnores`), se guardan al verlos (`runtimeCaching` en `vite.config.ts`).
  - Fotos propias: tabla `photos` de Dexie, que no está en `SYNCED_KINDS`; `Exercise.photoId` sí viaja. `src/lib/photo.ts` las achica y `src/data/photoSync.ts` las sube a Supabase Storage (`exercise-photos/<usuario>/<foto>.jpg`). Una foto no cambia nunca: cambiarla es otro id. Si falla, no frena la sincronización de lo demás.
  - El navegador integrado de Claude no admite service workers: para probar sin conexión hace falta Chrome.
- Esquema de la base: versión 4 (v2: los entrenamientos tienen `groups` en vez de `dayType`; v3: tabla `routines`; v4: tabla `photos`). Cualquier cambio de esquema va en una versión nueva de Dexie con su `upgrade` y una prueba (`src/data/migration.test.ts`, `migration4.test.ts`: un archivo por versión, porque cada uno abre la base una vez).
- Mancuernas, barra, ladrillos, discos y sin peso: `src/data/equipment.ts`. `Exercise.equipment` y `WorkoutSet.unit` pueden faltar (registros viejos): leerlos siempre con `equipmentOf()` y `unitOf()`. Que el equipo sea `ladrillos` no quiere decir que se cuenten: con `Exercise.stack: 'peso'` se anota en kg o lb, así que para eso mirar `unitFor()`. `weight` es kg, lb o cantidad de ladrillos según `unit`: para sumar o comparar series usar `kgOf()`, que da null si son ladrillos sin peso conocido (`plateWeight`, copiado del ejercicio a cada serie). El gráfico sale de `volumeByDay()`. Son campos opcionales sin índice, por eso no hizo falta otra versión de Dexie. Los de `sinpeso` (`isRepsOnly()`) guardan sus series con `weight` 0: no hay otra unidad.
- Un lado o el total (30/12/2026): solo con barra o discos (`choosesLoad()`). Lo del ejercicio sale de `loadFor()` y lo de una serie de `loadOf()`: las viejas no tienen `load` y valen lo que corresponde al ejercicio. Por eso, antes de sumar, comparar o mostrar series hay que pasarlas por `withLoads(sets, exercise)`: `kgOf()` no conoce el ejercicio. `barWeight` (barra o máquina vacía) se copia a cada serie, como `plateWeight`. Campos opcionales y sin índice; no viajan al compartir. Pruebas en `load.test.ts`.
- Ejercicios por tiempo (30/12/2026): `src/lib/duration.ts`. Si un ejercicio es por tiempo sale siempre de `isTimed()` (lo elegido en `Exercise.measure`, el objetivo de la rutina, la última vez, el nombre). En una serie con `timed: 1`, `reps` son segundos: mostrarla con `formatCount()` y no sumarla con las de repeticiones. Los dos campos son opcionales y sin índice. El objetivo de la rutina sigue siendo texto ("30 seg"): lo lee `targetSeconds()`, y al compartir viaja con la unidad (`timeGoal()`), así el enlace no cambió de formato. La cuenta regresiva es `src/components/SetTimer.tsx`.
- Pantalla de entrenamiento (30/12/2026): `src/screens/Workout.tsx` (orden, intercalados, descanso y qué ejercicio toca), `src/components/SetTable.tsx` (la tabla de un ejercicio) y `Keypad.tsx` (teclado propio, no el del celular). Las cuentas están en `src/lib/setRows.ts` con pruebas. `WorkoutSet.order` es el renglón de la serie, no el orden en que se cargó: puede haber huecos y `deleteSet()` no renumera; para ubicarlas, `placeSets()`. Un renglón nunca cambia a otro (`buildRows()`). Los que se sacan con la cruz van en `Workout.removedRows` y quedan como `removed`, sin correr a los demás; cuántas series se esperan sale de `plannedWithout()`. Lo escrito en una serie sin tildar no va a la base: queda en `localStorage` (`src/lib/drafts.ts`); al tildar se guarda con `addSet()` y su renglón. `Workout.supersets` (listas de ids de ejercicios intercalados) es opcional y sin índice. `nextExercise()` decide qué ejercicio toca: no vuelve a uno empezado que se dejó con menos series.
- Cambiar o quitar un ejercicio solo ese día (30/12/2026): `Workout.swaps` y `Workout.skipped`, opcionales y sin índice. Qué ejercicios se muestran, en qué orden y con qué objetivo sale siempre de `planToday()` (`src/lib/todayPlan.ts`, con pruebas), no de la rutina directamente. Los parecidos salen de `src/lib/similar.ts`, por el nombre: al sumar un ejercicio al catálogo, ver que `movementOf()` lo reconozca.
- Cambiar la rutina de un entrenamiento empezado (30/12/2026): `changeRoutine()` en `db.ts`. No toca las series y limpia `swaps`, `skipped`, `removedRows` y `supersets`: si se suma otro campo que dependa de la rutina, limpiarlo ahí.
- Entrenamientos de días pasados: se crean con la fecha elegida (`PastDaySheet`). `isLive()` en `src/lib/dates.ts` los distingue del que está en curso, que es el único con descanso y pantalla prendida.
- Rutina = conjunto de días (30/12/2026): cada registro de `routines` es un día y los de una misma rutina llevan el mismo `planId` (opcional, sin índice). Leerlos siempre con `groupPlans()` (`src/data/plans.ts`): los cargados antes no lo tienen y se juntan por haberse guardado seguidos. `createPlan()` guarda varios; `planIdOf()` da el de una rutina para sumarle un día.
- Rutinas desde texto: `src/lib/routineText.ts` (lee renglones como "Press banca 4x10" y títulos de día) y `src/lib/matchExercise.ts` (reconoce el ejercicio aunque esté abreviado o mal leído). Tienen muchas pruebas en `routineText.test.ts`: sumar un caso por cada renglón real que se lea mal.
- Compartir rutinas por enlace (30/12/2026): `#/compartida/n<código>`, con la rutina en la tabla `shared_links` de Supabase. Se entra solo por las funciones `share_link` y `open_link` (`uploadShare()` y `downloadShare()` en `cloud.ts`).
  - Si no se puede subir, `#/compartida/<datos>` con la rutina comprimida adentro. `openShared()` en `share.ts` abre los dos; en la nube se guarda ese mismo texto. Pruebas en `openShared.test.ts`.
  - Un enlace con un solo día sale como siempre (letra `c`), para que lo abran las versiones viejas; con varios lleva `d`. `saveSharedDays()` los guarda juntos.
  - `src/lib/shareLink.ts` arma y lee el enlace. Lo que llega es de afuera: todo se valida ahí. La primera letra es el formato y las letras de músculos y equipos son fijas: no cambiarlas, hay enlaces ya mandados. Un equipo nuevo en `equipment.ts` necesita su letra en `EQUIPMENT_CODE` (si falta, no compila).
  - En `db.ts`: `routineToShare()`, `previewShared()` (no guarda nada) y `saveShared()`. `Routine.sharedKey` es opcional y sin índice: la misma en todas las copias, para reconocerlas.
  - `src/lib/share.ts`: el mensaje y el enlace van juntos en `text`, sin `url` aparte, porque hay apps que en ese caso tiran el mensaje. Se arma antes de tocar el botón: el iPhone no deja abrir el menú ni copiar después de una espera.
  - `src/lib/pendingShare.ts`: la rutina que espera a que se entre a la cuenta va en `localStorage`, no en Dexie, porque la vuelta de Google pierde el hash y `claimPhone()` separa los datos por cuenta.
- Lectura de documentos: `src/lib/docx.ts` (Word y .txt, sin librerías).
- Capturas de otras apps con tarjetas: `src/lib/cardPhoto.ts` ubica los números y el nombre, y `ocr.ts` vuelve a leer solo el nombre. La prueba usa las palabras que devolvió el lector con capturas reales. Varias fotos se juntan con `joinPages()`.
- Lectura de fotos: `src/lib/ocr.ts` con Tesseract.js, cargado solo al usarlo. `src/lib/cleanImage.ts` prepara la imagen (fondo parejo, modo oscuro, sin las líneas de la tabla): sin eso una tabla se lee como basura. Las tablas se leen renglón por renglón (PSM 6) y las interpreta `routineText.ts`; la prueba con una foto real está en `routineTable.test.ts`. Al tocar algo de esto, probarlo con una foto de verdad en el navegador: las pruebas no corren el lector. El lector y el idioma español se descargan de jsDelivr la primera vez.
- Nube con Supabase (18/12/2026). La app sigue guardando primero en el celular; la nube se suma por encima:
  - `src/data/sync.ts`: sube lo cambiado y baja lo nuevo; gana el `updatedAt` más reciente. `claimPhone()` separa los datos si en el celular entra otra cuenta. Se prueba con una nube de mentira en `sync.test.ts`.
  - `src/data/cloud.ts`: cliente de Supabase, entrar con email y contraseña o Google (el botón aparece si está activado en Supabase), sincronización automática (al abrir, al volver la conexión y 3 s después de cada cambio, con hooks de Dexie). `App.tsx` muestra `Login` si no hay cuenta. Sin internet Supabase avisa "sin sesión" aunque la cuenta siga guardada: ahí no hay que mostrar `Login` (`storedUser()`), porque dejaría afuera a quien está en el gimnasio sin señal. `cloudFetch()` evita que Supabase borre la sesión por un error pasajero al renovarla (demasiados pedidos, proyecto pausado). Se entra una sola vez por celular: se prueba en `cloud.test.ts`.
  - `src/data/cloudConfig.ts`: dirección y clave pública del proyecto real. Vacías = solo celular. En desarrollo también apunta al proyecto real: no crear cuentas de prueba ahí; con `VITE_SIN_NUBE=1` en `.env.local` la app no pide usuario y no sube nada. Nunca la clave secreta.
  - `supabase/schema.sql`: tabla `records` (un registro del celular por fila, en `data`), permisos por usuario y la función `push_records`. Lo configurado en Supabase está en `supabase/CONFIGURAR.md`.
  - Una tabla nueva de Dexie que deba ir a la nube se suma a `SYNCED_KINDS` en `db.ts` y al `check` de `kind` en `schema.sql`.
- Pantallas en `src/screens/`, piezas reutilizables en `src/components/`, cálculos sin pantalla en `src/lib/`.
- Navegación por hash (`#/entreno/<id>`) en `src/router.ts`, para que funcione el botón "atrás" del celular.

## Comandos

- `npm run dev`: abre la app en http://localhost:5173 (también accesible desde el celular en la misma red Wi-Fi).
- `npm test`: pruebas de datos y cálculos.
- `npm run build`: revisa tipos y genera la versión para publicar en `dist/`.
- `npm run icons`: regenera los íconos de `public/`.

## Herramientas en la PC (16/12/2026)

Node 22, npm 11, Git 2.45, GitHub CLI. Python no está instalado.
