// Demo-Modus: erfundene Beispieldaten und ein nachgebauter Server im Browser.
// Damit lässt sich die App ausprobieren, bevor sie mit der echten Tabelle verbunden ist.
import { heuteIso, plusTage, plusMonate, budgetmonat, tageZwischen } from './logic.js';

const S = 23;
let s = null;

const r2 = (n) => Math.round(n * 100) / 100;

function erzeuge() {
  const heute = heuteIso();
  const bm = budgetmonat(heute, '', S);
  const kats = [
    ['Gehalt', 'Einnahme', 'Nein', 2400, null], ['Nebenjob', 'Einnahme', 'Nein', 0, 30],
    ['Miete', 'Muss', 'Nein', 750, null], ['Strom & Internet', 'Muss', 'Nein', 95, null], ['Versicherungen', 'Muss', 'Nein', 60, null],
    ['Auto-Rate', 'Muss', 'Nein', 180, null], ['Lebensmittel', 'Muss', 'Nein', 320, 1], ['Drogerie', 'Muss', 'Nein', 35, 4],
    ['Apotheke', 'Muss', 'Ja', 30, 9], ['Bargeld', 'Wichtig', 'Nein', 120, null], ['Mobilität', 'Wichtig', 'Nein', 60, 6],
    ['Kleidung', 'Wichtig', 'Nein', 40, 7], ['Geschenke', 'Wichtig', 'Nein', 30, 8], ['Essen gehen', 'Wunsch', 'Nein', 80, 2],
    ['Shopping', 'Wunsch', 'Nein', 70, 3], ['Freizeit', 'Wunsch', 'Nein', 60, 5], ['Hobby', 'Wunsch', 'Nein', 40, 10],
    ['Urlaubskasse', 'Sparen', 'Nein', 150, null], ['Unbekannt', 'Prüfen', 'Nein', 0, null]
  ].map(([name, typ, topf, budget, reihenfolge]) => ({ name, typ, topf, budget, reihenfolge }));
  const muster = [
    [0, 'Arbeitgeber GmbH', 'Gehalt', 'Gehalt', 2400], [1, 'Hausverwaltung Sonnig', 'Miete', 'Miete', -750], [1, 'Urlaubskonto', 'Sparrate', 'Urlaubskasse', -150],
    [2, 'Stadtwerke', 'Abschlag', 'Strom & Internet', -95], [3, 'Supermarkt am Platz', '', 'Lebensmittel', -46.8], [4, 'Autobank', 'Rate', 'Auto-Rate', -180],
    [5, 'Versicherung AG', '', 'Versicherungen', -60], [5, 'Pizzeria Sole', '', 'Essen gehen', -28.5], [6, 'Bäckerei Korn', '', 'Lebensmittel', -7.2],
    [7, 'Drogeriemarkt', '', 'Drogerie', -14.35], [8, 'Geldautomat', 'Bargeldauszahlung', 'Bargeld', -100], [9, 'Supermarkt am Platz', '', 'Lebensmittel', -63.15],
    [10, 'Kino Palast', '', 'Freizeit', -24], [11, 'Online-Versand', 'Bestellung', 'Shopping', -59.99], [12, 'Tankstelle Nord', '', 'Mobilität', -48.2],
    [13, 'Markthalle', '', 'Lebensmittel', -38.4], [14, 'Burgerladen', '', 'Essen gehen', -19.8], [15, 'Modehaus Mitte', '', 'Kleidung', -39.95],
    [16, 'Händler 24 GmbH', '', 'Unbekannt', -17.5], [18, 'Supermarkt am Platz', '', 'Lebensmittel', -52.3], [21, 'Baumarkt', '', 'Hobby', -27.9]
  ];
  const buchungen = [];
  let n = 0;
  for (const [tag, wer, zweck, kategorie, betrag] of muster) {
    const datum = plusTage(bm, tag);
    if (datum >= heute) continue;
    buchungen.push({ datum, betrag, wer, zweck, kategorie, quelle: 'Bank', status: 'gebucht', bm, zaehlt: 'Ja', id: 'demo' + String(++n).padStart(28, '0') });
  }
  for (const m of [-1, -2]) buchungen.push({ datum: plusTage(plusMonate(bm, m), 1), betrag: -150, wer: 'Urlaubskonto', zweck: 'Sparrate', kategorie: 'Urlaubskasse', quelle: 'Bank', status: 'gebucht', bm: plusMonate(bm, m), zaehlt: 'Ja', id: 'demo' + String(++n).padStart(28, '0') });
  const gestern = plusTage(heute, -1);
  if (gestern >= bm) buchungen.push({ datum: gestern, betrag: -8.9, wer: 'Handy-Eintrag (Karte)', zweck: 'Kaffee und Kuchen', kategorie: 'Essen gehen', quelle: 'Handy', status: 'offen', bm, zaehlt: 'Ja', id: 'H-demo-1' });

  const verlauf = [];
  const ein = [2400, 2400, 2460, 2400, 2400, 2520, 2400, 2400];
  const mu = [1655, 1702, 1610, 1588, 1640, 1595, 1580, 1560];
  const wi = [310, 285, 260, 240, 300, 210, 190, 205];
  const wu = [480, 455, 520, 410, 380, 350, 330, 300];
  for (let i = 0; i < 8; i++) {
    const monat = plusMonate(bm, i - 8);
    const aus = mu[i] + wi[i] + wu[i];
    verlauf.push({ monat, einnahmen: ein[i], ausgaben: aus, muss: mu[i], wichtig: wi[i], wunsch: wu[i], sparen: i >= 5 ? 150 : 0, ergebnis: ein[i] - aus, status: 'fertig' });
  }
  const aktivitaet = [{ d: plusTage(heute, -27), a: 'start', p: 50 }, { d: plusTage(heute, -15), a: 'import', p: 50 }, { d: plusTage(heute, -15), a: 'zuordnen', p: 10 }];
  for (let i = 4; i >= 1; i--) aktivitaet.push({ d: plusTage(heute, -i), a: 'eintrag', p: 10 }, { d: plusTage(heute, -i), a: 'eintrag', p: 10 });
  aktivitaet.push({ d: plusTage(heute, -1), a: 'checkin', p: 5 });
  for (const t of [-20, -19, -18, -12, -11, -9, -8, -7]) aktivitaet.push({ d: plusTage(heute, t), a: 'eintrag', p: 10 });
  aktivitaet.push({ d: plusTage(bm, 1), a: 'abschluss', p: 100 });
  return {
    heute, kats, buchungen, verlauf, aktivitaet,
    einst: { stichtag: S, sockel: 250, urlaubGrund: 150, urlaubsziel: 1500, planStart: plusMonate(bm, -3), startKonto: 380, abgleichDatum: plusTage(heute, -15) },
    raten: [{ rate: 'Auto-Rate', betrag: 180, ende: plusTage(plusMonate(bm, 6), 9), rest_raten: 6, restschuld: 1080, in_urlaub: 'Ja' }, { rate: 'Handy', betrag: 25, ende: null, rest_raten: null, restschuld: null, in_urlaub: 'Nein' }],
    abschlussErledigt: { [plusMonate(bm, -1)]: 312.4 },
    regeln: [['supermarkt', 'Lebensmittel'], ['bäckerei', 'Lebensmittel'], ['tankstelle', 'Mobilität'], ['kino', 'Freizeit'], ['pizzeria', 'Essen gehen']]
  };
}

function rechne() {
  const heute = heuteIso();
  const bm = budgetmonat(heute, '', S);
  const ende = plusTage(plusMonate(bm, 1), -1);
  const plan = bm >= s.einst.planStart;
  const tageRest = Math.max(0, tageZwischen(heute, ende) + 1);
  const kat = s.kats.map((k) => {
    const vz = k.typ === 'Einnahme' ? 1 : -1;
    const ist = r2(vz * s.buchungen.filter((b) => b.kategorie === k.name && b.bm === bm && b.zaehlt === 'Ja').reduce((x, b) => x + b.betrag, 0));
    const budget = plan ? k.budget : 0;
    const verplant = k.typ === 'Einnahme' ? 0 : (k.topf === 'Ja' && plan ? budget : Math.max(budget, ist));
    return { ...k, ist, budgetAktiv: budget, verplant };
  });
  const sum = (f) => r2(kat.filter(f).reduce((x, k) => x + k.ist, 0));
  const einnahmen = sum((k) => k.typ === 'Einnahme');
  const einPlan = r2(kat.filter((k) => k.typ === 'Einnahme').reduce((x, k) => x + k.budgetAktiv, 0));
  const prio = (t) => sum((k) => k.typ === t);
  const ausgaben = r2(prio('Muss') + prio('Wichtig') + prio('Wunsch') + prio('Prüfen'));
  const einErw = kat.filter((k) => k.typ === 'Einnahme').reduce((x, k) => x + Math.max(k.ist, k.budgetAktiv), 0);
  const frei = r2(einErw - kat.reduce((x, k) => x + k.verplant, 0));
  const variabel = r2(kat.filter((k) => (k.typ === 'Wichtig' || k.typ === 'Wunsch') && k.topf !== 'Ja').reduce((x, k) => x + Math.max(0, k.budgetAktiv - k.ist), 0));
  const bank = r2(s.einst.startKonto + s.buchungen.filter((b) => b.quelle === 'Bank' && b.datum >= plusMonate(bm, 0)).reduce((x, b) => x + b.betrag, 0));
  const kontostand = r2(bank + s.buchungen.filter((b) => b.status === 'offen').reduce((x, b) => x + b.betrag, 0));
  const urlaub = r2(-s.buchungen.filter((b) => b.kategorie === 'Urlaubskasse').reduce((x, b) => x + b.betrag, 0));
  const naechster = plusMonate(bm, 1);
  const rate = s.raten.find((r) => r.ende);
  const kz = {
    monat_start: { w: null, t: bm }, monat_ende: { w: null, t: ende }, tage_rest: { w: tageRest, t: null }, plan_aktiv: { w: null, t: plan ? 'ja' : 'nein' },
    plan_start: { w: null, t: s.einst.planStart }, kontostand: { w: kontostand, t: null }, kontostand_bank: { w: bank, t: 'stimmt mit der Bank überein' },
    abgleich_datum: { w: null, t: s.einst.abgleichDatum }, einnahmen: { w: einnahmen, t: null }, einnahmen_plan: { w: einPlan, t: null },
    ausgaben: { w: ausgaben, t: null }, urlaub_ist: { w: prio('Sparen'), t: null }, ergebnis: { w: r2(einnahmen - ausgaben - prio('Sparen')), t: null },
    frei: { w: frei, t: null }, variabel_rest: { w: variabel, t: null }, pro_tag: { w: tageRest ? variabel / tageRest : 0, t: null },
    urlaubskasse: { w: urlaub, t: null }, urlaub_ziel: { w: s.einst.urlaubsziel, t: null }, sockel: { w: s.einst.sockel, t: null },
    offene_handy: { w: s.buchungen.filter((b) => b.status === 'offen').length, t: null }, unbekannt: { w: s.buchungen.filter((b) => b.kategorie === 'Unbekannt').length, t: null },
    geldeingang: { w: 2400, t: naechster }, urlaub_ueberweisen: { w: 150, t: naechster }, haushalt: { w: 750, t: plusTage(naechster, 1) },
    apotheke_topf: { w: 48.5, t: plusTage(heute, 9) }, rate_naechste: { w: rate ? rate.betrag : 0, t: rate ? `${rate.rate}|${rate.ende}` : '' },
    prio_muss: { w: prio('Muss'), t: null }, prio_wichtig: { w: prio('Wichtig'), t: null }, prio_wunsch: { w: prio('Wunsch'), t: null }, prio_sparen: { w: prio('Sparen'), t: null }
  };
  const PR = ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Prüfen'];
  const kategorien = kat.filter((k) => PR.slice(0, 4).includes(k.typ) || (k.typ === 'Prüfen' && k.ist !== 0))
    .sort((a, b) => PR.indexOf(a.typ) - PR.indexOf(b.typ))
    .map((k) => ({ kategorie: k.name, typ: k.typ, topf: k.topf, budget: k.budgetAktiv, ist: k.ist, rest: r2(k.budgetAktiv - k.ist), status: '', bar: 0, fortschritt: 0, plan_budget: k.budget }));
  const sumTyp = (typ, monat) => r2((typ === 'Einnahme' ? 1 : -1) * s.buchungen.filter((b) => b.bm === monat && b.zaehlt === 'Ja' && (s.kats.find((k) => k.name === b.kategorie) || {}).typ === typ).reduce((x, b) => x + b.betrag, 0));
  const laufend = { monat: bm, einnahmen: sumTyp('Einnahme', bm), muss: sumTyp('Muss', bm), wichtig: sumTyp('Wichtig', bm), wunsch: sumTyp('Wunsch', bm), sparen: sumTyp('Sparen', bm), status: 'laufend' };
  laufend.ausgaben = r2(laufend.muss + laufend.wichtig + laufend.wunsch + sumTyp('Prüfen', bm));
  laufend.ergebnis = r2(laufend.einnahmen - laufend.ausgaben);
  const urlaubsplan = [];
  let kum = 0;
  for (let i = 0; i < 25; i++) {
    const monat = plusMonate(bm, i);
    const ausRaten = s.raten.filter((r) => r.ende && r.ende < monat && r.in_urlaub === 'Ja').reduce((x, r) => x + r.betrag, 0);
    const fest = s.einst.urlaubGrund + ausRaten;
    kum += fest;
    urlaubsplan.push({ monat, fest, aus_raten: ausRaten, kumuliert: kum });
  }
  const abschluss = [-2, -1, 0, 1].map((m) => {
    const monat = plusMonate(bm, m);
    const v = m === 0 ? laufend : s.verlauf.find((x) => x.monat === monat) || { einnahmen: 0, ausgaben: 0, ergebnis: 0, sparen: 0 };
    const k = s.abschlussErledigt[monat];
    return { monat, bis: plusTage(plusMonate(monat, 1), -1), einnahmen: v.einnahmen, ausgaben: v.ausgaben, ergebnis: v.ergebnis, urlaub: v.sparen,
      kontostand: k === undefined ? null : k, sockel: s.einst.sockel, extra: k === undefined ? null : Math.max(0, r2(k - s.einst.sockel)), erledigt: k !== undefined };
  });
  const sortiert = [...s.buchungen].sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0));
  return {
    stand: new Date().toISOString().slice(0, 19), heute, tabelleUrl: '', kz, kategorien,
    verlauf: [...s.verlauf, laufend], urlaubsplan, toepfe: [{ topf: 'Apotheke', monatlich: 30, eingezahlt: 90, ausgegeben: 41.5, stand: 48.5 }],
    raten: s.raten, eingabe: s.kats.filter((k) => k.reihenfolge !== null).map((k) => ({ kategorie: k.name, typ: k.typ, reihenfolge: k.reihenfolge })).sort((a, b) => a.reihenfolge - b.reihenfolge),
    typen: Object.fromEntries(s.kats.map((k) => [k.name, k.typ]).concat([['Umbuchung (ignorieren)', 'Ignorieren']])),
    katListe: s.kats.map((k) => ({ name: k.name, typ: k.typ, topf: k.topf === 'Ja', budget: k.budget, formular: k.reihenfolge !== null, fest: false, hinweis: k.hinweis || '' })),
    buchungen: sortiert.slice(0, 250), unbekannt: sortiert.filter((b) => b.kategorie === 'Unbekannt'),
    zaehler: { buchungen: s.buchungen.length, eintraege: s.buchungen.filter((b) => b.quelle === 'Handy').length, gespart: urlaub },
    abschluss, aktivitaet: s.aktivitaet,
    einstellungen: { stichtag: S, sockel: s.einst.sockel, urlaubGrund: s.einst.urlaubGrund, urlaubsziel: s.einst.urlaubsziel, planStart: s.einst.planStart, abgleichBank: bank, abgleichDatum: s.einst.abgleichDatum }
  };
}

function fehler(code, text) { const e = new Error(text); e.name = 'ServerFehler'; e.code = code; return e; }
const aktiv = (art, p, id, d) => {
  if (id && s.aktivitaet.some((a) => a.id === id)) return 0;
  s.aktivitaet.push({ d: d || heuteIso(), a: art, p, id });
  return p;
};

export async function demoAnfrage(aktion, q = {}) {
  if (!s) s = erzeuge();
  await new Promise((r) => setTimeout(r, 220));
  const ok = (info) => ({ ok: true, demo: true, info: info || {}, daten: rechne() });
  const katTyp = (name) => (s.kats.find((k) => k.name === name) || {}).typ;
  switch (aktion) {
    case 'verbinden': case 'laden': return ok();
    case 'eintragen': {
      const e = q.e || {};
      if (!katTyp(e.kategorie)) throw fehler('eingabe', 'Diese Kategorie gibt es nicht.');
      if (s.buchungen.some((b) => b.id === e.id)) return ok({ doppelt: true });
      const bar = e.art === 'Bar';
      s.buchungen.push({ datum: e.datum, betrag: (e.art === 'Einnahme' ? 1 : -1) * e.betrag, wer: `Handy-Eintrag (${e.art})`, zweck: e.notiz || '', kategorie: e.kategorie,
        quelle: 'Handy', status: bar ? 'bar' : 'offen', bm: budgetmonat(e.datum, e.kategorie, S), zaehlt: bar ? 'Nein' : 'Ja', id: e.id });
      return ok({ punkte: aktiv('eintrag', 10, e.id) });
    }
    case 'loeschen': {
      const i = s.buchungen.findIndex((b) => b.id === q.id);
      if (i < 0) return ok({ geloescht: false });
      s.buchungen.splice(i, 1);
      s.aktivitaet = s.aktivitaet.filter((a) => a.id !== q.id);
      return ok({ geloescht: true });
    }
    case 'checkin': return ok({ punkte: aktiv('checkin', 5, 'checkin-' + q.datum, q.datum) });
    case 'kategorie': {
      const budget = Math.round(Number(q.budget) * 100) / 100;
      if (!['Einnahme', 'Muss', 'Wichtig', 'Wunsch'].includes(q.typ) || !(budget >= 0)) throw fehler('eingabe', 'Ungültige Angaben.');
      const naechste = (typ) => Math.max(typ === 'Einnahme' ? 29 : 0, ...s.kats.filter((k) => k.reihenfolge !== null && (typ === 'Einnahme') === (k.reihenfolge >= 30)).map((k) => k.reihenfolge)) + 1;
      if (!q.alt) {
        const name = String(q.name || '').trim();
        if (s.kats.some((k) => k.name.toLowerCase() === name.toLowerCase())) throw fehler('eingabe', `Die Kategorie „${name}“ gibt es schon.`);
        s.kats.splice(s.kats.length - 2, 0, { name, typ: q.typ, topf: 'Nein', budget, reihenfolge: q.formular ? naechste(q.typ) : null, hinweis: q.hinweis || '' });
        return ok({ neu: true, name });
      }
      const k = s.kats.find((x) => x.name === q.alt);
      if (!k) throw fehler('eingabe', 'Die Kategorie gibt es nicht mehr.');
      Object.assign(k, { typ: q.typ, budget, hinweis: q.hinweis || '', reihenfolge: q.formular ? (k.reihenfolge !== null ? k.reihenfolge : naechste(q.typ)) : null });
      return ok({ neu: false, name: k.name });
    }
    case 'importBasis':
      return { ok: true, demo: true, basis: { ids: s.buchungen.map((b) => b.id), offen: s.buchungen.filter((b) => b.status === 'offen').map((b) => ({ id: b.id, datum: b.datum, betrag: b.betrag, kategorie: b.kategorie, zweck: b.zweck })),
        regeln: s.regeln, kategorien: s.kats.map((k) => k.name), stichtag: S, heute: heuteIso() } };
    case 'importieren': {
      let neu = 0, doppelt = 0, zusammen = 0;
      for (const z of q.zeilen || []) {
        if (s.buchungen.some((b) => b.id === z.id)) { doppelt++; continue; }
        const kategorie = katTyp(z.kategorie) ? z.kategorie : 'Unbekannt';
        s.buchungen.push({ ...z, kategorie, quelle: 'Bank', status: 'gebucht', bm: budgetmonat(z.datum, kategorie, S), zaehlt: 'Ja' });
        neu++;
      }
      for (const id of q.zusammen || []) {
        const b = s.buchungen.find((x) => x.id === id && x.status === 'offen');
        if (b) { b.status = 'zusammengeführt'; b.zaehlt = 'Nein'; zusammen++; }
      }
      for (const r of q.regeln || []) if (!s.regeln.some((x) => x[0] === r[0])) s.regeln.unshift(r);
      if (q.kontostand !== null && q.kontostand !== undefined) s.einst.abgleichDatum = heuteIso();
      const punkte = neu ? aktiv('import', 50, 'import-' + Date.now()) + (q.zugeordnet ? aktiv('zuordnen', 5 * q.zugeordnet, 'z-' + Date.now()) : 0) : 0;
      return ok({ neu, doppelt, zusammen, regeln: (q.regeln || []).length, punkte });
    }
    case 'zuordnen': {
      const b = s.buchungen.find((x) => x.id === q.id);
      if (!b) throw fehler('eingabe', 'Die Buchung wurde nicht gefunden.');
      if (!katTyp(q.kategorie)) throw fehler('eingabe', 'Diese Kategorie gibt es nicht.');
      const war = b.kategorie;
      b.kategorie = q.kategorie;
      b.bm = budgetmonat(b.datum, q.kategorie, S);
      if (q.regel && !s.regeln.some((x) => x[0] === q.regel)) s.regeln.unshift([q.regel, q.kategorie]);
      return ok({ punkte: war === 'Unbekannt' ? aktiv('zuordnen', 5, 'zuordnen-' + q.id) : 0 });
    }
    case 'abschluss':
      s.abschlussErledigt[q.monat] = Number(q.kontostand);
      return ok({ punkte: aktiv('abschluss', 100, 'abschluss-' + q.monat) });
    case 'ziel':
      s.einst.urlaubsziel = Math.round(Number(q.betrag));
      return ok();
    default:
      throw fehler('aktion', 'Unbekannte Aktion.');
  }
}

export function demoZuruecksetzen() { s = null; }
