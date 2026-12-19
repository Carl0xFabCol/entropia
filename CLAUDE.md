# Entropía: notas para trabajar en el repo

ERP personal por módulos, asistido por IA, en español. El usuario escribe en español: textos de la app, commits y PR en español.

## Qué hay

- La app (`app/`, Vite + TypeScript + Preact) se publica en la raíz de GitHub Pages. La versión anterior (sin compilación) se retiró el 19 dic 2026: en `/antigua/` solo queda `app/public/antigua/` (redirige a la raíz y da de baja su service worker).
- `js/`: reglas compartidas sin interfaz, en JS con datos de forma v1 (tareas, copia, dinero, IA, GitHub, cuenta, servidor, puente MCP, panel, Markdown). Las usan la app (sobre `toV1(estado)`), `mcp/server.js`, `server/` y `tests/`. No hay interfaz ahí.
- `server/` (Cloudflare Worker + D1, `.github/workflows/servidor.yml`) y `mcp/server.js` (MCP por stdio con la carpeta del vault).

## Arquitectura de la app

- `app/src/core`: `types.ts` (contrato `ModuleDef`), `registry.ts`, `state.ts` (datos v2, `fromV1`/`toV1`, `normalize`), `store.ts` (`loadOrMigrate`, `Store` con deshacer, `v2Saver`), `map.ts` (`dayCell` suma las capas de los módulos activos), `dates.ts`, `legacy.ts` (`viaV1(store, fn)`: aplica una regla de `js/store.js` sobre `toV1` y vuelve a v2, con Deshacer).
- Datos en `localStorage` `entropia:v2` = `{ version: 2, core: { enabled, settings, goals, log: { wins, activity } }, modules: { rutina, proyectos, finanzas, notas, panel } }`. Se migra una vez desde `entropia:v1` (que queda intacta, con copia en `entropia:v1-antes-de-v2`). Un módulo nuevo con `defaultOn` se enciende una vez aunque haya lista guardada (`settings.modulosConocidos`).
- `app/src/modules/<id>`: `index.ts` (definición, con `today` y `tap` para lo que se toca en Inicio), `logic.ts`, `Widget.tsx`, `Screen.tsx` (recibe `ScreenProps`: ctx, today, store, onDone). Hojas con `ui/Sheet.tsx` (`<dialog>`). Registrar en `modules/index.ts`. Cada herramienta de IA tiene un dueño: un módulo o `CORE_TOOLS`.
- `app/src/ai/bridge.ts`: la IA reutiliza `js/ai-*.js` sobre `toV1(state)`; `applyTool`/`undoTool` pasan por el `Store`. Datos de la IA en `entropia:ia`.
- `app/src/sync/connections.ts`: cuenta y servidor, GitHub y carpeta MCP (sobre `js/remote.js`, `account.js`, `github.js`, `bridge.js`, `vault.js`). Lo que llega de fuera se aplica con `applying = true` (no marca `entropia:cambio` ni vuelve a subir). Cada cambio local marca `entropia:cambio` y se sube a los 2,5 s. Atiende las vueltas `?acceso=` y `?github=`. UI en `ui/Cuenta.tsx` y `ui/Conexiones.tsx`, dentro de Ajustes.
- `app/src/ui`: Inicio, `#/ia`, `#/modulos`, `#/m/<id>`, `#/mapa`, `#/ajustes`; barra inferior Inicio | IA | Módulos. Avisos de fuera por el evento `entropia:aviso`.
- `app/public/sw.js`: sin conexión (páginas primero red, `assets/` primero caché). Solo se registra en producción.
- Las reglas del mapa deben dar lo mismo que `js/logic.js` (`dayStats`): prueba de paridad en `app/src/core/core.test.ts`.

## Comandos

- `npm test` (reglas con `node --test` + app con vitest; usar `TZ=Europe/Madrid`), `npm run typecheck`, `npm run build`, `npm run dev`.
- Publicación: `.github/workflows/pages.yml` en cada push a `main` (pruebas, tipos; `ENTROPIA_SERVER_URL` se escribe en `js/config.js` antes de compilar; `dist/` a Pages). Si `deploy-pages` falla por la API de artefactos, relanzar con `workflow_dispatch`.

## Forma de trabajar

- Ramas `claude/...` y PR; el usuario aprueba antes de fusionar.
- Preguntar antes de añadir funcionalidades nuevas. Maqueta antes de programar pantallas nuevas.

## Hoja de ruta

- Fase 1 y fase 2 hechas (19 dic 2026): núcleo y módulos, todas las pantallas, IA, cuenta y conexiones, guardado en `entropia:v2` y versión anterior retirada.
- Fase 3: sincronización por módulo con el servidor (hoy se sincroniza la foto completa en formato v1). Fase 4: módulos nuevos (Salud, Contactos, Documentos, Compras…), preguntando antes. Pendiente menor: vista de detalle de un repositorio (la anterior tenía `#repo/…`).
