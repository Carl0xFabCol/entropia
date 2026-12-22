# Entropía

Aprende resolviendo y enciende una casilla cada día. Cursos interactivos, minijuegos y un tutor con IA, sobre la app de hábitos, proyectos y finanzas de siempre (pestaña **Mi día**).

> El tiempo siempre avanza. Tú decides de qué color.

## Aprender

- **Cursos** (22, con 99 conceptos): matemáticas, lógica, programación, datos, ciencia, IA y vida diaria, con seis rutas. Cada curso es un tablero de casillas por niveles; cada concepto son 4 a 6 pantallas donde primero se intenta y luego se explica.
- **Problemas** de 19 tipos, además de explicaciones y simuladores: balanzas, deslizadores con gráfica viva, circuitos, grafos, un robot programable, veraces y mentirosos… Dos fallos y se puede ver la solución.
- **Práctica** por concepto (sin pistas, con problemas generados), **prueba de nivel** (80 % para saltárselo) y **repaso espaciado** de lo fallado (1, 2, 5, 12, 30 y 90 días).
- **Juegos**: 15 minijuegos por niveles y un **puzle del día** que sube de dificultad de lunes a domingo.
- **Racha**: la mantiene un concepto o 3 problemas. Las **cargas** (una de inicio y otra cada 5 días, máximo 2) cubren solas un día perdido; las vacaciones no gastan.
- **Ligas** semanales de 10 niveles, de Nebulosa (10 K) a Sirio (9940 K). Se compite contra las propias semanas anteriores.
- **Kelvin**, el tutor: el chat de IA de siempre, que además ve el problema en pantalla y pregunta en vez de dar la respuesta. Sin clave de IA ofrece pistas escritas. Con clave también crea **lecciones a medida** de cualquier tema.
- El hábito «Aprender algo» se marca solo, y lo aprendido aparece en el Mapa (Actividad).

Para añadir contenido, escribe en `js/learn/courses/` con los atajos de `js/learn/dsl.js` (en las opciones, la primera es la correcta). `npm test` comprueba que cada problema tiene solución, que las figuras se dibujan y que los juegos se pueden ganar.

## Mi día

- **Hoy**: marca hábitos y eventos del día (o corrige ayer). Las tareas de cantidad tienen un botón **+**; mantén pulsada la tarea para escribir el número.
- **Mapa**: el año entero en casillas, con filtro por objetivo (cada objetivo tiene su color), días al 100 %, media del año y mejor mes. Toca una casilla para ver el detalle.
- **Proyectos** (antes Objetivos): objetivo > proyecto > hitos. Cada proyecto tiene enlaces (repositorio, Obsidian, Claude), hitos con fecha que se cierran con un toque, sus tareas y su actividad («Parado 19 días» a partir de 14 días sin moverse). Pausar un hábito lo saca del cálculo sin borrar su historial; se puede poner fecha de vuelta y vuelve solo.
- **Logros**: lo que se consigue fuera de lo programado (un commit, una llamada, una versión). Se apuntan en Hoy, en un proyecto o con el agente. No cambian el color del día: el mapa los marca con un punto en el centro de la casilla. Un ingreso enlazado a un proyecto cuenta como logro suyo.
- **Hoy** separa las tareas en Vida y Proyectos cuando hay de los dos, y muestra «Registrado hoy». El **Mapa** se filtra por Vida, Proyectos u objetivo.
- **Semana**: qué se movió (logros e hitos por proyecto), qué se paró, y la nota de la semana y del día en Markdown para Obsidian (descarga, o guardado directo en la carpeta del vault en Chrome y Edge de escritorio: `Entropía/Semanas/AAAA-Wnn.md` y `Entropía/Días/AAAA-MM-DD.md`).
- **Finanzas**: ingresos, gastos y patrimonio (activos y deudas) por mes, año o total. Panel central con dos círculos por categoría, uno de flujo (ingresos fuera, gastos dentro) y otro de patrimonio, cada uno de tamaño según su valor neto. Categorías personalizables (nombre y color). Se apuntan a mano o diciéndoselo al agente («me he gastado 2,40 en un café y he cobrado 600 por la web»).
- **Panel**: tarjetas de resumen que se abren en su dashboard. **GitHub**: tus repos con actividad reciente ordenados por commits de la semana, con el mapa de 12 semanas (sin token, los públicos de tu usuario; con token, también los privados). **Agentes**: sesiones de Claude Code y Codex que llegan al servidor de Entropía (proyecto o sesión libre, tokens, duración y la que está en curso). **Conexiones**: estado y configuración del servidor, GitHub, la carpeta del vault, la IA, las noticias y los avisos. **Noticias**: titulares de Hacker News y DEV sobre los temas que elijas. **Finanzas** se abre desde su tarjeta. Las tarjetas se ordenan y se ocultan.
- **Bienvenida**: un problema de prueba, tus intereses, tu nivel y tu ritmo. Los hábitos se añaden después en Hoy, con plantillas.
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
js/vault.js             guardar notas en una carpeta (vault de Obsidian) y carpeta puente
js/bridge.js            puente con agentes externos: herramientas MCP, bandeja y foto de datos
js/github.js            conector con GitHub: commits y PR fusionados como logros
js/panel.js             panel: repos recientes, resumen de sesiones, noticias y configuración
mcp/server.js           servidor MCP por stdio (Node, sin dependencias)
js/remote.js            cliente del servidor remoto: sincronizar, sesiones y mensajes
server/                 servidor remoto (Cloudflare Worker + D1) y hook para Claude Code y Codex
js/learn/engine.js      XP, racha, cargas, ligas y repaso (lógica pura)
js/learn/catalog.js     áreas, rutas y cómo se monta cada sesión
js/learn/courses/       el contenido de los cursos
js/learn/checks.js      cómo se corrige cada tipo de problema
js/learn/figures.js     figuras SVG
js/learn/widgets.js     piezas interactivas; sims.js simuladores; games.js minijuegos; gens.js generadores
js/learn/player.js      reproductor de lecciones
js/learn/tutor.js       Kelvin: tutor y lecciones a medida
js/learn/ui.js          pantallas (inicio, cursos, liga, perfil, bienvenida)
css/learn.css           estilos de todo lo anterior
js/dates.js             fechas locales 'YYYY-MM-DD', semana de lunes a domingo
js/reminders.js         avisos del navegador
tests/                  pruebas con node:test
```

## Datos

Todo vive en el dispositivo (`localStorage`, clave `entropia:v1`). No hay cuenta ni servidor. Para no perder nada, o para pasar a otro dispositivo, usa **Ajustes → Guardar copia de seguridad**: crea un archivo `entropia-copia-AAAA-MM-DD.json` (en el móvil se abre el menú de compartir para mandarlo a Drive, iCloud, correo…). En el dispositivo nuevo, toca **Ya uso Entropía: restaurar una copia** en la bienvenida, o **Ajustes → Restaurar una copia**. Restaurar sustituye todos los datos (objetivos, hábitos, días marcados y ajustes) tras mostrar un resumen, y se puede deshacer.

Formato del archivo: `{ "app": "entropia", "format": 1, "exportedAt": "…", "data": { …estado… } }`. También se aceptan las copias de la versión 0.1 (el estado sin cabecera). La lógica está en `js/backup.js`.

Los avisos llegan mientras el navegador mantiene viva la app. Los avisos con la app cerrada del todo necesitan notificaciones push con servidor, previstas para cuando haya cuenta y sincronización.

## Agentes externos (MCP)

Entropía no tiene servidor: los datos viven en el navegador. Para que Claude Code, Claude Desktop, Codex, Cursor u otro cliente MCP lean tus proyectos y apunten logros, la app comparte una carpeta (la del vault, en Chrome o Edge de escritorio):

- `Entropía/estado.json`: foto de tus datos que escribe la app (mismo formato que la copia de seguridad). Se actualiza sola unos segundos después de cada cambio.
- `Entropía/bandeja.json`: cambios que piden los agentes. La app los aplica al abrirse, al volver a ella o con **Sincronizar ahora**, y vacía la bandeja.

Actívalo en **Ajustes → Agentes externos (MCP)** y elige la carpeta. Después añade el servidor a tu agente (necesita Node y una copia de este repositorio):

```bash
claude mcp add entropia -- node /ruta/a/entropia/mcp/server.js --dir "/ruta/a/tu/vault"
```

En clientes con archivo de configuración (Claude Desktop, Cursor…):

```json
{ "mcpServers": { "entropia": { "command": "node", "args": ["/ruta/a/entropia/mcp/server.js", "--dir", "/ruta/a/tu/vault"] } } }
```

| Herramienta | Qué hace |
| --- | --- |
| `resumen` | Objetivos, tareas, proyectos con hitos abiertos, hoy y ayer |
| `listar_proyectos` | Proyectos con enlaces, hitos y logros de los últimos 14 días |
| `leer_progreso` | Cumplimiento de un tramo (semana, mes, año o fechas) |
| `registrar_logro` | Apunta un logro (hasta 30 días atrás) con fuente, enlace y `ref` para no duplicar |
| `crear_hito` | Crea un hito en un proyecto y devuelve su id |
| `actualizar_hito` | Cambia nombre o fecha, o lo marca conseguido o abierto |
| `pendientes` | Lo que está en la bandeja esperando a la app |

Los agentes ven la foto con los cambios pendientes ya aplicados. Nada se borra desde fuera.

### Servidor remoto

Para no depender del portátil ni de la carpeta, `server/` trae un servidor propio en Cloudflare (gratis a esta escala). Ofrece MCP por HTTP para Claude Code, Codex, claude.ai o ChatGPT, sincroniza la app y recibe los avisos de las sesiones de Claude Code y Codex mediante un hook. Desde la app puedes dejarle a Claude un mensaje para la próxima sesión de un proyecto. Pasos y API en [server/README.md](server/README.md).

## GitHub

En **Ajustes → GitHub** (o con **Traer de GitHub** en un proyecto), Entropía mira los repositorios de GitHub enlazados a tus proyectos y apunta como logros los PR fusionados (uno por PR) y los commits (uno por día, que se reescribe si hay más). La primera vez mira 7 días; después, desde la última vez. Se repite sola al abrir la app si han pasado más de 3 horas. Sin token solo ve repositorios públicos; con un token *fine-grained* de solo lectura (Contents y Pull requests) también los privados, y cuenta solo tus commits. El token se guarda en el dispositivo (`entropia:github`) y no va en la copia.

## Licencias

Fuentes Inter y Space Grotesk bajo SIL Open Font License 1.1.
