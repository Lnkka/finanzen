// Zustand der App und alle Aktionen (laden, eintragen, abhaken, importieren …).
import { useEffect, useState } from './lib.js';
import { anfrage, lies, schreib, loesche, SCHLUESSEL, kontoKey, NetzFehler, ServerFehler } from './api.js';
import { kontoArt, heuteIso, neueId, spielstand, eur, antwortVeraltet } from './logic.js';
import { konfetti, vibriere } from './ui.js';
import { demoZuruecksetzen } from './demo.js';
import { lokalAnlegen, lokalDaten, lokalLoeschen, lokalUid, lokalSicherung, lokalEinspielen, sicherungLesen } from './lokal.js';
import { plan, dateiText, kontoFuerDatei } from './import.js';

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

// Konten: jedes Konto ist eine eigene Tabelle mit eigener Verbindung, eigenem Stand und eigener Warteschlange.
function kontenLesen() {
  let liste = lies(SCHLUESSEL.konten, null);
  if (!Array.isArray(liste)) liste = lies(SCHLUESSEL.verbindung, null) ? [{ id: '', name: '' }] : [];
  liste = liste.filter((k) => k && typeof k.id === 'string' && lies(kontoKey('verbindung', k.id), null));
  let aktiv = lies(SCHLUESSEL.aktiv, '');
  if (!liste.some((k) => k.id === aktiv)) aktiv = liste.length ? liste[0].id : '';
  return { liste, aktiv };
}
const startKonten = kontenLesen();
const sk = (name) => kontoKey(name, zustand.konto);
/** Letzter bekannter Stand eines Kontos. Bei einem Konto nur auf diesem Gerät ist das der echte Stand. */
const datenLesen = (id) => { const v = lies(kontoKey('verbindung', id), null); return v && v.lokal ? lokalDaten(id) : lies(kontoKey('daten', id), null); };
const warteLesen = (id) => lies(kontoKey('warte', id), []).map((e) => ({ ...e, zustand: 'wartet' }));

export const zustand = {
  konten: startKonten.liste,
  konto: startKonten.aktiv,
  verbindung: lies(kontoKey('verbindung', startKonten.aktiv), null),
  daten: datenLesen(startKonten.aktiv),
  ausstehend: warteLesen(startKonten.aktiv),
  laedt: false,
  geladenUm: 0,
  geprueftUm: 0,
  fehler: null,
  online: online(),
  toast: null,
  feiern: [],
  update: false,
  overlay: null,
  design: lies(SCHLUESSEL.design, 'auto'),
  installieren: null,
  geteilt: null,
  route: 'start'
};
if (zustand.verbindung && zustand.verbindung.demo) zustand.daten = null;

const hoerer = new Set();
let aenderung = 0; // zählt jede Änderung am Zustand
export function setze(patch) {
  Object.assign(zustand, patch);
  aenderung++;
  for (const f of hoerer) f();
}
export function useZustand() {
  const [, neu] = useState(0);
  const gezeichnet = aenderung;
  useEffect(() => {
    const f = () => neu((x) => x + 1);
    hoerer.add(f);
    // Zwischen dem ersten Zeichnen und dem Anmelden hier kann sich schon etwas geändert haben: dann nachziehen
    if (aenderung !== gezeichnet) f();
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

/** Name und Art des Kontos, wie die Tabelle sie meldet (ältere Server-Skripte melden nichts). */
function kontoInfo(daten) {
  const k = (daten && daten.einstellungen && daten.einstellungen.konto) || {};
  return { name: typeof k.name === 'string' ? k.name.trim().slice(0, 30) : '', art: kontoArt(k.art) };
}
function kontenMerken(id, daten) {
  const info = kontoInfo(daten);
  const alt = zustand.konten.find((k) => k.id === id);
  if (!alt || (alt.name === info.name && alt.art === info.art)) return;
  const konten = zustand.konten.map((k) => (k.id === id ? { ...k, ...info } : k));
  schreib(SCHLUESSEL.konten, konten);
  setze({ konten });
}

function datenUebernehmen(daten, id = zustand.konto) {
  if (!daten) return;
  const demo = zustand.verbindung && zustand.verbindung.demo;
  const lokal = !!(lies(kontoKey('verbindung', id), null) || {}).lokal && !demo;
  if (id !== zustand.konto) { // Antwort für ein Konto, das nicht mehr vorn ist
    if (!lokal && zustand.konten.some((k) => k.id === id) && !antwortVeraltet(daten, lies(kontoKey('daten', id), null))) schreib(kontoKey('daten', id), daten);
    return;
  }
  if (!demo && antwortVeraltet(daten, zustand.daten)) { setze({ geladenUm: Date.now() }); return; }
  if (!demo) { if (!lokal) schreib(sk('daten'), daten); kontenMerken(id, daten); }
  setze({ daten, geladenUm: Date.now(), fehler: zustand.fehler && zustand.fehler.code === 'schluessel' ? null : zustand.fehler });
  pruefeFeiern();
}

let ladeNr = 0, ladeSeit = 0;
export async function laden({ still = false } = {}) {
  if (!zustand.verbindung || zustand.laedt) return;
  const nr = ++ladeNr, id = zustand.konto;
  ladeSeit = Date.now();
  setze({ laedt: true, geprueftUm: Date.now() });
  try {
    const r = await anfrage(zustand.verbindung, 'laden');
    if (nr !== ladeNr) { datenUebernehmen(r.daten, id); return; }
    setze({ fehler: null });
    datenUebernehmen(r.daten, id);
  } catch (e) {
    if (nr !== ladeNr) return;
    setze({ geprueftUm: 0 }); // beim nächsten Anlass gleich wieder versuchen
    if (e instanceof ServerFehler) setze({ fehler: { code: e.code || 'fehler', text: e.message } });
    else if (!still || !zustand.daten) setze({ fehler: { code: 'netz', text: fehlerText(e) } });
  } finally {
    if (nr === ladeNr) setze({ laedt: false, online: online() });
  }
  if (nr === ladeNr) abarbeiten();
}

export function aktualisierenWennAlt(maxAlter = 60000) {
  if (!zustand.verbindung) return;
  // War das Handy im Schlaf, kommt die Antwort auf eine alte Anfrage oft nie an: dann neu fragen statt darauf zu warten
  if (zustand.laedt && Date.now() - ladeSeit > 8000) { ladeNr++; setze({ laedt: false }); }
  if (Date.now() - zustand.geprueftUm > maxAlter) laden({ still: true });
}

// ------------------------------------------------------------------ Einträge mit Warteschlange

function speichereWarte() {
  schreib(sk('warte'), zustand.ausstehend.map(({ zustand: _z, loeschen: _l, ...e }) => e));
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
  const konto = zustand.konto;
  try {
    const r = await anfrage(zustand.verbindung, 'eintragen', { e: { id: e.id, datum: e.datum, betrag: e.betrag, art: e.art, kategorie: e.kategorie, notiz: e.notiz } });
    const nochDa = zustand.ausstehend.find((x) => x.id === e.id);
    entferneAusstehend(e.id);
    datenUebernehmen(r.daten, konto);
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
  const konto = zustand.konto;
  let uebertragen = 0, abgelehnt = 0;
  try {
    for (const e of offen) {
      if (!zustand.ausstehend.some((x) => x.id === e.id && x.zustand === 'wartet')) continue;
      aendereAusstehend(e.id, { zustand: 'sendet' });
      try {
        const r = await anfrage(zustand.verbindung, 'eintragen', { e: { id: e.id, datum: e.datum, betrag: e.betrag, art: e.art, kategorie: e.kategorie, notiz: e.notiz } });
        const nochDa = zustand.ausstehend.find((x) => x.id === e.id);
        entferneAusstehend(e.id);
        datenUebernehmen(r.daten, konto);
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
  unterwegs++;
  const konto = zustand.konto;
  try {
    const r = await anfrage(zustand.verbindung, 'loeschen', { id });
    datenUebernehmen(r.daten, konto);
    toast({ ton: 'info', text: r.info && r.info.geloescht ? 'Eintrag entfernt.' : 'Der Eintrag war schon weg.', dauer: 3000 });
  } catch (err) { fehlerToast(err); } finally { unterwegs--; }
}

// ------------------------------------------------------------------ Weitere Aktionen

let unterwegs = 0; // laufende Schreibvorgänge: solange bleibt das Konto vorn
async function aktion(name, daten) {
  unterwegs++;
  const konto = zustand.konto;
  try {
    const r = await anfrage(zustand.verbindung, name, daten, { zeit: 60000 });
    if (r.daten) datenUebernehmen(r.daten, konto);
    return r.info || r.basis || {};
  } finally { unterwegs--; }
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
  toast({ text: `Zugeordnet: ${kategorie}${info.regeln ? ' · Regel gemerkt' : regel ? ` · für „${regel}“ gibt es schon eine Regel, sie bleibt` : ''}`, punkte: info.punkte || 0, dauer: regel && !info.regeln ? 6000 : 3500 });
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
export const kategorieSpeichern = mitToast(async (d) => {
  let info;
  try { info = await aktion('kategorie', d); } catch (e) {
    if (e instanceof ServerFehler && e.code === 'aktion') {
      throw new ServerFehler('aktion', 'Dafür braucht diese Tabelle das neue Server-Skript (Version 1.3). Bitte erst das Skript in der Tabelle austauschen.');
    }
    throw e;
  }
  vibriere(12);
  toast({ text: info.neu ? `Kategorie „${info.name}“ angelegt.` : `„${info.name}“ gespeichert.`, dauer: 3500 });
  return info;
});
export const importBasis = mitToast(async () => aktion('importBasis', {}));

/** Merkt sich, von welcher Bank der letzte Import dieses Kontos kam (für „Teilen“ mit mehreren Konten). */
export function bankMerken(bank) {
  if (!bank || istDemo()) return;
  const alt = zustand.konten.find((k) => k.id === zustand.konto);
  if (!alt || alt.bank === bank) return;
  const konten = zustand.konten.map((k) => (k.id === zustand.konto ? { ...k, bank } : k));
  schreib(SCHLUESSEL.konten, konten);
  setze({ konten });
}

/** Holt eine über „Teilen“ geschickte Datei ab, wählt das passende Konto und öffnet den Import. */
export async function geteiltAnnehmen() {
  let datei = null;
  try {
    const c = await caches.open('geteilt');
    const r = await c.match('./geteilt');
    if (r) {
      await c.delete('./geteilt');
      datei = new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'auszug.csv'), { type: 'text/csv' });
    }
  } catch (e) { datei = null; }
  if (!datei) {
    toast({ ton: 'bad', text: 'Die geteilte Datei ist nicht angekommen. Wähl sie hier bitte über „Datei auswählen“ aus.', dauer: 7000 });
    navigiere('import');
    return;
  }
  if (zustand.konten.length > 1) {
    try {
      const p = plan({ text: await dateiText(datei), basis: {} });
      const konten = zustand.konten.map((k) => {
        const d = datenLesen(k.id) || {};
        return { id: k.id, bank: k.bank || '', ids: [...(d.buchungen || []), ...(d.unbekannt || [])].map((b) => b && b.id).filter(Boolean) };
      });
      const wahl = kontoFuerDatei(p, konten, zustand.konto);
      if (wahl.id !== zustand.konto) kontoWechseln(wahl.id);
    } catch (e) { /* dann bleibt das Konto, das vorn ist */ }
  }
  // Mit Zielkonto: Nur die Importseite dieses Kontos darf die Datei nehmen
  setze({ geteilt: { datei, konto: zustand.konto } });
  navigiere('import');
}
export const importieren = mitToast(async (daten) => {
  const info = await aktion('importieren', daten);
  vibriere(20);
  return info;
});

/** Nur den Kontostand laut Bank eintragen: Die Tabelle vergleicht ihn mit den Buchungen. */
export const kontostandAbgleichen = mitToast(async (kontostand, uebernehmen = false) => {
  const info = await aktion('importieren', { zeilen: [], zusammen: [], regeln: [], kontostand, zugeordnet: 0, ...(uebernehmen ? { uebernehmen } : {}) });
  if (typeof info.stand === 'number') { toast({ text: `Kontostand übernommen: ${eur(info.stand)}`, dauer: 5000 }); return; }
  if (info.angepasst) {
    toast({ text: `Kontostand übernommen. ${eur(Math.abs(info.angepasst))} ${info.angepasst < 0 ? 'weniger' : 'mehr'} als eingetragen.`, dauer: 6000 });
    return;
  }
  const text = ((zustand.daten && zustand.daten.kz && zustand.daten.kz.kontostand_bank) || {}).t || '';
  const stimmt = text.startsWith('stimmt');
  toast({ ton: stimmt ? 'good' : 'bad', text: stimmt ? 'Kontostand stimmt mit der Bank überein.' : `${text}. Fehlt eine Buchung? Dann den Kontoauszug importieren.`, dauer: stimmt ? 4000 : 8000 });
});

// ------------------------------------------------------------------ Verbindung und Konten

const neueKontoId = () => 'k' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const istDemo = () => !!(zustand.verbindung && zustand.verbindung.demo);
export const istLokal = () => !!(zustand.verbindung && zustand.verbindung.lokal);
const gleicheAdresse = (a, b) => String(a || '').trim() === String(b || '').trim();
function kontoMitAdresse(url) {
  if (!url) return null;
  return zustand.konten.find((k) => gleicheAdresse((lies(kontoKey('verbindung', k.id), {}) || {}).url, url)) || null;
}
/** Legt ein Konto an (oder aktualisiert seinen Schlüssel) und holt es nach vorn. */
function kontoAnlegen(v, daten) {
  const vorhanden = kontoMitAdresse(v.url);
  const erstes = !zustand.konten.length;
  const id = vorhanden ? vorhanden.id : (erstes ? '' : neueKontoId());
  schreib(kontoKey('verbindung', id), v);
  const konten = vorhanden ? zustand.konten : [...zustand.konten, { id, name: '', art: 'privat' }];
  schreib(SCHLUESSEL.konten, konten);
  schreib(SCHLUESSEL.aktiv, id);
  if (daten) schreib(kontoKey('daten', id), daten); else if (!vorhanden) loesche(kontoKey('daten', id));
  ladeNr++;
  frischVerbunden = !vorhanden;
  setze({ konten, konto: id, verbindung: v, daten: daten || (vorhanden ? datenLesen(id) : null), ausstehend: warteLesen(id),
    fehler: null, laedt: false, geladenUm: 0, feiern: [] });
  if (daten) { kontenMerken(id, daten); pruefeFeiern(); }
  return { id, neu: !vorhanden, erstes };
}

/** Erste Verbindung oder ein weiteres Konto: Adresse der Web-App eingeben. */
export async function verbinden(url) {
  const u = url.trim();
  if (!istDemo() && kontoMitAdresse(u)) throw new ServerFehler('doppelt', 'Dieses Konto ist auf diesem Gerät schon verbunden.');
  if (schreibtGerade()) throw new ServerFehler('beschaeftigt', 'Einen Moment, es wird noch gespeichert. Bitte gleich noch einmal versuchen.');
  const r = await anfrage({ url: u }, 'verbinden', {}, { zeit: 60000 });
  return kontoAnlegen({ url: u, k: r.k }, r.daten);
}

/** Verbindung aus einem Einrichtungslink (QR-Code) übernehmen. Eine andere Tabelle kommt als weiteres Konto dazu. */
export function verbindungUebernehmen(v) {
  if (!v || !v.u || !v.k) return false;
  const neu = { url: v.u, k: v.k };
  const vorhanden = istDemo() ? null : kontoMitAdresse(neu.url);
  if (vorhanden && vorhanden.id === zustand.konto && zustand.verbindung && zustand.verbindung.k === neu.k) return 'bekannt';
  if (schreibtGerade()) return false;
  const r = kontoAnlegen(neu, null);
  laden();
  return r.erstes ? 'erstes' : (r.neu ? 'weiteres' : 'bekannt');
}

const schreibtGerade = () => unterwegs > 0 || arbeitet || zustand.ausstehend.some((e) => e.zustand === 'sendet');

/** Wechselt das Konto. Läuft gerade ein Speichervorgang, bleibt das Konto vorn, bis er fertig ist. */
export function kontoWechseln(id) {
  if (id === zustand.konto || !zustand.konten.some((k) => k.id === id)) return false;
  if (schreibtGerade()) { toast({ ton: 'info', text: 'Einen Moment, es wird noch gespeichert.', dauer: 3000 }); return false; }
  const v = lies(kontoKey('verbindung', id), null);
  if (!v) return false;
  schreib(SCHLUESSEL.aktiv, id);
  ladeNr++;
  frischVerbunden = false;
  setze({ konto: id, verbindung: v, daten: datenLesen(id), ausstehend: warteLesen(id), fehler: null, laedt: false, geladenUm: 0, feiern: [], overlay: null, toast: null });
  laden({ still: !!zustand.daten });
  return true;
}

// ------------------------------------------------------------------ Konto nur auf diesem Gerät

const neueUid = () => 'u' + Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Holt ein frisch gespeichertes Geräte-Konto nach vorn. */
function lokalZeigen(id, neu) {
  const v = { lokal: true, id };
  const daten = lokalDaten(id);
  const gespeichert = schreib(kontoKey('verbindung', id), v);
  const konten = neu ? [...zustand.konten, { id, art: 'privat', lokal: true, name: kontoInfo(daten).name }] : zustand.konten;
  if (!daten || !gespeichert || !schreib(SCHLUESSEL.konten, konten)) {
    if (neu) { lokalLoeschen(id); loesche(kontoKey('verbindung', id)); }
    throw new ServerFehler('eingabe', 'Der Speicher dieses Geräts ist voll. Es wurde nichts angelegt.');
  }
  schreib(SCHLUESSEL.aktiv, id);
  ladeNr++;
  frischVerbunden = neu;
  setze({ konten, konto: id, verbindung: v, daten, ausstehend: warteLesen(id), fehler: null, laedt: false, geladenUm: Date.now(), geprueftUm: Date.now(), feiern: [], toast: null });
  kontenMerken(id, daten);
  pruefeFeiern();
  // Den Browser bitten, die Daten bei knappem Speicher nicht von selbst zu löschen
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ältere Browser */ }
}
const freieId = () => (zustand.konten.length ? neueKontoId() : '');
function nichtMittendrin() {
  if (schreibtGerade()) throw new ServerFehler('beschaeftigt', 'Einen Moment, es wird noch gespeichert. Bitte gleich noch einmal versuchen.');
}

/** Legt ein eigenes Konto an, das nur auf diesem Gerät liegt. */
export function lokalesKontoAnlegen(angaben) {
  nichtMittendrin();
  const id = freieId();
  lokalAnlegen(id, angaben, neueUid());
  lokalZeigen(id, true);
}

/** Liest eine Sicherungsdatei. Gibt { stand, vorhanden } zurück; vorhanden = dasselbe Konto gibt es hier schon. */
export async function sicherungPruefen(datei) {
  if (datei.size > 8 * 1024 * 1024) throw new ServerFehler('eingabe', 'Die Datei ist zu groß für eine Sicherung.');
  const stand = sicherungLesen(await datei.text());
  const vorhanden = stand.uid ? zustand.konten.find((k) => k.lokal && lokalUid(k.id) === stand.uid) : null;
  return { stand, vorhanden: vorhanden ? vorhanden.id : null };
}
export function sicherungEinspielen({ stand, vorhanden }) {
  nichtMittendrin();
  const neu = vorhanden === null;
  const id = neu ? freieId() : vorhanden;
  lokalEinspielen(id, stand.uid ? stand : { ...stand, uid: neueUid() });
  if (!neu) loesche(kontoKey('warte', id));
  lokalZeigen(id, neu);
}

/** Speichert das Konto als Datei in den Downloads. */
export const sichern = mitToast(async () => {
  const id = zustand.konto;
  const url = URL.createObjectURL(new Blob([lokalSicherung(id)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Finanzen-Sicherung-${heuteIso()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  await aktion('gesichert', {});
  toast({ text: 'Sicherung gespeichert. Du findest sie bei den Downloads.', dauer: 6000 });
});
export const kontoEinstellen = mitToast(async (d) => {
  await aktion('konto', d);
  toast({ text: 'Konto gespeichert.', dauer: 3000 });
});

export function demoStarten() {
  demoZuruecksetzen();
  demoGefeiert = null;
  frischVerbunden = true;
  setze({ verbindung: { demo: true }, daten: null, fehler: null });
  laden();
}

/** Trennt das Konto, das gerade vorn ist. Gibt es weitere, wird das nächste angezeigt. */
export function trennen() {
  const id = zustand.konto;
  ladeNr++;
  if (istLokal()) lokalLoeschen(id);
  if (!istDemo()) for (const k of ['verbindung', 'daten', 'warte', 'gefeiert']) loesche(kontoKey(k, id));
  demoZuruecksetzen();
  const konten = istDemo() ? zustand.konten : zustand.konten.filter((k) => k.id !== id);
  if (konten.length) schreib(SCHLUESSEL.konten, konten); else { loesche(SCHLUESSEL.konten); loesche(SCHLUESSEL.aktiv); }
  const naechstes = konten.length ? konten[0].id : '';
  if (konten.length) schreib(SCHLUESSEL.aktiv, naechstes);
  const v = konten.length ? lies(kontoKey('verbindung', naechstes), null) : null;
  setze({ konten, konto: naechstes, verbindung: v, daten: v ? datenLesen(naechstes) : null, ausstehend: v ? warteLesen(naechstes) : [],
    fehler: null, laedt: false, geladenUm: 0, feiern: [], overlay: null, toast: null });
  navigiere('start');
  if (v) laden({ still: !!zustand.daten });
}

// ------------------------------------------------------------------ Belohnungen feiern

function pruefeFeiern() {
  const d = zustand.daten;
  if (!d) return;
  const demo = zustand.verbindung && zustand.verbindung.demo;
  const sp = spielstand(d, heuteIso(), zustand.ausstehend);
  const erreicht = sp.abzeichen.filter((a) => a.erreicht).map((a) => a.id);
  let g = demo ? demoGefeiert : lies(sk('gefeiert'), null);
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
  if (demo) demoGefeiert = gespeichert; else schreib(sk('gefeiert'), gespeichert);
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
