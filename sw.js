// Makes Mini Saves installable and usable offline. Encrypted files are cached as-is (still locked).
// App updates refresh the small app files only; the big library files are re-downloaded only when the library changes.
const BUILD = '3c30c3e0e4', APPV = '603d1ce442';
const SHELL = 'ss-shell-' + APPV, DATA = 'ss-data';   // each locked file's address carries its own version
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'sorter.json', 'lock.json', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ss-') && k !== SHELL && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/\.bin$/.test(url.pathname) && url.searchParams.has('v')) {        // versioned encrypted data: cache first
    e.respondWith(caches.open(DATA).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) { await c.put(req, res.clone()); for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); } }
      return res;
    }));
    return;
  }
  const cached = () => caches.match(req, {ignoreSearch: true}).then(m => m || (req.mode === 'navigate' ? caches.match('./') : null));
  e.respondWith(fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}).then(async res => {   // everything else: always the newest copy when online, cached when offline
    if (res.redirected && req.mode === 'navigate') return Response.redirect(res.url, 302);
    if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); return res; }
    return (await cached()) || res;                                     // host down or the site taken off: keep using the copy on this device
  }).catch(async () => (await cached()) || Response.error()));
});
