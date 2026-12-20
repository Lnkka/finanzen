// Tests des CSV-Imports mit einer erfundenen Datei im Format der Commerzbank.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { md5, csv, datum, betrag, bereinigen, plan, gruppen, fertig, stichwort } from '../js/import.js';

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
