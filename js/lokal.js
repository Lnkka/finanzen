// Konto nur auf diesem Gerät: dieselben Aktionen wie das Server-Skript, aber ohne Google-Tabelle.
// Alles liegt im Speicher des Browsers. Nichts davon verlässt das Gerät, außer man sichert es selbst als Datei.
import { heuteIso, plusTage, plusMonate, budgetmonat, tageZwischen, katNameOk } from './logic.js';

const KEY = (id) => 'fz.lokal' + (id ? '.' + id : '');
const r2 = (n) => Math.round(n * 100) / 100;
const PUNKTE = { start: 50, eintrag: 10, checkin: 5, import: 50, zuordnen: 5, abschluss: 100 };
const TYPEN = ['Einnahme', 'Muss', 'Wichtig', 'Wunsch'];
const FEST = ['Urlaubskasse', 'Umbuchung (ignorieren)', 'Unbekannt'];
const EINKOMMEN = 'Einkommen';
const MAX_LISTE = 400;

/** Vorschläge beim Anlegen. fest = regelmäßige Abbuchung, wird nicht unterwegs eingetragen. */
export const VORLAGE = [
  { name: 'Wohnen & Haushalt', typ: 'Muss', fest: true }, { name: 'Handy & Internet', typ: 'Muss', fest: true },
  { name: 'Versicherungen', typ: 'Muss', fest: true }, { name: 'Raten & Kredite', typ: 'Muss', fest: true }, { name: 'Abos', typ: 'Muss', fest: true },
  { name: 'Lebensmittel', typ: 'Muss' }, { name: 'Drogerie & Apotheke', typ: 'Muss' }, { name: 'Mobilität', typ: 'Wichtig' }, { name: 'Kleidung', typ: 'Wichtig' },
  { name: 'Geschenke', typ: 'Wichtig' }, { name: 'Bargeld', typ: 'Wichtig' }, { name: 'Essen gehen', typ: 'Wunsch' }, { name: 'Freizeit', typ: 'Wunsch' }, { name: 'Shopping', typ: 'Wunsch' }
];
const REGELN = [
  ['gehalt', EINKOMMEN], ['rewe', 'Lebensmittel'], ['edeka', 'Lebensmittel'], ['aldi sued', 'Lebensmittel'], ['aldi süd', 'Lebensmittel'], ['aldi nord', 'Lebensmittel'],
  ['lidl', 'Lebensmittel'], ['kaufland', 'Lebensmittel'], ['netto marken', 'Lebensmittel'], ['penny', 'Lebensmittel'], ['bäckerei', 'Lebensmittel'],
  ['rossmann', 'Drogerie & Apotheke'], ['dm-drogerie', 'Drogerie & Apotheke'], ['dm drogerie', 'Drogerie & Apotheke'], ['apotheke', 'Drogerie & Apotheke'],
  ['aral', 'Mobilität'], ['tankstelle', 'Mobilität'], ['db vertrieb', 'Mobilität'], ['zalando', 'Kleidung'], ['amazon', 'Shopping'],
  ['netflix', 'Abos'], ['spotify', 'Abos'], ['bargeldauszahlung', 'Bargeld'], ['geldautomat', 'Bargeld'], ['lieferando', 'Essen gehen'], ['pizzeria', 'Essen gehen'], ['restaurant', 'Essen gehen']
];

function fehler(code, text) { const e = new Error(text); e.name = 'ServerFehler'; e.code = code; return e; }
const VOLL = 'Der Speicher dieses Geräts ist voll. Es wurde nichts gespeichert.';

function lade(id) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); } catch (e) { s = null; }
  if (!s) throw fehler('weg', 'Die Daten dieses Kontos sind auf diesem Gerät nicht mehr da. Lies eine Sicherung ein, wenn du eine hast.');
  return s;
}
function sichere(id, s) {
  try { localStorage.setItem(KEY(id), JSON.stringify(s)); } catch (e) { throw fehler('eingabe', VOLL); }
}

const zahlOk = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isoOk = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && plusTage(v, 0) === v;
const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
/** Monatsbeginn: 1 (Kalendermonat) oder 10 bis 28. */
export const beginnOk = (n) => n === 1 || (Number.isInteger(n) && n >= 10 && n <= 28);

// ------------------------------------------------------------------ Anlegen, sichern, löschen

/** Neues Konto. a: { name, kontostand, einkommen, beginn, sparen, budgets: { Kategorie: Betrag } } */
export function lokalAnlegen(id, a, uid) {
  const heute = heuteIso();
  if (!zahlOk(a.kontostand, -1e7, 1e7)) throw fehler('eingabe', 'Der Kontostand ist keine gültige Zahl.');
  if (!beginnOk(a.beginn)) throw fehler('eingabe', 'Der Monatsbeginn passt nicht.');
  const budget = (n) => (zahlOk((a.budgets || {})[n], 0, 100000) ? r2(a.budgets[n]) : 0);
  const kats = [
    { name: EINKOMMEN, typ: 'Einnahme', budget: zahlOk(a.einkommen, 0, 100000) ? r2(a.einkommen) : 0, reihe: 30, hinweis: '' },
    { name: 'Sonstige Einnahmen', typ: 'Einnahme', budget: 0, reihe: 31, hinweis: '' }
  ];
  let reihe = 0;
  for (const v of VORLAGE) kats.push({ name: v.name, typ: v.typ, budget: budget(v.name), reihe: v.fest ? null : ++reihe, hinweis: '' });
  kats.push({ name: 'Urlaubskasse', typ: 'Sparen', budget: zahlOk(a.sparen, 0, 100000) ? r2(a.sparen) : 0, reihe: 29, hinweis: '' },
    { name: 'Umbuchung (ignorieren)', typ: 'Ignorieren', budget: 0, reihe: null, hinweis: '' }, { name: 'Unbekannt', typ: 'Prüfen', budget: 0, reihe: null, hinweis: '' });
  sichere(id, {
    v: 1, uid, name: text(a.name, 30) || 'Eigenes Konto', beginn: a.beginn, angelegt: heute, startKonto: r2(a.kontostand), startDatum: heute, ziel: 1000,
    abgleichBank: r2(a.kontostand), abgleichDatum: heute, sicherung: '', kats, buchungen: [], regeln: REGELN.map((r) => [...r]), abschluss: {},
    aktivitaet: [{ d: heute, a: 'start', p: PUNKTE.start, id: 'start' }]
  });
}
export function lokalLoeschen(id) { try { localStorage.removeItem(KEY(id)); } catch (e) { /* egal */ } }
export function lokalUid(id) { try { return lade(id).uid; } catch (e) { return ''; } }
export function lokalDaten(id) { try { return rechne(lade(id)); } catch (e) { return null; } }

/** Inhalt der Sicherungsdatei. */
export function lokalSicherung(id) { return JSON.stringify({ app: 'finanzen', art: 'sicherung', version: 1, erstellt: heuteIso(), konto: lade(id) }); }

/** Prüft eine Sicherungsdatei und gibt den bereinigten Stand zurück. Wirft bei fremden oder kaputten Dateien. */
export function sicherungLesen(inhalt) {
  let j;
  try { j = JSON.parse(String(inhalt).replace(/^\uFEFF/, '')); } catch (e) { j = null; }
  const k = j && j.app === 'finanzen' && j.art === 'sicherung' ? j.konto : null;
  const kaputt = () => fehler('eingabe', 'Das ist keine Sicherung aus dieser App, oder die Datei ist beschädigt.');
  if (!k || !Array.isArray(k.kats) || !Array.isArray(k.buchungen) || !beginnOk(k.beginn) || !isoOk(k.startDatum) || !zahlOk(k.startKonto, -1e8, 1e8)) throw kaputt();
  if (j.version !== 1) throw fehler('eingabe', 'Die Sicherung stammt aus einer neueren Fassung der App. Bitte die App erst aktualisieren.');
  const kats = k.kats.map((x) => ({ name: text(x && x.name, 60), typ: String(x && x.typ), budget: zahlOk(x && x.budget, 0, 100000) ? x.budget : 0,
    reihe: x && Number.isFinite(x.reihe) ? x.reihe : null, hinweis: text(x && x.hinweis, 80) }));
  if (kats.some((x) => !x.name || ![...TYPEN, 'Sparen', 'Ignorieren', 'Prüfen'].includes(x.typ)) || FEST.some((n) => !kats.some((x) => x.name === n))) throw kaputt();
  const buchungen = k.buchungen.map((b) => {
    if (!b || !isoOk(b.datum) || !zahlOk(b.betrag, -1e7, 1e7) || !b.id) throw kaputt();
    return { datum: b.datum, betrag: b.betrag, wer: text(b.wer, 200), zweck: text(b.zweck, 300), kategorie: kats.some((x) => x.name === b.kategorie) ? b.kategorie : 'Unbekannt',
      quelle: b.quelle === 'Handy' ? 'Handy' : 'Bank', status: text(b.status, 20), zaehlt: b.zaehlt === 'Nein' ? 'Nein' : 'Ja', id: text(b.id, 60) };
  });
  const abschluss = {};
  for (const [m, w] of Object.entries(k.abschluss || {})) if (isoOk(m) && zahlOk(w, -1e8, 1e8)) abschluss[m] = w;
  return {
    v: 1, uid: text(k.uid, 60), name: text(k.name, 30) || 'Eigenes Konto', beginn: k.beginn, angelegt: isoOk(k.angelegt) ? k.angelegt : heuteIso(),
    startKonto: k.startKonto, startDatum: k.startDatum, ziel: zahlOk(k.ziel, 0, 100000) ? k.ziel : 1000,
    abgleichBank: zahlOk(k.abgleichBank, -1e8, 1e8) ? k.abgleichBank : k.startKonto, abgleichDatum: isoOk(k.abgleichDatum) ? k.abgleichDatum : k.startDatum,
    sicherung: isoOk(j.erstellt) ? j.erstellt : '', kats, buchungen, abschluss,
    regeln: (Array.isArray(k.regeln) ? k.regeln : []).filter((r) => Array.isArray(r) && r[0] && kats.some((x) => x.name === r[1])).map((r) => [text(r[0], 60), r[1]]),
    aktivitaet: (Array.isArray(k.aktivitaet) ? k.aktivitaet : []).filter((x) => x && isoOk(x.d)).map((x) => ({ d: x.d, a: text(x.a, 20), p: zahlOk(x.p, 0, 1000) ? x.p : 0, id: text(x.id, 80) }))
  };
}
export function lokalEinspielen(id, stand) { sichere(id, stand); }

// ------------------------------------------------------------------ Rechnen (in der Tabelle machen das die Formeln)

/** Einkommen, das kurz vor dem neuen Monat kommt, zählt schon für ihn. */
const vorabVon = (s) => ({ kat: EINKOMMEN, ab: s.beginn === 1 ? 20 : Math.max(2, s.beginn - 8) });
const bmVon = (s, b) => budgetmonat(b.datum, b.kategorie, s.beginn, null, '', vorabVon(s));

function staende(s) {
  const bank = s.buchungen.filter((b) => b.quelle === 'Bank');
  const kontoBank = r2(s.startKonto + bank.filter((b) => b.datum > s.startDatum).reduce((x, b) => x + b.betrag, 0));
  const kontostand = r2(kontoBank + s.buchungen.filter((b) => b.status === 'offen').reduce((x, b) => x + b.betrag, 0));
  // Ohne Kontoauszüge sind die eigenen Einträge alles, was es gibt: dann mit ihnen vergleichen
  return { hatBank: bank.length > 0, kontostand, vergleich: bank.length ? kontoBank : kontostand };
}

export function rechne(s) {
  const heute = heuteIso(), S = s.beginn;
  const bm = budgetmonat(heute, '', S, null, '');
  const naechster = plusMonate(bm, 1), ende = plusTage(naechster, -1);
  const alle = s.buchungen.map((b) => ({ ...b, bm: bmVon(s, b) })).sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0));
  // Wer mitten im Monat anfängt, hat für ihn noch kein vollständiges Bild: Der Plan gilt dann ab dem nächsten Monat,
  // außer der Kontoauszug reicht bis an den Monatsanfang zurück.
  const erste = alle.length ? alle[alle.length - 1].datum : heute;
  const seit = erste < s.angelegt ? erste : s.angelegt;
  const startMonat = budgetmonat(s.angelegt, '', S, null, '');
  const planStart = seit <= plusTage(startMonat, 4) ? startMonat : plusMonate(startMonat, 1);
  const plan = bm >= planStart;
  const summen = new Map();
  for (const b of alle) if (b.zaehlt === 'Ja') { const k = b.bm + '|' + b.kategorie; summen.set(k, (summen.get(k) || 0) + b.betrag); }
  const ist = (monat, k) => r2((k.typ === 'Einnahme' ? 1 : -1) * (summen.get(monat + '|' + k.name) || 0));
  const typSumme = (monat, typ) => r2(s.kats.filter((k) => k.typ === typ).reduce((x, k) => x + ist(monat, k), 0));
  const monatsZeile = (monat) => {
    const z = { monat, einnahmen: typSumme(monat, 'Einnahme'), muss: typSumme(monat, 'Muss'), wichtig: typSumme(monat, 'Wichtig'), wunsch: typSumme(monat, 'Wunsch'), sparen: typSumme(monat, 'Sparen') };
    z.ausgaben = r2(z.muss + z.wichtig + z.wunsch + typSumme(monat, 'Prüfen'));
    z.ergebnis = r2(z.einnahmen - z.ausgaben);
    return z;
  };
  const jetzt = monatsZeile(bm);
  const kat = s.kats.map((k) => ({ ...k, ist: ist(bm, k) }));
  const ausgabe = (k) => k.typ !== 'Einnahme' && k.typ !== 'Ignorieren';
  const einnahmen = kat.filter((k) => k.typ === 'Einnahme');
  const einPlan = r2(einnahmen.reduce((x, k) => x + k.budget, 0));
  const st = staende(s);
  const naechsterMonat = alle.filter((b) => b.bm > bm && b.zaehlt === 'Ja').reduce((x, b) => x + b.betrag, 0);
  // Vor dem Planstart zählt nur, was bis zum nächsten Geldeingang wirklich auf dem Konto ist
  const frei = !plan ? r2(st.kontostand - naechsterMonat) : r2(einnahmen.reduce((x, k) => x + Math.max(k.ist, k.budget), 0) - kat.filter(ausgabe).reduce((x, k) => x + Math.max(k.budget, k.ist), 0));
  const variabel = r2(kat.filter((k) => k.typ === 'Wichtig' || k.typ === 'Wunsch').reduce((x, k) => x + Math.max(0, k.budget - k.ist), 0));
  const tageRest = Math.max(0, tageZwischen(heute, ende) + 1);
  // Ohne Kontoauszüge wird der Stand der Bank immer übernommen, eine Differenz gibt es dann nicht
  const diff = st.hatBank ? r2(st.vergleich - s.abgleichBank) : 0;
  const urlaub = r2(-alle.filter((b) => b.kategorie === 'Urlaubskasse' && b.zaehlt === 'Ja').reduce((x, b) => x + b.betrag, 0));
  const sparen = (s.kats.find((k) => k.name === 'Urlaubskasse') || {}).budget || 0;
  const unbekannt = alle.filter((b) => b.kategorie === 'Unbekannt');
  const w = (v) => ({ w: v, t: null }), t = (v) => ({ w: null, t: v });

  // Verlauf ab dem ersten vollständigen Monat, höchstens zwei Jahre
  const verlauf = [];
  for (let i = 23; i >= 1; i--) {
    const monat = plusMonate(bm, -i);
    if (plusTage(monat, 4) >= erste) verlauf.push({ ...monatsZeile(monat), status: 'fertig' });
  }
  verlauf.push({ ...jetzt, status: 'laufend' });
  const abschluss = [];
  for (let monat = planStart, i = 0; monat <= bm && i < 240; monat = plusMonate(monat, 1), i++) {
    const v = monatsZeile(monat), k = s.abschluss[monat], da = typeof k === 'number';
    abschluss.push({ monat, bis: plusTage(plusMonate(monat, 1), -1), einnahmen: v.einnahmen, ausgaben: v.ausgaben, ergebnis: v.ergebnis, urlaub: v.sparen,
      kontostand: da ? k : null, sockel: 0, extra: da ? Math.max(0, k) : null, erledigt: da });
  }
  const PR = ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Prüfen'];
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return {
    stand: `${heute}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`, heute, tabelleUrl: '',
    kz: {
      monat_start: t(bm), monat_ende: t(ende), tage_rest: w(tageRest), plan_aktiv: t(plan ? 'ja' : 'nein'), plan_start: t(planStart), kontostand: w(st.kontostand),
      kontostand_bank: { w: s.abgleichBank, t: Math.abs(diff) < 0.01 ? 'stimmt mit der Bank überein' : `Differenz zur Bank: ${diff.toFixed(2).replace('.', ',')} €` },
      abgleich_datum: t(s.abgleichDatum), einnahmen: w(jetzt.einnahmen), einnahmen_plan: w(einPlan), ausgaben: w(jetzt.ausgaben), urlaub_ist: w(jetzt.sparen),
      ergebnis: w(r2(jetzt.ergebnis - jetzt.sparen)), frei: w(frei), variabel_rest: w(variabel), pro_tag: w(tageRest ? variabel / tageRest : 0),
      urlaubskasse: w(urlaub), urlaub_ziel: w(s.ziel), sockel: w(0), offene_handy: w(alle.filter((b) => b.status === 'offen').length), unbekannt: w(unbekannt.length),
      geldeingang: { w: einPlan, t: einPlan > 0 ? naechster : null }, urlaub_ueberweisen: { w: sparen, t: sparen > 0 ? naechster : null },
      prio_muss: w(jetzt.muss), prio_wichtig: w(jetzt.wichtig), prio_wunsch: w(jetzt.wunsch), prio_sparen: w(jetzt.sparen)
    },
    kategorien: kat.filter((k) => PR.slice(0, 4).includes(k.typ) || (k.typ === 'Prüfen' && k.ist !== 0)).sort((a, b) => PR.indexOf(a.typ) - PR.indexOf(b.typ))
      .map((k) => ({ kategorie: k.name, typ: k.typ, topf: 'Nein', budget: k.budget, ist: k.ist, rest: r2(k.budget - k.ist), status: '', bar: 0, fortschritt: 0, plan_budget: k.budget })),
    verlauf, urlaubsplan: Array.from({ length: 25 }, (_, i) => ({ monat: plusMonate(bm, i), fest: sparen, aus_raten: 0, kumuliert: r2(sparen * (i + 1)) })),
    toepfe: [], raten: [],
    eingabe: s.kats.filter((k) => k.reihe !== null).map((k) => ({ kategorie: k.name, typ: k.typ, reihenfolge: k.reihe })).sort((a, b) => a.reihenfolge - b.reihenfolge),
    typen: Object.fromEntries(s.kats.map((k) => [k.name, k.typ])),
    katListe: s.kats.map((k) => ({ name: k.name, typ: k.typ, topf: false, budget: k.budget, formular: k.reihe !== null, fest: false, hinweis: k.hinweis || '' })),
    buchungen: alle.slice(0, MAX_LISTE), unbekannt: unbekannt.slice(0, 200),
    zaehler: { buchungen: alle.length, eintraege: alle.filter((b) => b.quelle === 'Handy').length, gespart: Math.max(0, urlaub) },
    abschluss, aktivitaet: s.aktivitaet.map(({ d: tag, a, p: punkte }) => ({ d: tag, a, p: punkte })),
    einstellungen: { stichtag: S, sockel: 0, urlaubGrund: sparen, urlaubsziel: s.ziel, planStart, abgleichBank: s.abgleichBank, abgleichDatum: s.abgleichDatum,
      konto: { name: s.name, art: 'privat', startEinnahme: '', vorab: vorabVon(s), lokal: true, sicherung: s.sicherung || '' } }
  };
}

// ------------------------------------------------------------------ Aktionen

export async function lokalAnfrage(id, aktion, q = {}) {
  const s = lade(id);
  const heute = heuteIso();
  const ok = (info) => ({ ok: true, info: info || {}, daten: rechne(s) });
  const fertig = (info) => { sichere(id, s); return ok(info); };
  const typVon = (name) => (s.kats.find((k) => k.name === name) || {}).typ;
  const punkte = (art, p, kennung, tag) => {
    if (s.aktivitaet.some((a) => a.id === kennung)) return 0;
    s.aktivitaet.push({ d: tag || heute, a: art, p, id: kennung });
    return p;
  };
  const regelDazu = (begriff, kat) => {
    const b = text(begriff, 60).toLowerCase();
    if (b.length < 3 || !typVon(kat) || s.regeln.some((r) => r[0] === b)) return 0;
    s.regeln.unshift([b, kat]);
    return 1;
  };
  switch (aktion) {
    case 'laden': return ok();
    case 'eintragen': {
      const e = q.e || {}, typ = typVon(e.kategorie);
      if (s.buchungen.some((b) => b.id === e.id)) return ok({ doppelt: true });
      if (!/^H-[A-Za-z0-9-]{4,40}$/.test(String(e.id)) || !isoOk(e.datum)) throw fehler('eingabe', 'Der Eintrag ist unvollständig.');
      if (!zahlOk(e.betrag, 0.01, 100000)) throw fehler('eingabe', 'Der Betrag muss größer als 0 sein.');
      if (!typ) throw fehler('eingabe', 'Diese Kategorie gibt es nicht.');
      if (!['Karte', 'Bar', 'Einnahme'].includes(e.art) || (typ === 'Einnahme') !== (e.art === 'Einnahme')) throw fehler('eingabe', 'Zahlart und Kategorie passen nicht zusammen.');
      const bar = e.art === 'Bar';
      s.buchungen.push({ datum: e.datum, betrag: (e.art === 'Einnahme' ? 1 : -1) * r2(e.betrag), wer: `Handy-Eintrag (${e.art})`, zweck: text(e.notiz, 120), kategorie: e.kategorie,
        quelle: 'Handy', status: bar ? 'bar' : 'offen', zaehlt: bar ? 'Nein' : 'Ja', id: e.id });
      return fertig({ punkte: punkte('eintrag', PUNKTE.eintrag, e.id) });
    }
    case 'loeschen': {
      const i = s.buchungen.findIndex((b) => b.id === q.id);
      if (i < 0) return ok({ geloescht: false });
      if (s.buchungen[i].quelle !== 'Handy' || s.buchungen[i].status === 'zusammengeführt') throw fehler('eingabe', 'Nur eigene Einträge lassen sich löschen, die noch nicht mit der Bank verbunden sind.');
      s.buchungen.splice(i, 1);
      s.aktivitaet = s.aktivitaet.filter((a) => a.id !== q.id);
      return fertig({ geloescht: true });
    }
    case 'checkin':
      if (!isoOk(q.datum)) throw fehler('eingabe', 'Das Datum passt nicht.');
      return fertig({ punkte: punkte('checkin', PUNKTE.checkin, 'checkin-' + q.datum, q.datum) });
    case 'kategorie': {
      const budget = r2(Number(q.budget));
      if (!TYPEN.includes(q.typ) || !zahlOk(budget, 0, 100000)) throw fehler('eingabe', 'Ungültige Angaben.');
      const naechste = (typ) => {
        const e = typ === 'Einnahme';
        const max = Math.max(e ? 29 : 0, ...s.kats.filter((k) => k.reihe !== null && k.typ !== 'Sparen' && (e ? k.reihe >= 30 : k.reihe < 30)).map((k) => k.reihe)) + 1;
        return e ? max : Math.min(28, max);
      };
      if (!q.alt) {
        const name = text(q.name, 40);
        if (!katNameOk(name)) throw fehler('eingabe', 'Der Name passt nicht.');
        if (s.kats.some((k) => k.name.toLowerCase() === name.toLowerCase())) throw fehler('eingabe', `Die Kategorie „${name}“ gibt es schon.`);
        s.kats.push({ name, typ: q.typ, budget, reihe: q.formular ? naechste(q.typ) : null, hinweis: text(q.hinweis, 80) });
        return fertig({ neu: true, name });
      }
      const k = s.kats.find((x) => x.name === q.alt);
      if (!k || !TYPEN.includes(k.typ)) throw fehler('eingabe', 'Diese Kategorie lässt sich nicht ändern.');
      if ((k.typ === 'Einnahme') !== (q.typ === 'Einnahme')) throw fehler('eingabe', 'Aus einer Einnahme wird keine Ausgabe und umgekehrt.');
      Object.assign(k, { typ: q.typ, budget, hinweis: text(q.hinweis, 80), reihe: q.formular ? (k.reihe !== null ? k.reihe : naechste(q.typ)) : null });
      return fertig({ neu: false, name: k.name });
    }
    case 'importBasis':
      return { ok: true, basis: { ids: s.buchungen.map((b) => b.id), offen: s.buchungen.filter((b) => b.quelle === 'Handy' && b.status === 'offen')
        .map((b) => ({ id: b.id, datum: b.datum, betrag: b.betrag, kategorie: b.kategorie, zweck: b.zweck })), regeln: s.regeln, kategorien: s.kats.map((k) => k.name), stichtag: s.beginn, heute } };
    case 'importieren': {
      const erster = !s.buchungen.some((b) => b.quelle === 'Bank');
      const ids = new Set(s.buchungen.map((b) => b.id));
      let neu = 0, doppelt = 0, zusammen = 0, regeln = 0, angepasst = 0;
      for (const z of q.zeilen || []) {
        if (ids.has(z.id)) { doppelt++; continue; }
        if (!isoOk(z.datum) || !zahlOk(z.betrag, -1e6, 1e6) || !/^[0-9a-f]{32}$/.test(String(z.id))) throw fehler('eingabe', 'Eine Zeile im Kontoauszug ist ungültig.');
        ids.add(z.id);
        s.buchungen.push({ datum: z.datum, betrag: r2(z.betrag), wer: text(z.wer, 200), zweck: text(z.zweck, 300), kategorie: typVon(z.kategorie) ? z.kategorie : 'Unbekannt',
          quelle: 'Bank', status: 'gebucht', zaehlt: 'Ja', id: z.id });
        neu++;
      }
      for (const h of q.zusammen || []) {
        const b = s.buchungen.find((x) => x.id === h && x.quelle === 'Handy' && x.status === 'offen');
        if (b) { b.status = 'zusammengeführt'; b.zaehlt = 'Nein'; zusammen++; }
      }
      for (const r of q.regeln || []) regeln += regelDazu(r[0], r[1]);
      if (q.kontostand !== null && q.kontostand !== undefined) {
        const k = Number(q.kontostand);
        if (!zahlOk(k, -1e7, 1e7)) throw fehler('eingabe', 'Der Kontostand ist keine gültige Zahl.');
        if (erster && neu) {
          // Erster Kontoauszug: Der Stand der Bank gilt, der Anfangsstand wird daraus zurückgerechnet
          const bank = s.buchungen.filter((b) => b.quelle === 'Bank');
          const erste = bank.reduce((x, b) => (b.datum < x ? b.datum : x), heute);
          s.startDatum = plusTage(erste, -1);
          s.startKonto = r2(k - bank.reduce((x, b) => x + b.betrag, 0));
          // Eigene Einträge aus der Zeit davor stecken schon im Kontostand
          for (const b of s.buchungen) if (b.status === 'offen' && b.datum < erste) b.status = 'gebucht';
        } else if (erster || q.uebernehmen) {
          // Nur eigene Einträge (oder ausdrücklich gewünscht): den Stand der Bank übernehmen
          angepasst = r2(k - staende(s).vergleich);
          s.startKonto = r2(s.startKonto + angepasst);
        }
        s.abgleichBank = r2(k);
        s.abgleichDatum = heute;
      }
      const zug = Math.max(0, Math.min(40, Math.floor(Number(q.zugeordnet) || 0)));
      const p = neu ? punkte('import', PUNKTE.import, 'import-' + Date.now()) + (zug ? punkte('zuordnen', PUNKTE.zuordnen * zug, 'zuordnen-import-' + Date.now()) : 0) : 0;
      return fertig({ neu, doppelt, zusammen, regeln, punkte: p, angepasst });
    }
    case 'zuordnen': {
      const b = s.buchungen.find((x) => x.id === q.id);
      if (!b) throw fehler('eingabe', 'Die Buchung wurde nicht gefunden.');
      if (!typVon(q.kategorie)) throw fehler('eingabe', 'Diese Kategorie gibt es nicht.');
      const war = b.kategorie;
      b.kategorie = q.kategorie;
      const regeln = q.regel ? regelDazu(q.regel, q.kategorie) : 0;
      return fertig({ regeln, punkte: war === 'Unbekannt' ? punkte('zuordnen', PUNKTE.zuordnen, 'zuordnen-' + q.id) : 0 });
    }
    case 'abschluss':
      if (!isoOk(q.monat) || !zahlOk(q.kontostand, -1e7, 1e7)) throw fehler('eingabe', 'Der Kontostand ist keine gültige Zahl.');
      s.abschluss[q.monat] = r2(q.kontostand);
      return fertig({ punkte: punkte('abschluss', PUNKTE.abschluss, 'abschluss-' + q.monat) });
    case 'ziel':
      if (!zahlOk(Number(q.betrag), 50, 100000)) throw fehler('eingabe', 'Das Urlaubsziel muss zwischen 50 und 100.000 € liegen.');
      s.ziel = Math.round(Number(q.betrag));
      return fertig();
    case 'konto': {
      if (!text(q.name, 30)) throw fehler('eingabe', 'Bitte einen Namen eingeben.');
      if (!beginnOk(q.beginn) || !zahlOk(q.sparen, 0, 100000)) throw fehler('eingabe', 'Ungültige Angaben.');
      s.name = text(q.name, 30);
      s.beginn = q.beginn;
      s.kats.find((k) => k.name === 'Urlaubskasse').budget = r2(q.sparen);
      return fertig();
    }
    case 'gesichert': s.sicherung = heute; return fertig();
    default: throw fehler('aktion', 'Unbekannte Aktion.');
  }
}
