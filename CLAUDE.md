# Entropía: notas para trabajar en el repo

App para aprender resolviendo (estilo Brilliant) con un tutor de IA, Kelvin. En español: textos de la app, commits y PR.

## Qué hay

- Sin compilación: `index.html`, `css/`, `js/` se publican tal cual en GitHub Pages en cada push a `main` (`.github/workflows/pages.yml`). La estructura está en el README.
- `js/learn/`: cursos, minijuegos, reproductor y tutor. `js/chat.js` y `js/ai-*.js`: chat y conexión con los proveedores de IA. `js/app.js`: armazón.
- Datos en `localStorage`: `entropia:aprender` (progreso y ajustes) y `entropia:ia` (claves y chat). Sin servidor ni cuentas.
- La app solo tiene cursos y chat por decisión del usuario (22 dic 2026). Hábitos, proyectos, finanzas, panel, cuentas, servidor y MCP se retiraron; siguen en el historial (`a63efd7`). La versión en Vite + Preact, en `b59f0d5`.

## Comandos

- `npm test` (usar `TZ=Europe/Madrid`) y `npm start` (http://localhost:5173).
- Un archivo nuevo en `js/` o `css/` hay que añadirlo a `SHELL` en `sw.js` y, si es de `js/`, a los `modulepreload` de `index.html` (hay pruebas que lo comprueban).
- Publicada, la app sale de la copia guardada: los cambios solo llegan porque el despliegue cambia `VERSION` en `sw.js`.
- Animaciones: solo `transform` y `opacity`, y las de entrada solo al cambiar de pantalla (`#app.enter`), no al repintar.

## Forma de trabajar

- Hacer `git fetch` antes de empezar: se trabaja también desde otros dispositivos.
- Ramas `claude/...` y PR; el usuario aprueba antes de fusionar.
- Preguntar antes de añadir funcionalidades nuevas. Maqueta antes de programar pantallas nuevas.
