/* Service worker: aplikácia funguje aj bez internetu.
   Pri každej novej verzii zvýš číslo v CACHE. */
const CACHE = 'dennik-v32';
const ASSETS = [
  './', './index.html', './style.css', './app.js', './analysis.js', './scan.js', './vendor/quagga.min.js', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('dennik-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Súbory aplikácie sa berú vždy z jednej uloženej verzie, takže sa nikdy nezmieša stará s novou
// a appka sa otvorí hneď aj pri slabom internete. Novú verziu stiahne prehliadač na pozadí celú naraz
// (zmena v tomto súbore) a stránka sa potom raz obnoví.
const OWN = new Set(ASSETS.map(u => new URL(u, self.registration.scope).pathname));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !OWN.has(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    // uložená kópia chýba (napr. ju vymazala iná appka na rovnakej adrese): stiahne sa a doplní
    const res = await fetch(req);
    if (res && res.ok) e.waitUntil(cache.put(url.pathname, res.clone()));
    return res;
  })());
});
