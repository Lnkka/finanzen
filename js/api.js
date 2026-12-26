// Verbindung zur Google-Tabelle (Apps-Script-Web-App) und lokaler Speicher.
import { demoAnfrage } from './demo.js';
import { lokalAnfrage } from './lokal.js';

export const SCHLUESSEL = {
  verbindung: 'fz.verbindung',
  daten: 'fz.daten',
  warte: 'fz.warteschlange',
  gefeiert: 'fz.gefeiert',
  design: 'fz.design',
  hinweisInstall: 'fz.installhinweis',
  konten: 'fz.konten',
  aktiv: 'fz.aktiv'
};
/** Speicherschlüssel je Konto. Das erste Konto (id '') nutzt die bisherigen Schlüssel. */
export const kontoKey = (name, id) => SCHLUESSEL[name] + (id ? '.' + id : '');

export function lies(key, standard) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : standard; } catch (e) { return standard; }
}
export function schreib(key, wert) {
  try { localStorage.setItem(key, JSON.stringify(wert)); return true; } catch (e) { return false; }
}
export function loesche(key) {
  try { localStorage.removeItem(key); } catch (e) { /* egal */ }
}

/** Keine Antwort bekommen (offline, Zeitüberschreitung, Adresse falsch). */
export class NetzFehler extends Error {
  constructor(text) { super(text || 'Keine Verbindung zur Tabelle.'); this.name = 'NetzFehler'; }
}
/** Der Server hat geantwortet, aber mit einem Fehler. */
export class ServerFehler extends Error {
  constructor(code, text) { super(text || 'Unbekannter Fehler'); this.name = 'ServerFehler'; this.code = code; }
}

export function adresseGueltig(url) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/(exec|dev)$/.test(String(url || '').trim())
    || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/[^\s]*$/.test(String(url || '').trim());
}

// Reines Lesen darf man gefahrlos wiederholen. Schreiben nicht: Da ist nicht klar, ob es schon angekommen ist
// (eigene Einträge wiederholt die Warteschlange, sie haben eine feste Kennung).
const NUR_LESEN = new Set(['laden', 'importBasis']);

/**
 * Schickt eine Aktion an die Tabelle. Antwort: das JSON des Servers (ok: true).
 * Wirft NetzFehler (keine Antwort) oder ServerFehler (Antwort mit Fehler).
 */
export async function anfrage(verbindung, aktion, daten = {}, optionen = {}) {
  try {
    return await einmal(verbindung, aktion, daten, optionen);
  } catch (e) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!(e instanceof NetzFehler) || e.zeitlimit || offline || !NUR_LESEN.has(aktion)) throw e;
    await new Promise((r) => setTimeout(r, 700)); // kurzer Aussetzer im Netz: einmal wiederholen
    return einmal(verbindung, aktion, daten, optionen);
  }
}

async function einmal(verbindung, aktion, daten, { zeit = 30000 } = {}) {
  if (!verbindung) throw new ServerFehler('schluessel', 'Noch nicht verbunden.');
  if (verbindung.demo) {
    try { return await demoAnfrage(aktion, daten); } catch (e) { throw new ServerFehler(e.code || 'demo', e.message); }
  }
  if (verbindung.lokal) {
    try { return await lokalAnfrage(verbindung.id, aktion, daten); } catch (e) { throw new ServerFehler(e.code || 'lokal', e.message); }
  }
  const body = JSON.stringify({ a: aktion, k: verbindung.k, ...daten });
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), zeit);
  let res, text;
  try {
    res = await fetch(verbindung.url, {
      method: 'POST', body, redirect: 'follow', cache: 'no-store', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctrl ? ctrl.signal : undefined
    });
    text = await res.text(); // bricht die Verbindung beim Lesen ab, ist das auch ein Netzfehler
  } catch (e) {
    const zuLang = !!(e && e.name === 'AbortError');
    throw Object.assign(new NetzFehler(zuLang ? 'Die Tabelle hat zu lange nicht geantwortet.' : 'Keine Verbindung zur Tabelle.'), { zeitlimit: zuLang });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new NetzFehler(`Die Tabelle hat mit Fehler ${res.status} geantwortet.`);
  let json;
  try { json = JSON.parse(text); } catch (e) {
    throw new ServerFehler('antwort', 'Die Adresse liefert keine Daten. Prüfe, ob sie auf /exec endet und der Zugriff in der Bereitstellung auf „Jeder“ steht.');
  }
  if (!json || json.ok !== true) throw new ServerFehler(json && json.fehler, json && json.text);
  return json;
}
