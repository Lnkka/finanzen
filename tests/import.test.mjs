// Tests des CSV-Imports mit einer erfundenen Datei im Format der Commerzbank.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { md5, csv, datum, betrag, bereinigen, plan, gruppen, fertig, stichwort, comdirectText, kontoFuerDatei, kategorieFuer, regelVorschlag } from '../js/import.js';

const KOPF = 'Buchungstag;Wertstellung;Umsatzart;Buchungstext;Betrag;Währung;IBAN Kontoinhaber;Kategorie;Sender;Empfänger;Verwendungszweck';
const zeile = (tag, text, bet, emp = '', zweck = '') => `${tag};${tag};Lastschrift;"${text}";${bet};EUR;DE00123;Sonstiges;;${emp};${zweck}`;

test('MD5 stimmt mit Node überein, auch mit Umlauten', () => {
  for (const s of ['', 'abc', 'Übergangsgeld|1.474,84|äöüß€', 'x'.repeat(1000)]) {
    assert.equal(md5(s), createHash('md5').update(s, 'utf8').digest('hex'), s.slice(0, 20));
  }
});

test('CSV: Anführungszeichen, Semikolon und Zeilenumbruch im Feld', () => {
  const r = csv('a;"b;c";"d ""x"""\r\n1;"zwei\nZeilen";3', ';');
  assert.deepEqual(r, [['a', 'b;c', 'd "x"'], ['1', 'zwei\nZeilen', '3']]);
});

test('Datum und Betrag', () => {
  assert.equal(datum('16.11.2026'), '2026-11-16');
  assert.equal(datum('1.2.2026'), '2026-02-01');
  assert.equal(datum('2026-11-16'), '2026-11-16');
  assert.equal(datum('Buchungstag'), null);
  assert.equal(betrag('-1.474,84 €'), -1474.84);
  assert.equal(betrag('-8,9'), -8.9);
  assert.equal(betrag('32.40'), 32.4);
  assert.equal(betrag('−5,00'), -5);
  assert.equal(betrag(''), null);
  assert.equal(betrag('abc'), null);
});

test('Bereinigen entfernt Referenzen und IBANs', () => {
  const t = bereinigen('REWE Markt Karte Nr. 4871 78XX XXXX 1234 End-to-End-Ref.: 123 Mandatsref: X');
  assert.equal(t, 'REWE Markt');
  assert.equal(bereinigen('Miete DE12500105170648489890 Juli'), 'Miete Juli');
});

test('Import plant neue Buchungen, erkennt doppelte und gleiche Zeilen am selben Tag', () => {
  const text = '\uFEFF' + [KOPF,
    zeile('16.11.2026', 'REWE Markt', '-12,50', 'REWE'),
    zeile('16.11.2026', 'REWE Markt', '-12,50', 'REWE'), // zweiter, identischer Einkauf am selben Tag
    zeile('15.11.2026', 'Tankstelle Nord', '-40,00', 'Tankstelle Nord'),
    zeile('14.11.2026', 'Neuer Laden GmbH', '-9,99', 'Neuer Laden GmbH'),
    zeile('14.11.2026', 'Neuer Laden GmbH Filiale 2', '-5,01', 'Neuer Laden GmbH'),
    ''].join('\r\n');
  const basis = { ids: [], offen: [], regeln: [['rewe', 'Lebensmittel'], ['tankstelle', 'Auto']] };
  const p = plan({ text, basis });
  assert.equal(p.gelesen, 5);
  assert.equal(p.neu.length, 5);
  assert.equal(p.doppelt, 0);
  assert.equal(new Set(p.neu.map((n) => n.id)).size, 5);
  assert.equal(p.neu[0].datum, '2026-11-16');
  assert.equal(p.neu.filter((n) => n.kategorie === 'Lebensmittel').length, 2);
  assert.equal(p.neu.find((n) => n.wer === 'Tankstelle Nord').kategorie, 'Auto');
  const g = gruppen(p);
  assert.equal(g.length, 1);
  assert.equal(g[0].anzahl, 2);
  assert.equal(g[0].summe, -15);

  // zweiter Import derselben Datei: nichts Neues
  const p2 = plan({ text, basis: { ...basis, ids: p.neu.map((n) => n.id) } });
  assert.equal(p2.neu.length, 0);
  assert.equal(p2.doppelt, 5);

  // Zuordnung mit Regel
  const f = fertig(p, { [g[0].stichwort]: { kat: 'Shopping', merken: true } });
  assert.equal(f.zugeordnet, 2);
  assert.deepEqual(f.regeln, [[g[0].stichwort, 'Shopping']]);
  assert.equal(f.zeilen.filter((z) => z.kategorie === 'Shopping').length, 2);
});

test('Import führt eigene Einträge mit der Bankbuchung zusammen (−2 bis +7 Tage)', () => {
  const text = [KOPF, zeile('18.11.2026', 'Drogerie', '-7,45', 'Drogerie'), zeile('30.11.2026', 'Kiosk', '-3,00', 'Kiosk')].join('\n');
  const offen = [
    { id: 'H-a', datum: '2026-11-16', betrag: -7.45, kategorie: 'Drogerie', zweck: 'Shampoo' },
    { id: 'H-b', datum: '2026-11-20', betrag: -3, kategorie: 'Snacks', zweck: '' } // 10 Tage vorher: zu weit weg
  ];
  const p = plan({ text, basis: { ids: [], offen, regeln: [] } });
  assert.deepEqual(p.zusammen, ['H-a']);
  const d = p.neu.find((n) => n.betrag === -7.45);
  assert.equal(d.kategorie, 'Drogerie');
  assert.equal(d.zweck, 'Shampoo');
  assert.equal(d.ausHandy, true);
  assert.equal(p.neu.find((n) => n.betrag === -3).ausHandy, false);
});

test('Keine Bank-CSV wird erkannt', () => {
  assert.deepEqual(plan({ text: 'Hallo;Welt\n1;2', basis: {} }), { fehler: 'keinecsv' });
  assert.deepEqual(plan({ text: KOPF + '\n', basis: {} }), { fehler: 'keinecsv' });
  assert.deepEqual(plan({ text: '', basis: {} }), { fehler: 'keinecsv' });
});

test('Stichwort für Regeln', () => {
  assert.equal(stichwort('Neuer Laden GmbH 2026/11'), 'neuer laden');
  assert.equal(stichwort('REWE'), 'rewe');
});

// ---- comdirect (erfundene Datei im Format der comdirect)
const CD = [
  ';',
  '"Umsätze Girokonto";"Zeitraum: 30 Tage";',
  '"Neuer Kontostand";"1.234,56 EUR";',
  '',
  '"Buchungstag";"Wertstellung (Valuta)";"Vorgang";"Buchungstext";"Umsatz in EUR";',
  '"offen";"21.12.2026";"Kartenverfügung";" Buchungstext: ALDI SUED SAGT DANKE Ref. X1Y2/1";"-12,30";',
  '"18.12.2026";"18.12.2026";"Übertrag / Überweisung";"Auftraggeber: Erika Beispiel Buchungstext: Vereinbarung Ref. H1/2";"600,00";',
  '"17.12.2026";"17.12.2026";"Lastschrift / Belastung";"Auftraggeber: Stadtwerke Beispielstadt Buchungstext: Abschlag Strom 12/2026 Ref. H1/3";"-1.085,50";',
  '"16.12.2026";"16.12.2026";"Kartenverfügung";" Buchungstext: REWE SAGT DANKE 4665 Ref. K9/7";"-45,10";',
  '"16.12.2026";"16.12.2026";"Kartenverfügung";" Buchungstext: REWE SAGT DANKE 4665 Ref. K9/7";"-45,10";',
  '"15.12.2026";"15.12.2026";"Übertrag / Überweisung";"Empfänger: Vermieter GmbH Kto/IBAN: DE12700500000000123456 BLZ/BIC: BYLADEMMXXX Buchungstext: Miete Dezember Ref. M5/1";"-950,00";',
  '',
  '"Alter Kontostand";"2.772,56 EUR";',
  ''
].join('\r\n');

test('comdirect: Name und Zweck werden aus dem Buchungstext getrennt', () => {
  assert.deepEqual(comdirectText('Auftraggeber: Erika Beispiel Buchungstext: Vereinbarung Ref. H1/2'), { wer: 'Erika Beispiel', zweck: 'Vereinbarung' });
  assert.deepEqual(comdirectText('Empfänger: Vermieter GmbH Kto/IBAN: DE12700500000000123456 BLZ/BIC: BYLADEMMXXX Buchungstext: Miete Dezember Ref. M5/1'), { wer: 'Vermieter GmbH', zweck: 'Miete Dezember' });
  assert.deepEqual(comdirectText(' Buchungstext: REWE SAGT DANKE 4665 Ref. K9/7'), { wer: '', zweck: 'REWE SAGT DANKE 4665' });
  assert.deepEqual(comdirectText('Irgendwas ohne Muster'), { wer: '', zweck: 'Irgendwas ohne Muster' });
});

test('comdirect: Import mit Kontostand, vorgemerkten Umsätzen, Regeln und doppelten Zeilen', () => {
  const basis = { ids: [], offen: [], regeln: [['stadtwerke', 'Strom'], ['vermieter', 'Miete']] };
  const p = plan({ text: CD, basis });
  assert.equal(p.bank, 'comdirect');
  assert.equal(p.kontostand, 1234.56);
  assert.equal(p.vorgemerkt, 1, 'offener Umsatz wird ausgelassen');
  assert.equal(p.gelesen, 5);
  assert.equal(p.neu.length, 5);
  const nach = (b) => p.neu.find((n) => n.betrag === b);
  assert.equal(nach(600).wer, 'Erika Beispiel');
  assert.equal(nach(600).zweck, 'Vereinbarung');
  assert.equal(nach(-1085.5).kategorie, 'Strom');
  assert.equal(nach(-950).wer, 'Vermieter GmbH');
  assert.equal(nach(-950).kategorie, 'Miete');
  assert.equal(nach(-950).datum, '2026-12-15');
  // zwei gleiche Kartenzahlungen am selben Tag bleiben zwei Buchungen mit verschiedenen IDs
  const rewe = p.neu.filter((n) => n.betrag === -45.1);
  assert.equal(rewe.length, 2);
  assert.notEqual(rewe[0].id, rewe[1].id);
  assert.equal(rewe[0].wer, 'REWE SAGT DANKE 4665');
  // zweiter Import derselben Datei: alles bekannt
  const p2 = plan({ text: CD, basis: { ...basis, ids: p.neu.map((n) => n.id) } });
  assert.equal(p2.neu.length, 0);
  assert.equal(p2.doppelt, 5);
  // Datei nur mit vorgemerkten Umsätzen
  const nurOffen = CD.split('\r\n').filter((z) => !/^"1\d\.12\.2026"/.test(z)).join('\r\n');
  assert.equal(plan({ text: nurOffen, basis }).fehler, 'nurvorgemerkt');
  // Commerzbank-Datei wird weiter als solche erkannt
  const cb = plan({ text: [KOPF, zeile('16.12.2026', 'Test GmbH Rechnung', '-5,00', 'Test GmbH', 'Rechnung')].join('\n'), basis });
  assert.equal(cb.bank, 'commerzbank');
  assert.equal(cb.kontostand, null);
});

test('Teilen: passendes Konto zur Datei', () => {
  const p = { bank: 'comdirect', neu: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  // Buchungen schon in einem Konto bekannt: dieses Konto
  assert.deepEqual(kontoFuerDatei(p, [{ id: '', bank: 'commerzbank', ids: ['x'] }, { id: 'k2', bank: '', ids: ['a', 'b'] }], ''), { id: 'k2', grund: 'buchungen' });
  // Mehr Treffer gewinnt
  assert.equal(kontoFuerDatei(p, [{ id: '', ids: ['a'] }, { id: 'k2', ids: ['a', 'b', 'c'] }], '').id, 'k2');
  // Gleich viele Treffer: dann entscheidet die Bank des letzten Imports
  assert.deepEqual(kontoFuerDatei(p, [{ id: '', bank: 'commerzbank', ids: ['a'] }, { id: 'k2', bank: 'comdirect', ids: ['a'] }], ''), { id: 'k2', grund: 'bank' });
  // Keine Treffer: Bank des letzten Imports
  assert.deepEqual(kontoFuerDatei(p, [{ id: '', bank: 'commerzbank', ids: [] }, { id: 'k2', bank: 'comdirect', ids: [] }], ''), { id: 'k2', grund: 'bank' });
  // Nichts bekannt oder Bank doppelt: das Konto, das vorn ist
  assert.deepEqual(kontoFuerDatei(p, [{ id: '', ids: [] }, { id: 'k2', ids: [] }], 'k2'), { id: 'k2', grund: 'aktiv' });
  assert.equal(kontoFuerDatei(p, [{ id: '', bank: 'comdirect' }, { id: 'k2', bank: 'comdirect' }], '').id, '');
  // Nur ein Konto oder kaputte Datei: nichts wechseln
  assert.equal(kontoFuerDatei(p, [{ id: 'k2', bank: 'comdirect', ids: ['a'] }], '').id, '');
  assert.equal(kontoFuerDatei({ fehler: 'keinecsv' }, [{ id: '', ids: [] }, { id: 'k2', bank: 'comdirect' }], '').id, '');
});

test('Stichwort: eine daraus gelernte Regel greift beim selben Empfänger immer', () => {
  for (const w of ['1&1 Telecom GmbH', 'REWE 4665 Markt', '313 EDEKA GILCHING', 'Shell 1234 Tankstelle', 'Bäcker  Müller', 'O2/Telefonica', 'Stadtwerke Musterstadt', 'ALDI']) {
    assert.equal(kategorieFuer([[stichwort(w), 'ja']], w, '', ''), 'ja', `${w} → ${stichwort(w)}`);
  }
});

test('Merken: bei Empfängern mit mehreren Zwecken nach dem Verwendungszweck, nie alles umlenken', () => {
  const b = (id, wer, zweck, kategorie) => ({ id, wer, zweck, kategorie, quelle: 'Bank' });
  const liste = [b('1', 'Erika Beispiel', 'Vereinbarung', 'Haushalt'), b('2', 'ERIKA BEISPIEL', 'VEREINBARUNG AUTO', 'Auto'), b('3', 'Erika Beispiel', 'Vereinbarung', 'Haushalt'),
    b('4', 'Erika Beispiel', 'Vereinbarung Pizza', 'Haushalt'), b('5', 'Supermarkt Nord', '', 'Lebensmittel'), b('6', 'Supermarkt Nord', '', 'Lebensmittel'), b('7', 'Neuer Laden', '', 'Unbekannt'),
    b('8', 'Versand AG', '123-456 Bestellung Shop DE', 'Shopping'), b('9', 'Versand AG', 'Bestellung Shop DE', 'Shopping'), b('10', 'Versand AG', 'Bestellung Shop DE', 'Shopping')];
  const v = (id) => regelVorschlag(liste.find((x) => x.id === id), liste);
  assert.deepEqual(v('4'), { begriff: 'vereinbarung pizza', an: true });
  assert.deepEqual(v('1'), { begriff: 'erika beispiel', an: false }); // nur „Vereinbarung“: nicht eindeutig
  assert.deepEqual(v('5'), { begriff: 'supermarkt nord', an: false }); // ein Einkauf anders heißt nicht: ab jetzt alle anders
  assert.deepEqual(v('7'), { begriff: 'neuer laden', an: true });
  assert.deepEqual(v('9'), { begriff: 'versand ag', an: false }); // der Zweck steht bei allen
});
