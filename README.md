# Entropía

Tus días como casillas de color. Entropía muestra el progreso hacia tus objetivos como la suma de pequeños logros: cada día se pinta en ámbar según lo que cumpliste de lo programado, como un mapa de calor del año.

> El tiempo siempre avanza. Tú decides de qué color.

## Qué hace (MVP)

- **Hoy**: marca hábitos y eventos del día (o corrige ayer). Las tareas de cantidad tienen un botón **+**; mantén pulsada la tarea para escribir el número.
- **Mapa**: el año entero en casillas, con filtro por objetivo (cada objetivo tiene su color), días al 100 %, media del año y mejor mes. Toca una casilla para ver el detalle.
- **Proyectos** (antes Objetivos): objetivo > proyecto > hitos. Cada proyecto tiene enlaces (repositorio, Obsidian, Claude), hitos con fecha que se cierran con un toque, sus tareas y su actividad («Parado 19 días» a partir de 14 días sin moverse). Pausar un hábito lo saca del cálculo sin borrar su historial; se puede poner fecha de vuelta y vuelve solo.
- **Logros**: lo que se consigue fuera de lo programado (un commit, una llamada, una versión). Se apuntan en Hoy, en un proyecto o con el agente. No cambian el color del día: el mapa los marca con un punto en el centro de la casilla. Un ingreso enlazado a un proyecto cuenta como logro suyo.
- **Hoy** separa las tareas en Vida y Proyectos cuando hay de los dos, y muestra «Registrado hoy». El **Mapa** se filtra por Vida, Proyectos u objetivo.
- **Semana**: qué se movió (logros e hitos por proyecto), qué se paró, y la nota de la semana y del día en Markdown para Obsidian (descarga, o guardado directo en la carpeta del vault en Chrome y Edge de escritorio: `Entropía/Semanas/AAAA-Wnn.md` y `Entropía/Días/AAAA-MM-DD.md`).
- **Finanzas**: ingresos, gastos y patrimonio (activos y deudas) por mes, año o total. Panel central con dos círculos por categoría, uno de flujo (ingresos fuera, gastos dentro) y otro de patrimonio, cada uno de tamaño según su valor neto. Categorías personalizables (nombre y color). Se apuntan a mano o diciéndoselo al agente («me he gastado 2,40 en un café y he cobrado 600 por la web»).
- **Bienvenida** de menos de un minuto: objetivo, de 1 a 3 hábitos con plantillas y recordatorio.
- **Nota del día**: una línea opcional en Hoy (hoy y ayer) que se ve al tocar ese día en el mapa; los días con nota llevan un punto. Va en la copia y en el CSV.
- **Ajustes**: tema oscuro o claro, **vacaciones** (pausan todos los hábitos entre dos fechas, desde ayer como pronto; esos días se pintan rayados y no cuentan como fallo, los eventos sí cuentan), recordatorio diario, aviso de cierre del día, copia de seguridad (guardar y restaurar, también desde la bienvenida en un dispositivo nuevo, con opción de deshacer), exportar CSV, borrar datos.
- Funciona **sin conexión** y se **instala** como app (PWA).

### Reglas del color

`cumplimiento = suma del progreso de cada tarea / tareas programadas ese día`

| Estado | Cumplimiento | Casilla |
| --- | --- | --- |
| Día perfecto | 100 % | ámbar intenso con brillo |
| Alto / medio / bajo | 67–99 % / 34–66 % / 1–33 % | intensidades 3, 2 y 1 |
| Nada cumplido | 0 % con tareas | gris apagado |
| Descanso | nada programado | solo contorno |
| Por venir | futuro con tareas | contorno punteado |

Solo se puede marcar hoy y ayer. Cambiar los días de un hábito, pausarlo o eliminarlo no cambia el color de los días pasados.

## Probarla en tu ordenador

No necesita compilación. Con Node instalado:

```bash
npm start          # sirve la app en http://localhost:5173
npm test           # pruebas de las reglas de cálculo
```

El service worker solo funciona en `localhost` o con `https`.

## Instalarla en el móvil

La PWA necesita estar publicada en una URL `https`. Cualquier hosting estático sirve (GitHub Pages, Netlify, Cloudflare Pages): basta con publicar la carpeta tal cual. Después, en Android, Chrome ofrece «Instalar app»; en iPhone, Safari → Compartir → «Añadir a pantalla de inicio».

## Estructura

```
index.html              página única
manifest.webmanifest    datos de instalación
sw.js                   caché sin conexión (sube VERSION al cambiar archivos)
css/app.css             estilos y paleta
js/app.js               pantallas y acciones
js/logic.js             reglas: qué toca cada día, cumplimiento, niveles, resumen del año
js/store.js             datos en localStorage y cambios sobre ellos
js/backup.js            copia de seguridad: crear, leer y validar el archivo
js/money.js             finanzas: importes, categorías, resúmenes y patrimonio
js/export-md.js         notas del día y de la semana en Markdown
js/vault.js             guardar notas en una carpeta (vault de Obsidian)
js/dates.js             fechas locales 'YYYY-MM-DD', semana de lunes a domingo
js/reminders.js         avisos del navegador
tests/                  pruebas con node:test
```

## Datos

Todo vive en el dispositivo (`localStorage`, clave `entropia:v1`). No hay cuenta ni servidor. Para no perder nada, o para pasar a otro dispositivo, usa **Ajustes → Guardar copia de seguridad**: crea un archivo `entropia-copia-AAAA-MM-DD.json` (en el móvil se abre el menú de compartir para mandarlo a Drive, iCloud, correo…). En el dispositivo nuevo, toca **Ya uso Entropía: restaurar una copia** en la bienvenida, o **Ajustes → Restaurar una copia**. Restaurar sustituye todos los datos (objetivos, hábitos, días marcados y ajustes) tras mostrar un resumen, y se puede deshacer.

Formato del archivo: `{ "app": "entropia", "format": 1, "exportedAt": "…", "data": { …estado… } }`. También se aceptan las copias de la versión 0.1 (el estado sin cabecera). La lógica está en `js/backup.js`.

Los avisos llegan mientras el navegador mantiene viva la app. Los avisos con la app cerrada del todo necesitan notificaciones push con servidor, previstas para cuando haya cuenta y sincronización.

## Licencias

Fuentes Inter y Space Grotesk bajo SIL Open Font License 1.1.
