// Service worker — network-first para HTML (evita quedarse con index/home viejos).
const PRECACHE = 'precache-v2026-03';
const PRECACHE_URLS = [
  'favicon.ico',
  '/offline.html'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(PRECACHE)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== PRECACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const accept = req.headers.get('accept') || '';
  const isNavigate = req.mode === 'navigate' || accept.indexOf('text/html') !== -1;

  // HTML / navegación: red primero, cache de respaldo.
  if (isNavigate) {
    event.respondWith(
      fetch(req)
        .then(res => res)
        .catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Resto: cache, si no red.
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).catch(() => cached);
    })
  );
});

importScripts('https://storage.googleapis.com/workbox-cdn/releases/4.3.1/workbox-sw.js');
if (self.workbox) {
  console.log('Yay! Workbox is loaded');
}
