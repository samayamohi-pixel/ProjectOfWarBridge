const CACHE_NAME = 'warbridge-shell-v3';
const APP_SHELL = ['/', '/manifest.webmanifest', '/warbridge-icon.svg', '/favicon.png', '/warbridge-camp.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(async cache => {
    await Promise.all(APP_SHELL.map(async asset => {
      try { await cache.add(asset); } catch { /* Keep the worker installable if one optional asset is unavailable. */ }
    }));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API reads use the account-aware IndexedDB layer in the app. Never put
  // authenticated or private API responses in the shared shell cache.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(request)) || (await cache.match('/')) || new Response('Offline', { status: 503 });
    }));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  }).catch(() => cached || new Response('', { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/plain' } })));
});
