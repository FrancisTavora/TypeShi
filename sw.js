// Keeps a copy of the app so it opens without internet. Always tries the network first, so updates show up.
const CACHE = 'typebook-v1';
const LIB = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
const APP_FILES = ['', 'index.html', 'style.css', 'app.js'];
const NET_WAIT_MS = 3000;   // on a network that hangs, open the saved copy after this long
let hungUntil = 0;          // the network just hung: don't make the next files wait as long
self.addEventListener('install', e => {
  // 'reload' skips the browser's HTTP cache, so a new worker never saves an old copy
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(['./', 'style.css', 'app.js', LIB].map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (e.request.url === LIB) {
    e.respondWith(caches.match(LIB).then(r => r || fetch(e.request)));
    return;
  }
  const scope = new URL(self.registration.scope).pathname;
  const file = url.pathname.slice(scope.length);
  if (url.origin !== location.origin || !url.pathname.startsWith(scope) || !APP_FILES.includes(file)) return;
  const key = url.origin + url.pathname;
  // index.html and the folder address are the same page
  const saved = async () => (await caches.match(key)) || (file === 'index.html' ? caches.match(url.origin + scope) : undefined);
  const net = fetch(key, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));   // a slow download still finishes and is saved for next time
  let timer;
  const wait = Date.now() < hungUntil ? 300 : NET_WAIT_MS;
  const slow = new Promise(res => { timer = setTimeout(res, wait); }).then(async () => {
    hungUntil = Date.now() + 30000;
    return (await saved()) || net;
  });
  e.respondWith(Promise.race([net, slow])
    .catch(async () => (await saved()) || Response.error())
    .finally(() => clearTimeout(timer)));
});
