// Ende-zu-Ende-Tests im echten Browser (Chromium über Playwright) gegen den nachgebauten Google-Server.
// Aufruf: node --test --test-concurrency=1 tests/e2e.mjs
// Startet den Testserver selbst auf den Ports 8090 bis 8093 (FZ_PORT ändert den ersten). Optional: FZ_CSV=<Kontoauszug.csv> für den Import-Test mit echter Datei.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const wurzel = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const APP = Number(process.env.FZ_PORT || 8090), APIP = APP + 1, APIP2 = APP + 2, APIP3 = APP + 3;
const BASIS = `http://localhost:${APP}/finanzen-app/`;
const API = `http://localhost:${APIP}/macros/s/TEST/exec`;
const API2 = `http://localhost:${APIP2}/macros/s/TEST2/exec`;
const API3 = `http://localhost:${APIP3}/macros/s/TEST3/exec`;
const CSV = process.env.FZ_CSV || '';

let server, browser, ctx, page;
const meldungen = [];

const steuer = async (q) => (await fetch(`http://localhost:${APIP}/steuer?${q}`)).json();
const blatt = (name) => steuer('tabelle=' + encodeURIComponent(name));
const blatt2 = async (name) => (await fetch(`http://localhost:${APIP2}/steuer?tabelle=${encodeURIComponent(name)}`)).json();
const ohneApo = (v) => String(v == null ? '' : v).replace(/^'/, '');
const handyZeilen = async (betrag) => (await blatt('Buchungen')).filter((r) => r[5] === 'Handy' && Math.abs(Number(r[1]) + betrag) < 0.001);
const warte = (p = page) => p.evaluate(() => JSON.parse(localStorage.getItem('fz.warteschlange') || '[]'));
async function toastMit(muster, p = page) {
  let zuletzt = '';
  try {
    await bis(async () => { zuletzt = await p.locator('.toast .toast-text').textContent({ timeout: 500 }).catch(() => ''); return muster.test(zuletzt); }, 8000);
  } catch (e) { throw new Error(`Hinweis ${muster} kam nicht. Zuletzt: „${zuletzt}“`); }
  return zuletzt;
}
const bis = async (fn, ms = 10000) => {
  const ende = Date.now() + ms;
  for (;;) { const w = await fn(); if (w) return w; if (Date.now() > ende) throw new Error('Zeit abgelaufen'); await new Promise((r) => setTimeout(r, 150)); }
};

function beobachte(p, name) {
  p.on('pageerror', (e) => meldungen.push(`${name} pageerror: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // Netzfehler sind in den Offline-Tests gewollt
    if (/ERR_INTERNET_DISCONNECTED|ERR_EMPTY_RESPONSE|ERR_CONNECTION|Failed to load resource|Failed to fetch/.test(t)) return;
    meldungen.push(`${name} console: ${t}`);
  });
}

async function feiernWeg(p = page) {
  for (let i = 0; i < 8; i++) {
    const knopf = p.locator('.feier .btn').first();
    if (!(await knopf.isVisible().catch(() => false))) return;
    await knopf.click();
    await p.waitForTimeout(300);
  }
}

async function eintragen(betrag, chip = 0, p = page) {
  await feiernWeg(p);
  await p.keyboard.press('n');
  await p.waitForSelector('.blatt .betrag-eingabe');
  await p.fill('.blatt .betrag-eingabe', betrag);
  await p.click(`.blatt .kat-chip >> nth=${chip}`);
  await p.click('.blatt-fuss .btn');
  await p.waitForSelector('.blatt', { state: 'detached' });
}

test.before(async () => {
  server = spawn(process.execPath, [path.join(wurzel, 'tests/dev-server.mjs'), String(APP), String(APIP), String(APIP2), String(APIP3)], { stdio: 'pipe' });
  await bis(async () => { try { await steuer('neu=1'); return true; } catch (e) { return false; } });
  browser = await chromium.launch();
  ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  page = await ctx.newPage();
  beobachte(page, 'Handy');
});

const FOTOS = process.env.FZ_FOTOS || '';
let nr = 0;
test.afterEach(async () => {
  nr++;
  if (FOTOS && page) await page.screenshot({ path: path.join(FOTOS, `e2e-${String(nr).padStart(2, '0')}.png`) }).catch(() => {});
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) server.kill();
});

test('Verbinden über die Adresse', async () => {
  await page.goto(BASIS);
  await page.fill('input[type=url]', API);
  await page.click('button[type=submit]');
  await page.waitForSelector('.feier');
  assert.match(await page.textContent('.feier'), /Startklar/);
  await feiernWeg();
  await page.waitForSelector('.held');
  assert.equal(await page.locator('#start-huelle').count(), 0);
  // Unterm Strich: Prognose mit Aufteilung und Vergleich der letzten Monate
  await page.waitForSelector('.unterm-strich');
  assert.match(await page.textContent('.unterm-strich .strich-zahl'), /bleiben zum Sparen/);
  // Budget im Monat und was davon jetzt noch da ist
  assert.match(await page.textContent('.held'), /Unterm Strich jetzt noch da/);
  const ganz = (x) => Number(x.replace(/[^\d,-]/g, '').replace(',', '.'));
  await page.waitForTimeout(1200); // die Zahl läuft hoch
  const oben = { jetzt: ganz(await page.textContent('.held-zahl')), monat: ganz(await page.textContent('.held-monat')) };
  assert.ok((await page.locator('.unterm-strich .strich-saeule').count()) > 0);
  // Budget: Rechnung „Was bleibt übrig?“ mit aufklappbaren Posten
  await page.click('.held-rechnung');
  await page.waitForSelector('.rechnung .rechnung-frei');
  // Startseite und Budget-Reiter zeigen dieselben zwei Zahlen
  assert.equal(Math.round(ganz(await page.textContent('.rechnung-frei:not(.rechnung-jetzt) b'))), oben.monat);
  assert.equal(Math.round(ganz(await page.textContent('.rechnung-jetzt b'))), oben.jetzt);
  await page.click('.rechnung .rechnung-posten summary >> text=Feste Kosten');
  assert.ok((await page.locator('.rechnung .rechnung-posten[open] li').count()) > 0);
  // Aufgeklappt bleibt aufgeklappt, auch wenn im Hintergrund aktualisiert wird
  const standVorher = await page.evaluate(() => JSON.parse(localStorage.getItem('fz.daten')).stand);
  await page.waitForTimeout(1100);
  await page.evaluate(() => document.querySelector('.sync').click());
  await bis(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('fz.daten')).stand)) !== standVorher);
  assert.ok((await page.locator('.rechnung .rechnung-posten[open] li').count()) > 0, 'Liste bleibt offen');
  // Einen Posten antippen und aus dem Plan nehmen
  await page.click('.rechnung .rechnung-posten summary >> text=Wichtiges');
  await page.click('.rechnung button.rechnung-zeile:has-text("Claude/KI-Abo")');
  await page.click('.blatt button:has-text("Aus dem Plan nehmen")');
  assert.match(await page.textContent('.blatt .frage-zeile'), /Der Puffer steigt um 90,00/);
  await page.click('.blatt .frage-zeile .btn.gefahr');
  await bis(async () => { const z = (await blatt('Kategorien')).find((r) => r[0] === 'Claude/KI-Abo'); return z && Number(z[3]) === 0 && !z[4]; });
  await page.waitForSelector('.blatt', { state: 'detached' });
  await bis(async () => !(await page.textContent('.rechnung')).includes('Claude/KI-Abo'));
  await page.evaluate(() => { location.hash = 'start'; });
  await page.waitForSelector('.held');
  // Offline-Speicher ist bereit
  await page.evaluate(() => navigator.serviceWorker.ready);
});

test('Tag abhaken', async () => {
  await page.evaluate(() => { location.hash = 'start'; });
  await feiernWeg();
  // Das Verbinden zählt schon als Pflege für heute: die Tagesaufgabe zeigt „Serie gesichert“
  assert.match(await page.textContent('.mission.erledigt'), /Serie gesichert/);
  await page.evaluate(() => import('./js/store.js').then((s) => s.abhaken()));
  await toastMit(/Tag abgehakt/);
  const akt = await blatt('Aktivität');
  assert.ok(akt.some((r) => String(r[2]) === 'checkin'), 'Abhaken steht in der Tabelle');
  // zweites Mal: keine doppelten Punkte
  await page.evaluate(() => import('./js/store.js').then((s) => s.abhaken()));
  await toastMit(/schon abgehakt/);
  assert.equal((await blatt('Aktivität')).filter((r) => String(r[2]) === 'checkin').length, 1);
});

test('Offline eintragen, offline neu starten, danach automatisch übertragen', async () => {
  await ctx.setOffline(true);
  await eintragen('4,20', 0);
  await toastMit(/Offline gespeichert/);
  const w = await warte();
  assert.equal(w.length, 1);
  assert.equal(w[0].betrag, 4.2);

  await page.reload();
  await page.waitForSelector('.held');
  assert.equal((await warte()).length, 1, 'Eintrag überlebt den Neustart');
  // Hinweis: Die Offline-Nachbildung von Chromium lässt die erste Anfrage manchmal noch zum Server durch
  // (Antwort geht dann verloren). Entscheidend ist, dass es am Ende genau eine Zeile gibt.

  await ctx.setOffline(false);
  await bis(async () => (await warte()).length === 0);
  await toastMit(/übertragen/);
  const z = await handyZeilen(4.2);
  assert.equal(z.length, 1);
  assert.equal(ohneApo(z[0][9]), w[0].id);
  assert.equal(z[0][6], 'offen');
});

test('Späte alte Antwort: ein frischer Eintrag verschwindet nicht wieder', async () => {
  await feiernWeg();
  // „laden“ wird sofort beantwortet, die Antwort kommt aber erst nach dem Eintrag an
  let los, gehalten = 0;
  const tor = new Promise((r) => { los = r; });
  const halten = async (route) => {
    if (JSON.parse(route.request().postData() || '{}').a !== 'laden') return route.continue();
    const antwort = await route.fetch();
    gehalten++;
    await tor;
    return route.fulfill({ response: antwort });
  };
  await page.route('**/macros/**', halten);
  await page.evaluate(() => { location.hash = 'mehr'; });
  await page.click('text=Jetzt aktualisieren');
  await bis(async () => gehalten > 0);
  await new Promise((r) => setTimeout(r, 1100)); // der Stand hat Sekunden-Auflösung
  await eintragen('5,43', 0);
  await bis(async () => (await warte()).length === 0 && (await handyZeilen(5.43)).length === 1);
  los();
  await page.waitForTimeout(400);
  const da = () => page.evaluate(() => JSON.parse(localStorage.getItem('fz.daten')).buchungen.some((b) => Math.abs(b.betrag + 5.43) < 0.001));
  assert.equal(await da(), true, 'Eintrag ist noch da');
  await page.unroute('**/macros/**', halten);
  await page.evaluate(() => { location.hash = 'start'; });
});

test('Tabelle beschäftigt: Eintrag bleibt in der Warteschlange und geht später durch', async () => {
  await steuer('fehler=beschaeftigt&fehlerAnzahl=1');
  await eintragen('3,10', 0);
  await toastMit(/bleibt gespeichert/);
  assert.equal((await warte()).length, 1);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await bis(async () => (await warte()).length === 0);
  assert.equal((await handyZeilen(3.1)).length, 1);
});

test('Antwort geht verloren: erneutes Senden legt keinen doppelten Eintrag an', async () => {
  // Chromium wiederholt eine POST-Anfrage nach abgebrochener Verbindung selbst (über jede offene Verbindung
  // im Pool). Deshalb gehen hier bis zu 10 Antworten verloren, bis die App einen Netzfehler sieht.
  await steuer('wegNachSchreiben=10');
  await eintragen('2,30', 0);
  await toastMit(/Offline gespeichert/);
  const versuche = 10 - (await steuer('')).wegNachSchreiben;
  await steuer('wegNachSchreiben=0');
  assert.ok(versuche >= 1);
  assert.equal((await warte()).length, 1);
  assert.equal((await handyZeilen(2.3)).length, 1, `Server hat schon geschrieben (${versuche} Versuche angekommen)`);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await bis(async () => (await warte()).length === 0);
  assert.equal((await handyZeilen(2.3)).length, 1, 'kein Doppel');
});

test('Rückgängig, während der Eintrag noch gesendet wird', async () => {
  await steuer('verzoegerung=1500');
  await eintragen('1,11', 0);
  await page.click('.toast-aktion');
  await toastMit(/wird entfernt/);
  await steuer('verzoegerung=0');
  await bis(async () => (await warte()).length === 0);
  await bis(async () => (await handyZeilen(1.11)).length === 0);
});

test('Rückgängig nach dem Speichern', async () => {
  await eintragen('5,55', 0);
  await bis(async () => (await warte()).length === 0 && (await handyZeilen(5.55)).length === 1);
  await feiernWeg();
  await page.click('.toast-aktion');
  await bis(async () => (await handyZeilen(5.55)).length === 0);
  await toastMit(/entfernt/);
});

test('Eigenen Eintrag in den Buchungen öffnen und löschen', async () => {
  await eintragen('6,66', 0);
  await bis(async () => (await warte()).length === 0 && (await handyZeilen(6.66)).length === 1);
  await feiernWeg();
  await page.evaluate(() => { location.hash = 'buchungen'; });
  await page.click('text=6,66');
  await page.waitForSelector('.blatt');
  await page.click('.blatt >> text=Eintrag löschen');
  await page.click('.blatt .frage-zeile .btn.gefahr');
  await bis(async () => (await handyZeilen(6.66)).length === 0);
});

test('Monatsabschluss kurz vor Monatsende', async () => {
  await page.evaluate(() => { location.hash = 'start'; });
  const karte = page.locator('.abschluss-karte');
  if (!(await karte.count())) { test.skip?.('Kein Abschluss fällig an diesem Tag'); return; }
  await page.fill('#abschluss-kontostand', '300,00');
  // Hat der neue Budgetmonat schon begonnen, rechnet die App dessen Buchungen heraus: Maßgeblich ist der Stand am alten Monatsende
  const inhalt = await karte.textContent();
  const alt = /Der alte Monat endete deshalb mit ([\d.]+,\d\d)/.exec(inhalt);
  const zahl = (x) => Number(x.replace(/\./g, '').replace(',', '.'));
  const extra = Math.max(0, (alt ? zahl(alt[1]) : 300) - 250);
  assert.equal(zahl(/Extra in die Urlaubskasse([\d.]+,\d\d)/.exec(inhalt)[1]), Math.round(extra * 100) / 100);
  await karte.locator('.btn').click();
  await toastMit(/Monatsabschluss gespeichert/);
  await bis(async () => (await page.locator('.abschluss-karte').count()) === 0);
});

test('Import: echte Datei ohne Neues, dann neue Zeilen mit Zuordnung und Zusammenführung', async (t) => {
  if (!CSV || !fs.existsSync(CSV)) { t.skip('FZ_CSV nicht gesetzt'); return; }
  await feiernWeg();
  // ein offener eigener Eintrag, den der Import mit der Bank verbinden soll
  await eintragen('7,77', 0);
  await bis(async () => (await warte()).length === 0 && (await handyZeilen(7.77)).length === 1);
  await feiernWeg();
  const handyId = ohneApo((await handyZeilen(7.77))[0][9]);

  await page.evaluate(() => { location.hash = 'import'; });
  await page.setInputFiles('input[type=file]', CSV);
  await page.waitForSelector('text=Nichts Neues');
  const zeilen = fs.readFileSync(CSV, 'utf8').split(/\r?\n/);
  assert.match(await page.textContent('.seite.import'), new RegExp(`Alle ${zeilen.filter((z) => /^\d\d\.\d\d\.\d{4};/.test(z)).length} Buchungen`));

  await page.click('text=Andere Datei');
  const heute = new Date();
  const tag = (d) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  const neu = [
    `${tag(heute)};${tag(heute)};Lastschrift;NEUER TESTLADEN GMBH Kartenzahlung;-9,99;EUR;DE00;Sonstiges;;NEUER TESTLADEN GMBH;`,
    `${tag(heute)};${tag(heute)};Lastschrift;KIOSK AM ECK Kartenzahlung;-7,77;EUR;DE00;Sonstiges;;KIOSK AM ECK;`
  ];
  const ziel = fs.mkdtempSync('/tmp/fz-e2e-') + '/auszug.csv';
  fs.writeFileSync(ziel, [zeilen[0], ...neu, ...zeilen.slice(1)].join('\r\n'));
  await page.setInputFiles('input[type=file]', ziel);
  await page.waitForSelector('.unbekannt-liste');
  const kz = await page.locator('.kennzahl b').allTextContents();
  assert.deepEqual(kz.map(Number), [2, zeilen.filter((z) => /^\d\d\.\d\d\.\d{4};/.test(z)).length, 1]);
  const auswahl = page.locator('.unbekannt select');
  await auswahl.selectOption({ index: 1 }); // erste echte Kategorie (0 = „Später zuordnen“)
  const merken = page.locator('.unbekannt input[type=checkbox]');
  if (!(await merken.isChecked())) await merken.check();
  await page.click('button:has-text("Buchungen importieren")');
  await page.waitForSelector('.import-fertig');
  const fertig = await page.textContent('.import-fertig');
  assert.match(fertig, /2 Buchungen importiert/);
  assert.match(fertig, /1 deiner Einträge mit der Bank verbunden/);
  assert.match(fertig, /1 neue Regeln gemerkt/);
  // Die App merkt sich die Bank dieses Kontos (für „Teilen“ mit mehreren Konten)
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('fz.konten'))))[0].bank, 'commerzbank');

  const b = await blatt('Buchungen');
  const handy = b.filter((r) => ohneApo(r[9]) === handyId);
  assert.equal(handy.length, 1);
  assert.equal(handy[0][6], 'zusammengeführt', 'eigener Eintrag ist mit der Bankbuchung verbunden');
  assert.equal(handy[0][8], 'Nein', 'und zählt nicht doppelt');
  const kiosk = b.find((r) => String(r[2]).includes('KIOSK AM ECK'));
  assert.ok(kiosk, 'Bankbuchung ist da');
  const regeln = await blatt('Regeln');
  assert.ok(regeln.some((r) => String(r[0]).toLowerCase().includes('neuer testladen')), 'Regel gemerkt');
  await feiernWeg();
});

test('Kauf-Check führt direkt zum Eintragen mit Betrag', async () => {
  await feiernWeg();
  await page.evaluate(() => { location.hash = 'mehr'; });
  await page.click('text=Kauf-Check');
  await page.waitForSelector('.kaufcheck');
  await page.fill('.kaufcheck .betrag-eingabe', '50');
  await page.click('.kaufcheck .kat-chip >> nth=0');
  await page.waitForSelector('.kaufcheck .urteil, .kaufcheck .wirkung');
  const gekauft = page.locator('button:has-text("Gleich eintragen")');
  if (await gekauft.count()) {
    await gekauft.click();
    await page.waitForSelector('.blatt .betrag-eingabe');
    assert.equal(await page.inputValue('.blatt .betrag-eingabe'), '50');
  }
  await page.keyboard.press('Escape');
  await page.goBack().catch(() => {});
});

test('Zweites Gerät über den Einrichtungslink verbinden', async () => {
  const v = await page.evaluate(() => JSON.parse(localStorage.getItem('fz.verbindung')));
  const link = BASIS + '#verbinden=' + Buffer.from(JSON.stringify({ u: v.url, k: v.k })).toString('base64url');
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  beobachte(p2, 'PC');
  await p2.goto(link);
  await p2.waitForSelector('.held');
  assert.ok(!p2.url().includes('verbinden='), 'Schlüssel ist aus der Adresse entfernt');
  const v2 = await p2.evaluate(() => JSON.parse(localStorage.getItem('fz.verbindung')));
  assert.equal(v2.k, v.k);
  await feiernWeg(p2);
  await eintragen('8,88', 0, p2);
  await bis(async () => (await handyZeilen(8.88)).length === 1);
  await ctx2.close();
});

test('Kategorien: anlegen, ändern und direkt beim Eintragen anlegen', async () => {
  await feiernWeg();
  const kat = async (n) => (await blatt('Kategorien')).find((z) => z[0] === n);
  // Über Mehr → Kategorien und Budgets
  await page.evaluate(() => { location.hash = 'mehr'; });
  await page.click('text=Kategorien und Budgets');
  await page.waitForSelector('.kategorien-blatt');
  await page.click('.kategorien-blatt .btn.primaer');
  await page.waitForSelector('.kat-formular');
  // Ohne Angaben: Fehler, nichts gespeichert
  await page.click('.kat-formular .blatt-fuss .btn.primaer');
  assert.match(await page.textContent('.kat-formular'), /Bitte einen Namen eingeben/);
  await page.fill('.kat-formular input[maxlength="40"]', 'Lebensmittel');
  assert.match(await page.textContent('.kat-formular'), /gibt es schon/);
  await page.fill('.kat-formular input[maxlength="40"]', 'Kino & Konzerte');
  await page.click('.typ-knopf:has-text("Wunsch")');
  await page.fill('.kat-formular .eingabe-euro input', '25');
  assert.match(await page.textContent('.kat-formular .wirkung'), /Puffer im Plan danach/);
  await page.click('.kat-formular .blatt-fuss .btn.primaer');
  await toastMit(/Kino & Konzerte“ angelegt/);
  await bis(async () => { const z = await kat('Kino & Konzerte'); return z && z[1] === 'Wunsch' && Number(z[3]) === 25; });
  // Im Budget sichtbar, über die Kategorie ändern
  await page.evaluate(() => { location.hash = 'budget'; });
  await page.click('.kat-liste >> text=Kino & Konzerte');
  await page.click('text=Budget und Einstellungen ändern');
  await page.waitForSelector('.kat-formular');
  assert.equal(await page.locator('.kat-formular input[maxlength="40"]').count(), 0, 'Name ist beim Ändern fest');
  await page.fill('.kat-formular .eingabe-euro input', '30');
  await page.click('.typ-knopf:has-text("Wichtig")');
  await page.click('.kat-formular .blatt-fuss .btn.primaer');
  await toastMit(/gespeichert/);
  await bis(async () => { const z = await kat('Kino & Konzerte'); return z && z[1] === 'Wichtig' && Number(z[3]) === 30; });
  // Beim Eintragen eine neue Kategorie anlegen und gleich nutzen
  await page.evaluate(() => { location.hash = 'start'; });
  await page.waitForSelector('.held');
  await page.keyboard.press('n');
  await page.waitForSelector('.blatt .betrag-eingabe');
  await page.fill('.blatt .betrag-eingabe', '4,44');
  await page.click('.kat-chip.neu');
  await page.fill('.kat-formular.eingebettet input[maxlength="40"]', 'Kaffee unterwegs');
  await page.click('.kat-formular.eingebettet .typ-knopf:has-text("Wunsch")');
  await page.fill('.kat-formular.eingebettet .eingabe-euro input', '15');
  await page.click('.kat-formular.eingebettet .btn.primaer');
  await page.waitForSelector('.kat-chip.an:has-text("Kaffee unterwegs")');
  await page.click('.blatt-fuss .btn');
  await page.waitForSelector('.blatt', { state: 'detached' });
  await bis(async () => (await handyZeilen(4.44)).some((r) => r[4] === 'Kaffee unterwegs'));
  assert.ok(await kat('Kaffee unterwegs'));
});

test('Zweites Konto: verbinden, über Reiter wechseln, getrennte Daten, wieder trennen', async () => {
  await page.evaluate(() => { location.hash = 'mehr'; });
  await feiernWeg();
  assert.equal(await page.locator('.konto-reiter').count(), 0, 'mit einem Konto gibt es keine Reiter');
  await page.click('text=Weiteres Konto verbinden');
  await page.fill('.blatt input[type=url]', API);
  await page.click('.blatt button[type=submit]');
  assert.match(await page.textContent('.blatt [role=alert]'), /schon verbunden/);
  await page.fill('.blatt input[type=url]', API2);
  await page.click('.blatt button[type=submit]');
  await page.waitForSelector('.konto-reiter');
  await feiernWeg();
  const reiter = () => page.locator('.konto-reiter [role=tab]').allTextContents();
  assert.deepEqual(await reiter(), ['Mein Konto', 'Haushalt']);
  assert.equal(await page.getAttribute('.konto-reiter [role=tab] >> nth=1', 'aria-selected'), 'true');
  // Haushaltskonto: keine Urlaubskasse
  await page.evaluate(() => { location.hash = 'start'; });
  await page.waitForSelector('.held');
  assert.equal(await page.locator('.urlaub-mini').count(), 0);
  assert.equal(await page.locator('.unterm-strich').count(), 0, 'Unterm Strich nur im eigenen Konto');
  // Stattdessen: Haushaltsgeld des Monats
  await page.waitForSelector('.eingaenge .eingaenge-liste li');
  assert.match(await page.textContent('.eingaenge .karten-titel'), /^Haushaltsgeld im /);
  // Ein Eintrag im Haushaltskonto landet nur in dessen Tabelle
  await eintragen('6,66', 0);
  await bis(async () => (await blatt2('Buchungen')).filter((r) => r[5] === 'Handy' && Math.abs(Number(r[1]) + 6.66) < 0.001).length === 1);
  assert.equal((await handyZeilen(6.66)).length, 0, 'nichts in der Tabelle des ersten Kontos');
  await feiernWeg();
  // Wechsel zurück: Urlaubskasse ist wieder da, der Eintrag nicht
  await bis(async () => (await page.locator('.toast').count()) === 0 || true);
  await page.click('.konto-reiter [role=tab] >> nth=0');
  await page.waitForSelector('.urlaub-mini');
  assert.equal(await page.locator('.eingaenge').count(), 0, 'privates Konto zeigt kein Haushaltsgeld');
  assert.equal(await page.getAttribute('.konto-reiter [role=tab] >> nth=0', 'aria-selected'), 'true');
  const k = await page.evaluate(() => ({ konten: JSON.parse(localStorage.getItem('fz.konten')), aktiv: JSON.parse(localStorage.getItem('fz.aktiv')) }));
  assert.equal(k.konten.length, 2);
  assert.equal(k.aktiv, '');
  assert.equal(k.konten[1].art, 'haushalt');
  // Nach einem Neustart sind beide Konten noch da, vorn bleibt das zuletzt gewählte
  await page.click('.konto-reiter [role=tab] >> nth=1');
  await bis(async () => (await page.locator('.urlaub-mini').count()) === 0);
  await page.reload();
  await page.waitForSelector('.held');
  assert.deepEqual(await reiter(), ['Mein Konto', 'Haushalt']);
  assert.equal(await page.getAttribute('.konto-reiter [role=tab] >> nth=1', 'aria-selected'), 'true');
  assert.equal(await page.locator('.urlaub-mini').count(), 0);

  // Ein anderes Gerät hat nur das erste Konto und bekommt das Haushaltskonto per Link dazu
  const v2 = await page.evaluate((id) => JSON.parse(localStorage.getItem('fz.verbindung.' + id)), k.konten[1].id);
  const v1 = await page.evaluate(() => JSON.parse(localStorage.getItem('fz.verbindung')));
  const link = (v) => BASIS + '#verbinden=' + Buffer.from(JSON.stringify({ u: v.url, k: v.k })).toString('base64url');
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p3 = await ctx3.newPage();
  beobachte(p3, 'Gerät 3');
  await p3.goto(link(v1));
  await p3.waitForSelector('.held');
  await feiernWeg(p3);
  await p3.goto(link(v2));
  await p3.waitForSelector('.konto-reiter');
  await toastMit(/Weiteres Konto verbunden/, p3);
  // Der Name kommt mit dem ersten Laden aus der Tabelle
  await bis(async () => (await p3.locator('.konto-reiter [role=tab]').allTextContents()).join('|') === 'Mein Konto|Haushalt');
  assert.ok(!p3.url().includes('verbinden='));
  // Derselbe Link noch einmal: kein drittes Konto
  await p3.goto(link(v2));
  await p3.waitForSelector('.konto-reiter');
  assert.equal(await p3.locator('.konto-reiter [role=tab]').count(), 2);
  await ctx3.close();

  // Teilen: eine comdirect-Datei landet im Konto, das zuletzt comdirect importiert hat, auch wenn gerade das andere vorn ist
  await page.click('.konto-reiter [role=tab] >> nth=0');
  await page.waitForSelector('.urlaub-mini');
  await page.evaluate(() => {
    const k = JSON.parse(localStorage.getItem('fz.konten'));
    k[0].bank = 'commerzbank'; k[1].bank = 'comdirect';
    localStorage.setItem('fz.konten', JSON.stringify(k));
  });
  const comdirect = ['"Umsätze Girokonto";"Zeitraum: 30 Tage";', '"Neuer Kontostand";"1.234,56 EUR";', '',
    '"Buchungstag";"Wertstellung (Valuta)";"Vorgang";"Buchungstext";"Umsatz in EUR";',
    '"18.12.2026";"18.12.2026";"Kartenverfügung";" Buchungstext: TESTMARKT TEILEN Ref. T1/1";"-12,34";', ''].join('\r\n');
  const status = await page.evaluate(async (text) => {
    const fd = new FormData();
    fd.append('datei', new File([text], 'umsaetze_test.csv', { type: 'text/csv' }));
    const r = await fetch('./teilen', { method: 'POST', body: fd });
    const abgelegt = await (await caches.open('geteilt')).match('./geteilt');
    return { ok: r.ok, umgeleitet: r.redirected, abgelegt: abgelegt ? await abgelegt.text() : '' };
  }, comdirect);
  assert.ok(status.ok && status.abgelegt.includes('TESTMARKT TEILEN'), JSON.stringify(status).slice(0, 200));
  // Das Netz setzt beim Einlesen zweimal aus: Die Datei darf nicht verloren gehen
  let aussetzer = 0;
  const wacklig = (route) => (JSON.parse(route.request().postData() || '{}').a === 'importBasis' && aussetzer++ < 2 ? route.abort('connectionreset') : route.continue());
  await page.route('**/macros/**', wacklig);
  // Die Seite zeichnet absichtlich spät: Die Datei darf nicht bei der Importseite des alten Kontos hängen bleiben
  await page.addInitScript(() => { if (location.search.includes('geteilt')) window.requestAnimationFrame = () => 0; });
  await page.goto(BASIS + '?geteilt=1#import');
  await page.click('button:has-text("Nochmal versuchen mit „umsaetze_test.csv“")');
  await page.waitForSelector('.import-ziel');
  assert.equal(aussetzer, 3, 'einmal von selbst wiederholt, dann auf Knopfdruck');
  await page.unroute('**/macros/**', wacklig);
  assert.match(await page.textContent('.import-ziel'), /comdirect-Auszug · wird in Haushalt importiert/);
  assert.equal(await page.getAttribute('.konto-reiter [role=tab] >> nth=1', 'aria-selected'), 'true');
  assert.ok(!page.url().includes('geteilt'), 'Adresse aufgeräumt');
  assert.equal(await page.inputValue('.seite.import input[inputmode=decimal]'), '1234,56');
  // Reiter wechseln, während die Vorschau offen ist: Sie darf nicht ins andere Konto mitwandern
  await page.click('.konto-reiter [role=tab] >> nth=0');
  await page.waitForSelector('.ablage');
  assert.equal(await page.locator('.import-ziel').count(), 0, 'Vorschau gehört zum Haushalt und ist weg');
  // Nur den Kontostand abgleichen, ohne Datei
  const soll = Math.round((await page.evaluate(() => JSON.parse(localStorage.getItem('fz.daten')).kz.kontostand_bank.w)) * 100) / 100 + 1000;
  await page.fill('.kontostand-karte input', String(soll).replace('.', ','));
  await page.click('.kontostand-karte button');
  await toastMit(/Differenz zur Bank/);
  assert.equal((await blatt('Einstellungen'))[7][1], soll);
  await page.click('.konto-reiter [role=tab] >> nth=1');
  await page.waitForSelector('.ablage');
  // Ohne Datei: verständlicher Hinweis statt Absturz
  await page.goto(BASIS + '?geteilt=1#import');
  await toastMit(/nicht angekommen/);
  assert.equal(await page.getAttribute('.konto-reiter [role=tab] >> nth=1', 'aria-selected'), 'true');

  // Haushaltskonto auf diesem Gerät wieder trennen: das erste Konto bleibt
  await page.evaluate(() => { location.hash = 'mehr'; });
  await page.click('text=„Haushalt“ trennen');
  await page.click('.frage-zeile .btn.gefahr');
  await page.waitForSelector('.held');
  assert.equal(await page.locator('.konto-reiter').count(), 0);
  await page.waitForSelector('.urlaub-mini');
  await feiernWeg();
  const danach = await page.evaluate(() => Object.keys(localStorage).filter((x) => x.startsWith('fz.')).sort());
  assert.ok(danach.includes('fz.verbindung') && !danach.some((x) => /^fz\.(verbindung|daten|warteschlange|gefeiert)\.k/.test(x)), danach.join(','));
});

test('Darstellung hell, dunkel, automatisch', async () => {
  await page.evaluate(() => { location.hash = 'mehr'; });
  await page.click('button:has-text("Dunkel")');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await page.click('button:has-text("Hell")');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'light');
  await page.click('button:has-text("Automatisch")');
  assert.equal(await page.getAttribute('html', 'data-theme'), null);
});

test('Neue Version: Hinweis erscheint und „Neu laden“ aktiviert sie', async () => {
  await page.evaluate(() => { location.hash = 'start'; });
  await steuer('swZusatz=test-' + Date.now());
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await page.waitForSelector('text=Eine neue Version ist da.', { timeout: 15000 });
  const alt = await page.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL);
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('.banner >> text=Neu laden')]);
  await page.waitForSelector('.held');
  assert.equal(await page.locator('text=Eine neue Version ist da.').count(), 0);
  const waiting = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  assert.equal(waiting, false);
  assert.ok(alt);
  await steuer('swZusatz=');
});

test('App kommt nach vorn: frische Zahlen sofort, auch wenn ein alter Abruf hängt', async () => {
  // Ein Update aus den Tests davor erst übernehmen, sonst lädt die Seite mittendrin neu
  await page.goto(BASIS + '#start');
  await page.waitForSelector('.held');
  const swLage = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); return r.waiting ? 'wartet' : r.installing ? 'laedt' : 'ruhig'; }).catch(() => 'laedt');
  await bis(async () => {
    const lage = await swLage();
    if (lage === 'wartet') await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))).catch(() => {});
    if (lage !== 'ruhig') { await page.waitForTimeout(700); return false; }
    return true;
  }, 20000);
  await page.waitForSelector('.held');
  const stand = () => page.evaluate(() => JSON.parse(localStorage.getItem('fz.daten')).stand);
  const nachVorn = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(2600);
  const a = await stand();
  await nachVorn();
  await bis(async () => (await stand()) !== a, 5000);
  // Abruf hängt (Handy war im Schlaf): Beim Zurückkehren nicht darauf warten, sondern neu fragen
  await steuer('verzoegerung=25000');
  await page.waitForTimeout(2200);
  const b = await stand();
  await nachVorn();
  await page.waitForTimeout(8300);
  await steuer('verzoegerung=0');
  assert.equal(await stand(), b);
  await nachVorn();
  await bis(async () => (await stand()) !== b, 5000);
});

test('Neue Version beim Öffnen: wird von selbst übernommen, aber nie mitten in einer Eingabe', async () => {
  await steuer('swZusatz=auto-' + Date.now());
  // mitten in der Eingabe: nur anbieten
  await page.keyboard.press('n');
  await page.waitForSelector('.blatt .betrag-eingabe');
  await page.fill('.blatt .betrag-eingabe', '12');
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await bis(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(1200);
  assert.equal(await page.inputValue('.blatt .betrag-eingabe'), '12');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.blatt', { state: 'detached' });
  // danach in den Vordergrund geholt: übernimmt die neue Fassung ohne Knopf
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))]);
  await page.waitForSelector('.held');
  assert.equal(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), false);
  await steuer('swZusatz=');
});

test('Früher angelegtes Konto nur auf diesem Gerät: läuft weiter, sichern, löschen, wieder einlesen', async () => {
  const k = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, acceptDownloads: true });
  const p = await k.newPage();
  beobachte(p, 'Eigenes');
  const fremd = [];
  // Zuerst wie bei der Partnerin: Das Gerät hat schon ein geteiltes Konto
  const v = await page.evaluate(() => localStorage.getItem('fz.verbindung'));
  await p.goto(BASIS);
  await p.evaluate((x) => localStorage.setItem('fz.verbindung', x), v);
  await p.reload();
  await p.waitForSelector('.held');
  await feiernWeg(p);
  if (FOTOS) await p.screenshot({ path: path.join(FOTOS, 'eigenes-0.png') });
  // Neue Konten nur auf diesem Gerät gibt es nicht mehr, ein früher angelegtes kommt über seine Sicherung
  assert.equal(await p.locator('text=Eigenes Konto').count(), 0);
  const alt = await p.evaluate(async () => {
    const L = await import('./js/lokal.js');
    L.lokalAnlegen('alt', { name: 'Meins', kontostand: 812.4, einkommen: 1600, beginn: 1, sparen: 100, budgets: { 'Wohnen & Haushalt': 500, Lebensmittel: 250 } }, 'uid-test');
    const t = L.lokalSicherung('alt'); L.lokalLoeschen('alt'); return t;
  });
  await p.evaluate(() => { location.hash = 'mehr'; });
  await p.click('text=Weiteres Konto verbinden');
  await p.click('.blatt button:has-text("Sicherung einlesen")');
  await p.setInputFiles('.blatt input[type=file]', { name: 'alt.json', mimeType: 'application/json', buffer: Buffer.from(alt) });
  await p.waitForSelector('.konto-knopf.an:has-text("Meins")');
  await feiernWeg(p);
  await p.waitForSelector('.konto-knopf.an:has-text("Meins")');
  // Ab jetzt darf aus diesem Konto nichts ins Netz gehen
  p.on('request', (r) => { if (!r.url().startsWith(BASIS) && !r.url().startsWith('blob:')) fremd.push(r.url()); });
  await eintragen('13,37', 0, p);
  await bis(async () => (await p.textContent('.held-fuss')).includes('799,03'));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForTimeout(400);
  await feiernWeg(p);
  assert.equal(await p.locator('text=passt nicht zur Bank').count(), 0);
  if (FOTOS) { await p.waitForTimeout(6000); await p.screenshot({ path: path.join(FOTOS, 'eigenes-3.png'), fullPage: true }); }
  // Neustart: alles noch da
  await p.reload();
  await p.waitForSelector('.konto-knopf.an:has-text("Meins")');
  assert.match(await p.textContent('.held-fuss'), /799,03/);
  for (const r of ['budget', 'ziele', 'buchungen', 'verlauf', 'import', 'mehr']) { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(250); assert.ok(await p.locator('.seite').count(), r); if (FOTOS) await p.screenshot({ path: path.join(FOTOS, `eigenes-${r}.png`), fullPage: true }); }
  assert.equal(await p.locator('.menue-eintrag:has-text("Gerät verbinden")').count(), 0, 'kein QR-Code für dieses Konto');
  assert.equal(await p.locator('.konto-plus').count(), 1);
  await p.click('.konto-plus');
  await p.waitForSelector('.blatt input[type=url]');
  if (FOTOS) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(FOTOS, 'plus.png') }); }
  await p.keyboard.press('Escape');
  await p.waitForSelector('.blatt', { state: 'detached' });
  // Sichern
  await p.click('.menue-eintrag:has-text("Sichern und umziehen")');
  if (FOTOS) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(FOTOS, 'eigenes-sicherung.png') }); }
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Jetzt als Datei sichern")')]);
  const datei = await dl.path();
  assert.match(dl.suggestedFilename(), /^Finanzen-Sicherung-\d{4}-\d\d-\d\d\.json$/);
  assert.deepEqual(fremd, []);
  // Einstellen
  await p.keyboard.press('Escape');
  await p.waitForSelector('.blatt', { state: 'detached' });
  await p.click('.menue-eintrag:has-text("Konto einstellen")');
  await p.locator('.blatt label.feld:has-text("Name") input').fill('Privat');
  await p.click('.blatt button[type=submit]');
  await p.waitForSelector('.konto-knopf.an:has-text("Privat")');
  // Auf dem ersten Gerät ist davon nichts zu sehen, auch nicht in der Tabelle
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some((x) => x.startsWith('fz.lokal'))), false);
  assert.equal((await handyZeilen(13.37)).length, 0);
  // Kontoauszug der ING in das eigene Konto: Kontostand kommt aus der Datei
  const h = new Date(), tag = (n) => { const d = new Date(h.getFullYear(), h.getMonth(), h.getDate() - n); return [d.getDate(), d.getMonth() + 1].map((x) => String(x).padStart(2, '0')).join('.') + '.' + d.getFullYear(); };
  const ing = ['Umsatzanzeige;Datei erstellt am: ' + tag(0) + ' 10:00', '', 'IBAN;DE00', 'Kontoname;Girokonto', 'Bank;ING', 'Kunde;Erika Beispiel', 'Zeitraum;x', 'Saldo;700,00;EUR', '', 'Sortierung;Datum absteigend', '', 'Hinweis', '',
    'Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Saldo;Währung;Betrag;Währung',
    `${tag(0)};${tag(0)};Laden X;Lastschrift;Einkauf;700,00;EUR;-13,37;EUR`, `${tag(3)};${tag(3)};Vermieter;Überweisung;Miete;713,37;EUR;-500,00;EUR`].join('\n');
  await p.evaluate(() => { location.hash = 'import'; });
  await p.setInputFiles('.seite.import input[type=file]', { name: 'Umsatzanzeige.csv', mimeType: 'text/csv', buffer: Buffer.from(ing, 'latin1') });
  await p.waitForSelector('.import-ziel');
  assert.match(await p.textContent('.import-ziel'), /ING-Auszug · wird in Privat importiert/);
  assert.deepEqual((await p.locator('.kennzahl b').allTextContents()).map(Number), [2, 0, 1]);
  await p.click('button:has-text("Buchungen importieren")');
  await p.waitForSelector('.import-fertig');
  await feiernWeg(p);
  await p.evaluate(() => { location.hash = 'start'; });
  await bis(async () => (await p.textContent('.held-fuss')).includes('700,00'));
  assert.equal(await p.locator('text=passt nicht zur Bank').count(), 0);
  assert.deepEqual(fremd, []);
  await p.evaluate(() => { location.hash = 'mehr'; });
  // Löschen räumt alles weg, das andere Konto bleibt
  await p.click('button:has-text("„Privat“ löschen")');
  await p.click('.frage-zeile .btn.gefahr');
  await p.waitForSelector('.konto-reiter', { state: 'detached' });
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((x) => x.startsWith('fz.lokal') || /^fz\..+\.k/.test(x))), []);
  // Einlesen auf einem ganz neuen Gerät
  const k2 = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const q = await k2.newPage();
  beobachte(q, 'Umzug');
  await q.goto(BASIS);
  if (FOTOS) await q.screenshot({ path: path.join(FOTOS, 'start-neu.png'), fullPage: true });
  await q.click('button:has-text("Sicherung einlesen")');
  await q.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  assert.match(await q.textContent('.feld-fehler'), /keine Sicherung/);
  await q.setInputFiles('input[type=file]', { name: 's.json', mimeType: 'application/json', buffer: fs.readFileSync(datei) });
  await q.waitForSelector('.held');
  assert.match(await q.textContent('.held-fuss'), /799,03/);
  await k2.close();
  await k.close();
});

test('Gemeinsames Urlaubskonto: zwei Geräte, eine Kasse, sonst nichts sichtbar', async () => {
  const geraet = async (name) => { const k = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 }); const p = await k.newPage(); beobachte(p, name); return [k, p]; };
  const foto = async (p, name) => { if (FOTOS) { await p.waitForTimeout(700); await p.screenshot({ path: path.join(FOTOS, `urlaub-${name}.png`), fullPage: true }); } };
  const stand = async (p) => (await p.textContent('.held-zahl')).replace(/\s/g, ' ');
  const [k1, p1] = await geraet('Urlaub 1');
  // Erstes Gerät: hat schon zwei Konten und nimmt den Urlaub als dritten Reiter dazu
  await p1.goto(BASIS);
  await p1.evaluate((v) => localStorage.setItem('fz.verbindung', v), await page.evaluate(() => localStorage.getItem('fz.verbindung')));
  await p1.reload();
  await p1.waitForSelector('.held');
  await feiernWeg(p1);
  await p1.evaluate(() => { location.hash = 'mehr'; });
  await p1.click('text=Weiteres Konto verbinden');
  await p1.fill('.blatt input[type=url]', API3);
  await p1.click('.blatt button[type=submit]');
  await p1.waitForSelector('.konto-knopf.an:has-text("Urlaub")');
  await p1.waitForTimeout(500);
  await feiernWeg(p1);
  await p1.evaluate(() => { location.hash = 'start'; });
  await p1.waitForSelector('.held-knoepfe');
  assert.equal(await p1.locator('.mission, .chip-serie').count(), 0);
  await foto(p1, '1-leer');
  // Geld, das schon da ist
  await p1.click('button:has-text("Kontostand übernehmen")');
  await p1.fill('.kontostand-zeile input', '250');
  await p1.click('.kontostand-zeile button:has-text("Übernehmen")');
  await toastMit(/Kontostand übernommen: 250,00/, p1);
  await p1.evaluate(() => { location.hash = 'start'; });
  await bis(async () => /250/.test(await stand(p1)));
  await p1.waitForTimeout(600);
  await feiernWeg(p1);
  // Ziel
  await p1.click('.held-hinweis:has-text("Ziel festlegen")');
  await p1.fill('.blatt .betrag-eingabe', '1000');
  await p1.click('.blatt-fuss .btn');
  await p1.waitForSelector('.held-sub:has-text("750")');
  // Einzahlung
  await p1.click('.held-knoepfe .btn:has-text("Einzahlung")');
  await p1.fill('.blatt .betrag-eingabe', '100');
  if (FOTOS) { await p1.waitForTimeout(500); await p1.screenshot({ path: path.join(FOTOS, 'urlaub-2-einzahlen.png') }); }
  await p1.click('.blatt .kat-chip:has-text("Von Alex")');
  await p1.click('.blatt-fuss .btn');
  await bis(async () => /350/.test(await stand(p1)));
  // Einladung: genau dieses Konto, sonst keins
  await p1.waitForTimeout(500);
  await feiernWeg(p1);
  const v3 = await p1.evaluate(() => { const id = JSON.parse(localStorage.getItem('fz.aktiv')); const v = JSON.parse(localStorage.getItem('fz.verbindung.' + id)); return JSON.stringify({ u: v.url, k: v.k }); });
  const link = BASIS + '#verbinden=' + Buffer.from(v3).toString('base64url');
  const [k2, p2] = await geraet('Urlaub 2');
  await p2.goto(link);
  await p2.waitForSelector('.held-knoepfe');
  await bis(async () => /350/.test(await stand(p2)));
  assert.equal(await p2.locator('.konto-reiter').count(), 0, 'das andere Gerät sieht nur den Urlaub');
  await feiernWeg(p2);
  await p2.click('.held-knoepfe .btn:has-text("Einzahlung")');
  await p2.fill('.blatt .betrag-eingabe', '200');
  await p2.click('.blatt .kat-chip:has-text("Von Kim")');
  await p2.click('.blatt-fuss .btn');
  await bis(async () => /550/.test(await stand(p2)));
  await bis(async () => (await p2.evaluate(() => localStorage.getItem('fz.warteschlange') || '[]')) === '[]');
  await p2.waitForTimeout(500);
  await feiernWeg(p2);
  // Kommt auf dem ersten Gerät an, sobald die App nach vorn geholt wird
  await p1.waitForTimeout(2100);
  await p1.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await bis(async () => /550/.test(await stand(p1)));
  await p1.waitForTimeout(500);
  await feiernWeg(p1);
  assert.match(await p1.textContent('.einzahlungen'), /Von Kim200,00.*Von Alex100,00.*250,00/s);
  // Ausgabe
  await eintragen('80,50', 0, p1);
  await bis(async () => /470|469/.test(await stand(p1)));
  await p1.waitForTimeout(6000);
  await feiernWeg(p1);
  await foto(p1, '3-start');
  for (const r of ['budget', 'ziele', 'mehr', 'verlauf', 'buchungen', 'import']) { await p1.evaluate((x) => { location.hash = x; }, r); await p1.waitForTimeout(300); assert.ok(await p1.locator('.seite').count(), r); await foto(p1, '4-' + r); }
  await p1.evaluate(() => { location.hash = 'budget'; });
  assert.match(await p1.textContent('.nav-knopf >> nth=1'), /Kasse/);
  assert.equal(await p1.locator('text=wartet auf Bank').count(), 0);
  // Eigene Kategorie: ohne Budget und Wichtigkeit
  await p1.click('.budget-knoepfe .btn:has-text("Kategorien")');
  await p1.click('.blatt .btn:has-text("Neue Kategorie")');
  assert.equal(await p1.locator('.blatt .eingabe-euro').count(), 0);
  await foto(p1, '5-kategorie');
  await p1.fill('.blatt input.eingabe >> nth=0', 'Mietwagen');
  await p1.click('.blatt .typ-knopf:has-text("Ausgabe")');
  await p1.click('.blatt-fuss .btn');
  await p1.waitForSelector('.kat-zeile-name:has-text("Mietwagen")');
  // Eigene Kopie der App unter anderer Adresse: Link einfügen statt QR-Code scannen
  const [k3, p3] = await geraet('Urlaub 3');
  await p3.goto(BASIS);
  await p3.fill('input[type=url]', 'https://jemand.example/app/#verbinden=kaputt');
  await p3.click('button[type=submit]');
  await p3.waitForSelector('#einrichtung-fehler:has-text("unvollständig")');
  await p3.fill('input[type=url]', 'https://jemand.example/app/#verbinden=' + link.split('#verbinden=')[1]);
  await p3.click('button[type=submit]');
  await p3.waitForSelector('.held-knoepfe');
  await bis(async () => /470|469/.test(await stand(p3)));
  await k1.close(); await k2.close(); await k3.close();
});

test('Installierbar (Manifest und Offline-Speicher)', async () => {
  const cdp = await ctx.newCDPSession(page);
  const { errors } = await cdp.send('Page.getAppManifest');
  assert.deepEqual(errors, []);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors, []);
});

test('Ladezeit', async () => {
  const kalt = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const p = await kalt.newPage();
  const cdp = await kalt.newCDPSession(p);
  // langsames Handy-Netz und gedrosselte CPU nachstellen
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const v = await page.evaluate(() => localStorage.getItem('fz.verbindung'));
  await p.goto(BASIS);
  await p.evaluate((v) => localStorage.setItem('fz.verbindung', v), v);
  const t0 = Date.now();
  await p.reload();
  await p.waitForSelector('.held', { timeout: 30000 });
  const erstes = Date.now() - t0;
  await p.evaluate(() => navigator.serviceWorker.ready);
  const t1 = Date.now();
  await p.reload();
  await p.waitForSelector('.held', { timeout: 30000 });
  const zweites = Date.now() - t1;
  console.log(`Ladezeit (3G, CPU/4): erster Start ${erstes} ms, wiederholter Start ${zweites} ms`);
  assert.ok(zweites < 4000, 'wiederholter Start unter 4 s');
  await kalt.close();
});

test('Keine Fehler in der Konsole', () => {
  assert.deepEqual(meldungen, []);
});
