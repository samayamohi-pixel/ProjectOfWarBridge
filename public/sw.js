const CACHE_NAME = 'warbridge-shell-v3';
const APP_SHELL = ['/', '/manifest.webmanifest', '/warbridge-icon.svg', '/favicon.png'];

async function cacheResponse(request, response) {
  if (response && response.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API responses may contain account-specific or sensitive data. The app's
  // offline pack and IndexedDB queue provide offline data without caching API
  // responses in a shared service-worker cache.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => cacheResponse(request, response))
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(request)) || (await cache.match('/')) || new Response('Offline', { status: 503 });
        }),
    );
    return;
  }

  // Static files use stale-while-revalidate: render instantly from cache,
  // then refresh the cached copy for the next visit when connectivity exists.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    const network = fetch(request)
      .then(response => cacheResponse(request, response))
      .catch(() => null);
    return cached || (await network) || new Response('', { status: 503 });
  })());
});
