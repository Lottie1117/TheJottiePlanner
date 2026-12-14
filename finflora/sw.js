// Fin & Flora service worker: works offline and makes the app installable.
// The deploy workflow swaps __BUILD_TIME__ for the deploy time so each deploy gets a fresh cache.
const CACHE_NAME = 'finflora-v__BUILD_TIME__';

const PRECACHE_URLS = [
  '/finflora/',
  '/finflora/index.html',
  '/finflora/app.js',
  '/finflora/host.js',
  '/finflora/shell.css',
  '/finflora/manifest.json',
  '/finflora/icon-192.png',
  '/styles.css',
  '/styles/aquarium.css',
  '/styles/dark.css',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('finflora-') && k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, so a new deploy shows up on the next open; the cache when offline.
// Firebase and other hosts go straight to the network.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit =>
        hit || (req.mode === 'navigate' ? caches.match('/finflora/index.html') : Response.error())))
  );
});
