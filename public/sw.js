// Service worker — network-first para HTML y JS del FPS (evita assets stale).
const PRECACHE = 'precache-v2026-12-16-gov';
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
  let path = '';
  try { path = new URL(req.url).pathname || ''; } catch (e) { path = ''; }
  const isFpsJs = path.indexOf('/games/FPS/') !== -1 && /\.(js|css)(\?|$)/i.test(path);

  // HTML / navegación / JS+CSS del FPS: red primero.
  if (isNavigate || isFpsJs) {
    event.respondWith(
      fetch(req)
        .then(res => res)
        .catch(() => caches.match(isNavigate ? '/offline.html' : req))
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
