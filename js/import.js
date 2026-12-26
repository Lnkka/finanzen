// Import von Kontoauszügen (CSV von Commerzbank, comdirect und ING): reine Rechenlogik, ohne Bildschirm und ohne Server.
// Die Buchungs-ID (MD5) muss exakt so gebildet werden wie bisher, sonst würden alte Buchungen doppelt importiert.

export function md5(text) {
  const bytes = new TextEncoder().encode(text);
  const n = bytes.length;
  const total = (((n + 8) >> 6) + 1) * 64;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[n] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, (n * 8) >>> 0, true);
  view.setUint32(total - 4, Math.floor(n / 536870912), true);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = [];
  for (let i = 0; i < 64; i++) K.push(Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let off = 0; off < total; off += 64) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + view.getUint32(off + g * 4, true)) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const hex = (x) => { let s = ''; for (let i = 0; i < 4; i++) s += ((x >>> (8 * i)) & 255).toString(16).padStart(2, '0'); return s; };
  return hex(a0) + hex(b0) + hex(c0) + hex(d0);
}

export function csv(text, trenner) {
  const rows = []; let row = [], feld = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { feld += '"'; i++; } else inQ = false; }
      else feld += c;
    } else if (c === '"' && feld === '') inQ = true;
    else if (c === trenner) { row.push(feld); feld = ''; }
    else if (c === '\n') { row.push(feld); rows.push(row); row = []; feld = ''; }
    else if (c !== '\r') feld += c;
  }
  if (feld !== '' || row.length) { row.push(feld); rows.push(row); }
  return rows;
}

const pad = (n) => String(n).padStart(2, '0');
const isoAus = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); };

/** "16.11.2026" oder "2026-11-16" → "2026-11-16" */
export function datum(v) {
  const s = String(v == null ? '' : v).trim();
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return isoAus(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return isoAus(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

/** "-1.474,84 €", "-8,9", "32.40" → Zahl */
export function betrag(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v == null ? '' : v).replace(/[\s€]/g, '').replace('−', '-');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

const tage = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
const deTag = (iso) => { const [y, m, d] = iso.split('-'); return d + '.' + m + '.' + y; };

export function bereinigen(t) {
  return String(t || '')
    .replace(/End-to-End-Ref\..*$/i, '')
    .replace(/Kundenreferenz:.*$/i, '')
    .replace(/Mandatsref.*$/i, '')
    .replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{12,30}\b/g, '')
    .replace(/Karte Nr\.[\dX ]+/g, '')
    .replace(/PIT:\s*\S+/g, '')
    .replace(/\s+/g, ' ').trim();
}

export function kategorieFuer(regeln, wer, zweck, text) {
  const s = (wer + ' ' + zweck + ' ' + text).toLowerCase().replace(/\s+/g, ' ');
  for (const [begriff, kat] of regeln) if (begriff && s.includes(begriff)) return kat;
  return 'Unbekannt';
}

/**
 * Suchbegriff für einen Empfänger: die ersten zwei Wörter ohne Ziffern. Stehen sie im Original nicht
 * direkt hintereinander („REWE 4665 Markt“), würde eine Regel damit nie greifen: dann das erste brauchbare Wort.
 */
export function stichwort(wer) {
  const roh = String(wer || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const w = roh.replace(/[0-9/]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
  const zwei = w.slice(0, 2).join(' ');
  if (roh.includes(zwei)) return zwei;
  return w.find((x) => x.length >= 3 && roh.includes(x)) || zwei;
}

/**
 * Womit soll die App ähnliche Buchungen wiedererkennen? Vorschlag für „merken“.
 * Hat der Empfänger sonst keine Kategorie, reicht sein Name. Steht er schon für etwas anderes (z. B. eine Person,
 * an die Miete und Pizza gehen), wäre der Name zu grob: dann der Verwendungszweck („vereinbarung pizza“),
 * sofern er sich von den übrigen Buchungen abhebt. Sonst ist „merken“ erst einmal aus.
 */
export function regelVorschlag(b, buchungen) {
  const name = stichwort(b && b.wer);
  const andere = (buchungen || []).filter((x) => x.id !== b.id && x.quelle === 'Bank' && x.kategorie && x.kategorie !== 'Unbekannt' && stichwort(x.wer) === name);
  if (!andere.length) return { begriff: name, an: true };
  const zweck = String((b && b.zweck) || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const woerter = [];
  for (const w of zweck.split(' ')) { if (!w || /\d/.test(w) || woerter.length === 3) break; woerter.push(w); }
  const begriff = woerter.join(' ');
  if (woerter.length >= 2 && begriff.length >= 6 && begriff.length <= 60) {
    const gleich = andere.filter((x) => String(x.zweck || '').toLowerCase().replace(/\s+/g, ' ').includes(begriff)).length;
    if (gleich / andere.length <= 0.34) return { begriff, an: true };
  }
  return { begriff: name, an: false };
}

/**
 * Plant den Import. basis kommt vom Server (importBasis): { ids, offen, regeln }.
 * Ergebnis: { neu: [...], doppelt, zusammen: [handyIds], gelesen } oder { fehler: 'keinecsv' }.
 */
/**
 * comdirect schreibt alles in ein Feld: „Auftraggeber: X Buchungstext: Y Ref. Z“ oder
 * „Empfänger: X Kto/IBAN: … BLZ/BIC: … Buchungstext: Y Ref. Z“. Zerlegt das in Name und Zweck.
 */
export function comdirectText(roh) {
  let s = String(roh || '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*Ref\.\s*\S+\s*$/i, '');
  let wer = '', zweck = s;
  const m = /^(?:Auftraggeber|Empfänger|Empfaenger|Zahlungspflichtiger):\s*(.*?)\s*(?:(?:Kto\/IBAN|IBAN|BLZ\/BIC|BIC):.*?)?(?:Buchungstext:\s*(.*))?$/i.exec(s);
  if (m) { wer = (m[1] || '').trim(); zweck = (m[2] || '').trim(); }
  else zweck = s.replace(/^Buchungstext:\s*/i, '').trim();
  return { wer, zweck };
}

/** Kopfzeile der ING: „Buchung“ statt „Buchungstag“, dazu „Auftraggeber/Empfänger“ und „Betrag“. */
const istIngKopf = (k) => k.includes('Buchung') && k.includes('Auftraggeber/Empfänger') && k.includes('Betrag');
export const BANK_NAME = { commerzbank: 'Commerzbank', comdirect: 'comdirect', ing: 'ING' };

/**
 * Kontostand aus einer ING-Datei. Der Saldo über der Tabelle gilt für den Tag des Exports, nicht für das Ende des
 * gewählten Zeitraums. Er zählt deshalb nur, wenn er zum Saldo der neuesten Buchung in der Datei passt.
 */
function ingKontostand(rows, h, kopf) {
  const zeile = rows.slice(0, h).find((r) => String(r[0] || '').trim() === 'Saldo');
  const saldo = zeile ? betrag(zeile[1]) : null;
  const iSaldo = kopf.indexOf('Saldo'), iTag = kopf.indexOf('Buchung');
  if (saldo === null || iSaldo < 0) return null;
  const daten = rows.slice(h + 1).map((r) => ({ d: datum(r[iTag]), s: betrag(r[iSaldo]) })).filter((x) => x.d);
  if (!daten.length) return null;
  const erste = daten[0], letzte = daten[daten.length - 1];
  const neueste = erste.d > letzte.d ? [erste] : erste.d < letzte.d ? [letzte] : [erste, letzte];
  return neueste.some((x) => x.s !== null && Math.abs(x.s - saldo) < 0.005) ? saldo : null;
}

export function plan({ text, basis }) {
  const rows = csv(String(text).replace(/^\uFEFF/, ''), ';');
  let h = -1;
  for (let i = 0; i < Math.min(rows.length, 25); i++) { const k = rows[i].map((x) => x.trim()); if (k.includes('Buchungstag') || istIngKopf(k)) { h = i; break; } }
  if (h < 0) return { fehler: 'keinecsv' };
  const kopf = rows[h].map((x) => x.trim());
  const ix = (n) => kopf.indexOf(n);
  const comdirect = ix('Umsatz in EUR') >= 0;
  const ing = !comdirect && istIngKopf(kopf);
  const iTag = ing ? ix('Buchung') : ix('Buchungstag'), iBet = comdirect ? ix('Umsatz in EUR') : ix('Betrag'), iText = ix('Buchungstext'),
    iEmp = ing ? ix('Auftraggeber/Empfänger') : ix('Empfänger'), iSen = ix('Sender'), iZw = ix('Verwendungszweck'), iVorgang = ix('Vorgang');
  if (iTag < 0 || iBet < 0 || iText < 0) return { fehler: 'keinecsv' };
  // comdirect nennt den Kontostand über der Tabelle („Neuer Kontostand“; „1.234,56 EUR“)
  let kontostand = null, vorgemerkt = 0;
  if (comdirect) {
    for (let i = 0; i < h; i++) {
      if (/^Neuer Kontostand/i.test(String(rows[i][0] || '').trim())) kontostand = betrag(String(rows[i][1] || '').replace(/EUR/i, ''));
    }
  }
  if (ing) kontostand = ingKontostand(rows, h, kopf);
  const regelListe = (basis.regeln || []).map((r) => [String(r[0] || '').trim().toLowerCase(), String(r[1] || '').trim()]).filter((r) => r[0] && r[1]);
  const ids = new Set(basis.ids || []);
  const offen = (basis.offen || []).filter((b) => b.datum && typeof b.betrag === 'number');
  const benutzt = new Set(), zaehler = {}, neu = [], zusammen = [];
  let doppelt = 0, gelesen = 0;
  for (let j = h + 1; j < rows.length; j++) {
    const r = rows[j];
    const d = datum(r[iTag]), b = betrag(r[iBet]);
    // Vorgemerkte Umsätze („offen“) haben noch kein Buchungsdatum: erst importieren, wenn sie gebucht sind
    if (comdirect && !d && b !== null && /^offen$/i.test(String(r[iTag] || '').trim())) { vorgemerkt++; continue; }
    if (!d || b === null) continue;
    gelesen++;
    // Die ING teilt den Text auf mehrere Spalten auf: Erst alle zusammen machen die Buchung eindeutig
    const roh = (ing ? [r[iEmp], r[iText], r[iZw]].map((x) => x || '').join(' ') : String(r[iText] || '')).replace(/\s+/g, ' ').trim();
    const schluessel = deTag(d) + '|' + b.toFixed(2) + '|' + roh;
    zaehler[schluessel] = (zaehler[schluessel] || 0) + 1;
    const id = md5(schluessel + '#' + zaehler[schluessel]);
    if (ids.has(id)) { doppelt++; continue; }
    ids.add(id);
    const txt = bereinigen(roh);
    let wer, zweck;
    if (comdirect) {
      const c = comdirectText(roh);
      zweck = bereinigen(c.zweck);
      wer = c.wer || zweck.slice(0, 40) || String((iVorgang >= 0 && r[iVorgang]) || '').trim();
    } else {
      wer = String((iEmp >= 0 && r[iEmp]) || (iSen >= 0 && r[iSen]) || txt.slice(0, 40)).trim();
      zweck = iZw >= 0 ? String(r[iZw] || '').trim() : '';
    }
    let kat = kategorieFuer(regelListe, wer, zweck, txt);
    let ausHandy = false;
    for (const e of offen) {
      if (benutzt.has(e.id) || Math.abs(e.betrag - b) > 0.005) continue;
      const abstand = tage(d) - tage(e.datum);
      if (abstand < -2 || abstand > 7) continue;
      benutzt.add(e.id);
      zusammen.push(e.id);
      if (e.kategorie) kat = e.kategorie;
      const notiz = String(e.zweck || '').trim();
      if (notiz) zweck = zweck ? zweck + ' | ' + notiz : notiz;
      ausHandy = true;
      break;
    }
    neu.push({ datum: d, betrag: b, wer, zweck, kategorie: kat, id, text: txt, unbekannt: kat === 'Unbekannt', stichwort: stichwort(wer), ausHandy });
  }
  if (gelesen === 0) return { fehler: vorgemerkt ? 'nurvorgemerkt' : 'keinecsv' };
  neu.sort((x, y) => (x.datum < y.datum ? 1 : x.datum > y.datum ? -1 : 0));
  return { neu, doppelt, zusammen, gelesen, bank: comdirect ? 'comdirect' : ing ? 'ing' : 'commerzbank', kontostand, vorgemerkt };
}

/** Unbekannte Empfänger, zusammengefasst nach Stichwort. */
export function gruppen(p) {
  const g = new Map();
  for (const n of p.neu) {
    if (!n.unbekannt) continue;
    const k = n.stichwort;
    if (!g.has(k)) g.set(k, { stichwort: k, name: n.wer, anzahl: 0, summe: 0 });
    const e = g.get(k); e.anzahl++; e.summe = Math.round((e.summe + n.betrag) * 100) / 100;
  }
  return [...g.values()];
}

/** Wendet die Auswahl für unbekannte Empfänger an. wahl: { stichwort: { kat, merken } } */
export function fertig(p, wahl) {
  let zugeordnet = 0;
  const zeilen = p.neu.map((n) => {
    const w = n.unbekannt ? wahl[n.stichwort] : null;
    if (w && w.kat) zugeordnet++;
    return { datum: n.datum, betrag: n.betrag, wer: n.wer, zweck: n.zweck, kategorie: w && w.kat ? w.kat : n.kategorie, id: n.id, text: n.text };
  });
  const regeln = [];
  for (const k of Object.keys(wahl)) {
    const w = wahl[k];
    if (w && w.kat && w.merken && k.length >= 3 && p.neu.some((n) => n.unbekannt && n.stichwort === k)) regeln.push([k, w.kat]);
  }
  return { zeilen, regeln, zugeordnet };
}

/** Liest eine Datei als Text: zuerst UTF-8, bei kaputten Zeichen Windows-1252 (ältere Bank-Exporte). */
export async function dateiText(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(buf);
  return text;
}

/**
 * Welches Konto passt zu einer Datei? konten: [{ id, bank, ids }] mit den Buchungs-Kennungen,
 * die das Gerät von diesem Konto kennt. Zuerst zählt, in welchem Konto Buchungen der Datei schon
 * stehen, dann die Bank des letzten Imports, sonst bleibt das Konto, das gerade vorn ist.
 */
export function kontoFuerDatei(p, konten, aktiv) {
  if (!p || p.fehler || !Array.isArray(konten) || konten.length < 2) return { id: aktiv, grund: 'aktiv' };
  const ids = (p.neu || []).map((z) => z.id);
  let best = null, bestTreffer = 0, gleich = false;
  for (const k of konten) {
    const bekannt = k.ids instanceof Set ? k.ids : new Set(k.ids || []);
    let treffer = 0;
    for (const id of ids) if (bekannt.has(id)) treffer++;
    if (treffer > bestTreffer) { best = k; bestTreffer = treffer; gleich = false; } else if (treffer && treffer === bestTreffer) gleich = true;
  }
  if (best && !gleich) return { id: best.id, grund: 'buchungen' };
  const mitBank = konten.filter((k) => k.bank && k.bank === p.bank);
  if (mitBank.length === 1) return { id: mitBank[0].id, grund: 'bank' };
  return { id: aktiv, grund: 'aktiv' };
}
