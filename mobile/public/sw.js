// Service worker for the owner app at /app.
// Goal: once opened with signal, the app also OPENS without signal (the data
// itself already waits in IndexedDB, encrypted, with its outbox).
//   - the page shell (/app/...): network first, cached copy when offline,
//     so a new deploy is picked up as soon as there is signal;
//   - bundles, fonts, icons (/app/_expo/, /app/assets/, /app/icons/): cache
//     first; their names change with every build;
//   - /api/ and anything else: never touched (always live).
const CACHE = 'avari-app-v2';

// On install, keep the page shell and the bundles it loads, so the very next
// open works without signal even if the first visit was short.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const res = await fetch('/app/', { cache: 'no-cache' });
      if (!res.ok) return;
      const html = await res.clone().text();
      await cache.put('/app/', res);
      const urls = [...html.matchAll(/(?:src|href)="(\/app\/[^"]+)"/g)].map((m) => m[1]);
      await Promise.all(urls.map((u) => cache.add(u).catch(() => {})));
    })()
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const isStatic = (p) => p.startsWith('/app/_expo/') || p.startsWith('/app/assets/') || p.startsWith('/app/icons/');

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/app')) return;

  if (isStatic(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            // Clone before handing the response to the page: a body can be read once.
            if (res.ok) {
              const copy = res.clone();
              event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE).then((c) => c.put('/app/', copy)));
          }
          return res;
        })
        .catch(() => caches.match('/app/')),
    );
  }
});
