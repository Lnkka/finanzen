// Testumgebung: liefert die App unter /finanzen-app/ aus (wie GitHub Pages) und spielt auf einem
// zweiten Port den Google-Server nach: POST → 302 → GET mit CORS, dahinter das echte Code.gs.
// Aufruf: node tests/dev-server.mjs [appPort] [apiPort]
import { urlaubskonto } from './urlaub-vorlage.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Tabelle, ladeServer, formatDate } from './gas-mock.mjs';
import { nachrechnen } from './nachrechnen.mjs';

const wurzel = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const APP = Number(process.argv[2] || 8080), API = Number(process.argv[3] || 8081), API2 = Number(process.argv[4] || 0), API3 = Number(process.argv[5] || 0);
const app = { swZusatz: '' };
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.gs': 'text/plain; charset=utf-8' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/finanzen-app/')) { res.writeHead(302, { Location: '/finanzen-app/' }); return res.end(); }
  let datei = path.join(wurzel, decodeURIComponent(url.pathname.slice('/finanzen-app/'.length)) || 'index.html');
  if (!datei.startsWith(wurzel)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(datei) && fs.statSync(datei).isDirectory()) datei = path.join(datei, 'index.html');
  if (!fs.existsSync(datei)) { res.writeHead(404); return res.end('nicht gefunden'); }
  res.writeHead(200, { 'Content-Type': TYPEN[path.extname(datei)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  // Für den Update-Test: eine „neue Version“ des Service Workers ausliefern
  if (path.basename(datei) === 'sw.js' && app.swZusatz) return res.end(fs.readFileSync(datei, 'utf8') + '\n// ' + app.swZusatz + '\n');
  fs.createReadStream(datei).pipe(res);
}).listen(APP, () => console.log(`App: http://localhost:${APP}/finanzen-app/`));

// ---- Nachgebauter Google-Server
const ID = process.env.FZ_TABELLE_ID || 'TEST'; // beliebig: Code.gs nimmt ohne eingetragene ID die verbundene Tabelle
const FIXDATEI = path.join(wurzel, 'tests/fixtures/tabelle.json');
const FIX = fs.existsSync(FIXDATEI) ? JSON.parse(fs.readFileSync(FIXDATEI)) : null;
if (!FIX) console.log('Ohne tests/fixtures/tabelle.json läuft nur die App. Zum Ausprobieren: Demo oder eigenes Konto.');
const heute = () => formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd');

/** Ein nachgebauter Google-Server auf einem Port. anpassen(fix) darf die Tabelle vor dem Start verändern (z. B. zweites Konto). */
function apiStarten(API, anpassen) {
  if (!FIX) return;
let tab, srv;
function neuAufsetzen() {
  const fix = JSON.parse(JSON.stringify(FIX));
  if (anpassen) anpassen(fix);
  tab = new Tabelle(fix, ID + (anpassen ? String(API) : ''));
  nachrechnen(tab, heute());
  srv = ladeServer({ codePfad: path.join(wurzel, 'apps-script/Code.gs'), tabelle: tab, jetzt: () => Date.now(), beiFlush: () => nachrechnen(tab, heute()) });
}
neuAufsetzen();
const antworten = new Map();
let n = 0;
const steuer = { verzoegerung: 0, offline: false, fehler: '', fehlerAnzahl: 0, wegNachSchreiben: 0, swZusatz: '', log: [] };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/steuer') {
    // Für Tests: Verzögerung und „offline“ einstellen
    if (url.searchParams.has('verzoegerung')) steuer.verzoegerung = Number(url.searchParams.get('verzoegerung'));
    if (url.searchParams.has('offline')) steuer.offline = url.searchParams.get('offline') === '1';
    // fehler=beschaeftigt&fehlerAnzahl=2: die nächsten 2 Anfragen mit diesem Fehler beantworten
    if (url.searchParams.has('fehler')) { steuer.fehler = url.searchParams.get('fehler'); steuer.fehlerAnzahl = Number(url.searchParams.get('fehlerAnzahl') || 1); }
    // wegNachSchreiben=1: die nächste Anfrage ausführen, aber die Antwort „verlieren“ (Verbindung bricht ab)
    if (url.searchParams.has('wegNachSchreiben')) steuer.wegNachSchreiben = Number(url.searchParams.get('wegNachSchreiben'));
    if (url.searchParams.has('swZusatz')) { steuer.swZusatz = url.searchParams.get('swZusatz'); app.swZusatz = steuer.swZusatz; }
    if (url.searchParams.has('neu')) { neuAufsetzen(); steuer.log = []; }
    if (url.searchParams.has('tabelle')) {
      // Für Tests: aktuellen Stand eines Blatts als JSON
      const sh = tab.getSheetByName(url.searchParams.get('tabelle'));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      return res.end(JSON.stringify(sh ? sh.z : null));
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); return res.end(JSON.stringify(steuer));
  }
  if (steuer.offline) { req.socket.destroy(); return; }
  if (req.method === 'POST' && url.pathname.endsWith('/exec')) {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => setTimeout(() => {
      let antwort, aktion = '';
      try { aktion = JSON.parse(body).a; } catch (e) { /* egal */ }
      steuer.log.push(aktion);
      // Fehler und verlorene Antworten nur beim Eintragen nachstellen (laden läuft nebenher und soll nicht stören)
      if (aktion === 'eintragen' && steuer.fehler && steuer.fehlerAnzahl > 0) {
        steuer.fehlerAnzahl--;
        antwort = { ok: false, fehler: steuer.fehler, text: 'Test: ' + steuer.fehler };
      } else {
        try { antwort = srv.postRoh(body); } catch (e) { antwort = { ok: false, fehler: 'intern', text: String(e && e.stack || e) }; }
        if (aktion === 'eintragen' && steuer.wegNachSchreiben > 0) { steuer.wegNachSchreiben--; req.socket.destroy(); return; }
      }
      const id = String(++n);
      antworten.set(id, JSON.stringify(antwort));
      res.writeHead(302, { Location: `http://localhost:${API}/antwort/${id}`, 'Access-Control-Allow-Origin': '*' });
      res.end();
    }, steuer.verzoegerung));
    return;
  }
  if (req.method === 'GET' && url.pathname.startsWith('/antwort/')) {
    const id = url.pathname.split('/').pop();
    const t = antworten.get(id);
    antworten.delete(id);
    res.writeHead(t ? 200 : 404, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    return res.end(t || '{}');
  }
  if (req.method === 'OPTIONS') { res.writeHead(405); return res.end(); }
  res.writeHead(404); res.end();
}).listen(API, () => console.log(`API: http://localhost:${API}/macros/s/TEST/exec`));
}

apiStarten(API, null);
// Zweites Konto für die Tests: gleiche Daten, aber als Haushaltskonto gekennzeichnet (Einstellungen Zeilen 13 bis 15)
if (API2) {
  apiStarten(API2, (fix) => {
    const e = fix.Einstellungen;
    while (e.length < 15) e.push([]);
    e[12] = ['Name des Kontos', 'Haushalt'];
    e[13] = ['Art des Kontos (privat oder haushalt)', 'haushalt'];
    e[14] = ['Einnahme, mit der der Monat beginnt', ''];
  });
}
// Drittes Konto: gemeinsames Urlaubskonto, noch leer
if (API3) apiStarten(API3, urlaubskonto);
