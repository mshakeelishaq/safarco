// SafarCo service worker.
// - App shell: network first, falling back to the cached copy so the app opens offline.
// - /api trip data: network first, falling back to the offline copy.
// - Map tiles, style and glyphs saved by "Download for offline" (in the
//   safarco-offline cache) are served from there first; weather is network first.
const SHELL = 'safarco-shell-v72';
const OFFLINE = 'safarco-offline';
const PHOTOS = 'safarco-photos';

// Everything the app needs to open with no signal: the page, and every script, style and font file it uses.
// On a first visit the page loads before this worker runs, so those files are fetched here once more and kept.
async function saveShell(c) {
  const html = await (await fetch('/', { cache: 'no-store' })).text(), seen = new Set(), queue = [];
  const grab = text => { for (const m of text.matchAll(/(?:assets\/|\.\/)([\w.-]+\.(?:m?js|css|woff2))/g)) { const u = '/assets/' + m[1]; if (!seen.has(u)) { seen.add(u); queue.push(u); } } };
  grab(html);
  while (queue.length) {
    const u = queue.shift();
    try { const r = await fetch(u); if (!r.ok) continue; if (/\.(m?js|css)$/.test(u)) grab(await r.clone().text()); await c.put(u, r); } catch { /* the rest still helps */ }
  }
  await c.put('/', new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  await c.addAll(['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png']);
}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(saveShell).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('safarco-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) {
    // Live trip data: network first, then whatever "Download for offline" saved.
    e.respondWith(fetch(req).catch(() => caches.open(OFFLINE).then(c => c.match(req.url)).then(r => r || Response.error())));
    return;
  }

  if (url.origin !== location.origin) {
    const fromCache = () => caches.open(OFFLINE).then(c => c.match(req.url));
    // Map tiles rarely change: saved copy first. Weather and the rest: network first.
    if (/openfreemap\.org\/|elevation-tiles-prod/.test(url.hostname + url.pathname)) e.respondWith(fromCache().then(hit => hit || fetch(req)));
    else e.respondWith(fetch(req).catch(() => fromCache().then(r => r || Response.error())));
    return;
  }

  // Photos seen online are kept (the 80 most recent), so the trip still has its pictures with no signal.
  if (url.pathname.startsWith('/photos/')) {
    // Network first, so a sharper copy of a photo replaces the old one.
    e.respondWith(caches.open(PHOTOS).then(c => fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); c.delete(req).then(() => c.put(req, copy)).then(() => c.keys()).then(k => Promise.all(k.slice(0, Math.max(0, k.length - 80)).map(x => c.delete(x)))); }
      return res;
    }).catch(() => c.match(req, { ignoreVary: true }).then(r => r || Response.error()))));
    return;
  }

  e.respondWith(fetch(req).then(res => {
    if (res.ok && (req.mode === 'navigate' || url.pathname.startsWith('/assets/'))) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req.mode === 'navigate' ? '/' : req, copy)); }
    return res;
  // ignoreVary: files saved at install were fetched without the Origin header a module script request carries.
  }).catch(() => caches.open(SHELL).then(c => c.match(req.mode === 'navigate' ? '/' : req, { ignoreVary: true, ignoreSearch: req.mode === 'navigate' })).then(r => r || Response.error())));
});
