# Entropía

[English](README.md)

Aprende resolviendo y enciende una casilla cada día. Cursos interactivos, minijuegos y Kelvin, un tutor con IA que usa tu propia clave.

> El tiempo siempre avanza. Tú decides de qué color.

## Aprender

- **Cursos** (22, con 99 conceptos): matemáticas, lógica, programación, datos, ciencia, IA y vida diaria, con seis rutas. Cada curso es un tablero de casillas por niveles; cada concepto son 4 a 6 pantallas donde primero se intenta y luego se explica.
- **Problemas** de 19 tipos, además de explicaciones y simuladores: balanzas, deslizadores con gráfica viva, circuitos, grafos, un robot programable, veraces y mentirosos… Dos fallos y se puede ver la solución.
- **Práctica** por concepto (sin pistas, con problemas generados), **prueba de nivel** (80 % para saltárselo) y **repaso espaciado** de lo fallado (1, 2, 5, 12, 30 y 90 días).
- **Juegos**: 15 minijuegos por niveles y un **puzle del día** que sube de dificultad de lunes a domingo.
- **Racha**: la mantiene un concepto o 3 problemas. Las **cargas** (una de inicio y otra cada 5 días, máximo 2) cubren solas un día perdido.
- **Ligas** semanales de 10 niveles, de Nebulosa (10 K) a Sirio (9940 K). Se compite contra las propias semanas anteriores.

Para añadir contenido, escribe en `js/learn/courses/` con los atajos de `js/learn/dsl.js` (en las opciones, la primera es la correcta). `npm test` comprueba que cada problema tiene solución, que las figuras se dibujan y que los juegos se pueden ganar.

## Kelvin

- **En el inicio** te dice qué te conviene hoy: terminar lo que dejaste a medias, repasar, practicar lo que te costó o seguir.
- **En las lecciones** ve el problema en pantalla y pregunta en vez de dar la respuesta. En ordenador se queda abierto al lado; en el móvil sale al tocarle. Si fallas, dice qué ha visto en tu respuesta («2 de 5 en su sitio», «te has pasado») sin necesidad de IA.
- **Sin clave de IA** da esos diagnósticos y pistas escritas; con ella, además, se conversa.
- **Lecciones a medida** de cualquier tema, creadas con tu clave.
- **Chat**: sabe cómo vas en los cursos y qué te ha costado, admite voz, guarda las conversaciones y recuerda lo importante de una a otra.
- **Claves**: en **Ajustes** se añade una clave de OpenRouter, Claude, OpenAI o Google AI Studio. La app habla directamente con ese proveedor; no hay ningún servidor de Entropía en medio.

## Probarla en tu ordenador

No necesita compilación. Con Node instalado:

```bash
npm start          # sirve la app en http://localhost:5173
npm test           # pruebas
```

Funciona sin conexión y se instala como app (PWA). El service worker solo funciona en `localhost` o con `https`. Publicada, la app se abre desde la copia guardada y la versión nueva se aplica sola al cambiar de pantalla; en `localhost` va primero a la red, para ver los cambios al recargar.

## Estructura

```
index.html, manifest.webmanifest
sw.js                   caché sin conexión
css/app.css             base: colores, botones, hojas y chat
css/learn.css           cursos, juegos y reproductor
js/app.js               armazón: navegación, ajustes y reparto de acciones
js/store.js             datos en localStorage
js/dates.js             fechas locales 'YYYY-MM-DD', semana de lunes a domingo
js/reminders.js         recordatorio diario
js/chat.js              pantallas de Kelvin: chat, claves, modelos, voz, historial y memoria
js/ai-agent.js          qué sabe Kelvin en el chat y cómo se envía la conversación
js/ai-providers.js      conexión con cada proveedor; ai-keys.js claves; ai-models.js estado de los modelos
js/ai-sessions.js       historial y memoria; ai-voice.js audio
js/learn/engine.js      XP, racha, cargas, ligas y repaso (lógica pura)
js/learn/catalog.js     áreas, rutas y cómo se monta cada sesión
js/learn/courses/       el contenido de los cursos
js/learn/checks.js      cómo se corrige cada tipo de problema
js/learn/figures.js     figuras SVG
js/learn/widgets.js     piezas interactivas; sims.js simuladores; games.js minijuegos; gens.js generadores
js/learn/player.js      reproductor de lecciones
js/learn/tutor.js       Kelvin con IA en las lecciones y lecciones a medida
js/learn/coach.js       lo que dice Kelvin sin IA: consejos, diagnóstico de respuestas y comentarios
js/learn/motion.js      animaciones al mover piezas
js/learn/ui.js          pantallas (inicio, cursos, liga, perfil, bienvenida)
tests/                  pruebas con node:test
```

## Datos

Todo vive en el navegador (`localStorage`): el progreso y los ajustes en `entropia:aprender`; las claves, conversaciones y memoria de Kelvin en `entropia:ia`. No hay cuenta ni sincronización entre dispositivos.

Hasta la versión 1.0 la app también llevaba hábitos, proyectos y finanzas (`entropia:v1`). De ahí solo se recoge lo aprendido, el tema y el recordatorio; el resto se queda guardado sin usarse hasta que se pulsa **Ajustes → Borrar todos los datos**. Ese código está en el historial (`a63efd7`).

## Licencias

El código está bajo licencia [MIT](LICENSE). Fuentes Inter y Space Grotesk bajo SIL Open Font License 1.1.
