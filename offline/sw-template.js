// Easy ASL offline copy. Built by vite.config.ts, which fills in the version and the file list.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'easy-asl-' + VERSION;

const isPage = (path) => path === '/' || path.endsWith('.html');
// The host answers a missing file with the home page: that must never be saved as a script or a model
const good = (path, res) => res.ok && (isPage(path) || !(res.headers.get('content-type') || '').includes('text/html'));

/** Built files have their contents in their name, so one saved by an earlier release is still right */
async function save(cache, path) {
  const kept = path.startsWith('/assets/') && (await caches.match(path, { ignoreVary: true }));
  if (kept) return cache.put(path, kept);
  // no-cache asks whether the browser's own copy is still current, and downloads only what changed
  const res = await fetch(path, { cache: 'no-cache' });
  if (good(path, res)) return cache.put(path, res);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // One file failing (a bad connection) must not stop the rest from being saved
      .then((cache) => Promise.all(FILES.map((f) => save(cache, f).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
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
      fetch(req).catch(async () => (await caches.match('/index.html', { ignoreVary: true })) || (await caches.match('/', { ignoreVary: true })) || Response.error())
    );
    return;
  }

  // Files (scripts, styles, models, icons): saved copy first, then the network
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(async (hit) => {
      if (hit) return hit;
      const res = await fetch(req);
      if (res.type === 'basic' && res.status === 200 && good(url.pathname, res)) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}));
      }
      return res;
    })
  );
});
