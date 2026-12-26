// Konto nur auf diesem Gerät: Anlegen, Rechnen, Import, Sicherung. Erfundene Zahlen.
import test from 'node:test';
import assert from 'node:assert/strict';

let speicher = {}, voll = false;
globalThis.localStorage = {
  getItem: (k) => (k in speicher ? speicher[k] : null), removeItem: (k) => { delete speicher[k]; },
  setItem: (k, v) => { if (voll) throw new Error('QuotaExceeded'); speicher[k] = String(v); }
};
const L = await import('../js/lokal.js');
const { modell, plusTage, plusMonate } = await import('../js/logic.js');
const { plan, fertig } = await import('../js/import.js');

const Echt = Date;
function datumStellen(iso) {
  const t = new Echt(iso + 'T12:00:00').getTime();
  globalThis.Date = class extends Echt { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } };
}
const neu = (mehr = {}) => { speicher = {}; voll = false; L.lokalAnlegen('a', { name: 'Test', kontostand: 500, einkommen: 1500, beginn: 1, sparen: 50, budgets: { 'Wohnen & Haushalt': 600, Lebensmittel: 200 }, ...mehr }, 'uid1'); };
const tu = (aktion, q) => L.lokalAnfrage('a', aktion, q);
const eintrag = (n, betrag, kategorie, datum, art = 'Karte') => tu('eintragen', { e: { id: `H-test-${n}`, datum, betrag, art, kategorie, notiz: '' } });
const mod = () => modell(L.lokalDaten('a'));
const de = (iso) => iso.split('-').reverse().join('.');
const csv = (zeilen) => 'Buchungstag;Wertstellung;Umsatzart;Buchungstext;Betrag;Währung\n' + zeilen.map(([d, t, b]) => `${de(d)};${de(d)};Lastschrift;${t};${String(b).replace('.', ',')};EUR`).join('\n');
async function importiere(zeilen, kontostand = null) {
  const { basis } = await tu('importBasis');
  const p = plan({ text: csv(zeilen), basis });
  const info = (await tu('importieren', { zeilen: fertig(p, {}).zeilen, zusammen: p.zusammen, regeln: [], kontostand, zugeordnet: 0 })).info;
  return { ...info, doppelt: p.doppelt };
}

test('Anfang am Monatsersten: Plan gilt sofort und die Rechnung geht auf', async () => {
  datumStellen('2027-03-02');
  neu();
  assert.equal(mod().planAktiv, true);
  assert.equal(mod().budget.monat, 1500 - 600 - 50);
  assert.equal(mod().frei, 1500 - 600 - 50 - 200);
  await eintrag('1', 30, 'Lebensmittel', '2027-03-02');
  const m = mod();
  assert.deepEqual([m.kontostand, m.budget.jetzt, m.alltag.rest], [470, 820, 170]);
  // Derselbe Eintrag noch einmal gesendet zählt nicht doppelt
  assert.equal((await eintrag('1', 30, 'Lebensmittel', '2027-03-02')).info.doppelt, true);
  assert.equal(mod().kontostand, 470);
  // Sparen über das Formular ist kein Alltagsgeld
  await eintrag('2', 50, 'Urlaubskasse', '2027-03-02');
  assert.deepEqual([mod().urlaub.stand, mod().alltag.rest, mod().budget.jetzt], [50, 170, 820]);
  // Ohne Kontoauszug keine Meldung „wartet auf Bank“ und keine Differenz
  assert.equal(mod().hinweise.length, 0);
});

test('Anfang mitten im Monat: bis zum nächsten Monat zählt der Kontostand, dann der Plan', async () => {
  datumStellen('2027-03-26');
  neu();
  let m = mod();
  assert.deepEqual([m.planAktiv, m.frei, m.tageRest, m.abschluss], [false, 500, 6, null]);
  // Einkommen am 28. gehört schon zum April und macht den Rest-März nicht reicher
  await eintrag('1', 1500, 'Einkommen', '2027-03-26', 'Einnahme');
  m = mod();
  assert.deepEqual([m.kontostand, m.frei, m.einnahmen], [2000, 500, 0]);
  datumStellen('2027-04-01');
  m = mod();
  assert.deepEqual([m.planAktiv, m.einnahmen, m.budget.monat], [true, 1500, 850]);
});

test('Monatsbeginn am 25.: Einkommen am 23. zählt für den neuen Monat', async () => {
  datumStellen('2027-03-23');
  neu({ beginn: 25 });
  await eintrag('1', 1500, 'Einkommen', '2027-03-23', 'Einnahme');
  assert.equal(mod().buchungen[0].bm, '2027-03-25');
  assert.equal(mod().monatStart, '2027-02-25');
});

test('Erster Kontoauszug: Stand der Bank gilt, Einträge verbinden sich, zweiter Import ohne Doppelte', async () => {
  datumStellen('2027-03-10');
  neu();
  await eintrag('1', 20, 'Lebensmittel', '2027-03-09');
  await eintrag('2', 5, 'Lebensmittel', '2027-02-20');
  const zeilen = [['2027-03-01', 'Vermieter Miete', -600], ['2027-03-09', 'REWE Markt', -20], ['2027-03-03', 'Neuer Laden', -10]];
  const info = await importiere(zeilen, 480);
  assert.deepEqual([info.neu, info.zusammen, info.doppelt], [3, 1, 0]);
  let m = mod();
  assert.equal(m.kontostand, 480);
  assert.match(m.abgleichText, /^stimmt/);
  assert.equal(m.unbekannt, 2);
  assert.equal(m.kategorien.find((k) => k.kategorie === 'Lebensmittel').ist, 20);
  assert.equal(m.planAktiv, true);
  const zwei = await importiere([...zeilen, ['2027-03-10', 'REWE Markt', -8]], 470);
  assert.deepEqual([zwei.neu, zwei.doppelt], [1, 3]);
  m = mod();
  assert.equal(m.kontostand, 472);
  assert.match(m.abgleichText, /Differenz zur Bank: 2,00/);
  // Differenz ausdrücklich übernehmen
  const r = await tu('importieren', { kontostand: 470, uebernehmen: true });
  assert.equal(r.info.angepasst, -2);
  assert.equal(mod().kontostand, 470);
  assert.match(mod().abgleichText, /^stimmt/);
});

test('Ohne Kontoauszug: Kontostand aus der Bank-App wird übernommen', async () => {
  datumStellen('2027-03-10');
  neu();
  await eintrag('1', 20, 'Lebensmittel', '2027-03-10');
  const r = await tu('importieren', { kontostand: 465.5 });
  assert.equal(r.info.angepasst, -14.5);
  assert.equal(mod().kontostand, 465.5);
});

test('Kategorien, Zuordnen, Konto einstellen, Abschluss', async () => {
  datumStellen('2027-03-10');
  neu();
  await tu('kategorie', { name: 'Haustier', typ: 'Wichtig', budget: 30, formular: true });
  await assert.rejects(tu('kategorie', { name: 'haustier', typ: 'Wichtig', budget: 30 }), /gibt es schon/);
  await assert.rejects(tu('kategorie', { alt: 'Urlaubskasse', typ: 'Wunsch', budget: 30 }), /nicht ändern/);
  await eintrag('1', 12, 'Haustier', '2027-03-10');
  await tu('zuordnen', { id: 'H-test-1', kategorie: 'Geschenke' });
  assert.equal(mod().buchungen[0].kategorie, 'Geschenke');
  await tu('konto', { name: 'Neu', beginn: 15, sparen: 80 });
  assert.deepEqual([mod().konto.name, mod().monatStart, mod().urlaub.grund], ['Neu', '2027-02-15', 80]);
  await assert.rejects(tu('konto', { name: 'Neu', beginn: 5, sparen: 80 }));
  await tu('abschluss', { monat: '2027-02-15', kontostand: 300 });
  await tu('loeschen', { id: 'H-test-1' });
  assert.equal(mod().buchungen.length, 0);
});

test('Sicherung: vollständig hin und zurück, fremde und kaputte Dateien werden abgelehnt', async () => {
  datumStellen('2027-03-10');
  neu();
  await eintrag('1', 20, 'Lebensmittel', '2027-03-10');
  await importiere([['2027-03-01', 'Vermieter Miete', -600]], 480);
  const vorher = L.lokalDaten('a');
  const datei = L.lokalSicherung('a');
  L.lokalEinspielen('b', L.sicherungLesen(datei));
  const nachher = L.lokalDaten('b');
  nachher.einstellungen.konto.sicherung = '';
  assert.deepEqual(nachher, vorher);
  for (const x of ['', 'abc', '{}', '{"app":"finanzen","art":"sicherung","version":1,"konto":{}}', datei.replace('"betrag":-20', '"betrag":"x"')]) assert.throws(() => L.sicherungLesen(x), /keine Sicherung/);
  assert.throws(() => L.sicherungLesen(datei.replace('"version":1', '"version":2')), /neueren Fassung/);
});

test('Voller Speicher: Fehler statt stillem Verlust, alter Stand bleibt', async () => {
  datumStellen('2027-03-10');
  neu();
  voll = true;
  await assert.rejects(eintrag('1', 20, 'Lebensmittel', '2027-03-10'), /Speicher dieses Geräts ist voll/);
  voll = false;
  assert.equal(mod().kontostand, 500);
});

test('Über ein Jahr: jeder Tag rechnet, Monate schließen lückenlos an', () => {
  for (const beginn of [1, 10, 25, 28]) {
    datumStellen('2027-01-01');
    neu({ beginn });
    let vorher = null;
    for (let i = 0; i < 400; i++) {
      const tag = plusTage('2027-01-01', i);
      datumStellen(tag);
      const m = mod();
      assert.ok(m.monatStart <= tag && tag <= m.monatEnde, `${beginn} ${tag}`);
      if (vorher && vorher !== m.monatStart) assert.equal(m.monatStart, plusMonate(vorher, 1));
      vorher = m.monatStart;
    }
  }
});
