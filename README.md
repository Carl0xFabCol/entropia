# Entropía

Tus días como casillas de color. Entropía muestra el progreso hacia tus objetivos como la suma de pequeños logros: cada día se pinta en ámbar según lo que cumpliste de lo programado, como un mapa de calor del año.

> El tiempo siempre avanza. Tú decides de qué color.

## Qué hace

Entropía es un ERP personal por módulos, asistido por IA. La barra de abajo tiene tres sitios: **Inicio**, la **IA** y **Módulos**.

- **Inicio**: el mapa de las últimas 18 semanas (tócalo para ver el año entero), lo que toca hoy o ayer de todos los módulos, la nota del día y un widget por módulo.
- **IA**: un chat que entiende «me he gastado 2,40 en un café y marca leer». Cada cambio sale como tarjeta del módulo al que pertenece, con Aplicar, Descartar y Deshacer. Claves de Google AI Studio, OpenRouter, OpenAI o Anthropic (se guardan solo en el dispositivo), modelos gratis, voz, historial y memoria.
- **Módulos** (se activan y apagan):
  - **Rutina**: tareas que se repiten o de una vez, sí/no o por cantidad, a mano o que se cumplen solas (GitHub, Claude Code, Codex), pausas y vacaciones.
  - **Proyectos**: proyectos con repos y enlaces, hitos, logros y objetivos.
  - **Finanzas**: ingresos y gastos por mes, patrimonio (activos y deudas) y categorías propias.
  - **Notas**: la nota de cada día, la semana (qué se movió y qué se paró) y la exportación a Obsidian.
  - **Panel**: tus repos de GitHub, las sesiones de Claude Code y Codex, noticias y el estado de las conexiones.
- **Mapa del año** (`#/mapa`): mes a mes, con la capa de cada módulo y el detalle de cada día.
- **Ajustes** (engranaje en Módulos): cuenta (correo con código, Google o GitHub) y sincronización, tema claro, avisos, GitHub, servidor de agentes, carpeta para agentes MCP, copia de seguridad, CSV y borrar datos.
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

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5174
npm test           # reglas (node:test) y app (vitest); usar TZ=Europe/Madrid
npm run typecheck
npm run build      # genera dist/, lo que se publica
```

Se publica en GitHub Pages (`https://carl0xfabcol.github.io/entropia/`) en cada push a `main`. El service worker solo funciona en `localhost` o con `https`.

## Estructura

```
app/src/core            núcleo: módulos, datos v2, migración, almacén con deshacer, mapa
app/src/modules/<id>    rutina, proyectos, finanzas, notas, panel (datos, reglas, widget, pantalla)
app/src/ai/bridge.ts    la IA sobre los datos
app/src/sync            cuenta, servidor, GitHub y carpeta MCP
app/src/ui              Inicio, IA, Módulos, Mapa, Ajustes, hojas
app/public              manifest, iconos y service worker
js/                     reglas compartidas sin interfaz (tareas, dinero, copia, IA, GitHub, cuenta,
                        servidor, puente MCP, panel, Markdown), que también usan mcp/ y las pruebas
mcp/server.js           servidor MCP por stdio (Node, sin dependencias)
server/                 servidor remoto (Cloudflare Worker + D1) y hook para Claude Code y Codex
tests/                  pruebas de las reglas con node:test
```

## Datos

Todo vive en el dispositivo (`localStorage`, clave `entropia:v2`: núcleo + una parte por módulo) y, si entras con tu cuenta, también en tu servidor. Al estrenar esta versión, los datos de la anterior (`entropia:v1`) se migran solos y se guarda una copia intacta (`entropia:v1-antes-de-v2`). Para pasar a otro dispositivo sin cuenta: **Ajustes → Guardar copia de seguridad** y, en el otro, **Restaurar una copia** (se puede deshacer).

Formato del archivo: `{ "app": "entropia", "format": 1, "exportedAt": "…", "data": { …estado… } }`. También se aceptan las copias de la versión 0.1. La lógica está en `js/backup.js`.

Los avisos llegan mientras el navegador mantiene viva la app.

## Agentes externos (MCP)

Sin servidor, para que Claude Code, Claude Desktop, Codex, Cursor u otro cliente MCP lean tus proyectos y apunten logros, la app comparte una carpeta (la del vault, en Chrome o Edge de escritorio):

- `Entropía/estado.json`: foto de tus datos que escribe la app (mismo formato que la copia de seguridad). Se actualiza sola unos segundos después de cada cambio.
- `Entropía/bandeja.json`: cambios que piden los agentes. La app los aplica al abrirse, al volver a ella o con **Sincronizar ahora**, y vacía la bandeja.

Actívalo en **Ajustes → Agentes por carpeta (MCP)** y elige la carpeta. Después añade el servidor a tu agente (necesita Node y una copia de este repositorio):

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

En **Ajustes → GitHub**, Entropía mira los repositorios de GitHub enlazados a tus proyectos: los commits van al registro de cada día y los PR fusionados, a logros. También puede traer el historial de commits de los años que elijas. La primera vez mira 7 días; después, desde la última vez. Se repite sola al abrir la app si han pasado más de 3 horas. Sin token solo ve repositorios públicos; con un token *fine-grained* de solo lectura (Contents y Pull requests) también los privados, y cuenta solo tus commits. El token se guarda en el dispositivo (`entropia:github`) y no va en la copia.

## Licencias

Fuentes Inter y Space Grotesk bajo SIL Open Font License 1.1.
