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
- **Panel**: tarjetas de resumen que se abren en su dashboard. **GitHub**: tus repos con actividad reciente ordenados por commits de la semana, con el mapa de 12 semanas (sin token, los públicos de tu usuario; con token, también los privados). **Agentes**: sesiones de Claude Code y Codex que llegan al servidor de Entropía (proyecto o sesión libre, tokens, duración y la que está en curso). **Conexiones**: estado y configuración del servidor, GitHub, la carpeta del vault, la IA, las noticias y los avisos. **Noticias**: titulares de Hacker News y DEV sobre los temas que elijas. **Finanzas** se abre desde su tarjeta. Las tarjetas se ordenan y se ocultan.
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

## Versión nueva: ERP personal por módulos (en construcción)

Entropía pasa a ser un ERP personal asistido por IA y dividido en módulos. La versión nueva vive en `app/` (Vite + TypeScript + Preact) y se publica en la raíz (`https://carl0xfabcol.github.io/entropia/`). La versión anterior (`index.html`, `js/`, `css/` en la raíz del repo) se publica tal cual en `/antigua/` y comparte los datos con la nueva, porque están en el mismo origen.

- **Núcleo** (`app/src/core`): registro de módulos, datos v2 (`entropia:v2`: núcleo + una parte por módulo), migración desde la v1 con copia intacta previa (`entropia:v1-antes-de-v2`), almacén con deshacer y el mapa como suma de capas.
- **Módulos** (`app/src/modules`): Rutina, Proyectos, Finanzas, Notas y Panel. Cada uno declara sus datos, cómo migran, su capa del mapa, lo que toca hoy, sus herramientas de IA y su widget. Añadir uno es registrarlo en `modules/index.ts`.
- **Estado**: la versión nueva ya marca tareas de hoy y ayer, cierra hitos, apunta gastos e ingresos (pantalla de Finanzas) guarda la nota del día y tiene la IA (botón central de la barra: chat con tarjetas por módulo, claves, modelos, voz, historial y memoria), con Deshacer. Guarda en `entropia:v1`, el formato de la anterior, así las dos ven siempre lo mismo. También crea y edita tareas (con pausas y vacaciones), proyectos, hitos, logros y objetivos, la semana en Notas con la exportación a Obsidian, y el mapa del año con el detalle de cada día. Ajustes (`#/ajustes`, con el engranaje de Módulos): tema claro, avisos, copia de seguridad y restaurar, CSV y borrar datos. En Finanzas, también el patrimonio y las categorías. En Ajustes también están la cuenta (entrar con correo, Google o GitHub y sincronizar), GitHub (actividad e historial), el servidor de agentes con sus sesiones y la carpeta para agentes MCP. El Panel es un módulo más: tus repos de GitHub, las sesiones de Claude Code y Codex, noticias y el estado de las conexiones. Las pruebas comparan el mapa de la v2 con el de la v1 día a día.
- En la raíz, `sw.js` es un service worker que se da de baja solo: limpia la caché de la versión anterior en quien la tuviera instalada. La versión nueva aún no funciona sin conexión.

```bash
npm install
npm run dev        # versión nueva en http://localhost:5174
npm start          # versión anterior en http://localhost:5173
npm test           # pruebas de la v1 y de la v2
npm run typecheck  # tipos de la v2
npm run build      # genera dist/ (lo que se publica en la raíz)
```

## Estructura de la versión anterior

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
