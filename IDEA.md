# App de seguimiento del gimnasio

Estado: primera versión publicada (17/12/2026). Dirección principal: https://gymrats-app.vercel.app/ (desde el 30/12/2026).

## Objetivo

Registrar en cada entrenamiento el peso y las repeticiones de cada ejercicio, para después poder ver el avance.

## Lo que ya sabemos

- Se entrena 3 o 4 veces por semana.
- Los días suelen ser pecho y tríceps, espalda y bíceps, o hombros y piernas, pero pueden combinarse otros músculos.
- Qué se entrena cada día (decidido el 17/12/2026):
  - Al empezar se eligen uno o varios músculos: pecho, espalda, hombros, bíceps, tríceps, piernas y abdominales.
  - Las combinaciones se pueden guardar para elegirlas con un toque. Vienen cargadas las tres de siempre, y se pueden borrar y agregar otras.
  - Los músculos del día se pueden cambiar durante el entrenamiento.
  - Al agregar un ejercicio se muestran los de los músculos del día. Los de otros músculos aparecen al buscarlos.
- Rutinas (decidido el 18/12/2026):
  - Una rutina es el conjunto de sus días (decidido el 30/12/2026). Los que se cargan juntos quedan juntos, y después se le pueden agregar o sacar días. Al empezar un entrenamiento se elige el día.
  - Cada día guarda ejercicios en orden, cada uno con series × repeticiones objetivo (por ejemplo 4 × 10 o 4 × 12-10-8-6).
  - Se puede armar a mano, pegar el texto (por ejemplo de WhatsApp) o cargar desde una foto, impresa o escrita a mano.
  - La foto se lee en el celular (sin IA ni cuenta, gratis). La primera vez necesita internet para descargar el lector. Con letra a mano puede leer mal: siempre hay una pantalla para revisar y corregir antes de guardar, y los renglones no reconocidos se eligen o se crean a mano.
  - Se pueden elegir varias fotos a la vez, y sumar más días antes de guardar (30/12/2026). Si las fotos no traen el título del día se juntan en uno, sin repetir lo que se superpone, porque suelen ser capturas de una pantalla larga. Con un toque se separan, una por día.
  - También se leen capturas de otras apps que muestran cada ejercicio en una tarjeta, y documentos de Word (30/12/2026). Los PDF todavía no: hay que sacarles una captura.
  - También se leen las rutinas en tabla (ejercicio, series, repeticiones y descanso), en foto o pegadas (30/12/2026). Si dos ejercicios comparten la celda de series, valen para los dos. El descanso de cada ejercicio todavía no se guarda.
  - Al empezar el entrenamiento con una rutina, sus ejercicios aparecen cargados con el objetivo. Si la rutina da repeticiones por serie (12-10-8-6), cada serie sugiere la suya. Al completar las series de un ejercicio se abre el siguiente.
- Compartir una rutina (decidido el 30/12/2026):
  - Se comparte la rutina entera, con todos sus días, en un solo enlace. Antes de mandarla se puede destildar algún día o sumar otros.
  - Quien ya tenía algunos de los días guarda solo los que le faltan, en la misma rutina.
  - Cada rutina tiene un botón para mandarla por un enlace (WhatsApp o lo que haya en el celular), también al terminar de crearla.
  - Se manda con un mensaje que dice qué días trae y cuántos ejercicios tiene cada uno, y el enlace al final. También se puede copiar todo junto para pegarlo donde se quiera (30/12/2026).
  - El enlace es corto: lleva un código de 10 letras y la rutina se guarda en la nube (30/12/2026; antes viajaba entera adentro y quedaba larguísimo). La copia no lleva nombre ni email, y la ve quien tenga el enlace y entre a la app.
  - Si no se puede subir (sin internet, por ejemplo), sale el enlace largo con la rutina adentro. Los largos que ya se mandaron siguen andando.
  - El que lo abre recibe una copia propia: la revisa y se guarda solo si toca el botón. Si después uno de los dos la cambia, la del otro no cambia.
  - Los ejercicios creados a mano viajan con nombre, músculo y equipo. Si el otro ya tiene uno con el mismo nombre, se usa el suyo.
  - Si ya la tenía guardada, avisa en vez de duplicarla. Si la suya cambió, puede guardar también la del enlace.
  - Si no tiene la cuenta abierta, primero entra y después ve la rutina (se la espera hasta un día).
  - En iPhone el enlace abre el navegador y no la app de la pantalla de inicio. Hay que entrar ahí con el mismo usuario y guardarla: llega sola a la app por la nube.
- Pantalla de entrenamiento (decidido el 30/12/2026), la misma con rutina o sin ella:
  - Cada ejercicio es una tabla sin recuadros: serie, lo de la última vez, peso, repeticiones y un tilde. Al tildar se guarda la serie y el renglón queda verde; al destildar se borra.
  - Los números ya vienen puestos. Al tocar uno se abre un teclado propio para escribir el valor exacto, sumar o restar, y pasar de kg a lb.
  - Cada serie es independiente (decidido el 30/12/2026; antes el peso nuevo pasaba a todas las que faltaban, y molestaba). Lo que se escribe o se tilda en un renglón queda en ese renglón, aunque se carguen varias a la vez o se tilden salteadas.
  - Cada una sugiere lo de esa misma serie la última vez. En un ejercicio nuevo, solo la serie que sigue toma los números de la anterior ya hecha.
  - Lo escrito sin tildar se ve en blanco (lo sugerido, en gris) y no se pierde al cambiar de pantalla o cerrar la app. Igual no cuenta hasta que se tilda.
  - Un casillero que se borra y queda vacío pide un número y no salta a otro. Si se cierra vacío, vuelve a lo sugerido (30/12/2026).
  - La serie que toca tiene debajo un − y un + para el peso y otro para las repeticiones (30/12/2026). Pasan solos a la siguiente al tildar, y se esconden mientras está abierto el teclado.
  - Se pueden hacer menos series que las previstas: solo cuentan las tildadas. Las que no se van a hacer se sacan con una cruz, y también se descuentan del total (30/12/2026). Con "+ Serie" vuelve la última que se sacó. Al sacarlas todas se quita el ejercicio, solo ese día. Una serie ya hecha primero se destilda.
  - Al tocar "Terminar" con series sin tildar, la app dice cuáles no se van a guardar (30/12/2026).
  - Un ejercicio que se dejó con menos series no se vuelve a marcar como el que toca; uno salteado entero, sí.
  - Están todos los ejercicios a la vista: se puede tildar en cualquiera. Lo naranja marca la serie que toca.
  - Dos o más ejercicios se pueden intercalar desde los tres puntos: la app lleva de uno al otro y el descanso arranca al completar la vuelta.
  - Al lado del nombre va el dibujo quieto del ejercicio (o la foto propia); al tocarlo se abre en grande.
- Cambiar o quitar un ejercicio en el medio del entrenamiento (decidido el 30/12/2026), por ejemplo si la máquina está ocupada:
  - Está en los tres puntos del ejercicio. Vale solo para ese día: la rutina queda igual.
  - Al cambiarlo se ofrecen primero los parecidos (mismo músculo y mismo movimiento), después los otros del músculo, y buscando, cualquiera.
  - El nuevo queda en el mismo lugar, con las series y repeticiones de la rutina, y dice "En lugar de…". El peso que sugiere es el suyo, el de la última vez que se hizo.
  - Si ya había series hechas del primero, no se pierden: quedan los dos, y el nuevo arranca con todas las series de la rutina. El que quiere hacer menos deja las otras sin tildar. Se puede volver al que estaba.
  - Al quitar uno con series cargadas, avisa que se borran. Uno quitado se puede volver a poner.
- Cambiar la rutina de un entrenamiento ya empezado (decidido el 30/12/2026), por si se eligió mal:
  - Está abajo, en "Rutina", junto a Descanso y Músculos. También se puede seguir sin rutina, o elegir una si se empezó sin ella.
  - Se puede siempre, aunque haya series tildadas: no se borran. Las de ejercicios que no están en la otra rutina quedan abajo.
  - Los ejercicios cambiados, quitados o intercalados eran de la rutina anterior, así que se olvidan.
- Temporizador de descanso (decidido el 18/12/2026): arranca al guardar una serie y avisa con vibración y sonido. Mientras se entrena, la pantalla queda prendida. Solo avisa con la app abierta: sin servidor no puede mandar notificaciones.
  - Cuánto se descansa se elige al empezar el entrenamiento, o "Sin descanso" (decidido el 30/12/2026). Queda guardado para la próxima vez y se puede cambiar durante el entrenamiento. Al contador se le siguen sumando o restando 15 segundos.
- Se puede cargar un entrenamiento de un día que ya pasó, desde el inicio (decidido el 30/12/2026). Cuenta en su fecha para la meta semanal y el avance, y no usa el descanso.
- La app trae cargados unos 100 ejercicios con los nombres que se usan en el gimnasio (eran 55 el 17/12/2026; el 30/12/2026 se sumaron los que faltaban de dos rutinas reales). En Avance aparecen solo los que ya se hicieron.
  - Entraron también los de abdominales y espinales que se hacen sin peso, porque están en las rutinas: vienen como de discos y se pueden pasar a "Sin peso". Los de movilidad no vienen cargados: se crean.
- Un ejercicio puede llamarse de varias maneras (decidido el 30/12/2026):
  - Cada uno tiene un nombre principal y otros nombres. Con cualquiera se encuentra al buscarlo y al cargar una rutina. Por ejemplo, "Depresiones" es "Pullover en polea" y "Dorsalera" es "Jalón al pecho".
  - Al crear uno que ya existe con otro nombre, la app pregunta si es ese.
  - Si al revisar una rutina se elige a mano a qué ejercicio corresponde un renglón, la próxima vez se reconoce solo.
  - Si alguien creó uno que la app ya tiene, en Avance se le ofrece cambiarle el nombre o unirlos. Nunca se hace solo. Al unir, las series y las rutinas pasan al que queda.
  - Los que se hacen con otra carga (press banca con barra o con mancuernas) son ejercicios distintos.
- Imagen de cada ejercicio (decidido el 30/12/2026):
  - Los que trae la app tienen un dibujo que muestra el movimiento, salvo unos 10. Se abre con un toque desde el ejercicio, al buscarlo y en el entrenamiento.
  - Son de Workout Guide y Everkinetic, con licencia CC BY-SA 4.0: se pueden usar nombrando a los autores, y por eso figuran debajo del dibujo.
  - No se bajan al instalar la app. Cada uno queda guardado la primera vez que se mira.
  - A cualquier ejercicio se le puede agregar una foto propia, sacada en el momento o elegida, al crearlo o después. Se achica en el celular, se guarda ahí y se sube a la nube en una carpeta privada. Una foto no viaja al compartir una rutina.
- No hay rutina fija: los ejercicios cambian de una vez a otra.
- Lo habitual son 4 series por ejercicio, pero a veces se hacen menos series o menos repeticiones.
- La app se usa solo en el celular (decidido el 17/12/2026). Tiene que poder usarse con una mano y cargar una serie en pocos toques.
- Los datos se guardan primero en el celular y se suben solos a la nube (decidido el 17/12/2026; en marcha desde el 30/12/2026).
- La app pide el usuario al abrirla, y cada persona tiene el suyo con sus datos (decidido el 30/12/2026). Con la cuenta ya abierta en el celular anda también sin internet. Si en el mismo celular entra otra persona, se borra de ahí lo de la anterior, que sigue en la nube.
- Se sacó la copia de seguridad en archivo: con la nube no hace falta (decidido el 30/12/2026).
- Es una app web que se agrega a la pantalla de inicio del celular, no una app nativa. Tiene que funcionar sin conexión una vez abierta (decidido el 17/12/2026).
- Se carga serie por serie durante el entrenamiento, en el descanso (decidido el 17/12/2026). Para eso:
  - Cada serie se guarda apenas se carga. Si se cierra la app a mitad del entrenamiento, no se pierde nada.
  - El peso y las repeticiones vienen completados con los de la misma serie de la última vez. Si no cambian, se guarda con un toque.
  - Al elegir un ejercicio, se ve lo que se hizo la última vez.
  - Botones grandes para sumar o restar peso y repeticiones, sin tener que escribir con el teclado.
- El avance se ve por ejercicio, en dos partes (decidido el 17/12/2026):
  - Historial con el detalle de cada día: fecha, peso y repeticiones de cada serie (por ejemplo, 40 kg × 10 / 10 / 8 / 6).
  - Gráfico del volumen de cada día (suma de peso × repeticiones de todas las series), para ver la tendencia.
- Un ejercicio puede ser "Sin peso" (decidido el 30/12/2026; hasta ahí todos llevaban peso): se anotan solo las repeticiones, y el historial dice "10 / 10". Es para movilidad y abdominales. Se elige en "¿Con qué se hace?", y la app lo propone sola si el nombre es de movilidad.
- Ejercicios por tiempo (decidido el 30/12/2026; hasta ahí los segundos se anotaban como repeticiones):
  - En vez de repeticiones dicen "Tiempo". Al tocar el tiempo de una serie arranca una cuenta regresiva a pantalla completa. Al llegar a cero suena, vibra y guarda la serie; si se corta antes, guarda lo que se hizo. Después arranca el descanso, como siempre.
  - El tiempo también se puede escribir a mano, o tildar la serie sin usar el temporizador. En un entrenamiento de otro día se escribe.
  - Cómo sabe la app cuáles son, en este orden: lo que eligió la persona, lo que dice la rutina ("3x30 seg"), cómo se hizo la última vez y el nombre (plancha, estiramiento, isométrico, bici…).
  - Si se equivoca, se cambia con un toque durante el entrenamiento: en los de abdominales, movilidad o sin peso, tocando "Reps" o "Tiempo" arriba de la columna; en los demás, desde los tres puntos. También en Avance o al crearlo.
  - Si la rutina pedía repeticiones ("3x10") y se pasa a tiempo, ese 10 no se toma como segundos: arranca en 30.
  - Los botones − y + van de a 15 segundos (de a un minuto desde los 5 minutos). Otro número se escribe.
  - Pueden llevar peso o no. El gráfico muestra la suma del tiempo de cada día.
  - Las series de antes quedan como repeticiones. En Avance se pregunta si esos números eran segundos, y se corrigen todas juntas.
- Movilidad es un grupo más, como los músculos, y se puede elegir para un día (decidido el 30/12/2026).
- En los ejercicios con mancuernas se anota el peso de una mancuerna, el que tiene escrito (decidido el 17/12/2026).
- Cada ejercicio es de mancuernas, barra, ladrillos o discos, con su dibujo al lado, y se cambia tocando el dibujo (decidido el 30/12/2026).
  - En los de ladrillos (máquinas y poleas, por ejemplo el peck deck) se anota la cantidad de ladrillos en vez de los kg.
  - También se puede anotar el peso que marca la máquina en vez de la cantidad (decidido el 30/12/2026), porque en algunas, como la camilla de isquios, los ladrillos no pesan todos lo mismo. Se elige en cada ejercicio, tocando "Ladrillos" arriba de la columna. Viene en cantidad.
  - Kilos y ladrillos no se suman ni se comparan, salvo que se sepa cuánto pesa cada ladrillo. Lo cargado antes en kg queda igual hasta que se corrige desde la app.
  - Si se quiere, se puede poner cuánto pesa cada ladrillo en ese ejercicio (decidido el 30/12/2026). Cada serie recuerda el peso del ladrillo de ese día, porque cambia según la máquina y el gimnasio.
- Con barra se anota lo que se cargó de un solo lado (decidido el 30/12/2026; antes la app no aclaraba si era un lado o los dos):
  - La columna dice "kg por lado", y debajo de la serie que toca se ve el total: los dos lados más la barra.
  - Cuánto pesa la barra se pone una vez por ejercicio (20, 15 o 10 kg con un toque, u otro número). Cada serie recuerda la barra de ese día. Sin ese dato se cuentan solo los discos, y la app avisa que falta.
  - En cada ejercicio se puede pasar a "Total", para las barras fijas que ya traen el peso escrito. Se cambia tocando "kg por lado".
  - Las máquinas que se cargan de los dos lados (prensa, hack, Hammer) van igual, y el peso de la máquina vacía es opcional. Los demás ejercicios de discos se anotan en total.
  - Las series cargadas antes se toman como de un lado. Si en algún ejercicio eran el total, al pasarlo a "Total" la app ofrece corregirlas todas juntas.
- El peso se puede anotar en kg o en libras (decidido el 30/12/2026). Se guarda el número que dice la máquina y al lado se ve cuánto es en kg. La elección queda por ejercicio, y el gráfico de avance va siempre en kg.
- Meta semanal (decidido el 17/12/2026):
  - La semana va de lunes a domingo.
  - La primera vez que se abre la app en la semana, pregunta cuántos días se va a ir, de 1 a 6 (7 no es posible). La meta se puede cambiar durante la semana.
  - En el inicio se ve el avance de la semana, por ejemplo "2 de 4 días".
  - Cuenta como día de gimnasio cada fecha con al menos una serie cargada.
  - La app no puede avisar sola el lunes porque no tiene servidor. Si más adelante se suma la nube, se puede agregar un aviso.
- La app se publica en GitHub Pages, en https://augustocastro22.github.io/gym/, desde el repositorio público Augustocastro22/gym. Cada cambio que se sube a `main` se publica solo (decidido el 17/12/2026).
  - Los datos quedan guardados para esa dirección. Si algún día cambia, hay que entrar con la misma cuenta en la nueva.

- Nube (decidido el 18/12/2026):
  - Se usa Supabase, en un proyecto nuevo solo para esta app (plan gratis).
  - Se entra con email y contraseña, y también con Google (activado el 30/12/2026; puede entrar cualquiera que tenga una cuenta de Google). El código por email se descartó: el plan gratis no deja cambiar el mail, que solo trae un link. Se entra una vez por celular y la sesión queda abierta.
  - Proyecto "gym" en São Paulo, conectado a la app el 30/12/2026. Detalle en `supabase/CONFIGURAR.md`.
  - Los datos se siguen guardando primero en el celular: la app funciona igual sin conexión o sin entrar a la cuenta. La nube se sincroniza sola al abrir la app, al volver la conexión y después de cada cambio.
  - Si el mismo registro cambió en dos lados, queda el cambio más reciente.
  - Al entrar por primera vez se sube todo lo que ya está en el celular.
  - El plan gratis de Supabase pausa el proyecto después de una semana sin uso. Los datos no se pierden: se reactiva desde supabase.com y, mientras tanto, la app sigue andando en el celular.

- La dirección principal pasa a ser la de Vercel, https://gymrats-app.vercel.app (decidido el 30/12/2026). La de GitHub Pages sigue andando hasta que los datos del celular estén pasados: no pasan solos de una dirección a otra, hay que entrar con la misma cuenta en las dos.
- El repositorio se comparte con otra persona para que también trabaje en la app (decidido el 30/12/2026).

## Reglas para poder pasar a la nube sin rehacer todo

- Cada registro (ejercicio, entrenamiento, serie) tiene un identificador único generado en el celular, no un número correlativo. Así no choca con lo que haya en la nube.
- Cada registro guarda cuándo se creó y cuándo se modificó por última vez.
- Lo que se borra se marca como borrado en lugar de eliminarse, para que la nube se entere.
- La parte que lee y guarda los datos queda separada del resto de la app. Al pasar a la nube se cambia solo esa parte.

## Qué implica para la app

- Cada serie se guarda por separado, con su peso y sus repeticiones. Así entran sin problema 4x10, 3 series, o 10/10/8/6.
- Las tres variables que importan son peso, repeticiones y cantidad de series. La cantidad de series no se carga aparte: es cuántas series se registraron ese día.
- Cada serie puede tener distinto peso y distintas repeticiones.
- Los ejercicios se eligen o se agregan en el momento. La app no exige una rutina.
- Cada ejercicio se guarda una sola vez en una lista propia. Si el mismo figura con dos nombres, su historial queda partido.
- El avance se mira por ejercicio, porque no todos se repiten cada semana.

## Borrador de los datos

| Qué | Campos |
| --- | --- |
| Ejercicio | nombre, grupo muscular |
| Entrenamiento | fecha, tipo de día, nota opcional (por ejemplo, "cansado") |
| Serie | entrenamiento, ejercicio, orden, peso, repeticiones |

Ejemplo (inventado): press de banca, 40 kg x 10, 40 kg x 10, 40 kg x 8.

## Por decidir

1. **Gráfico de los ejercicios sin peso:** hoy suma kilos × repeticiones, así que da siempre cero. Podría contar repeticiones.
2. **Apagar GitHub Pages:** cuando el celular ya use la dirección de Vercel y se confirme que los datos están ahí.
