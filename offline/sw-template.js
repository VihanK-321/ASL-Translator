// Easy ASL offline copy. Built by vite.config.ts, which fills in the version and the file list.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'easy-asl-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // One file failing (a bad connection) must not stop the rest from being saved
      Promise.all(FILES.map((f) => cache.add(new Request(f, { cache: 'reload' })).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('easy-asl-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only this site's own files; sign-in pages (/__/) and other sites always go to the network
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;

  if (req.mode === 'navigate') {
    // Pages: the newest copy when online, the saved one when offline
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put('/index.html', res.clone()));
          return res;
        })
        .catch(() => caches.match('/index.html', { ignoreVary: true }).then((r) => r || caches.match('/', { ignoreVary: true })))
    );
    return;
  }

  // Files (scripts, styles, models, icons): saved copy first, then the network
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) =>
      hit ||
      fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
    )
  );
});
