// Offline-Speicher der App. Die Version ändert sich bei jeder neuen Fassung (werkzeuge/version.mjs),
// dann lädt der Browser alles neu und die App bietet „Neu laden“ an.
const VERSION = 'fz-2492aabe1f8e';
const DATEIEN = ['./', './index.html', './app.css', './manifest.webmanifest', './js/api.js', './js/charts.js', './js/demo.js', './js/import.js', './js/lib.js', './js/logic.js', './js/lokal.js', './js/main.js', './js/store.js', './js/ui.js', './js/views/budget.js', './js/views/eigenes.js', './js/views/einrichtung.js', './js/views/eintragen.js', './js/views/feier.js', './js/views/importieren.js', './js/views/kategorien.js', './js/views/mehr.js', './js/views/start.js', './js/views/teile.js', './js/views/urlaub.js', './js/views/ziele.js', './vendor/preact-htm.js', './vendor/qrcode.js', './icons/apple-touch-icon.png', './icons/budget.svg', './icons/favicon.svg', './icons/icon-192.png', './icons/logo.svg', './icons/maskable.svg', './icons/plus.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(DATEIEN.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k.startsWith('fz-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'aktivieren') self.skipWaiting(); });

// Über „Teilen“ geschickte Datei (Kontoauszug): kurz ablegen, dann die App mit dem Import öffnen.
// Der Speicher heißt bewusst nicht „fz-…“, damit ihn ein App-Update nicht löscht.
const GETEILT = 'geteilt';
async function teilenAnnehmen(req) {
  try {
    const form = await req.formData();
    const datei = form.getAll('datei').find((f) => f && typeof f === 'object' && typeof f.size === 'number');
    if (datei && datei.size > 0 && datei.size <= 5 * 1024 * 1024) {
      const c = await caches.open(GETEILT);
      await c.put('./geteilt', new Response(datei, { headers: { 'content-type': 'text/plain', 'x-name': encodeURIComponent(datei.name || 'auszug.csv') } }));
    }
  } catch (err) { /* die App meldet dann, dass keine Datei ankam */ }
  return Response.redirect(new URL('./?geteilt=1#import', self.registration.scope).href, 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).origin === self.location.origin && new URL(req.url).pathname.endsWith('/teilen')) {
    e.respondWith(teilenAnnehmen(req));
    return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nur die eigenen Dateien; die Verbindung zur Tabelle läuft immer direkt übers Netz
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
