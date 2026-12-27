// Tests der Rechenlogik mit erfundenen Zahlen (keine echten Kontodaten).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  budgetmonat, bmEnde, bmName, bmKurz, bmZeitraum, plusTage, tageZwischen, betragAusEingabe, zahlAusEingabe,
  katStatus, rang, serie, kalender, spielstand, modell, wirkung, zielKategorien, eingabeKategorien, neueId,
  eur, eur0, vorzeichen, tagLabel, wannText, abschlussFaellig, termineBauen, geldeingaenge, untermStrich, kalkulation, ueberzogen, antwortVeraltet, hinweiseBauen, einnahmenErwartet, monatsBudget
} from '../js/logic.js';

const nb = (s) => s.replace(/\u00a0|\u202f/g, ' ');

test('Budgetmonat: Stichtag 23, Übergangsgeld zählt ab dem 18. schon zum neuen Monat', () => {
  assert.equal(budgetmonat('2026-12-20', ''), '2026-11-23');
  assert.equal(budgetmonat('2026-12-22', ''), '2026-11-23');
  assert.equal(budgetmonat('2026-12-23', ''), '2026-12-23');
  assert.equal(budgetmonat('2026-12-31', ''), '2026-12-23');
  assert.equal(budgetmonat('2027-01-05', ''), '2026-12-23');
  assert.equal(budgetmonat('2026-01-05', ''), '2025-12-23');
  assert.equal(budgetmonat('2026-12-18', 'Übergangsgeld'), '2026-12-23');
  assert.equal(budgetmonat('2026-12-15', 'Übergangsgeld'), '2026-12-23');
  assert.equal(budgetmonat('2026-12-14', 'Übergangsgeld'), '2026-11-23');
  const beginn = { kennung: '2026-12-23', tag: '2026-12-18' };
  assert.equal(budgetmonat('2026-12-18', 'Haushalt', 23, beginn), '2026-12-23');
  assert.equal(budgetmonat('2026-12-17', 'Haushalt', 23, beginn), '2026-11-23');
  assert.equal(budgetmonat('2026-12-27', 'Haushalt', 23, beginn), '2026-12-23');
  assert.equal(budgetmonat('2026-12-18', 'Lebensmittel'), '2026-11-23');
});

test('Budgetmonat heißt nach dem Monat, in dem er endet', () => {
  assert.equal(bmEnde('2026-11-23'), '2026-12-22');
  assert.equal(bmName('2026-11-23'), 'Dezember 2026');
  assert.equal(bmName('2026-12-23'), 'Januar 2027');
  assert.equal(bmKurz('2026-12-23'), 'Jan. 27');
  assert.equal(bmZeitraum('2026-11-23'), '23.11. bis 22.12.');
  assert.equal(bmEnde('2027-01-23'), '2027-02-22');
});

test('Datumsrechnung über Monats- und Jahresgrenzen', () => {
  assert.equal(plusTage('2026-12-31', 1), '2027-01-01');
  assert.equal(plusTage('2028-03-01', -1), '2028-02-29');
  assert.equal(tageZwischen('2026-12-20', '2026-12-22'), 2);
  assert.equal(tageZwischen('2026-03-28', '2026-03-30'), 2); // Zeitumstellung
  assert.equal(tagLabel('2026-12-20', '2026-12-20'), 'Heute');
  assert.equal(tagLabel('2026-12-19', '2026-12-20'), 'Gestern');
  assert.equal(tagLabel('2026-12-17', '2026-12-20'), 'Do., 17.12.');
  assert.equal(wannText('2026-12-23', '2026-12-20'), 'in 3 Tagen');
  assert.equal(wannText('2026-12-21', '2026-12-20'), 'morgen');
});

test('Betrag beim Eintragen: deutsche und englische Schreibweise', () => {
  const faelle = { '12,50': 12.5, '12.5': 12.5, '7': 7, '1.234,56': 1234.56, '1.234': 1234, '0,99': 0.99, '12,': 12, ' 3 € ': 3, '12,345': null,
    '0': null, '-5': null, 'abc': null, '': null, '100001': null, '1,2,3': null };
  for (const [ein, aus] of Object.entries(faelle)) assert.equal(betragAusEingabe(ein), aus, ein);
});

test('Kontostand-Eingabe erlaubt 0 und Minus', () => {
  const faelle = { '188,21': 188.21, '-12,50': -12.5, '−3': -3, '0': 0, '1.234.567,89': 1234567.89, '-0,5': -0.5, '12,': 12, 'x': null, '': null };
  for (const [ein, aus] of Object.entries(faelle)) assert.equal(zahlAusEingabe(ein), aus, ein);
});

test('Formate', () => {
  assert.equal(nb(eur(1234.5)), '1.234,50 €');
  assert.equal(nb(eur(-0.001)), '0,00 €');
  assert.equal(nb(eur0(-0.4)), '0 €');
  assert.equal(vorzeichen(-1234), '−1.234');
  assert.equal(vorzeichen(5), '+5');
});

test('Status einer Kategorie', () => {
  assert.equal(katStatus({ typ: 'Wunsch', plan_budget: 100, ist: 50 }), 'im Rahmen');
  assert.equal(katStatus({ typ: 'Wunsch', plan_budget: 100, ist: 90 }), 'knapp');
  assert.equal(katStatus({ typ: 'Wunsch', plan_budget: 100, ist: 100 }), 'erreicht');
  assert.equal(katStatus({ typ: 'Wunsch', plan_budget: 100, ist: 100.01 }), 'drüber');
  assert.equal(katStatus({ typ: 'Wunsch', plan_budget: 0, ist: 3 }), 'ungeplant');
  assert.equal(katStatus({ typ: 'Wunsch', plan_budget: 0, ist: 0 }), '');
  assert.equal(katStatus({ typ: 'Muss', plan_budget: 80, ist: 20, topf: 'Ja' }), 'Topf');
  assert.equal(katStatus({ typ: 'Sparen', plan_budget: 100, ist: 100 }), 'überwiesen');
  assert.equal(katStatus({ typ: 'Sparen', plan_budget: 100, ist: 0 }), 'noch offen');
  assert.equal(katStatus({ typ: 'Prüfen', plan_budget: 0, ist: 12 }), 'zuordnen');
});

test('Ränge', () => {
  assert.equal(rang(0).name, 'Lehrling');
  assert.equal(rang(249).fehlt, 1);
  assert.equal(rang(250).name, 'Geselle');
  assert.equal(rang(1500).name, 'Meister');
  const w = rang(99999);
  assert.equal(w.name, 'Werkstattleiter');
  assert.equal(w.naechster, null);
  assert.equal(w.fortschritt, 1);
  assert.ok(Math.abs(rang(475).fortschritt - 0.5) < 1e-9);
});

test('Serie: heute noch nicht gepflegt bricht die Serie nicht', () => {
  const tage = new Set(['2026-12-17', '2026-12-18', '2026-12-19']);
  assert.deepEqual(serie(tage, '2026-12-20'), { tage: 3, heuteDabei: false, rekord: 3 });
  tage.add('2026-12-20');
  assert.deepEqual(serie(tage, '2026-12-20'), { tage: 4, heuteDabei: true, rekord: 4 });
  assert.equal(serie(new Set(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-18']), '2026-12-20').tage, 0);
  assert.equal(serie(new Set(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-18']), '2026-12-20').rekord, 3);
});

test('Kalender: Wochen von Montag bis Sonntag, heute in der letzten Woche', () => {
  const k = kalender(new Set(['2026-12-20']), '2026-12-20', 6);
  assert.equal(k.length, 6);
  assert.equal(k[0][0].iso, '2026-11-09'); // Montag
  assert.ok(k[5].some((t) => t.heute && t.aktiv));
  assert.equal(k[5][6].iso, '2026-12-20'); // Sonntag
});

// ------------------------------------------------------------------ Gesamtmodell mit erfundenen Daten

function daten() {
  return {
    heute: '2026-12-20',
    einstellungen: { stichtag: 23, planStart: '2026-11-23', sockel: 250, urlaubsziel: 1500 },
    kz: {
      monat_start: { t: '2026-11-23' }, monat_ende: { t: '2026-12-22' }, plan_aktiv: { t: 'ja' },
      kontostand: { w: 500 }, einnahmen: { w: 2000 }, einnahmen_plan: { w: 2000 }, frei: { w: 120 },
      urlaubskasse: { w: 300 }, urlaub_ziel: { w: 1500 }, urlaub_ist: { w: 0 }, offene_handy: { w: 0 }
    },
    kategorien: [
      { kategorie: 'Haushalt', typ: 'Muss', plan_budget: 600, ist: 600 },
      { kategorie: 'Lebensmittel', typ: 'Wichtig', plan_budget: 200, ist: 150 },
      { kategorie: 'Shopping', typ: 'Wunsch', plan_budget: 50, ist: 0 },
      { kategorie: 'Gaming', typ: 'Wunsch', plan_budget: 0, ist: 0 },
      { kategorie: 'Rücklage', typ: 'Muss', plan_budget: 80, ist: 0, topf: 'Ja' },
      { kategorie: 'Urlaubskasse', typ: 'Sparen', plan_budget: 100, ist: 100 }
    ],
    eingabe: [
      { kategorie: 'Lebensmittel', typ: 'Wichtig', reihenfolge: 1 },
      { kategorie: 'Shopping', typ: 'Wunsch', reihenfolge: 2 },
      { kategorie: 'Gaming', typ: 'Wunsch', reihenfolge: 3 },
      { kategorie: 'Rücklage', typ: 'Muss', reihenfolge: 4 },
      { kategorie: 'Sonstige Einnahme', typ: 'Einnahme', reihenfolge: 5 }
    ],
    typen: { Haushalt: 'Muss', Lebensmittel: 'Wichtig', Shopping: 'Wunsch', Gaming: 'Wunsch', 'Rücklage': 'Muss', Urlaubskasse: 'Sparen',
      'Übergangsgeld': 'Einnahme', 'Sonstige Einnahme': 'Einnahme', Umbuchung: 'Ignorieren' },
    toepfe: [{ topf: 'Rücklage', stand: 90 }],
    buchungen: [
      { datum: '2026-12-01', betrag: -600, kategorie: 'Haushalt', quelle: 'Bank', id: 'b1' },
      { datum: '2026-12-10', betrag: -150, kategorie: 'Lebensmittel', quelle: 'Bank', id: 'b2' }
    ],
    aktivitaet: [{ d: '2026-12-19', a: 'eintrag', p: 10 }, { d: '2026-12-20', a: 'checkin', p: 5 }, { d: '2026-11-30', a: 'start', p: 50 }],
    zaehler: { gespart: 300 },
    urlaubsplan: [{ monat: '2026-11-23', fest: 100 }, { monat: '2026-12-23', fest: 100 }, { monat: '2027-01-23', fest: 100 }],
    verlauf: [], raten: [{ name: 'Finanzamt', ende: '2027-04-04' }], abschluss: []
  };
}

test('Modell: Grundwerte ohne eigene Einträge', () => {
  const m = modell(daten(), { heute: '2026-12-20' });
  assert.equal(m.tageRest, 3);
  assert.equal(m.kontostand, 500);
  assert.equal(m.alltag.budget, 250); // Lebensmittel + Shopping + Gaming(0), ohne Topf
  assert.equal(m.alltag.rest, 100);
  assert.ok(Math.abs(m.alltag.proTag - 100 / 3) < 1e-9);
  assert.equal(m.letzteBank, '2026-12-10');
  assert.deepEqual(m.gruppen.map((g) => g.typ), ['Muss', 'Wichtig', 'Wunsch', 'Sparen']);
  assert.equal(m.spiel.xp, 65 + 300);
  assert.equal(m.spiel.serie.tage, 2);
  for (const [k, v] of Object.entries(m)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
});

test('Modell: eigene Einträge werden sofort eingerechnet (Karte ja, Bar nein)', () => {
  const ausstehend = [
    { id: 'H-1', art: 'Karte', betrag: 30, kategorie: 'Lebensmittel', datum: '2026-12-20', zustand: 'sendet' },
    { id: 'H-2', art: 'Bar', betrag: 20, kategorie: 'Lebensmittel', datum: '2026-12-20', zustand: 'wartet' },
    { id: 'H-3', art: 'Einnahme', betrag: 50, kategorie: 'Sonstige Einnahme', datum: '2026-12-20', zustand: 'wartet' },
    { id: 'H-4', art: 'Karte', betrag: 10, kategorie: 'Shopping', datum: '2026-11-22', zustand: 'wartet' } // Vormonat
  ];
  const m = modell(daten(), { heute: '2026-12-20', ausstehend });
  assert.equal(m.kontostand, 500 - 30 + 50 - 10);
  assert.equal(m.kategorien.find((k) => k.kategorie === 'Lebensmittel').ist, 180);
  assert.equal(m.kategorien.find((k) => k.kategorie === 'Shopping').ist, 0);
  assert.equal(m.einnahmen, 2050);
  assert.equal(m.offene, 3);
  assert.equal(m.buchungen[0].id.startsWith('H-'), true);
  assert.equal(m.buchungen.find((b) => b.id === 'H-2').zaehlt, 'Nein');
  assert.equal(m.buchungen.find((b) => b.id === 'H-2').status, 'wartet');
  assert.equal(m.spiel.eintraege, 1 + 4);
});

test('Modell: Prognose für das Urlaubsziel', () => {
  const d = daten();
  d.kz.urlaub_ziel.w = 500;
  const m = modell(d, { heute: '2026-12-20' });
  // 300 Stand + 100 (laufender Monat, noch nicht überwiesen) + 100 (Überweisung am 23.12.) = 500
  assert.equal(m.urlaub.prognose, '2026-12-23');
  d.kz.urlaub_ist.w = 100; // laufender Monat schon überwiesen (Stand enthält ihn dann bereits)
  assert.equal(modell(d, { heute: '2026-12-20' }).urlaub.prognose, '2027-01-23');
});

test('Wirkung eines Kaufs', () => {
  const m = modell(daten(), { heute: '2026-12-20' });
  const a = wirkung(m, 'Lebensmittel', 20);
  assert.equal(a.art, 'budget'); assert.equal(a.nach, 30); assert.equal(a.ton, 'good'); assert.equal(a.puffer, 120);
  const b = wirkung(m, 'Lebensmittel', 70);
  assert.equal(b.nach, -20); assert.equal(b.ton, 'bad'); assert.equal(b.puffer, 100);
  const c = wirkung(m, 'Gaming', 15);
  assert.equal(c.art, 'ungeplant'); assert.equal(c.puffer, 105); assert.equal(c.ton, 'warn');
  const t = wirkung(m, 'Rücklage', 100);
  assert.equal(t.art, 'topf'); assert.equal(t.nach, -10); assert.equal(t.ton, 'warn');
  assert.equal(wirkung(m, 'Lebensmittel', 0), null);
  assert.equal(wirkung(m, 'Gibtsnicht', 5), null);
});

test('Kategorien zum Zuordnen nach Vorzeichen', () => {
  const m = modell(daten(), { heute: '2026-12-20' });
  const aus = zielKategorien(m, -10);
  assert.deepEqual(aus.map((g) => g.typ), ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Ignorieren']);
  assert.equal(aus.at(-1).name, 'Nicht mitzählen');
  const ein = zielKategorien(m, 10);
  assert.deepEqual(ein.map((g) => g.typ), ['Einnahme', 'Muss', 'Wichtig', 'Wunsch', 'Ignorieren']);
  assert.equal(ein[1].name, 'Geld zurück: Muss');
  assert.ok(ein[0].namen.includes('Übergangsgeld'));
});

test('Eingabe-Kategorien: häufigste zuerst, Töpfe ohne Rest', () => {
  const m = modell(daten(), { heute: '2026-12-20' });
  const k = eingabeKategorien(m, 'Karte');
  assert.equal(k[0].name, 'Lebensmittel');
  assert.equal(k[0].rest, 50);
  assert.equal(k.find((x) => x.name === 'Rücklage').rest, null);
  assert.ok(!k.some((x) => x.typ === 'Einnahme'));
  assert.deepEqual(eingabeKategorien(m, 'Einnahme').map((x) => x.name), ['Sonstige Einnahme']);
});

test('Monatsabschluss wird kurz vor Monatsende und danach angeboten', () => {
  const d = daten();
  d.abschluss = [{ monat: '2026-11-23', bis: '2026-12-22', erledigt: false }];
  const ctx = { monatStart: '2026-11-23', monatEnde: '2026-12-22', kontostand: 400 };
  assert.equal(abschlussFaellig(d, { ...ctx, heute: '2026-12-15' }), null);
  assert.equal(abschlussFaellig(d, { ...ctx, heute: '2026-12-20' }).spaet, false);
  const spaeter = abschlussFaellig(d, { heute: '2026-12-26', monatStart: '2026-12-23', monatEnde: '2027-01-22', kontostand: 400 });
  assert.equal(spaeter.spaet, true);
  assert.equal(spaeter.sockel, 250);
  d.abschluss[0].erledigt = true;
  assert.equal(abschlussFaellig(d, { ...ctx, heute: '2026-12-20' }), null);
});

test('Monatsabschluss: früh gekommenes Geld für den nächsten Monat zählt nicht als Überschuss', () => {
  const d = { einstellungen: { sockel: 250, planStart: '2026-11-23' },
    abschluss: [{ monat: '2026-11-23', bis: '2026-12-22', erledigt: false }],
    buchungen: [
      { datum: '2026-12-18', betrag: 1500, kategorie: 'Übergangsgeld', bm: '2026-12-23', zaehlt: 'Ja' },
      { datum: '2026-12-18', betrag: -40, kategorie: 'Lebensmittel', bm: '2026-11-23', zaehlt: 'Ja' },
      { datum: '2026-12-19', betrag: -20, kategorie: 'Bargeld', bm: '2026-12-23', zaehlt: 'Nein' }] };
  const a = abschlussFaellig(d, { heute: '2026-12-20', monatStart: '2026-11-23', monatEnde: '2026-12-22', kontostand: 1700 });
  assert.equal(a.vorab, 1500);
  const l = termineBauen({ kz: { geldeingang: { t: '2026-12-23', w: 1500 } }, heute: '2026-12-20', monatEnde: '2026-12-22', vorabEingang: d.buchungen[0] });
  assert.match(l.find((x) => x.datum === '2026-12-23').text, /schon seit 18\.12\. da/);
});

test('Termine: nur zukünftige, sortiert', () => {
  const kz = { geldeingang: { t: '2026-12-23', w: 1500 }, haushalt: { t: '2027-01-01', w: 600 }, rate_naechste: { t: 'Finanzamt|2027-04-04', w: 250 } };
  const l = termineBauen({ kz, heute: '2026-12-20', monatEnde: '2026-12-22' });
  assert.deepEqual(l.map((x) => x.datum), ['2026-12-22', '2026-12-23', '2027-01-01', '2027-04-04']);
  assert.equal(termineBauen({ kz, heute: '2027-01-02', monatEnde: '2027-01-22' }).length, 2);
});

test('Spielstand: Abzeichen', () => {
  const d = daten();
  const sp = spielstand(d, '2026-12-20');
  const a = Object.fromEntries(sp.abzeichen.map((x) => [x.id, x]));
  assert.equal(a.start.erreicht, true);
  assert.equal(a.eintrag1.erreicht, true);
  assert.equal(a.sparen100.erreicht, true);
  assert.equal(a.sparen500.erreicht, false);
  assert.ok(Math.abs(a.sparen500.fortschritt - 0.6) < 1e-9);
  assert.equal(a.rate.erreicht, false);
  assert.equal(spielstand({ ...d, raten: [{ ende: '2026-12-04' }] }, '2026-12-20').abzeichen.find((x) => x.id === 'rate').erreicht, true);
});

test('IDs für eigene Einträge', () => {
  const id = neueId(1766217600000, () => 0.5);
  assert.match(id, /^H-1766217600000-[0-9a-z]{5,}$/);
  assert.notEqual(neueId(), neueId());
});

test('Haushaltskonto: Kalendermonat ohne Start-Einnahme, keine Urlaubs-Abzeichen, keine Urlaubs-Termine', () => {
  // Stichtag 1 und keine Start-Einnahme: der Budgetmonat ist der Kalendermonat
  assert.equal(budgetmonat('2026-12-01', 'Kindergeld', 1, null, ''), '2026-12-01');
  assert.equal(budgetmonat('2026-12-31', '', 1, null, ''), '2026-12-01');
  assert.equal(budgetmonat('2026-11-28', 'Übergangsgeld', 1, null, ''), '2026-11-01');
  assert.equal(bmName('2026-12-01'), 'Dezember 2026');
  // Eine leere Kategorie darf nie als Start-Einnahme gelten
  assert.equal(budgetmonat('2026-12-20', '', 23, null, ''), '2026-11-23');
  // Eine andere Start-Einnahme als das Übergangsgeld
  assert.equal(budgetmonat('2026-12-18', 'Lohn', 23, null, 'Lohn'), '2026-12-23');
  assert.equal(budgetmonat('2026-12-18', 'Übergangsgeld', 23, null, 'Lohn'), '2026-11-23');

  const d = { heute: '2026-12-10', kz: { monat_start: { t: '2026-12-01' }, monat_ende: { t: '2026-12-31' }, plan_aktiv: { t: 'ja' } },
    einstellungen: { stichtag: 1, konto: { name: 'Haushalt', art: 'haushalt', startEinnahme: '' } }, kategorien: [], buchungen: [], aktivitaet: [] };
  const m = modell(d, { heute: '2026-12-10' });
  assert.equal(m.hatUrlaub, false);
  assert.deepEqual(m.konto, { name: 'Haushalt', art: 'haushalt' });
  assert.equal(m.startKat, '');
  assert.equal(m.tageRest, 22);
  assert.ok(!m.spiel.abzeichen.some((a) => ['sparen100', 'sparen500', 'urlaub'].includes(a.id)));
  assert.ok(m.termine.every((t) => !/Urlaub/.test(t.titel + t.text)), JSON.stringify(m.termine));
  // Auch wenn die Tabelle noch einen Urlaubs-Termin liefert, zeigt das Haushaltskonto ihn nicht
  const mitTermin = modell({ ...d, kz: { ...d.kz, urlaub_ueberweisen: { w: 100, t: '2026-12-20' }, geldeingang: { w: 600, t: '2027-01-01' } } }, { heute: '2026-12-10' });
  assert.ok(mitTermin.termine.every((t) => !/Urlaub/.test(t.titel + t.text)), JSON.stringify(mitTermin.termine));
  assert.ok(mitTermin.termine.some((t) => t.titel === 'Geldeingang'));
  // Ein privates Konto ohne Angaben vom Server (älteres Skript) bleibt wie bisher
  const alt = modell({ ...d, einstellungen: { stichtag: 23 } }, { heute: '2026-12-10' });
  assert.equal(alt.hatUrlaub, true);
  assert.equal(alt.startKat, 'Übergangsgeld');
  assert.ok(alt.spiel.abzeichen.some((a) => a.id === 'urlaub'));
});

test('Geldeingänge: geplante Einnahmen mit Ist, Erstattungen extra, nur dieser Monat', () => {
  const liste = [
    { name: 'Von Partner', typ: 'Einnahme', budget: 600 }, { name: 'Kindergeld', typ: 'Einnahme', budget: 250 },
    { name: 'Rente', typ: 'Einnahme', budget: 200 }, { name: 'Erstattungen', typ: 'Einnahme', budget: 0 },
    { name: 'Lebensmittel', typ: 'Muss', budget: 500 }
  ];
  const buchungen = [
    { bm: '2026-12-01', zaehlt: 'Ja', betrag: 600, kategorie: 'Von Partner' },
    { bm: '2026-12-01', zaehlt: 'Ja', betrag: 250, kategorie: 'Kindergeld' },
    { bm: '2026-12-01', zaehlt: 'Ja', betrag: 50, kategorie: 'Rente' },
    { bm: '2026-12-01', zaehlt: 'Ja', betrag: 67.28, kategorie: 'Erstattungen' },
    { bm: '2026-12-01', zaehlt: 'Ja', betrag: -40, kategorie: 'Lebensmittel' },
    { bm: '2026-12-01', zaehlt: 'Nein', betrag: 100, kategorie: 'Rente' },
    { bm: '2026-11-01', zaehlt: 'Ja', betrag: 200, kategorie: 'Rente' }
  ];
  const e = geldeingaenge({ liste, buchungen, monatStart: '2026-12-01' });
  assert.deepEqual(e.geplant.map((x) => [x.name, x.ist, x.da]), [['Von Partner', 600, true], ['Kindergeld', 250, true], ['Rente', 50, false]]);
  assert.deepEqual(e.sonstige, [{ name: 'Erstattungen', ist: 67.28 }]);
  assert.equal(e.ist, 900);
  assert.equal(e.plan, 1050);
  assert.equal(e.offen, 1);
  // Älteres Skript ohne Kategorienliste: keine Anzeige
  assert.equal(geldeingaenge({ liste: null, buchungen, monatStart: '2026-12-01' }), null);
});

test('Im Voraus gezahlte Einnahme: zählt ab dem Tag für den nächsten Monat, Termin zeigt sie als schon da', () => {
  const vorab = { kat: 'Von Partner', ab: 15 };
  assert.equal(budgetmonat('2026-12-18', 'Von Partner', 1, null, '', vorab), '2027-01-01');
  assert.equal(budgetmonat('2026-12-14', 'Von Partner', 1, null, '', vorab), '2026-12-01');
  assert.equal(budgetmonat('2026-12-18', 'Lebensmittel', 1, null, '', vorab), '2026-12-01');
  assert.equal(budgetmonat('2026-01-20', 'Von Partner', 1, null, '', vorab), '2026-02-01');
  // Stichtag 23: ab dem 15. bis vor dem Stichtag zählt sie schon für den nächsten Budgetmonat
  assert.equal(budgetmonat('2026-12-16', 'Von Partner', 23, null, '', vorab), '2026-12-23');
  assert.equal(budgetmonat('2026-12-25', 'Von Partner', 23, null, '', vorab), '2026-12-23');

  const d = { heute: '2026-12-21', kz: { monat_start: { t: '2026-12-01' }, monat_ende: { t: '2026-12-31' }, plan_aktiv: { t: 'ja' }, geldeingang: { w: 600, t: '2027-01-01' } },
    einstellungen: { stichtag: 1, konto: { name: 'Haushalt', art: 'haushalt', startEinnahme: '', vorab: { kat: 'Von Partner', ab: 15 } } },
    kategorien: [], aktivitaet: [],
    buchungen: [{ datum: '2026-12-18', betrag: 600, kategorie: 'Von Partner', quelle: 'Bank', bm: '2027-01-01', zaehlt: 'Ja', id: 'x1' }] };
  const m = modell(d, { heute: '2026-12-21' });
  assert.deepEqual(m.vorab, { kat: 'Von Partner', ab: 15 });
  const t = m.termine.find((x) => x.datum === '2027-01-01');
  assert.equal(t.titel, 'Geldeingang');
  assert.match(nb(t.text), /schon am 18\.12\. gekommen, zählt für Januar/);
  // Ohne Vorauszahlung bleibt es beim erwarteten Geldeingang
  const ohne = modell({ ...d, buchungen: [] }, { heute: '2026-12-21' });
  assert.match(nb(ohne.termine.find((x) => x.datum === '2027-01-01').text), /600,00 € erwartet/);
});

test('Unterm Strich: Rest-Budget wird eingerechnet, Überzogenes zählt voll, Urlaub fest davon', () => {
  const kategorien = [
    { kategorie: 'Miete', typ: 'Muss', plan_budget: 600, ist: 600 },
    { kategorie: 'Lebensmittel', typ: 'Wichtig', plan_budget: 200, ist: 50 },
    { kategorie: 'Shopping', typ: 'Wunsch', plan_budget: 80, ist: 130 },
    { kategorie: 'Rücklage', typ: 'Muss', plan_budget: 50, ist: 0, topf: 'Ja' },
    { kategorie: 'Urlaubskasse', typ: 'Sparen', plan_budget: 100, ist: 100 },
    { kategorie: 'Durchlauf', typ: 'Ignorieren', plan_budget: 0, ist: 173 }
  ];
  const verlauf = [
    { monat: '2026-09-23', ergebnis: 127.09, status: 'fertig' }, { monat: '2026-10-23', ergebnis: 11.67, status: 'fertig' },
    { monat: '2026-11-23', ergebnis: -20, status: 'fertig' }, { monat: '2026-12-23', ergebnis: 1500, status: 'laufend' }
  ];
  const s = untermStrich({ kategorien, einnahmen: 900, einnahmenPlan: 1100, urlaubIst: 0, urlaubFest: 100, verlauf });
  assert.equal(s.einnahmenErw, 1100); // noch nicht alles da: der Plan zählt
  assert.equal(s.ausgabenBisher, 780);
  assert.equal(s.ausgabenErw, 600 + 200 + 130 + 50); // Shopping überzogen: das Ausgegebene zählt
  assert.equal(s.gesamt, 120);
  assert.equal(s.urlaub, 100);
  assert.equal(s.rest, 20);
  assert.deepEqual(s.monate.map((x) => x.wert), [127.09, 11.67, -20]); // der laufende Monat zählt nicht
  assert.equal(s.schnitt, 39.59);
  // Mehr Einnahmen als geplant zählen voll
  assert.equal(untermStrich({ kategorien, einnahmen: 1300, einnahmenPlan: 1100, urlaubFest: 100 }).gesamt, 320);
  // Ohne abgeschlossene Monate kein Schnitt
  assert.equal(untermStrich({ kategorien: [], einnahmen: 0, einnahmenPlan: 0 }).schnitt, null);
});

test('Was bleibt übrig: Einkommen minus Festes, Rücklagen, Urlaubskasse = Budget im Monat, Ausblick auf endende Raten', () => {
  const kategorien = [
    { kategorie: 'Miete', typ: 'Muss', plan_budget: 600, budget: 600 },
    { kategorie: 'Kredit-Rate', typ: 'Muss', plan_budget: 150, budget: 150 },
    { kategorie: 'Handy-Rate', typ: 'Muss', plan_budget: 50, budget: 50 },
    { kategorie: 'Alte Rate', typ: 'Muss', plan_budget: 0, budget: 0 },
    { kategorie: 'Lebensmittel', typ: 'Muss', plan_budget: 300, budget: 300 },
    { kategorie: 'Apotheke', typ: 'Muss', plan_budget: 40, budget: 40, topf: 'Ja' },
    { kategorie: 'Bargeld', typ: 'Wichtig', plan_budget: 100, budget: 100 },
    { kategorie: 'Shopping', typ: 'Wunsch', plan_budget: 80, budget: 80 },
    { kategorie: 'Urlaubskasse', typ: 'Sparen', plan_budget: 100, budget: 100 },
    { kategorie: 'Durchlauf', typ: 'Ignorieren', plan_budget: 0, budget: 0 }
  ];
  const eingabe = [{ kategorie: 'Lebensmittel', typ: 'Muss' }, { kategorie: 'Apotheke', typ: 'Muss' }, { kategorie: 'Shopping', typ: 'Wunsch' }, { kategorie: 'Verkäufe', typ: 'Einnahme' }];
  const katListe = [{ name: 'Lohn', typ: 'Einnahme', budget: 1500 }, { name: 'Verkäufe', typ: 'Einnahme', budget: 0 }];
  const raten = [
    { rate: 'Handy', betrag: 50, ende: '2027-05-01' }, { rate: 'Kredit', betrag: 150, ende: '2027-03-01' },
    { rate: 'Auto', betrag: 99, ende: '' }, { rate: 'Alte', betrag: 30, ende: '2026-01-01' }
  ];
  const r = kalkulation({ kategorien, eingabe, katListe, einnahmenPlan: 1500, raten, heute: '2026-12-21' });
  assert.equal(r.einkommen, 1500);
  assert.deepEqual(r.quellen, [{ name: 'Lohn', betrag: 1500 }]);
  assert.deepEqual(r.fest.liste.map((x) => x.name), ['Miete', 'Kredit-Rate', 'Handy-Rate']);
  assert.equal(r.fest.summe, 800);
  assert.deepEqual(r.ruecklagen, { liste: [{ name: 'Apotheke', betrag: 40 }], summe: 40 });
  assert.equal(r.monat, 1500 - 800 - 40 - 100);
  assert.equal(r.grund.summe, 300);
  // Läuft der Monat nach Plan, ist es genau die Zahl von der Startseite
  assert.equal(monatsBudget({ kategorien, eingabe, einnahmenErw: 1500, urlaub: 100 }).monat, r.monat);
  assert.equal(r.wichtig.summe, 100);
  assert.equal(r.wunsch.summe, 80);
  assert.equal(r.sparen.summe, 100);
  assert.equal(r.puffer, 80);
  // Raten der Reihe nach; abgelaufene und solche ohne Ende zählen nicht
  assert.deepEqual(r.ausblick.map((a) => [a.name, a.zusammen]), [['Kredit', 150], ['Handy', 200]]);
  // Ohne aktiven Plan zählen die eingestellten Budgets
  assert.equal(kalkulation({ kategorien: kategorien.map((k) => ({ ...k, plan_budget: 0 })), eingabe, katListe, einnahmenPlan: 0, raten: [], heute: '2026-12-21', planAktiv: false }).monat, 560);
});

test('Unterm Strich: Ausgaben aus einem Topf belasten den Monat nur mit dem Monatsbetrag (wie der Puffer)', () => {
  const kategorien = [
    { kategorie: 'Miete', typ: 'Muss', plan_budget: 600, ist: 600 },
    { kategorie: 'Apotheke', typ: 'Muss', plan_budget: 145, ist: 199.6, topf: 'Ja' }
  ];
  const s = untermStrich({ kategorien, einnahmen: 1000, einnahmenPlan: 1000 });
  assert.equal(s.ausgabenErw, 745);
  assert.equal(s.ausgabenBisher, 799.6);
  assert.equal(s.gesamt, 255);
});

test('Überzogene Kategorien: sortiert, Summe, klein unter 10 €, ein Hinweis statt zwei', () => {
  const k = (kategorie, ist, plan_budget, status) => ({ kategorie, ist, plan_budget, status, typ: 'Wunsch', rest: plan_budget - ist });
  const kats = [k('A', 34.97, 30, 'drüber'), k('B', 156.64, 100, 'drüber'), k('C', 27.98, 0, 'ungeplant'), k('D', 5, 20, 'im Rahmen')];
  const u = ueberzogen(kats);
  assert.deepEqual(u.liste.map((x) => [x.name, x.zuViel, x.klein]), [['B', 56.64, false], ['C', 27.98, false], ['A', 4.97, true]]);
  assert.equal(u.summe, 89.59);
  assert.equal(ueberzogen([kats[3]]), null);
  const basis = { d: { kz: {} }, heute: '2026-12-21', offene: 0, buchungen: [] };
  const h = hinweiseBauen({ ...basis, kategorien: kats, frei: -12, planAktiv: true });
  assert.equal(h.length, 1);
  assert.equal(h[0].art, 'ueber');
  assert.equal(h[0].frei, -12);
  // Über dem Plan ohne überzogene Kategorie (z. B. weniger Einnahmen): eigener Hinweis
  assert.match(hinweiseBauen({ ...basis, kategorien: [kats[3]], frei: -12, planAktiv: true })[0].text, /über dem Plan/);
  // Vor dem Planstart gibt es keine Budgets, also auch nichts über Budget
  assert.deepEqual(hinweiseBauen({ ...basis, kategorien: kats, frei: 5, planAktiv: false }), []);
});

test('Ältere Antwort überschreibt keinen neueren Stand', () => {
  const st = (t) => ({ stand: '2026-12-22T' + t });
  assert.equal(antwortVeraltet(st('10:00:00'), st('10:00:03')), true);
  assert.equal(antwortVeraltet(st('10:00:03'), st('10:00:03')), false);
  assert.equal(antwortVeraltet(st('10:00:05'), st('10:00:03')), false);
  // Zeitumstellung: eine Stunde „zurück“ ist trotzdem neu
  assert.equal(antwortVeraltet(st('02:10:00'), st('03:05:00')), false);
  assert.equal(antwortVeraltet({}, st('10:00:03')), false);
  assert.equal(antwortVeraltet(st('10:00:03'), null), false);
});

test('Erwartete Einnahmen je Quelle: Erstattungen und Verkäufe zählen sofort', () => {
  const liste = [{ name: 'Lohn', typ: 'Einnahme', budget: 1000 }, { name: 'Rente', typ: 'Einnahme', budget: 200 }, { name: 'Erstattungen', typ: 'Einnahme', budget: 0 }];
  const b = (kategorie, betrag) => ({ kategorie, betrag, bm: '2026-12-01', zaehlt: 'Ja' });
  const e = geldeingaenge({ liste, buchungen: [b('Lohn', 1050), b('Erstattungen', 60)], monatStart: '2026-12-01' });
  assert.equal(einnahmenErwartet(e, 1110, 1200), 1050 + 200 + 60);
  assert.equal(einnahmenErwartet(null, 1110, 1200), 1200); // älteres Skript ohne Kategorienliste

  // Im Modell: Puffer und Unterm Strich bleiben gleich, auch solange eine eigene Einnahme noch unterwegs ist
  const d = daten();
  d.katListe = [{ name: 'Übergangsgeld', typ: 'Einnahme', budget: 1000 }, { name: 'Sonstige Einnahme', typ: 'Einnahme', budget: 0 }];
  d.kz.einnahmen_plan = { w: 1000 };
  const ohne = modell(d, { heute: '2026-12-20' });
  const mit = modell(d, { heute: '2026-12-20', ausstehend: [{ id: 'H-1', datum: '2026-12-20', betrag: 40, art: 'Einnahme', kategorie: 'Sonstige Einnahme', zustand: 'sendet' }] });
  assert.equal(Math.round((mit.frei - ohne.frei) * 100) / 100, 40);
  assert.equal(Math.round((mit.strich.gesamt - ohne.strich.gesamt) * 100) / 100, 40);
});

test('Hinweise: Abgleich nur bei echtem Verdacht, vertippte Einträge werden gemeldet', () => {
  const bank = { datum: '2026-12-20', betrag: -5, kategorie: 'Lebensmittel', quelle: 'Bank', id: 'b' };
  const eintrag = (id, datum) => ({ datum, betrag: -12.5, kategorie: 'Essen gehen', zweck: '', quelle: 'Handy', status: 'offen', id });
  const h = (abgleichAm, buchungen, offene = 0) => hinweiseBauen({ d: { kz: { kontostand_bank: { t: 'Differenz zur Bank: -5.00 €' }, abgleich_datum: { t: abgleichAm } } },
    heute: '2026-12-21', kategorien: [], frei: 0, offene, buchungen, planAktiv: true });
  assert.match(h('2026-12-15', [bank])[0].text, /Seit dem letzten Abgleich am 15\.12\./);
  assert.match(h('2026-12-20', [bank])[0].text, /passt nicht zur Bank/);
  // Eintrag vom 10.12., Bankdaten bis 20.12.: keine passende Bankbuchung mehr zu erwarten. Der vom 18.12. darf noch warten
  const x = h('2026-12-20', [bank, eintrag('H-neu', '2026-12-18'), eintrag('H-alt', '2026-12-10')], 2);
  assert.equal(x.filter((y) => y.buchung).length, 1);
  assert.equal(x.find((y) => y.buchung).buchung, 'H-alt');
  assert.match(nb(x.find((y) => y.buchung).text), /12,50 €, 10\.12\..*zählt er jetzt doppelt/);
  assert.match(x.at(-1).text, /Ein eigener Eintrag wartet/);
});

test('Termine: Haushalt für den laufenden Monat, solange er nicht ganz überwiesen ist', () => {
  const kz = { haushalt: { w: 600, t: '2027-02-01' } };
  const offen = termineBauen({ kz, heute: '2026-12-28', monatEnde: '', haushaltOffen: 200 });
  assert.deepEqual([offen[0].datum, nb(offen[0].text)], ['2027-01-01', '200 € überweisen, für diesen Monat noch offen']);
  assert.equal(termineBauen({ kz, heute: '2027-01-05', monatEnde: '', haushaltOffen: 200 })[0].datum, '2027-01-05');
  assert.equal(termineBauen({ kz, heute: '2026-12-28', monatEnde: '' })[0].datum, '2027-02-01');
});

test('Budget im Monat und jetzt: vorweg ab gehen feste Kosten, Rücklagen und Urlaub; passt zu Puffer und Unterm Strich', () => {
  const kategorien = [
    { kategorie: 'Miete', typ: 'Muss', plan_budget: 600, ist: 0 }, // noch nicht abgebucht, zählt trotzdem voll
    { kategorie: 'Rate', typ: 'Muss', plan_budget: 100, ist: 120 }, // teurer als geplant
    { kategorie: 'Verein', typ: 'Muss', plan_budget: 7, ist: 84, topf: 'Ja' }, // Topf: nur der Monatsbetrag
    { kategorie: 'Lebensmittel', typ: 'Muss', plan_budget: 100, ist: 70 },
    { kategorie: 'Apotheke', typ: 'Muss', plan_budget: 145, ist: 200, topf: 'Ja' },
    { kategorie: 'Bargeld', typ: 'Wichtig', plan_budget: 150, ist: 0 },
    { kategorie: 'Shopping', typ: 'Wunsch', plan_budget: 80, ist: 110 },
    { kategorie: 'Unbekannt', typ: 'Prüfen', plan_budget: 0, ist: 15 },
    { kategorie: 'Urlaubskasse', typ: 'Sparen', plan_budget: 100, ist: 100 },
    { kategorie: 'Durchlauf', typ: 'Ignorieren', plan_budget: 0, ist: 173 }
  ];
  const eingabe = ['Lebensmittel', 'Apotheke', 'Shopping'].map((kategorie) => ({ kategorie, typ: 'Muss' }));
  const b = monatsBudget({ kategorien, eingabe, einnahmenErw: 1500, urlaub: 100 });
  assert.deepEqual([b.fest, b.ruecklagen, b.urlaub], [600 + 120 + 7, 145, 100]);
  assert.equal(b.monat, 1500 - 727 - 145 - 100);
  assert.equal(b.ausgegeben, 70 + 110 + 15);
  assert.equal(b.jetzt, 528 - 195);
  // Gegenprobe: Was jetzt noch da ist, minus die noch offenen Budgets, ist genau der Puffer aus „Unterm Strich“
  const offeneBudgets = (100 - 70) + 150;
  assert.equal(b.jetzt - offeneBudgets, untermStrich({ kategorien, einnahmen: 1500, einnahmenPlan: 1500, urlaubIst: 100, urlaubFest: 100 }).rest);
  // Überzogen
  const u = monatsBudget({ kategorien: [{ kategorie: 'Shopping', typ: 'Wunsch', plan_budget: 80, ist: 300 }], eingabe, einnahmenErw: 200 });
  assert.deepEqual([u.jetzt, u.anteil], [-100, 1]);
});

test('Verbindungslink aus einer anderen Kopie der App', async () => {
  const { verbindungslinkLesen: l } = await import('../js/logic.js');
  const mach = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const v = { u: 'https://script.google.com/macros/s/ABC/exec', k: 'geheim-ü' };
  assert.deepEqual(l(' https://jemand.example/x/#verbinden=' + mach(v) + ' '), v);
  assert.equal(l('https://script.google.com/macros/s/ABC/exec'), null);
  assert.equal(l('https://x.example/#verbinden=kaputt'), null);
  assert.equal(l('https://x.example/#verbinden=' + mach({ u: 'https://fremd.example/', k: 'a' })), null);
  assert.equal(l('https://x.example/#verbinden=' + mach({ u: v.u })), null);
});
