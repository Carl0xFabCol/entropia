// Service worker de Entropía: guarda la app para que funcione sin conexión.
// Sube VERSION cada vez que cambie algún archivo de la lista.
const VERSION = 'entropia-v1';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/dates.js',
  'js/logic.js',
  'js/activity.js',
  'js/store.js',
  'js/desde-v2.js',
  'js/icons.js',
  'js/reminders.js',
  'js/backup.js',
  'js/ai-keys.js',
  'js/ai-providers.js',
  'js/ai-agent.js',
  'js/ai-voice.js',
  'js/ai-models.js',
  'js/ai-sessions.js',
  'js/provider-icons.js',
  'js/money.js',
  'js/export-md.js',
  'js/vault.js',
  'js/bridge.js',
  'js/github.js',
  'js/remote.js',
  'js/account.js',
  'js/config.js',
  'js/panel.js',
  'css/learn.css',
  'js/learn/engine.js',
  'js/learn/rng.js',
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
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la red (para recibir cambios), y la copia guardada si no hay conexión.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      return open ? open.focus() : self.clients.openWindow('./#hoy');
    }),
  );
});
