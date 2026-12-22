// Service worker de Entropía: guarda la app para que funcione sin conexión.
// Al publicar, el despliegue cambia VERSION en cada versión (.github/workflows/pages.yml): eso es lo que
// hace llegar los cambios, porque la app se abre desde la copia guardada sin esperar a la red.
const VERSION = 'entropia-v1';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/chat.js',
  'js/dates.js',
  'js/store.js',
  'js/icons.js',
  'js/reminders.js',
  'js/ai-keys.js',
  'js/ai-providers.js',
  'js/ai-agent.js',
  'js/ai-voice.js',
  'js/ai-models.js',
  'js/ai-sessions.js',
  'js/provider-icons.js',
  'css/learn.css',
  'js/learn/engine.js',
  'js/learn/rng.js',
  'js/learn/coach.js',
  'js/learn/motion.js',
  'js/learn/figures.js',
  'js/learn/checks.js',
  'js/learn/text.js',
  'js/learn/widgets.js',
  'js/learn/sims.js',
  'js/learn/games.js',
  'js/learn/dsl.js',
  'js/learn/gens.js',
  'js/learn/catalog.js',
  'js/learn/kelvin.js',
  'js/learn/icons.js',
  'js/learn/tutor.js',
  'js/learn/player.js',
  'js/learn/ui.js',
  'js/learn/courses/mates.js',
  'js/learn/courses/logica.js',
  'js/learn/courses/programacion.js',
  'js/learn/courses/datos.js',
  'js/learn/courses/ciencia.js',
  'js/learn/courses/ia.js',
  'js/learn/courses/vida.js',
  'fonts/inter.woff2',
  'fonts/space-grotesk.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

/** La copia de esta versión. A la app se llega por la raíz o por index.html, con o sin parámetros. */
const saved = (req) => caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }));

// Publicada: primero la copia guardada, todos los archivos de la misma versión, y la red para lo demás.
// En local, al revés, para ver los cambios al recargar.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const offline = () => saved(req).then((hit) => hit || (req.mode === 'navigate' ? saved('index.html') : null) || Response.error());
  e.respondWith(LOCAL ? fetch(req).catch(offline) : saved(req).then((hit) => hit || fetch(req).catch(offline)));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      return open ? open.focus() : self.clients.openWindow('./#aprender');
    }),
  );
});
