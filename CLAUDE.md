# Entropía: notas para trabajar en el repo

App para aprender resolviendo (estilo Brilliant) que también lleva hábitos, proyectos y finanzas. En español: textos de la app, commits y PR.

## Qué hay

- Sin compilación: `index.html`, `css/`, `js/` se publican tal cual en GitHub Pages en cada push a `main` (`.github/workflows/pages.yml`). La estructura está en el README.
- `js/learn/`: cursos, minijuegos, reproductor y tutor. `js/app.js`: el resto de pantallas. `server/` y `mcp/` usan reglas de `js/`.
- Datos en `localStorage`, clave `entropia:v1`. Lo aprendido va en `learn`.
- Del 19 al 22 dic 2026 hubo otra versión (Vite + TypeScript + Preact, PR #23 a #32), retirada por decisión del usuario. Sigue en el historial (`b59f0d5`). `js/desde-v2.js` recoge una vez los datos que guardó en `entropia:v2`.

## Comandos

- `npm test` (usar `TZ=Europe/Madrid`) y `npm start` (http://localhost:5173).
- Un archivo nuevo en `js/` o `css/` hay que añadirlo a `SHELL` en `sw.js`.

## Forma de trabajar

- Hacer `git fetch` antes de empezar: se trabaja también desde otros dispositivos.
- Ramas `claude/...` y PR; el usuario aprueba antes de fusionar.
- Preguntar antes de añadir funcionalidades nuevas. Maqueta antes de programar pantallas nuevas.
