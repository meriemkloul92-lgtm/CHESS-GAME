self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
// réseau d'abord, cache si hors ligne
self.addEventListener('fetch', e => e.respondWith(
  fetch(e.request).then(r => { const copy = r.clone(); caches.open('v2').then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request))));
