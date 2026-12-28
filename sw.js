/* Only cache the public static application shell, never Supabase requests or user data. */
const CACHE = 'sayford-gestao-shell-20261228-v2';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/pwa.js', '/planning.js', '/icons/icon-192.png', '/icons/icon-512.png'];
const STATIC = new Set(SHELL);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('sayford-gestao-shell-') && key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  // The authentication and data API must always bypass this cache.
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.search || !STATIC.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(req);
      if (response.ok && response.type === 'basic') await cache.put(req, response.clone());
      return response;
    } catch (err) {
      const stored = await cache.match(req);
      if (stored) return stored;
      if (req.mode === 'navigate') return (await cache.match('/')) || Response.error();
      return Response.error();
    }
  })());
});
