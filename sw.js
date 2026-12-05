const revision = 'local-v20';
const cacheName = `wedding-note-${revision}`;
const shell = [
  './', './index.html', './style.css', './app.js', './manifest.webmanifest',
  './assets/vendor/maplibre-gl-4.7.1.js', './assets/vendor/maplibre-gl-4.7.1.css',
  './data/venues.json', './data/districts.json', './data/planner.json', './assets/icon-blush-192.png', './assets/icon-blush-512.png',
  './assets/icon-blush-maskable.png',
  './assets/tab-venues.png', './assets/tab-reservations.png', './assets/tab-todos.png', './assets/tab-timeline.png', './assets/tab-calendar.png',
];

const shellUrls = new Set(shell.map((path) => new URL(path, self.registration.scope).href));
const indexUrl = new URL('./index.html', self.registration.scope);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell.map((path) => new Request(path, { cache: 'reload' })))));
});

self.addEventListener('message', (event) => {
  if (event.data === 'APPLY_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('wedding-note-') && key !== cacheName)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      !url.href.startsWith(self.registration.scope)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    // Serve the app shell from this worker's release until the next worker takes control.
    const isAppPage = request.mode === 'navigate' &&
      (url.pathname === new URL(self.registration.scope).pathname || url.pathname === indexUrl.pathname);
    const shellUrl = isAppPage ? indexUrl.href : url.href;
    // Always refresh planner data online; retain offline fallback.
    if (url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response.ok) { await cache.put(request, response.clone()); return response; }
      } catch (error) { /* fall back to cached data */ }
      const saved = await cache.match(request, { ignoreSearch: true });
      if (saved) return saved;
    }
    if (shellUrls.has(shellUrl)) {
      const saved = await cache.match(shellUrl);
      if (saved) return saved;
    }

    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(request);
      if (saved) return saved;
      if (request.mode === 'navigate') return cache.match('./index.html');
      throw error;
    }
  })());
});
