// Keeps a copy of the app so it opens without internet. Always tries the network first, so updates show up.
const CACHE = 'typebook-v1';
const LIB = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'style.css', 'app.js', LIB])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (e.request.url === LIB) {
    e.respondWith(caches.match(LIB).then(r => r || fetch(e.request)));
    return;
  }
  const isApp = url.origin === location.origin && ['', 'index.html', 'style.css', 'app.js'].includes(url.pathname.slice(new URL(self.registration.scope).pathname.length));
  if (!isApp) return;
  const key = url.origin + url.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(key, { cache: 'no-cache' });
      if (r.ok) await c.put(key, r.clone());
      return r;
    } catch (err) {
      return (await c.match(key)) || Response.error();
    }
  })());
});
