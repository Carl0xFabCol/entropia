# Entropía

Tus días como casillas de color. Entropía muestra el progreso hacia tus objetivos como la suma de pequeños logros: cada día se pinta en ámbar según lo que cumpliste de lo programado, como un mapa de calor del año.

> El tiempo siempre avanza. Tú decides de qué color.

## Qué hace (MVP)

- **Hoy**: marca hábitos y eventos del día (o corrige ayer). Las tareas de cantidad tienen un botón **+**; mantén pulsada la tarea para escribir el número.
- **Mapa**: el año entero en casillas, con filtro por objetivo (cada objetivo tiene su color), días al 100 %, media del año y mejor mes. Toca una casilla para ver el detalle.
- **Objetivos**: objetivos con su mini mapa, y los hábitos y eventos que agrupan. Pausar un hábito lo saca del cálculo sin borrar su historial.
- **Bienvenida** de menos de un minuto: objetivo, de 1 a 3 hábitos con plantillas y recordatorio.
- **Ajustes**: tema oscuro o claro, recordatorio diario, aviso de cierre del día, exportar a JSON o CSV, importar copia, borrar datos.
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
js/dates.js             fechas locales 'YYYY-MM-DD', semana de lunes a domingo
js/reminders.js         avisos del navegador
tests/                  pruebas con node:test
```

## Datos

Todo vive en el dispositivo (`localStorage`, clave `entropia:v1`). No hay cuenta ni servidor. Exporta una copia JSON desde Ajustes de vez en cuando.

Los avisos llegan mientras el navegador mantiene viva la app. Los avisos con la app cerrada del todo necesitan notificaciones push con servidor, previstas para cuando haya cuenta y sincronización.

## Licencias

Fuentes Inter y Space Grotesk bajo SIL Open Font License 1.1.
