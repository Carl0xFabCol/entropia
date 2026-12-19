// La versión anterior ya no existe: este service worker sustituye al suyo, borra su caché
// y se da de baja, y las pestañas que la tuvieran abierta pasan a la versión actual.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('entropia-') && k !== 'entropia-app').map((k) => caches.delete(k)));
    await self.registration.unregister();
    const list = await self.clients.matchAll({ type: 'window' });
    for (const c of list) c.navigate(new URL('../', self.registration.scope).href);
  })());
});
