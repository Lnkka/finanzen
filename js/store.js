// Zustand der App und alle Aktionen (laden, eintragen, abhaken, importieren …).
import { useEffect, useState } from './lib.js';
import { anfrage, lies, schreib, loesche, SCHLUESSEL, NetzFehler, ServerFehler } from './api.js';
import { heuteIso, neueId, spielstand, eur } from './logic.js';
import { konfetti, vibriere } from './ui.js';
import { demoZuruecksetzen } from './demo.js';

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

export const zustand = {
  verbindung: lies(SCHLUESSEL.verbindung, null),
  daten: lies(SCHLUESSEL.daten, null),
  ausstehend: lies(SCHLUESSEL.warte, []).map((e) => ({ ...e, zustand: 'wartet' })),
  laedt: false,
  geladenUm: 0,
  fehler: null,
  online: online(),
  toast: null,
  feiern: [],
  update: false,
  overlay: null,
  design: lies(SCHLUESSEL.design, 'auto'),
  installieren: null,
  route: 'start'
};
if (zustand.verbindung && zustand.verbindung.demo) zustand.daten = null;

const hoerer = new Set();
export function setze(patch) {
  Object.assign(zustand, patch);
  for (const f of hoerer) f();
}
export function useZustand() {
  const [, neu] = useState(0);
  useEffect(() => {
    const f = () => neu((x) => x + 1);
    hoerer.add(f);
    return () => hoerer.delete(f);
  }, []);
  return zustand;
}

// ------------------------------------------------------------------ Hinweise (Toast)

let toastTimer = null;
export function toast(t) {
  clearTimeout(toastTimer);
  const id = Date.now() + Math.random();
  setze({ toast: { ton: 'good', ...t, id } });
  toastTimer = setTimeout(() => { if (zustand.toast && zustand.toast.id === id) setze({ toast: null }); }, t.dauer || 5200);
}
export function toastZu() { clearTimeout(toastTimer); setze({ toast: null }); }

function fehlerText(e) {
  if (e instanceof NetzFehler) return 'Keine Verbindung zur Tabelle. Bitte später noch einmal versuchen.';
  return e && e.message ? e.message : 'Unbekannter Fehler.';
}
function fehlerToast(e, zusatz = '') {
  if (e instanceof ServerFehler && e.code === 'schluessel') setze({ fehler: { code: 'schluessel', text: e.message } });
  toast({ ton: 'bad', text: fehlerText(e) + zusatz, dauer: 7000 });
}
/** Nur ein Eingabefehler ist endgültig. Bei allem anderen (Netz, Sperre, Störung bei Google, Schlüssel)
 *  bleibt ein Eintrag in der Warteschlange, damit nichts verloren geht. */
const endgueltig = (err) => err instanceof ServerFehler && err.code === 'eingabe';

// ------------------------------------------------------------------ Überlagerungen (Blätter) mit Zurück-Taste

export function oeffne(overlay) {
  if (!zustand.overlay) history.pushState({ fzOverlay: true }, '');
  setze({ overlay });
}
export function schliesse() {
  if (!zustand.overlay) return;
  if (history.state && history.state.fzOverlay) history.back();
  else setze({ overlay: null });
}
export function navigiere(route) {
  if (zustand.overlay && history.state && history.state.fzOverlay) {
    // Den Eintrag des offenen Blatts durch die neue Seite ersetzen, damit „Zurück“ nicht ins Leere läuft.
    history.replaceState(null, '', '#' + route);
    setze({ overlay: null, route });
  } else {
    if (zustand.overlay) setze({ overlay: null });
    if (location.hash !== '#' + route) location.hash = route;
    else setze({ route });
  }
  window.scrollTo({ top: 0 });
}
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => { if (zustand.overlay) setze({ overlay: null }); });
}

// ------------------------------------------------------------------ Daten

let frischVerbunden = false;
let demoGefeiert = null;

function datenUebernehmen(daten) {
  if (!daten) return;
  if (!(zustand.verbindung && zustand.verbindung.demo)) schreib(SCHLUESSEL.daten, daten);
  setze({ daten, geladenUm: Date.now(), fehler: zustand.fehler && zustand.fehler.code === 'schluessel' ? null : zustand.fehler });
  pruefeFeiern();
}

export async function laden({ still = false } = {}) {
  if (!zustand.verbindung || zustand.laedt) return;
  setze({ laedt: true });
  try {
    const r = await anfrage(zustand.verbindung, 'laden');
    setze({ fehler: null });
    datenUebernehmen(r.daten);
  } catch (e) {
    if (e instanceof ServerFehler) setze({ fehler: { code: e.code || 'fehler', text: e.message } });
    else if (!still || !zustand.daten) setze({ fehler: { code: 'netz', text: fehlerText(e) } });
  } finally {
    setze({ laedt: false, online: online() });
  }
  abarbeiten();
}

export function aktualisierenWennAlt(maxAlter = 60000) {
  if (zustand.verbindung && Date.now() - zustand.geladenUm > maxAlter) laden({ still: true });
}

// ------------------------------------------------------------------ Einträge mit Warteschlange

function speichereWarte() {
  schreib(SCHLUESSEL.warte, zustand.ausstehend.map(({ zustand: _z, loeschen: _l, ...e }) => e));
}
function aendereAusstehend(id, patch) {
  setze({ ausstehend: zustand.ausstehend.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  speichereWarte();
}
function entferneAusstehend(id) {
  setze({ ausstehend: zustand.ausstehend.filter((e) => e.id !== id) });
  speichereWarte();
}

export function eintragen({ betrag, art, kategorie, notiz, datum }) {
  const e = { id: neueId(), datum: datum || heuteIso(), betrag, art, kategorie, notiz: (notiz || '').trim(), zustand: 'sendet' };
  setze({ ausstehend: [...zustand.ausstehend, e] });
  speichereWarte();
  vibriere(14);
  toast({ text: `${eur(betrag)} · ${kategorie} gespeichert`, punkte: 10, aktion: { label: 'Rückgängig', fn: () => loeschen(e.id) } });
  sende(e);
  return e;
}

async function sende(e) {
  try {
    const r = await anfrage(zustand.verbindung, 'eintragen', { e: { id: e.id, datum: e.datum, betrag: e.betrag, art: e.art, kategorie: e.kategorie, notiz: e.notiz } });
    const nochDa = zustand.ausstehend.find((x) => x.id === e.id);
    entferneAusstehend(e.id);
    datenUebernehmen(r.daten);
    if (nochDa && nochDa.loeschen) await loeschenAufServer(e.id);
  } catch (err) {
    const x = zustand.ausstehend.find((y) => y.id === e.id);
    if (endgueltig(err)) { entferneAusstehend(e.id); fehlerToast(err); return; }
    if (x && x.loeschen) { entferneAusstehend(e.id); return; }
    aendereAusstehend(e.id, { zustand: 'wartet' });
    setze({ online: online() });
    if (err instanceof NetzFehler) toast({ ton: 'info', text: 'Offline gespeichert. Wird übertragen, sobald wieder Netz da ist.', dauer: 6000 });
    else fehlerToast(err, ' Der Eintrag bleibt gespeichert und wird später noch einmal gesendet.');
  }
}

let arbeitet = false;
export async function abarbeiten() {
  if (arbeitet || !zustand.verbindung || (zustand.fehler && zustand.fehler.code === 'schluessel')) return;
  const offen = zustand.ausstehend.filter((e) => e.zustand === 'wartet');
  if (!offen.length) return;
  arbeitet = true;
  let uebertragen = 0, abgelehnt = 0;
  try {
    for (const e of offen) {
      if (!zustand.ausstehend.some((x) => x.id === e.id && x.zustand === 'wartet')) continue;
      aendereAusstehend(e.id, { zustand: 'sendet' });
      try {
        const r = await anfrage(zustand.verbindung, 'eintragen', { e: { id: e.id, datum: e.datum, betrag: e.betrag, art: e.art, kategorie: e.kategorie, notiz: e.notiz } });
        const nochDa = zustand.ausstehend.find((x) => x.id === e.id);
        entferneAusstehend(e.id);
        datenUebernehmen(r.daten);
        uebertragen++;
        if (nochDa && nochDa.loeschen) await loeschenAufServer(e.id);
      } catch (err) {
        const x = zustand.ausstehend.find((y) => y.id === e.id);
        if (endgueltig(err)) {
          entferneAusstehend(e.id); abgelehnt++;
          toast({ ton: 'bad', text: `Ein Eintrag (${eur(e.betrag)} ${e.kategorie}) wurde abgelehnt: ${err.message}`, dauer: 9000 });
          continue;
        }
        if (x && x.loeschen) { entferneAusstehend(e.id); continue; }
        aendereAusstehend(e.id, { zustand: 'wartet' });
        if (err instanceof ServerFehler && err.code === 'schluessel') setze({ fehler: { code: 'schluessel', text: err.message } });
        break; // später erneut versuchen, Reihenfolge bleibt erhalten
      }
    }
    if (uebertragen && !abgelehnt && !zustand.ausstehend.some((e) => e.zustand === 'wartet')) {
      toast({ text: uebertragen === 1 ? 'Wartender Eintrag ist übertragen.' : `Alle ${uebertragen} wartenden Einträge sind übertragen.`, dauer: 3500 });
    }
  } finally {
    arbeitet = false;
  }
}

export async function loeschen(id) {
  const e = zustand.ausstehend.find((x) => x.id === id);
  if (e && e.zustand === 'wartet') { entferneAusstehend(id); toast({ ton: 'info', text: 'Eintrag entfernt.', dauer: 3000 }); return; }
  if (e && e.zustand === 'sendet') { aendereAusstehend(id, { loeschen: true }); toast({ ton: 'info', text: 'Eintrag wird entfernt …', dauer: 3000 }); return; }
  await loeschenAufServer(id);
}
async function loeschenAufServer(id) {
  try {
    const r = await anfrage(zustand.verbindung, 'loeschen', { id });
    datenUebernehmen(r.daten);
    toast({ ton: 'info', text: r.info && r.info.geloescht ? 'Eintrag entfernt.' : 'Der Eintrag war schon weg.', dauer: 3000 });
  } catch (err) { fehlerToast(err); }
}

// ------------------------------------------------------------------ Weitere Aktionen

async function aktion(name, daten) {
  const r = await anfrage(zustand.verbindung, name, daten, { zeit: 60000 });
  if (r.daten) datenUebernehmen(r.daten);
  return r.info || r.basis || {};
}
function mitToast(fn) {
  return async (...a) => {
    try { return await fn(...a); } catch (e) { fehlerToast(e); throw e; }
  };
}

export const abhaken = mitToast(async () => {
  const info = await aktion('checkin', { datum: heuteIso() });
  vibriere(14);
  toast({ text: info.punkte ? 'Tag abgehakt. Serie gesichert.' : 'Heute ist schon abgehakt.', punkte: info.punkte || 0 });
});
export const zuordnen = mitToast(async (id, kategorie, regel) => {
  const info = await aktion('zuordnen', { id, kategorie, regel: regel || '' });
  toast({ text: `Zugeordnet: ${kategorie}${info.regeln ? ' · Regel gemerkt' : ''}`, punkte: info.punkte || 0, dauer: 3500 });
  return info;
});
export const abschliessen = mitToast(async (monat, kontostand) => {
  const info = await aktion('abschluss', { monat, kontostand });
  toast({ text: 'Monatsabschluss gespeichert.', punkte: info.punkte || 0 });
  if (info.punkte) konfetti(0.7);
  return info;
});
export const zielSetzen = mitToast(async (betrag) => {
  await aktion('ziel', { betrag });
  toast({ text: `Neues Urlaubsziel: ${eur(betrag)}`, dauer: 3500 });
});
export const importBasis = mitToast(async () => aktion('importBasis', {}));
export const importieren = mitToast(async (daten) => {
  const info = await aktion('importieren', daten);
  vibriere(20);
  return info;
});

// ------------------------------------------------------------------ Verbindung

export async function verbinden(url) {
  const r = await anfrage({ url: url.trim() }, 'verbinden', {}, { zeit: 60000 });
  const v = { url: url.trim(), k: r.k };
  schreib(SCHLUESSEL.verbindung, v);
  frischVerbunden = true;
  setze({ verbindung: v, fehler: null });
  datenUebernehmen(r.daten);
}

/** Verbindung aus einem Einrichtungslink (QR-Code) übernehmen. */
export function verbindungUebernehmen(v) {
  if (!v || !v.u || !v.k) return false;
  const neu = { url: v.u, k: v.k };
  const alt = zustand.verbindung;
  if (alt && alt.url === neu.url && alt.k === neu.k) return true;
  schreib(SCHLUESSEL.verbindung, neu);
  loesche(SCHLUESSEL.daten);
  frischVerbunden = !alt;
  setze({ verbindung: neu, daten: null, fehler: null });
  laden();
  return true;
}

export function demoStarten() {
  demoZuruecksetzen();
  demoGefeiert = null;
  frischVerbunden = true;
  setze({ verbindung: { demo: true }, daten: null, fehler: null });
  laden();
}

export function trennen() {
  for (const k of [SCHLUESSEL.verbindung, SCHLUESSEL.daten, SCHLUESSEL.warte, SCHLUESSEL.gefeiert]) loesche(k);
  demoZuruecksetzen();
  setze({ verbindung: null, daten: null, ausstehend: [], fehler: null, feiern: [], overlay: null, toast: null });
  navigiere('start');
}

// ------------------------------------------------------------------ Belohnungen feiern

function pruefeFeiern() {
  const d = zustand.daten;
  if (!d) return;
  const demo = zustand.verbindung && zustand.verbindung.demo;
  const sp = spielstand(d, heuteIso(), zustand.ausstehend);
  const erreicht = sp.abzeichen.filter((a) => a.erreicht).map((a) => a.id);
  let g = demo ? demoGefeiert : lies(SCHLUESSEL.gefeiert, null);
  const neu = [];
  if (!g) {
    g = { ids: erreicht.filter((id) => !(frischVerbunden && id === 'start')), rang: sp.rang.stufe };
    if (frischVerbunden && erreicht.includes('start')) neu.push('start');
  } else {
    for (const id of erreicht) if (!g.ids.includes(id)) neu.push(id);
  }
  frischVerbunden = false;
  const liste = neu.map((id) => ({ art: 'abzeichen', ...sp.abzeichen.find((a) => a.id === id) }));
  if (sp.rang.stufe > g.rang) liste.push({ art: 'rang', stufe: sp.rang.stufe, name: sp.rang.name });
  const gespeichert = { ids: [...new Set([...g.ids, ...neu])], rang: Math.max(g.rang, sp.rang.stufe) };
  if (demo) demoGefeiert = gespeichert; else schreib(SCHLUESSEL.gefeiert, gespeichert);
  if (liste.length) {
    setze({ feiern: [...zustand.feiern, ...liste] });
    konfetti(liste.some((x) => x.art === 'rang') ? 1.3 : 1);
    vibriere(30);
  }
}
export function feierWeiter() { setze({ feiern: zustand.feiern.slice(1) }); }

// ------------------------------------------------------------------ Design

export function designSetzen(design) {
  schreib(SCHLUESSEL.design, design);
  setze({ design });
  wendeDesignAn();
}
export function wendeDesignAn() {
  const el = document.documentElement;
  if (zustand.design === 'hell' || zustand.design === 'dunkel') el.dataset.theme = zustand.design === 'hell' ? 'light' : 'dark';
  else delete el.dataset.theme;
  const dunkel = el.dataset.theme === 'dark' || (!el.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dunkel ? '#0b1a20' : '#eef3f6');
}
