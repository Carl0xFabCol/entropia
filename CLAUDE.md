# Entropía: notas para trabajar en el repo

ERP personal por módulos, asistido por IA, en español. El usuario escribe en español: textos de la app, commits y PR en español.

## Dos versiones en el mismo repo

- **Nueva** (`app/`, Vite + TypeScript + Preact): se publica en la raíz de GitHub Pages. Aquí va el trabajo nuevo.
- **Anterior** (`index.html`, `js/`, `css/`, `sw.js` en la raíz del repo, sin compilación): se publica en `/antigua/`. La nueva ya hace todo lo de la anterior (salvo la vista de detalle de un repositorio); queda retirarla. Solo arreglos.
- Comparten origen y por tanto `localStorage`. Mientras convivan, la nueva lee y guarda en `entropia:v1` (con `toV1`, lo inverso de `fromV1`; los módulos activos van en `settings.modulos`) y recarga si la otra versión cambia los datos. Nada se guarda aún en `entropia:v2`.

## Arquitectura de la nueva

- `app/src/core`: `types.ts` (contrato `ModuleDef`), `registry.ts`, `state.ts` (datos v2, `fromV1`, `normalize`), `store.ts` (`loadOrMigrate`, `Store` con deshacer), `map.ts` (`dayCell` suma las capas de los módulos activos), `dates.ts` (fechas `YYYY-MM-DD` locales).
- `app/src/modules/<id>`: `index.ts` (definición, con `today` y `tap` para lo que se toca en Inicio), `logic.ts` (reglas puras), `Widget.tsx`, `Screen.tsx` (recibe `ScreenProps`: ctx, today, store, onDone). Hojas con `ui/Sheet.tsx` (`<dialog>`). Registrar en `modules/index.ts`. Cada herramienta de IA tiene un dueño: un módulo o `CORE_TOOLS`.
- Datos v2: `{ version: 2, core: { enabled, settings, goals, log: { wins, activity } }, modules: { rutina, proyectos, finanzas, notas, panel } }`. Un módulo nuevo con `defaultOn` se enciende una vez aunque haya lista guardada (`settings.modulosConocidos`).
- `app/src/core/legacy.ts`: `viaV1(store, fn)` aplica una regla de `js/store.js` (crear tareas, proyectos, hitos, logros, objetivos, pausas, vacaciones…) sobre `toV1(estado)` y vuelve a v2, con Deshacer. Así las dos versiones siguen exactamente las mismas reglas.
- `app/src/sync/connections.ts`: cuenta y servidor (`js/remote.js`, `account.js`), GitHub (`github.js`) y carpeta MCP (`bridge.js`, `vault.js`) sobre `toV1`; aplica lo que llega con `applying = true` (no marca `entropia:cambio` ni vuelve a sincronizar). Cada cambio local marca `entropia:cambio` y sube en 2,5 s. Atiende las vueltas `?acceso=` y `?github=`. UI en `ui/Cuenta.tsx` y `ui/Conexiones.tsx` (dentro de Ajustes).
- `app/src/ai/bridge.ts`: la IA de la nueva reutiliza `js/ai-*.js` (agente, proveedores, claves, sesiones, voz) sobre `toV1(state)`; `applyTool`/`undoTool` pasan por el `Store` y guardan el parche para deshacer. Datos de la IA en `entropia:ia`, compartidos con la anterior.
- `app/src/ui`: pantallas (Inicio, Módulos, pantalla de módulo, `#/mapa` con el año y el detalle del día), barra inferior Inicio | IA | Módulos.
- Las reglas del mapa deben dar lo mismo que `js/logic.js` (`dayStats`): hay una prueba de paridad en `app/src/core/core.test.ts`.

## Comandos

- `npm test` (v1 con `node --test` + v2 con vitest; usar `TZ=Europe/Madrid`), `npm run typecheck`, `npm run build`, `npm run dev`.
- Publicación: `.github/workflows/pages.yml` en cada push a `main` (pruebas, tipos, build; `dist/` a la raíz y la versión anterior a `/antigua/`).
- El servidor (Cloudflare Worker + D1) está en `server/` y se despliega con `.github/workflows/servidor.yml`.

## Forma de trabajar

- Ramas `claude/...` y PR; el usuario aprueba antes de fusionar.
- Preguntar antes de añadir funcionalidades nuevas. Maqueta antes de programar pantallas nuevas.

## Hoja de ruta

- Fase 1 (hecha): base nueva, núcleo, módulos, migración y vista de solo lectura.
- Fase 2 (en curso; hecho: marcar tareas de hoy y ayer, cerrar hitos, apuntar/editar/borrar movimientos en la pantalla de Finanzas y la nota del día, IA en `#/ia`, pantallas de Rutina (tareas, pausas, vacaciones), Proyectos (proyectos, hitos, logros, objetivos) y Notas (semana, Obsidian), el mapa del año, Ajustes en `#/ajustes` (tema, avisos, copia, CSV, borrar) patrimonio y categorías, cuenta, GitHub, servidor de agentes y puente MCP, y el módulo Panel (GitHub, agentes, noticias, conexiones), todo guardando en v1): paso definitivo a `entropia:v2` (con copia de la v1) y retirar `/antigua/`.
- Fase 3: sincronización por módulo con el servidor. Fase 4: módulos nuevos (Salud, Contactos, Documentos, Compras…), preguntando antes.
