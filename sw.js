// Offline-Speicher der App. Die Version ändert sich bei jeder neuen Fassung (werkzeuge/version.mjs),
// dann lädt der Browser alles neu und die App bietet „Neu laden“ an.
const VERSION = 'fz-b20c4a9114a1';
const DATEIEN = ['./', './index.html', './app.css', './manifest.webmanifest', './js/api.js', './js/charts.js', './js/demo.js', './js/import.js', './js/lib.js', './js/logic.js', './js/main.js', './js/store.js', './js/ui.js', './js/views/budget.js', './js/views/einrichtung.js', './js/views/eintragen.js', './js/views/feier.js', './js/views/importieren.js', './js/views/kategorien.js', './js/views/mehr.js', './js/views/start.js', './js/views/teile.js', './js/views/ziele.js', './vendor/preact-htm.js', './vendor/qrcode.js', './icons/apple-touch-icon.png', './icons/budget.svg', './icons/favicon.svg', './icons/icon-192.png', './icons/logo.svg', './icons/maskable.svg', './icons/plus.svg'];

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

self.addEventListener('fetch', (e) => {
  const req = e.request;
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
