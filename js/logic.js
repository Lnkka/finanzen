// Reine Rechenlogik der App: Formate, Datumsrechnung, abgeleitete Zahlen, Hinweise und Belohnungen.
// Keine Bildschirm- oder Netzwerkzugriffe, damit alles mit Tests prüfbar bleibt.

const pad = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------- Datum

export function heuteIso(jetzt = new Date()) {
  return `${jetzt.getFullYear()}-${pad(jetzt.getMonth() + 1)}-${pad(jetzt.getDate())}`;
}
const utc = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const ausUtc = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const plusTage = (iso, n) => ausUtc(utc(iso) + n * 86400000);
export const tageZwischen = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const plusMonate = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return ausUtc(Date.UTC(y, m - 1 + n, d)); };
export const wochentag = (iso) => new Date(utc(iso)).getUTCDay(); // 0 = Sonntag

/** Erster Tag des Budgetmonats (gleiche Regel wie Tabelle und Server). */
export const FRUEH = 8; // so viele Tage vor dem Stichtag zählt das Übergangsgeld schon zum neuen Budgetmonat
/**
 * Kennung des Budgetmonats (sein Stichtag). „beginn“ ist der Tag, an dem der Monat „kennung“ wirklich
 * begonnen hat, weil das Geld früher kam: ab dann zählt alles schon zu ihm.
 */
export const START_EINNAHME = 'Übergangsgeld';
/** startKat: die Einnahme, mit der ein neuer Monat beginnt ('' = keine, der Monat wechselt nur am Stichtag). */
export function budgetmonat(iso, kategorie, S = 23, beginn = null, startKat = START_EINNAHME, vorab = null) {
  let [y, m, d] = iso.split('-').map(Number);
  if (!(d >= S || (startKat && kategorie === startKat && d >= S - FRUEH))) { m -= 1; if (m < 1) { m = 12; y -= 1; } }
  // Im Voraus gezahlte Einnahme (z. B. Haushaltsgeld am 20. für den nächsten Monat): zählt für den nächsten Monat,
  // ohne dass der Monat früher beginnt
  if (vorab && vorab.kat && kategorie === vorab.kat && d >= vorab.ab && (S === 1 || d < S)) {
    m += 1; if (m > 12) { m = 1; y += 1; }
    return `${y}-${pad(m)}-${pad(S)}`;
  }
  const nominal = `${y}-${pad(m)}-${pad(S)}`;
  if (beginn && beginn.kennung > nominal && iso >= beginn.tag) return beginn.kennung;
  return nominal;
}

// ---------------------------------------------------------------- Formate

const nf2 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const nf0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const nfz = new Intl.NumberFormat('de-DE');
const nfp = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 });
const z0 = (v) => (Object.is(v, -0) ? 0 : v);

export const eur = (v) => nf2.format(z0(Math.round((Number(v) || 0) * 100) / 100));
export const eur0 = (v) => nf0.format(z0(Math.round(Number(v) || 0)));
export const zahl = (v) => nfz.format(Number(v) || 0);
export const prozent = (v) => nfp.format(Number(v) || 0);
export const vorzeichen = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + nfz.format(Math.abs(Math.round(v)));

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONATE_KURZ = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const TAGE_KURZ = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];

const teile = (iso) => iso.split('-').map(Number);
export const datum = (iso) => { if (!iso) return '—'; const [y, m, d] = teile(iso); return `${pad(d)}.${pad(m)}.${y}`; };
export const datumKurz = (iso) => { if (!iso) return '—'; const [, m, d] = teile(iso); return `${pad(d)}.${pad(m)}.`; };
export const datumLang = (iso) => { const [, m, d] = teile(iso); return `${TAGE[wochentag(iso)]}, ${d}. ${MONATE[m - 1]}`; };
export const monatKurz = (iso) => { const [y, m] = teile(iso); return `${MONATE_KURZ[m - 1]} ${String(y).slice(2)}`; };
export const monatLang = (iso) => { const [y, m] = teile(iso); return `${MONATE[m - 1]} ${y}`; };
export const monatName = (iso) => MONATE[teile(iso)[1] - 1];

export function tagLabel(iso, heute) {
  const t = tageZwischen(iso, heute);
  if (t === 0) return 'Heute';
  if (t === 1) return 'Gestern';
  return `${TAGE_KURZ[wochentag(iso)]}, ${datumKurz(iso)}`;
}
export function wannText(iso, heute) {
  const t = tageZwischen(heute, iso);
  if (t === 0) return 'heute';
  if (t === 1) return 'morgen';
  if (t === -1) return 'gestern';
  if (t > 1 && t <= 14) return `in ${t} Tagen`;
  if (t < -1) return `vor ${-t} Tagen`;
  return `am ${datum(iso)}`;
}
export function gruss(jetzt = new Date()) {
  const h = jetzt.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Hallo';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

/** Erlaubte Namen für eigene Kategorien (wie im Server-Skript): keine Zeichen, die Tabellen-Formeln als Suchmuster lesen. */
export const katNameOk = (s) => /^[\p{L}\p{N}][\p{L}\p{N} &\/.,()+'-]{1,39}$/u.test(String(s || ''));

/** "12,50", "12.5", "1.234,56", "7" → Zahl. Gibt null bei ungültiger Eingabe. */
export function betragAusEingabe(text) {
  let s = String(text || '').replace(/[\s€]/g, '').replace(/[.,]$/, ''); // "12," beim Tippen zählt als 12
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= 100000 ? Math.round(n * 100) / 100 : null;
}

// ---------------------------------------------------------------- Kategorien und Budget

export const PRIO = ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Prüfen'];
export const PRIO_NAME = { Muss: 'Muss', Wichtig: 'Wichtig', Wunsch: 'Wunsch', Sparen: 'Sparen', 'Prüfen': 'Noch zuordnen', Einnahme: 'Einnahmen' };
export const PRIO_TEXT = {
  Muss: 'Fixkosten und Notwendiges', Wichtig: 'Sinnvoll, aber steuerbar', Wunsch: 'Verzichtbar', Sparen: 'Urlaubskasse', 'Prüfen': 'Bitte zuordnen'
};

export function katStatus(k) {
  const budget = Number(k.plan_budget) || 0;
  const ist = Number(k.ist) || 0;
  if (k.typ === 'Prüfen') return ist !== 0 ? 'zuordnen' : '';
  if (k.typ === 'Sparen') return budget > 0 ? (ist >= budget - 0.005 ? 'überwiesen' : 'noch offen') : '';
  if (k.topf === 'Ja') return 'Topf';
  if (budget === 0 && Math.abs(ist) < 0.005) return '';
  if (budget === 0) return 'ungeplant';
  if (ist > budget + 0.005) return 'drüber';
  if (ist >= budget - 0.005) return 'erreicht';
  if (ist > 0.85 * budget) return 'knapp';
  return 'im Rahmen';
}
export const STATUS_TON = { 'drüber': 'bad', ungeplant: 'bad', knapp: 'warn', zuordnen: 'warn', 'noch offen': 'warn', 'im Rahmen': 'good', 'überwiesen': 'good', erreicht: 'neutral', Topf: 'neutral', '': 'neutral' };

// ---------------------------------------------------------------- Belohnungen

export const RAENGE = [
  { ab: 0, name: 'Lehrling' },
  { ab: 250, name: 'Geselle' },
  { ab: 700, name: 'Vorarbeiter' },
  { ab: 1500, name: 'Meister' },
  { ab: 3000, name: 'Obermeister' },
  { ab: 5000, name: 'Werkstattleiter' }
];
export const PUNKTE_INFO = [
  ['Ausgabe eintragen', 10],
  ['Tag abhaken („Heute nichts mehr“)', 5],
  ['Kontoauszug importieren', 50],
  ['Buchung einer Kategorie zuordnen', 5],
  ['Monatsabschluss', 100],
  ['Jeder Euro in der Urlaubskasse', 1]
];
const PFLEGE = new Set(['start', 'eintrag', 'checkin', 'import', 'zuordnen', 'abschluss']);

export function rang(xp) {
  let i = 0;
  while (i + 1 < RAENGE.length && xp >= RAENGE[i + 1].ab) i++;
  const r = RAENGE[i], n = RAENGE[i + 1] || null;
  return { stufe: i + 1, name: r.name, ab: r.ab, naechster: n, fehlt: n ? n.ab - xp : 0, fortschritt: n ? (xp - r.ab) / (n.ab - r.ab) : 1 };
}

export function serie(tageSet, heute) {
  const heuteDabei = tageSet.has(heute);
  let t = heuteDabei ? heute : plusTage(heute, -1);
  let n = 0;
  while (tageSet.has(t)) { n++; t = plusTage(t, -1); }
  const sortiert = [...tageSet].sort();
  let rekord = 0, lauf = 0, vorher = null;
  for (const d of sortiert) {
    lauf = vorher && tageZwischen(vorher, d) === 1 ? lauf + 1 : 1;
    rekord = Math.max(rekord, lauf);
    vorher = d;
  }
  return { tage: n, heuteDabei, rekord: Math.max(rekord, n) };
}

/** Kalender der letzten Wochen (Montag bis Sonntag), für die Pflege-Ansicht. */
export function kalender(tageSet, heute, wochen = 8) {
  const wt = (wochentag(heute) + 6) % 7; // Montag = 0
  const start = plusTage(heute, -wt - (wochen - 1) * 7);
  const out = [];
  for (let w = 0; w < wochen; w++) {
    const woche = [];
    for (let i = 0; i < 7; i++) {
      const iso = plusTage(start, w * 7 + i);
      woche.push({ iso, aktiv: tageSet.has(iso), zukunft: iso > heute, heute: iso === heute });
    }
    out.push(woche);
  }
  return out;
}

export const ABZEICHEN = [
  { id: 'start', name: 'Startklar', text: 'Dein Konto ist in der App eingerichtet.', icon: 'link' },
  { id: 'eintrag1', name: 'Erster Eintrag', text: 'Die erste Ausgabe eingetragen.', icon: 'pen' },
  { id: 'serie3', name: 'Drangeblieben', text: '3 Tage am Stück gepflegt.', icon: 'flame' },
  { id: 'serie7', name: 'Eine Woche', text: '7 Tage am Stück gepflegt.', icon: 'flame' },
  { id: 'serie30', name: 'Gewohnheit', text: '30 Tage am Stück gepflegt.', icon: 'flame' },
  { id: 'import1', name: 'Kontoauszug', text: 'Den ersten Kontoauszug importiert.', icon: 'upload' },
  { id: 'ordnung', name: 'Ordnung', text: 'Alle Buchungen haben eine Kategorie.', icon: 'check' },
  { id: 'kassensturz', name: 'Kassensturz', text: 'Kontostand stimmt mit der Bank überein (letzte 5 Wochen).', icon: 'scale' },
  { id: 'abschluss1', name: 'Abgeschlossen', text: 'Den ersten Monatsabschluss gemacht.', icon: 'calendar' },
  { id: 'implan', name: 'Im Plan', text: 'Einen Budgetmonat ohne Minus beendet.', icon: 'target' },
  { id: 'eintrag100', name: 'Buchhalter', text: '100 Ausgaben eingetragen.', icon: 'list' },
  { id: 'sparen100', name: 'Erste 100 €', text: '100 € in der Urlaubskasse.', icon: 'coin' },
  { id: 'sparen500', name: '500 € gespart', text: '500 € in der Urlaubskasse.', icon: 'coin' },
  { id: 'urlaub', name: 'Urlaubsreif', text: 'Urlaubsziel erreicht.', icon: 'sun' },
  { id: 'team', name: 'Gemeinsam', text: 'Ihr habt beide eingezahlt.', icon: 'sparkles' },
  { id: 'rate', name: 'Rate erledigt', text: 'Eine Rate komplett abbezahlt.', icon: 'unlock' },
  { id: 'meister', name: 'Meister', text: 'Den Rang Meister erreicht.', icon: 'gear' }
];

/** Art des Kontos: privat (eigenes Geld mit Plan), haushalt (gemeinsam, mit Budgets) oder urlaub (gemeinsame Kasse mit Ziel). */
export const kontoArt = (a) => (a === 'haushalt' || a === 'urlaub' ? a : 'privat');

/** Abzeichen, die es bei einer Kontoart nicht gibt. */
const OHNE_ABZEICHEN = {
  privat: new Set(['team']),
  haushalt: new Set(['sparen100', 'sparen500', 'urlaub', 'team']),
  urlaub: new Set(['serie3', 'serie7', 'serie30', 'abschluss1', 'implan', 'eintrag100', 'rate'])
};

/**
 * Gemeinsame Urlaubskasse seit Beginn: Einzahlungen und Ausgaben je Kategorie, Geld vor dem Einrichten (start)
 * und der Schnitt der Einzahlungen aus den letzten (höchstens drei) vollen Monaten.
 */
export function urlaubskasse(d, { ausstehend = [], kontostand = 0 } = {}) {
  const r2 = (v) => Math.round(v * 100) / 100;
  const summen = { ...(d.summen || {}) };
  if (!d.summen) for (const b of d.buchungen || []) if (b.zaehlt === 'Ja') summen[b.kategorie || 'Unbekannt'] = (summen[b.kategorie || 'Unbekannt'] || 0) + zahlOder0(b.betrag);
  for (const e of ausstehend) if (e.art !== 'Bar') summen[e.kategorie] = (summen[e.kategorie] || 0) + (e.art === 'Einnahme' ? 1 : -1) * e.betrag;
  const typen = d.typen || {};
  const angeboten = new Set((d.eingabe || []).filter((e) => e.typ === 'Einnahme' && /^Von /.test(e.kategorie)).map((e) => e.kategorie));
  const ein = [], aus = [];
  for (const name of new Set([...angeboten, ...Object.keys(summen)])) {
    const s = r2(summen[name] || 0);
    if (typen[name] === 'Einnahme' || angeboten.has(name)) { if (s || angeboten.has(name)) ein.push({ name, betrag: s }); }
    else if (s) aus.push({ name, betrag: r2(-s) });
  }
  const sortiert = (l) => l.sort((a, b) => b.betrag - a.betrag);
  const summeEin = r2(ein.reduce((s, x) => s + x.betrag, 0)), summeAus = r2(aus.reduce((s, x) => s + x.betrag, 0));
  const monate = (d.verlauf || []).filter((v) => v.status === 'fertig');
  const erster = monate.findIndex((v) => v.einnahmen > 0);
  const letzte = erster < 0 ? [] : monate.slice(erster).slice(-3);
  const proMonat = letzte.length ? r2(letzte.reduce((s, v) => s + v.einnahmen, 0) / letzte.length) : 0;
  return { ein: sortiert(ein), aus: sortiert(aus), summeEin, summeAus, start: r2(kontostand - summeEin + summeAus), proMonat };
}

export function spielstand(d, heute, ausstehend = []) {
  const akt = Array.isArray(d.aktivitaet) ? d.aktivitaet : [];
  const tage = new Set(akt.filter((a) => PFLEGE.has(a.a)).map((a) => a.d));
  for (const e of ausstehend) tage.add(heute);
  const anzahl = (art) => akt.filter((a) => a.a === art).length;
  const gespart = Math.floor((d.zaehler && d.zaehler.gespart) || 0);
  const aktPunkte = akt.reduce((s, a) => s + (Number(a.p) || 0), 0) + ausstehend.length * 10;
  const xp = aktPunkte + gespart;
  const r = rang(xp);
  const s = serie(tage, heute);
  const heutePunkte = akt.filter((a) => a.d === heute).reduce((x, a) => x + (Number(a.p) || 0), 0) + ausstehend.length * 10;
  const kz = d.kz || {};
  const w = (k) => (kz[k] && typeof kz[k].w === 'number' ? kz[k].w : 0);
  const t = (k) => (kz[k] && kz[k].t) || '';
  const art = kontoArt(((d.einstellungen || {}).konto || {}).art);
  // Gemeinsame Urlaubskasse: Was eingezahlt wurde, zählt auch dann noch, wenn es im Urlaub ausgegeben ist
  let urlaub = w('urlaubskasse'), team = 0;
  if (art === 'urlaub') {
    const stand = w('kontostand') + ausstehend.reduce((x, e) => x + (e.art === 'Bar' ? 0 : e.art === 'Einnahme' ? e.betrag : -e.betrag), 0);
    const k = urlaubskasse(d, { ausstehend, kontostand: stand });
    urlaub = Math.max(stand, k.start + k.summeEin);
    team = k.ein.filter((x) => /^Von /.test(x.name) && x.betrag > 0).length;
  }
  const ziel = w('urlaub_ziel');
  const eintraege = anzahl('eintrag') + ausstehend.length;
  const abgleich = (d.einstellungen && d.einstellungen.abgleichDatum) || t('abgleich_datum');
  const planStart = (d.einstellungen && d.einstellungen.planStart) || t('plan_start');
  const status = {
    start: [anzahl('start') > 0 ? 1 : 0, 1],
    eintrag1: [Math.min(eintraege, 1), 1],
    serie3: [Math.min(s.rekord, 3), 3],
    serie7: [Math.min(s.rekord, 7), 7],
    serie30: [Math.min(s.rekord, 30), 30],
    import1: [Math.min(anzahl('import'), 1), 1],
    ordnung: [anzahl('import') > 0 && w('unbekannt') === 0 ? 1 : 0, 1],
    kassensturz: [t('kontostand_bank').startsWith('stimmt') && abgleich && tageZwischen(abgleich, heute) <= 35 && anzahl('import') > 0 ? 1 : 0, 1],
    abschluss1: [Math.min(anzahl('abschluss'), 1), 1],
    implan: [(d.verlauf || []).some((v) => v.status === 'fertig' && planStart && v.monat >= planStart && v.ergebnis >= 0) ? 1 : 0, 1],
    eintrag100: [Math.min(eintraege, 100), 100],
    sparen100: [Math.min(urlaub, 100), 100],
    sparen500: [Math.min(urlaub, 500), 500],
    urlaub: [ziel > 0 ? Math.min(urlaub, ziel) : 0, ziel > 0 ? ziel : 1],
    team: [Math.min(team, 2), 2],
    rate: [(d.raten || []).some((x) => x.ende && x.ende < heute) ? 1 : 0, 1],
    meister: [Math.min(xp, 1500), 1500]
  };
  const abzeichen = ABZEICHEN.filter((a) => !OHNE_ABZEICHEN[art].has(a.id)).map((a) => {
    const [ist, soll] = status[a.id];
    return { ...a, erreicht: ist >= soll && soll > 0, fortschritt: soll > 0 ? Math.max(0, Math.min(1, ist / soll)) : 0, ist, soll };
  });
  return { xp, rang: r, serie: s, kalender: kalender(tage, heute, 6), abzeichen, heutePunkte, eintraege };
}

// ---------------------------------------------------------------- Gesamtmodell für die Oberfläche

const zahlOder0 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * Baut aus der Server-Antwort alles, was die Oberfläche braucht.
 * ausstehend: eigene Einträge, die noch nicht bestätigt sind (werden schon mitgerechnet).
 */
export function modell(d, { heute, ausstehend = [] } = {}) {
  heute = heute || d.heute || heuteIso();
  const kz = d.kz || {};
  const w = (k) => zahlOder0(kz[k] && kz[k].w);
  const t = (k) => (kz[k] && kz[k].t) || '';
  const einst = d.einstellungen || {};
  const S = einst.stichtag || 23;
  // Konto: Name, Art (privat, haushalt oder urlaub) und die Einnahme, mit der ein neuer Monat beginnt
  const kontoRoh = einst.konto || {};
  const konto = { name: typeof kontoRoh.name === 'string' ? kontoRoh.name : '', art: kontoArt(kontoRoh.art), ...(kontoRoh.uebernimmt === true || kontoRoh.art === 'urlaub' ? { uebernimmt: true } : {}), ...(kontoRoh.lokal === true ? { lokal: true, sicherung: kontoRoh.sicherung || '' } : {}) };
  const hatUrlaub = konto.art === 'privat'; // eigene Urlaubskasse als Teil des Plans
  const istUrlaub = konto.art === 'urlaub'; // das ganze Konto ist die Urlaubskasse
  const startKat = typeof kontoRoh.startEinnahme === 'string' ? kontoRoh.startEinnahme : START_EINNAHME;
  const vorabRoh = kontoRoh.vorab;
  const vorab = vorabRoh && typeof vorabRoh.kat === 'string' && vorabRoh.kat ? { kat: vorabRoh.kat, ab: Number(vorabRoh.ab) || 15 } : null;
  const monatStart = t('monat_start') || budgetmonat(heute, '', S, null, startKat);
  const monatEnde = t('monat_ende') || plusTage(plusMonate(monatStart, 1), -1);
  const planAktiv = t('plan_aktiv') === 'ja';
  const tageRest = Math.max(0, tageZwischen(heute, monatEnde) + 1);
  // Kam das Geld früher, hat der Monat schon vor seinem Stichtag begonnen
  const monatBeginn = t('monat_beginn') && t('monat_beginn') < monatStart ? t('monat_beginn') : monatStart;
  const beginn = { kennung: monatStart, tag: monatBeginn };
  const tageGesamt = tageZwischen(monatBeginn, monatEnde) + 1;

  // eigene, noch nicht bestätigte Einträge schon einrechnen
  const katListe = (d.kategorien || []).map((k) => ({ ...k, ist: zahlOder0(k.ist), plan_budget: zahlOder0(k.plan_budget) }));
  let kontostand = w('kontostand');
  let einnahmen = w('einnahmen');
  let offene = w('offene_handy');
  for (const e of ausstehend) {
    if (e.art === 'Bar') continue;
    const vz = e.art === 'Einnahme' ? 1 : -1;
    kontostand += vz * e.betrag;
    offene += 1;
    if (budgetmonat(e.datum, e.kategorie, S, beginn, startKat, vorab) !== monatStart) continue;
    if (e.art === 'Einnahme') { einnahmen += e.betrag; continue; }
    const k = katListe.find((x) => x.kategorie === e.kategorie);
    if (k) k.ist = Math.round((k.ist + e.betrag) * 100) / 100;
  }

  const kategorien = katListe.map((k) => {
    const status = katStatus(k);
    return { ...k, status, ton: STATUS_TON[status] || 'neutral', rest: Math.round((k.plan_budget - k.ist) * 100) / 100,
      anteil: k.plan_budget > 0 ? Math.max(0, Math.min(1, k.ist / k.plan_budget)) : (k.ist > 0 ? 1 : 0) };
  });
  const gruppen = PRIO.map((typ) => ({ typ, name: PRIO_NAME[typ], text: PRIO_TEXT[typ], liste: kategorien.filter((k) => k.typ === typ && (k.plan_budget > 0 || Math.abs(k.ist) > 0.005)) }))
    .filter((g) => g.liste.length);

  // Alltagsbudget: alles, was man unterwegs einträgt (Kategorien im Eingabeformular), ohne Töpfe
  const eingabeNamen = new Set((d.eingabe || []).filter((e) => e.typ !== 'Einnahme').map((e) => e.kategorie));
  const alltagKats = kategorien.filter((k) => eingabeNamen.has(k.kategorie) && k.topf !== 'Ja' && k.typ !== 'Einnahme' && k.typ !== 'Sparen');
  const alltagBudget = alltagKats.reduce((s, k) => s + k.plan_budget, 0);
  const alltagIst = alltagKats.reduce((s, k) => s + k.ist, 0);
  const alltagRest = Math.round((alltagBudget - alltagIst) * 100) / 100;
  // Buchungen: eigene ausstehende zuerst
  const ausstehendBuchungen = ausstehend.map((e) => ({
    datum: e.datum, betrag: (e.art === 'Einnahme' ? 1 : -1) * e.betrag, wer: `Handy-Eintrag (${e.art})`, zweck: e.notiz || '',
    kategorie: e.kategorie, quelle: 'Handy', status: e.zustand === 'wartet' ? 'wartet' : 'sendet', id: e.id, bm: budgetmonat(e.datum, e.kategorie, S, beginn, startKat, vorab), zaehlt: e.art === 'Bar' ? 'Nein' : 'Ja'
  }));
  const bekannt = new Set(ausstehend.map((e) => e.id));
  const buchungen = [...ausstehendBuchungen, ...(d.buchungen || []).filter((b) => !bekannt.has(b.id))]
    .sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0));

  // Eigene Einnahmen, die noch unterwegs sind, erhöhen den Puffer sofort
  const eingaenge = geldeingaenge({ liste: d.katListe, buchungen, monatStart });
  const einnahmenErw = planAktiv ? einnahmenErwartet(eingaenge, einnahmen, w('einnahmen_plan')) : einnahmen;
  const freiDazu = !planAktiv || !eingaenge ? 0 : einnahmenErw - einnahmenErwartet(geldeingaenge({ liste: d.katListe, buchungen: d.buchungen, monatStart }), 0, 0);
  const frei = w('frei') + freiDazu - ausstehend.filter((e) => e.art === 'Karte' && budgetmonat(e.datum, e.kategorie, S, beginn, startKat, vorab) === monatStart)
    .reduce((s, e) => { const k = katListe.find((x) => x.kategorie === e.kategorie); return s + (k && k.topf !== 'Ja' && k.ist > k.plan_budget ? Math.min(e.betrag, k.ist - k.plan_budget) : 0); }, 0);
  const proTag = planAktiv ? (tageRest > 0 ? alltagRest / tageRest : 0) : (tageRest > 0 ? frei / tageRest : 0);
  const alltag = {
    budget: alltagBudget, ist: alltagIst, rest: alltagRest, proTag,
    verbraucht: alltagBudget > 0 ? Math.min(1.5, alltagIst / alltagBudget) : 0,
    monatVorbei: tageGesamt > 0 ? Math.min(1, (tageGesamt - tageRest + 1) / tageGesamt) : 0,
    kategorien: alltagKats
  };

  const prioSumme = (typ) => kategorien.filter((k) => k.typ === typ).reduce((s, k) => s + k.ist, 0);
  const einkommen = einnahmenErw;
  const prioritaeten = ['Muss', 'Wichtig', 'Wunsch', 'Sparen'].map((typ) => ({ typ, betrag: prioSumme(typ) }));
  const verplant = prioritaeten.reduce((s, p) => s + p.betrag, 0) + prioSumme('Prüfen');
  prioritaeten.push({ typ: 'Übrig', betrag: Math.round((einkommen - verplant) * 100) / 100 });
  for (const p of prioritaeten) p.anteil = einkommen > 0 ? p.betrag / einkommen : 0;
  const ausgaben = prioSumme('Muss') + prioSumme('Wichtig') + prioSumme('Wunsch') + prioSumme('Prüfen');

  const spiel = spielstand(d, heute, ausstehend);
  const hinweise = hinweiseBauen({ d, heute, kategorien, frei, offene, buchungen, planAktiv });
  // Geld, das früher kam und schon zum nächsten Budgetmonat zählt (z. B. Übergangsgeld am 18. statt am 23.)
  // Im Haushaltskonto: im Voraus gezahltes Haushaltsgeld für den nächsten Monat
  const vorabEingang = (d.buchungen || []).find((b) => b.bm > monatStart && b.zaehlt === 'Ja' && b.betrag > 0
    && ((startKat && b.kategorie === startKat) || (vorab && b.kategorie === vorab.kat))) || null;
  // Der feste Betrag für die Urlaubskasse in diesem Monat: solange er nicht gebucht ist, steht er oben an
  const urlaubFest = zahlOder0(((d.urlaubsplan || []).find((r) => r.monat === monatStart) || {}).fest) || einst.urlaubGrund || 0;
  const urlaubOffen = planAktiv && hatUrlaub ? Math.max(0, Math.round((urlaubFest - w('urlaub_ist')) * 100) / 100) : 0;
  const katHaushalt = hatUrlaub && planAktiv ? kategorien.find((k) => k.kategorie === 'Haushalt' && k.typ === 'Muss') : null;
  const haushaltOffen = katHaushalt ? Math.max(0, katHaushalt.rest) : 0;
  const termine = istUrlaub ? [] : termineBauen({ kz: d.kz || {}, heute, monatEnde: planAktiv ? monatEnde : null, vorabEingang, urlaubOffen, haushaltOffen, hatUrlaub });
  const abschluss = istUrlaub ? null : abschlussFaellig(d, { heute, monatStart, monatEnde, kontostand });

  // Urlaubskasse und Prognose
  const kasse = istUrlaub ? urlaubskasse(d, { ausstehend, kontostand }) : null;
  const urlaubStand = istUrlaub ? Math.round(kontostand * 100) / 100 : w('urlaubskasse');
  const urlaubZiel = w('urlaub_ziel') || einst.urlaubsziel || 0;
  let prognose = null;
  if (istUrlaub) {
    const monate = kasse.proMonat > 0 ? Math.ceil((urlaubZiel - urlaubStand) / kasse.proMonat) : 0;
    if (monate > 0 && monate <= 60) prognose = plusMonate(monatStart, monate);
  } else if (urlaubZiel > 0 && urlaubStand < urlaubZiel) {
    let summe = urlaubStand;
    for (const r of (d.urlaubsplan || [])) {
      if (r.monat < monatStart) continue;
      summe += r.monat === monatStart ? Math.max(0, zahlOder0(r.fest) - w('urlaub_ist')) : zahlOder0(r.fest);
      if (summe >= urlaubZiel) { prognose = r.monat; break; }
    }
  }

  return {
    heute, monatStart, monatBeginn, beginn, monatEnde, tageRest, tageGesamt, planAktiv, S, konto, hatUrlaub, istUrlaub, kasse, startKat, vorab,
    kontostand: Math.round(kontostand * 100) / 100, frei: Math.round(frei * 100) / 100, einnahmen, einkommen, ausgaben,
    abgleichText: t('kontostand_bank'), offene, letzteBank: (buchungen.find((b) => b.quelle === 'Bank') || {}).datum || null, unbekannt: (d.unbekannt || []).length || w('unbekannt'),
    kategorien, gruppen, alltag, prioritaeten, buchungen, hinweise, termine, abschluss, spiel,
    eingaenge, einnahmenPlan: w('einnahmen_plan'),
    rechnung: kalkulation({ kategorien, eingabe: d.eingabe, katListe: d.katListe, einnahmenPlan: w('einnahmen_plan'), raten: d.raten, heute, planAktiv }),
    budget: monatsBudget({ kategorien, eingabe: d.eingabe, einnahmenErw, urlaub: hatUrlaub ? Math.max(w('urlaub_ist'), urlaubFest) : 0 }),
    strich: untermStrich({ kategorien, einnahmen, einnahmenPlan: einnahmenErw, urlaubIst: w('urlaub_ist'), urlaubFest: hatUrlaub ? urlaubFest : 0,
      verlauf: (d.verlauf || []).filter((v) => v.status === 'fertig' || v.status === 'laufend') }),
    urlaub: { stand: urlaubStand, ziel: urlaubZiel, anteil: urlaubZiel > 0 ? Math.max(0, Math.min(1, urlaubStand / urlaubZiel)) : 0, prognose, plan: d.urlaubsplan || [], grund: einst.urlaubGrund || 0 },
    abschlussListe: d.abschluss || [], raten: istUrlaub ? [] : d.raten || [], toepfe: istUrlaub ? [] : d.toepfe || [], verlauf: verlaufZeigen(d.verlauf, istUrlaub),
    eingabe: d.eingabe || [], typen: d.typen || {}, katListe: d.katListe || null, unbekanntListe: d.unbekannt || [], tabelleUrl: d.tabelleUrl || '', stand: d.stand || ''
  };
}

/** Monate für den Verlauf. Beim Urlaubskonto ohne die leeren Monate vor der ersten Buchung. */
function verlaufZeigen(verlauf, istUrlaub) {
  const liste = (verlauf || []).filter((v) => v.status === 'fertig' || v.status === 'laufend');
  if (!istUrlaub) return liste;
  const erster = liste.findIndex((v) => v.einnahmen || v.ausgaben);
  // Hier gibt es kein Muss, Wichtig oder Wunsch, nur Ausgaben
  return (erster < 0 ? liste.slice(-1) : liste.slice(erster)).map((v) => ({ ...v, muss: 0, wichtig: 0, wunsch: v.ausgaben }));
}

/**
 * Rechnung „Was bleibt übrig?“ nach Plan: Einkommen minus feste Kosten, Rücklagen und Urlaubskasse = Budget im Monat
 * (dieselbe Zahl wie in monatsBudget, nur ohne Abweichungen vom Plan), und wofür das Budget gedacht ist.
 * Feste Kosten: Muss-Kategorien, die man nicht unterwegs einträgt (Überweisungen, Lastschriften, Raten).
 * Rücklagen: Monatsbetrag der übrigen Töpfe. Grundbedarf: Muss-Kategorien aus dem Eintragen-Formular (z. B. Lebensmittel).
 * Dazu, wie viel frei wird, wenn die Raten mit Enddatum auslaufen.
 */
export function kalkulation({ kategorien, eingabe, katListe, einnahmenPlan, raten, heute, planAktiv = true }) {
  const r2 = (v) => Math.round(v * 100) / 100;
  const betragVon = (k) => zahlOder0(planAktiv ? k.plan_budget : k.budget);
  const imFormular = new Set((eingabe || []).filter((e) => e.typ !== 'Einnahme').map((e) => e.kategorie));
  const posten = (liste) => liste.map((k) => ({ name: k.kategorie, betrag: r2(betragVon(k)) })).filter((x) => x.betrag > 0)
    .sort((a, b) => b.betrag - a.betrag);
  const block = (liste) => { const l = posten(liste); return { liste: l, summe: r2(l.reduce((s, x) => s + x.betrag, 0)) }; };
  const kats = kategorien || [];
  const istFest = (k) => k.typ === 'Muss' && !imFormular.has(k.kategorie);
  const offen = (typ) => block(kats.filter((k) => k.typ === typ && !istFest(k) && k.topf !== 'Ja'));
  const fest = block(kats.filter(istFest));
  const ruecklagen = block(kats.filter((k) => ['Muss', 'Wichtig', 'Wunsch'].includes(k.typ) && !istFest(k) && k.topf === 'Ja'));
  const sparen = block(kats.filter((k) => k.typ === 'Sparen'));
  const grund = offen('Muss'), wichtig = offen('Wichtig'), wunsch = offen('Wunsch');
  const quellen = (katListe || []).filter((k) => k && k.typ === 'Einnahme' && zahlOder0(k.budget) > 0).map((k) => ({ name: k.name, betrag: r2(zahlOder0(k.budget)) }));
  const einkommen = r2(zahlOder0(einnahmenPlan) || quellen.reduce((s, x) => s + x.betrag, 0));
  const monat = r2(einkommen - fest.summe - ruecklagen.summe - sparen.summe);
  const puffer = r2(monat - grund.summe - wichtig.summe - wunsch.summe);
  // Raten mit Enddatum, die noch laufen und im Plan stehen: der Reihe nach, wie viel bis dahin zusammen frei wird
  const laufend = new Set(fest.liste.map((x) => x.name));
  let summe = 0;
  const ausblick = (raten || []).filter((r) => r && r.ende && r.ende >= (heute || '') && zahlOder0(r.betrag) > 0)
    .filter((r) => [...laufend].some((n) => n.toLowerCase().startsWith(String(r.rate || '').toLowerCase())))
    .sort((a, b) => (a.ende < b.ende ? -1 : a.ende > b.ende ? 1 : 0))
    .map((r) => { summe = r2(summe + zahlOder0(r.betrag)); return { name: r.rate, ende: r.ende, betrag: r2(zahlOder0(r.betrag)), zusammen: summe }; });
  return { einkommen, quellen, fest, ruecklagen, sparen, monat, grund, wichtig, wunsch, puffer, ausblick };
}

/**
 * Was am Ende des Budgetmonats übrig bleibt, wenn ab jetzt jedes Budget eingehalten wird:
 * erwartete Einnahmen (mindestens der Plan) minus Ausgaben (je Kategorie das Budget oder,
 * wenn schon mehr ausgegeben ist, das Ausgegebene; bei Töpfen der Monatsbetrag). Davon geht der feste Betrag in die Urlaubskasse.
 * Dazu die Ergebnisse der letzten abgeschlossenen Monate zum Vergleich.
 */
export function untermStrich({ kategorien, einnahmen, einnahmenPlan, urlaubIst = 0, urlaubFest = 0, verlauf = [] }) {
  const r2 = (v) => Math.round(v * 100) / 100;
  const aus = (kategorien || []).filter((k) => ['Muss', 'Wichtig', 'Wunsch', 'Prüfen'].includes(k.typ));
  const ausgabenBisher = r2(aus.reduce((s, k) => s + zahlOder0(k.ist), 0));
  // Töpfe: Zurückgelegt wird immer der Monatsbetrag. Größere Ausgaben zahlt der Topf, nicht dieser Monat (wie „Puffer im Plan“)
  const ausgabenErw = r2(aus.reduce((s, k) => s + (k.topf === 'Ja' ? zahlOder0(k.plan_budget) : Math.max(zahlOder0(k.ist), zahlOder0(k.plan_budget))), 0));
  const einnahmenErw = r2(Math.max(zahlOder0(einnahmen), zahlOder0(einnahmenPlan)));
  const gesamt = r2(einnahmenErw - ausgabenErw);
  const urlaub = r2(Math.max(zahlOder0(urlaubIst), zahlOder0(urlaubFest)));
  const monate = (verlauf || []).filter((v) => v.status === 'fertig' && typeof v.ergebnis === 'number').slice(-6)
    .map((v) => ({ monat: v.monat, wert: r2(v.ergebnis) }));
  return {
    einnahmen: r2(zahlOder0(einnahmen)), einnahmenErw, ausgabenBisher, ausgabenErw, gesamt, urlaub, rest: r2(gesamt - urlaub),
    monate, schnitt: monate.length ? r2(monate.reduce((s, x) => s + x.wert, 0) / monate.length) : null
  };
}

/**
 * Mit wie viel Einnahmen ist diesen Monat zu rechnen? Je Quelle der Plan oder, wenn schon mehr kam, das Ist.
 * Zusätzliches Geld (Verkauf, Erstattung) zählt also sofort und nicht erst, wenn alles Geplante da ist.
 */
export function einnahmenErwartet(eingaenge, einnahmen, plan) {
  if (!eingaenge) return Math.max(einnahmen, plan);
  const r = eingaenge.geplant.reduce((s, x) => s + Math.max(x.ist, x.plan), 0) + eingaenge.sonstige.reduce((s, x) => s + x.ist, 0);
  return Math.round(r * 100) / 100;
}

/**
 * Budget zum Ausgeben: Was ist im Monat da, und was davon ist jetzt noch übrig?
 * Vom erwarteten Einkommen gehen vorweg ab: feste Kosten (Muss, das man nicht unterwegs einträgt),
 * Rücklagen (Monatsbetrag der Töpfe) und die Urlaubskasse. Der Rest ist das Budget. „Jetzt“ zieht ab,
 * was davon schon ausgegeben ist. Feste Kosten zählen voll, auch wenn sie erst später abgebucht werden.
 */
export function monatsBudget({ kategorien, eingabe, einnahmenErw, urlaub = 0 }) {
  const r2 = (v) => Math.round(v * 100) / 100;
  const imFormular = new Set((eingabe || []).filter((e) => e.typ !== 'Einnahme').map((e) => e.kategorie));
  let fest = 0, ruecklagen = 0, ausgegeben = 0;
  for (const k of kategorien || []) {
    const ist = zahlOder0(k.ist), plan = zahlOder0(k.plan_budget), topf = k.topf === 'Ja';
    if (!['Muss', 'Wichtig', 'Wunsch', 'Prüfen'].includes(k.typ)) continue;
    if (k.typ === 'Muss' && !imFormular.has(k.kategorie)) fest += topf ? plan : Math.max(ist, plan);
    else if (topf) ruecklagen += plan;
    else ausgegeben += ist;
  }
  const monat = r2(zahlOder0(einnahmenErw) - fest - ruecklagen - zahlOder0(urlaub));
  return {
    einkommen: r2(zahlOder0(einnahmenErw)), fest: r2(fest), ruecklagen: r2(ruecklagen), urlaub: r2(zahlOder0(urlaub)),
    monat, ausgegeben: r2(ausgegeben), jetzt: r2(monat - ausgegeben), anteil: monat > 0 ? Math.max(0, Math.min(1, ausgegeben / monat)) : 1
  };
}

/**
 * Geldeingänge des laufenden Monats je Einnahme-Kategorie.
 * geplant: Einnahmen mit Plan-Betrag (z. B. Haushaltsgeld, Kindergeld), mit Ist und ob sie schon da sind.
 * sonstige: Einnahmen ohne Plan (z. B. Erstattungen), nur wenn diesen Monat etwas kam.
 * Ohne Kategorienliste vom Server (Skript älter als 1.3) gibt es nichts.
 */
export function geldeingaenge({ liste, buchungen, monatStart }) {
  if (!Array.isArray(liste)) return null;
  const r2 = (v) => Math.round(v * 100) / 100;
  const ist = {};
  for (const b of buchungen || []) {
    if (b.bm !== monatStart || b.zaehlt !== 'Ja' || typeof b.betrag !== 'number' || !(b.betrag > 0)) continue;
    ist[b.kategorie] = (ist[b.kategorie] || 0) + b.betrag;
  }
  const quellen = liste.filter((k) => k && k.typ === 'Einnahme' && k.name);
  const geplant = quellen.filter((k) => zahlOder0(k.budget) > 0).map((k) => {
    const wert = r2(ist[k.name] || 0);
    return { name: k.name, plan: zahlOder0(k.budget), ist: wert, da: wert >= zahlOder0(k.budget) - 0.5 };
  });
  const sonstige = quellen.filter((k) => !(zahlOder0(k.budget) > 0)).map((k) => ({ name: k.name, ist: r2(ist[k.name] || 0) })).filter((x) => x.ist > 0);
  return {
    geplant, sonstige,
    ist: r2(geplant.reduce((s, x) => s + x.ist, 0)),
    plan: r2(geplant.reduce((s, x) => s + x.plan, 0)),
    offen: geplant.filter((x) => !x.da).length
  };
}

/** Letzter Tag eines Budgetmonats (bm = erster Tag, z. B. 2026-11-23 → 2026-12-22). */
export const bmEnde = (bm) => plusTage(plusMonate(bm, 1), -1);
/** Name eines Budgetmonats nach dem Monat, in dem er überwiegend liegt (23.11.–22.12. → Dezember 2026). */
export const bmName = (bm) => monatLang(bmEnde(bm));
export const bmKurz = (bm) => monatKurz(bmEnde(bm));
export const bmZeitraum = (bm) => `${datumKurz(bm)} bis ${datumKurz(bmEnde(bm))}`;

const ZIEL_REIHENFOLGE = ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Einnahme', 'Ignorieren'];
/** Kategorien, denen man eine Buchung zuordnen kann (nach Vorzeichen), gruppiert nach Typ. */
export function zielKategorien(m, betrag) {
  const typen = m.typen && Object.keys(m.typen).length ? m.typen
    : Object.fromEntries([...m.kategorien.map((k) => [k.kategorie, k.typ]), ...m.eingabe.map((e) => [e.kategorie, e.typ])]);
  // Geld zurück (z. B. Retoure) gehört zur Ausgaben-Kategorie und senkt dort das Ausgegebene
  const erlaubt = betrag > 0 ? ['Einnahme', 'Muss', 'Wichtig', 'Wunsch', 'Ignorieren'] : ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Ignorieren'];
  const gruppen = new Map();
  for (const [name, typ] of Object.entries(typen)) {
    if (!erlaubt.includes(typ)) continue;
    if (!gruppen.has(typ)) gruppen.set(typ, []);
    gruppen.get(typ).push(name);
  }
  const rang = (typ) => (betrag > 0 && typ === 'Einnahme' ? -1 : ZIEL_REIHENFOLGE.indexOf(typ));
  return [...gruppen.entries()].sort((a, b) => rang(a[0]) - rang(b[0]))
    .map(([typ, namen]) => ({ typ, name: typ === 'Ignorieren' ? 'Nicht mitzählen' : betrag > 0 && typ !== 'Einnahme' ? `Geld zurück: ${PRIO_NAME[typ]}` : (PRIO_NAME[typ] || typ), namen }));
}

/** Wirkung einer geplanten Ausgabe auf Budget und Puffer (Kauf-Check und Eintragen). */
export function wirkung(m, kategorie, betrag) {
  const k = m.kategorien.find((x) => x.kategorie === kategorie);
  if (!k || !(betrag > 0)) return null;
  if (k.topf === 'Ja') {
    const t = m.toepfe.find((x) => x.topf === kategorie);
    const stand = t ? (Number(t.stand) || 0) : 0;
    const nach = Math.round((stand - betrag) * 100) / 100;
    return { art: 'topf', ton: nach >= 0 ? 'good' : 'warn', nach, stand, k };
  }
  const alltag = m.alltag.kategorien.some((x) => x.kategorie === kategorie);
  const proTagNach = alltag && m.tageRest > 0 ? (m.alltag.rest - betrag) / m.tageRest : null;
  if (k.plan_budget <= 0) {
    const puffer = Math.round((m.frei - betrag) * 100) / 100;
    return { art: 'ungeplant', ton: puffer >= 0 ? 'warn' : 'bad', nach: -betrag, puffer, proTagNach, k };
  }
  const nach = Math.round((k.rest - betrag) * 100) / 100;
  const ueber = nach < 0 ? Math.min(betrag, -nach) : 0;
  const puffer = Math.round((m.frei - ueber) * 100) / 100;
  const ton = nach >= Math.max(5, 0.1 * k.plan_budget) ? 'good' : nach >= 0 ? 'warn' : 'bad';
  return { art: 'budget', ton, nach, puffer, proTagNach, k };
}

/** Kategorien über Budget (oder ohne Budget), größte Überschreitung zuerst. Unter 10 € gilt als klein. */
export function ueberzogen(kategorien) {
  const liste = (kategorien || []).filter((k) => k.status === 'drüber' || k.status === 'ungeplant')
    .map((k) => {
      const zuViel = Math.round((k.ist - k.plan_budget) * 100) / 100;
      return { name: k.kategorie, ist: k.ist, budget: k.plan_budget, zuViel, klein: zuViel < 10 };
    }).filter((x) => x.zuViel > 0).sort((a, b) => b.zuViel - a.zuViel);
  return liste.length ? { liste, summe: Math.round(liste.reduce((s, x) => s + x.zuViel, 0) * 100) / 100 } : null;
}

export function hinweiseBauen({ d, heute, kategorien, frei, offene, buchungen, planAktiv }) {
  const kz = d.kz || {};
  const out = [];
  // Überzogene Kategorien: eigene Darstellung mit einer Zeile je Kategorie, die größte Überschreitung zuerst
  // Ganz ohne Budgets (neues Konto) wäre jede Ausgabe „ungeplant“: dann keine Warnung
  const hatBudgets = kategorien.some((k) => ['Muss', 'Wichtig', 'Wunsch'].includes(k.typ) && k.plan_budget > 0);
  const ueber = planAktiv && hatBudgets ? ueberzogen(kategorien) : null;
  if (ueber) out.push({ art: 'ueber', ton: 'bad', ...ueber, frei });
  else if (planAktiv && frei < 0) out.push({ ton: 'bad', text: `Du liegst ${eur(-frei)} über dem Plan. Bis zum Geldeingang nur noch das Nötigste.`, ziel: 'budget' });
  const unbekannt = (d.unbekannt || []).length;
  if (unbekannt) out.push({ ton: 'warn', text: `${unbekannt === 1 ? 'Eine Buchung hat' : unbekannt + ' Buchungen haben'} noch keine Kategorie.`, ziel: 'zuordnen', knopf: 'Zuordnen' });
  const abgleich = (kz.kontostand_bank && kz.kontostand_bank.t) || '';
  const abgleichAm = (kz.abgleich_datum && kz.abgleich_datum.t) || '';
  const letzteBank = (buchungen.find((b) => b.quelle === 'Bank') || {}).datum || '';
  const kontoAng = (d.einstellungen && d.einstellungen.konto) || {};
  // Von Hand gepflegt (ohne Kontoauszug): nichts zu vergleichen, eigene Einträge warten auch nicht auf die Bank
  const vonHand = !letzteBank && (kontoAng.lokal || kontoAng.uebernimmt || kontoAng.art === 'urlaub');
  // Kamen nach dem letzten Abgleich Buchungen dazu, ist eine Differenz normal: dann fehlt nur der neue Kontostand
  if (vonHand) { /* nichts */ } else if (abgleich && !abgleich.startsWith('stimmt') && abgleichAm && letzteBank > abgleichAm) {
    out.push({ ton: 'info', text: `Seit dem letzten Abgleich am ${datumKurz(abgleichAm)} kamen Buchungen dazu. Trag den Kontostand aus der Bank-App ein.`, ziel: 'import' });
  } else if (abgleich && !abgleich.startsWith('stimmt')) out.push({ ton: 'warn', text: `Kontostand passt nicht zur Bank (${abgleich.replace('Differenz zur Bank: ', 'Differenz ')}). Fehlt eine Buchung?`, ziel: 'import' });
  // Eigene Einträge, zu denen es keine Bankbuchung gab, obwohl der Kontoauszug den Zeitraum abdeckt: Betrag vertippt?
  const ohneBank = buchungen.filter((b) => b.quelle === 'Handy' && b.status === 'offen' && letzteBank && tageZwischen(b.datum, letzteBank) > 7);
  for (const b of ohneBank.slice(0, 2)) {
    out.push({ ton: 'warn', text: `Dein Eintrag „${b.zweck || b.kategorie}“ (${eur(Math.abs(b.betrag))}, ${datumKurz(b.datum)}) steht nicht im Kontoauszug. War der Betrag anders, zählt er jetzt doppelt: dann hier löschen.`, buchung: b.id });
  }
  offene -= ohneBank.length;
  if (kontoAng.lokal && buchungen.length >= 10 && (!kontoAng.sicherung || tageZwischen(kontoAng.sicherung, heute) > 30)) {
    out.push({ ton: 'info', text: `Dieses Konto liegt nur auf diesem Gerät. ${kontoAng.sicherung ? `Letzte Sicherung: ${datum(kontoAng.sicherung)}.` : 'Es gibt noch keine Sicherung.'} Jetzt sichern?`, blatt: 'sicherung' });
  }
  if (offene > 0 && !vonHand) out.push({ ton: 'info', text: `${offene === 1 ? 'Ein eigener Eintrag wartet' : offene + ' eigene Einträge warten'} auf die Bankbuchung. Der nächste Import führt sie zusammen.`, ziel: 'buchungen' });
  return out;
}

export function termineBauen({ kz, heute, monatEnde, vorabEingang = null, urlaubOffen = 0, haushaltOffen = 0, hatUrlaub = true }) {
  const t = (k) => (kz[k] && kz[k].t) || '';
  const w = (k) => zahlOder0(kz[k] && kz[k].w);
  const liste = [];
  if (t('geldeingang')) liste.push(vorabEingang
    ? hatUrlaub
      ? { datum: t('geldeingang'), titel: 'Neuer Budgetmonat', text: `${eur(vorabEingang.betrag)} sind schon seit ${datumKurz(vorabEingang.datum)} da und zählen ab jetzt`, icon: 'in', ton: 'good' }
      : { datum: t('geldeingang'), titel: 'Geldeingang', text: `${eur(vorabEingang.betrag)} schon am ${datumKurz(vorabEingang.datum)} gekommen, zählt für ${monatName(t('geldeingang'))}`, icon: 'check', ton: 'good' }
    : { datum: t('geldeingang'), titel: 'Geldeingang', text: `${eur(w('geldeingang'))} erwartet`, icon: 'in', ton: 'good' });
  if (hatUrlaub && urlaubOffen > 0 && t('urlaub_ueberweisen') !== heute) liste.push({ datum: heute, titel: 'Urlaubskasse', text: `${eur0(urlaubOffen)} aufs Urlaubskonto überweisen, für diesen Monat noch offen`, icon: 'sun', ton: 'sun' });
  if (hatUrlaub && t('urlaub_ueberweisen')) liste.push({ datum: t('urlaub_ueberweisen'), titel: 'Urlaubskasse', text: `${eur0(w('urlaub_ueberweisen'))} aufs Urlaubskonto überweisen`, icon: 'sun', ton: 'sun' });
  if (t('haushalt') && haushaltOffen > 0.5) {
    // Für den laufenden Monat noch nicht (ganz) überwiesen: das ist dringender als der nächste Termin
    const faellig = plusMonate(t('haushalt'), -1);
    liste.push({ datum: faellig < heute ? heute : faellig, titel: 'Haushalt', text: `${eur0(haushaltOffen)} überweisen, für diesen Monat noch offen`, icon: 'home', ton: 'sun' });
  } else if (t('haushalt')) liste.push({ datum: t('haushalt'), titel: 'Haushalt', text: `${eur0(w('haushalt'))} überweisen`, icon: 'home', ton: 'neutral' });
  if (t('apotheke_topf')) liste.push({ datum: t('apotheke_topf'), titel: 'Apotheke (ca.)', text: `im Topf: ${eur0(w('apotheke_topf'))}`, icon: 'plus-circle', ton: 'neutral' });
  const rate = t('rate_naechste');
  if (rate && rate.includes('|')) {
    const [name, ende] = rate.split('|');
    liste.push({ datum: ende, titel: `${name}: letzte Rate`, text: hatUrlaub ? `danach ${eur0(w('rate_naechste'))} mehr pro Monat für die Urlaubskasse` : `danach ${eur0(w('rate_naechste'))} mehr pro Monat frei`, icon: 'unlock', ton: 'sun' });
  }
  if (monatEnde) liste.push({ datum: monatEnde, titel: 'Monatsabschluss', text: hatUrlaub ? 'Kontostand prüfen, Überschuss in die Urlaubskasse' : 'Kontostand prüfen und den Monat abschließen', icon: 'calendar', ton: 'neutral' });
  return liste.filter((x) => x.datum >= heute).sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
}

export function abschlussFaellig(d, { heute, monatStart, monatEnde, kontostand }) {
  const liste = d.abschluss || [];
  const planStart = (d.einstellungen && d.einstellungen.planStart) || '';
  const sockel = (d.einstellungen && d.einstellungen.sockel) || 0;
  // Was auf dem Konto schon zu späteren Budgetmonaten gehört, darf beim Abschluss nicht als Überschuss zählen
  const vorab = (monat) => Math.round((d.buchungen || []).filter((b) => b.bm > monat && b.zaehlt === 'Ja' && typeof b.betrag === 'number')
    .reduce((s, b) => s + b.betrag, 0) * 100) / 100;
  const vorher = liste.find((a) => a.bis === plusTage(monatStart, -1));
  if (vorher && !vorher.erledigt && vorher.monat >= planStart && tageZwischen(vorher.bis, heute) <= 20) {
    return { ...vorher, sockel, vorschlag: kontostand, vorab: vorab(vorher.monat), spaet: true, frueh: heute <= vorher.bis };
  }
  const aktuell = liste.find((a) => a.monat === monatStart);
  if (aktuell && !aktuell.erledigt && aktuell.monat >= planStart && tageZwischen(heute, monatEnde) <= 2) {
    return { ...aktuell, sockel, vorschlag: kontostand, vorab: vorab(aktuell.monat), spaet: false };
  }
  return null;
}

/**
 * Ist eine Antwort älter als der Stand, den die App schon zeigt? Das passiert, wenn „laden“ vor einem
 * Eintrag losgeschickt wurde, aber erst danach ankommt. Nur bis 2 Minuten: Bei der Zeitumstellung
 * im Herbst springt die Uhr eine Stunde zurück, dann gilt trotzdem die neue Antwort.
 */
export function antwortVeraltet(neu, gezeigt) {
  if (!neu || !gezeigt || !neu.stand || !gezeigt.stand) return false;
  const diff = Date.parse(gezeigt.stand) - Date.parse(neu.stand);
  return diff > 0 && diff <= 120000;
}

/** Kategorien fürs Eintragen: die häufigsten zuerst. */
export function eingabeKategorien(m, art) {
  const einnahme = art === 'Einnahme';
  const haeufig = {};
  for (const b of m.buchungen.slice(0, 250)) haeufig[b.kategorie] = (haeufig[b.kategorie] || 0) + 1;
  return m.eingabe
    .filter((e) => (e.typ === 'Einnahme') === einnahme)
    .map((e) => {
      const k = m.kategorien.find((x) => x.kategorie === e.kategorie);
      return { name: e.kategorie, typ: e.typ, reihenfolge: zahlOder0(e.reihenfolge), anzahl: haeufig[e.kategorie] || 0,
        rest: k && k.plan_budget > 0 && k.topf !== 'Ja' ? k.rest : null, topf: k ? k.topf === 'Ja' : false };
    })
    .sort((a, b) => b.anzahl - a.anzahl || a.reihenfolge - b.reihenfolge);
}

/** Kontostand-Eingabe: erlaubt auch 0 und negative Werte ("-12,50"). */
export function zahlAusEingabe(text) {
  let s = String(text || '').replace(/[\s€]/g, '').replace('−', '-').replace(/[.,]$/, '');
  if (!s) return null;
  const minus = s.startsWith('-');
  if (minus) s = s.slice(1);
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 10000000 ? null : Math.round((minus ? -n : n) * 100) / 100;
}

export function neueId(jetzt = Date.now(), zufall = Math.random) {
  return 'H-' + jetzt + '-' + Math.floor(zufall() * 1e8).toString(36).padStart(5, '0');
}

/** Verbindungslink („Gerät verbinden“) lesen, egal zu welcher Kopie der App er gehört. Gibt { u, k } oder null. */
export function verbindungslinkLesen(text) {
  const i = String(text || '').indexOf('#verbinden=');
  if (i < 0) return null;
  try {
    const roh = String(text).slice(i + '#verbinden='.length).trim().replace(/-/g, '+').replace(/_/g, '/');
    const v = JSON.parse(decodeURIComponent(escape(atob(roh))));
    return v && typeof v.u === 'string' && /^(https:\/\/script\.google\.com\/|http:\/\/localhost:)/.test(v.u) && typeof v.k === 'string' && v.k ? { u: v.u, k: v.k } : null;
  } catch (e) { return null; }
}
