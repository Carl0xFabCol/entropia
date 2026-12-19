// La versión anterior registraba aquí un service worker con su caché sin conexión.
// La versión nueva aún no funciona sin conexión: este se instala en su lugar, borra
// esa caché y se da de baja, para que nadie siga viendo la app antigua en la raíz.
// La versión anterior, en /antigua/, tiene su propio service worker.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('entropia-')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const list = await self.clients.matchAll({ type: 'window' });
    for (const c of list) c.navigate(c.url);
  })());
});
