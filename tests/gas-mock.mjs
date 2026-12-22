// Nachbau der Google-Apps-Script-Dienste für Tests: Tabelle, Eigenschaften, Sperre, Datum.
// Werte verhalten sich wie bei Eingaben in Google Tabellen: "'" macht Text, Zahlen- und
// Datumstexte werden umgewandelt, "=" wäre eine Formel (Tests prüfen, dass das nie passiert).
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

const TZ = 'Europe/Berlin';

function offsetMin(date, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}
export function mitternacht(iso, tz = TZ) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  let res = new Date(t - offsetMin(new Date(t), tz) * 60000);
  res = new Date(t - offsetMin(res, tz) * 60000);
  return res;
}
export function formatDate(date, tz, fmt) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  if (fmt === 'yyyy-MM-dd') return `${p.year}-${p.month}-${p.day}`;
  if (fmt === "yyyy-MM-dd'T'HH:mm:ss") return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
  throw new Error('formatDate: Format nicht nachgebaut: ' + fmt);
}

/** Eingabe wie in Google Tabellen (de_DE) auswerten. */
export function eingabe(v) {
  if (typeof v !== 'string') return v;
  if (v.startsWith("'")) return v.slice(1);
  if (v.startsWith('=')) return { formel: v };
  if (/^-?\d+(,\d+)?$/.test(v)) return Number(v.replace(',', '.'));
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return mitternacht(v);
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(v)) { const [d, m, y] = v.split('.'); return mitternacht(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`); }
  return v;
}

const leer = (v) => v === '' || v === null || v === undefined;

class Blatt {
  constructor(name, zeilen) { this.name = name; this.z = zeilen; this.formate = []; this.max = Math.max(1000, zeilen.length); } // max: Zeilen, die das Blatt hat
  getName() { return this.name; }
  zelle(r, c) { return (this.z[r - 1] && this.z[r - 1][c - 1] !== undefined) ? this.z[r - 1][c - 1] : ''; }
  setze(r, c, v) {
    while (this.z.length < r) this.z.push([]);
    const zeile = this.z[r - 1];
    while (zeile.length < c) zeile.push('');
    zeile[c - 1] = v;
  }
  getLastRow() { for (let r = this.z.length; r >= 1; r--) if (this.z[r - 1].some((v) => !leer(v))) return r; return 0; }
  getLastColumn() { return Math.max(0, ...this.z.map((r) => r.length)); }
  getRange(r, c, nr = 1, nc = 1) {
    if (typeof r !== 'number') throw new Error('getRange mit A1-Notation wird im Nachbau nicht unterstützt: ' + r);
    if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error(`Ungültiger Bereich ${r},${c},${nr},${nc}`);
    if (r + nr - 1 > this.max) throw new Error('Die Koordinaten des Bereichs liegen außerhalb der Abmessungen des Tabellenblatts.'); // wie Google
    return new Bereich(this, r, c, nr, nc);
  }
  getMaxRows() { return this.max; }
  deleteRow(r) { this.z.splice(r - 1, 1); this.max--; }
  insertRowsBefore(r, n) { this.z.splice(r - 1, 0, ...Array.from({ length: n }, () => [])); this.max += n; }
  insertRowsAfter(r, n) { if (r < this.z.length) this.z.splice(r, 0, ...Array.from({ length: n }, () => [])); this.max += n; }
  setFrozenRows() { return this; }
  setTabColor() { return this; }
}

class Bereich {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const z = [];
      for (let j = 0; j < this.nc; j++) {
        const v = this.sh.zelle(this.r + i, this.c + j);
        z.push(v instanceof Date ? new Date(v.getTime()) : v);
      }
      out.push(z);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  getFormulas() { return this.getValues().map((z) => z.map((v) => (v && typeof v === 'object' && v.formel ? v.formel : ''))); }
  setValues(werte) {
    if (werte.length !== this.nr || werte.some((z) => z.length !== this.nc)) throw new Error(`setValues: Größe passt nicht (${werte.length}x${werte[0] && werte[0].length} statt ${this.nr}x${this.nc})`);
    werte.forEach((z, i) => z.forEach((v, j) => this.sh.setze(this.r + i, this.c + j, eingabe(v))));
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  setNumberFormat(f) { this.sh.formate.push(f); return this; }
  setFontWeight() { return this; }
  copyFormatToRange(sheet, c1, c2, r1, r2) { this.sh.formate.push(['kopie', c1, c2, r1, r2]); return this; }
  sort(spec) {
    const col = spec.column - this.c;
    const zeilen = this.getValues();
    const k = (v) => (v instanceof Date ? v.getTime() : v);
    zeilen.sort((a, b) => {
      const x = k(a[col]), y = k(b[col]);
      if (leer(x) && leer(y)) return 0;
      if (leer(x)) return 1;
      if (leer(y)) return -1;
      const s = x < y ? -1 : x > y ? 1 : 0;
      return spec.ascending === false ? -s : s;
    });
    zeilen.forEach((z, i) => z.forEach((v, j) => this.sh.setze(this.r + i, this.c + j, v)));
    return this;
  }
}

export class Tabelle {
  constructor(json, id) {
    this.id = id;
    this.blaetter = {};
    for (const [name, zeilen] of Object.entries(json)) {
      this.blaetter[name] = new Blatt(name, zeilen.map((z) => z.map((v) => (v && typeof v === 'object' && v.d ? mitternacht(v.d) : v))));
    }
  }
  getSheetByName(n) { return this.blaetter[n] || null; }
  insertSheet(n) { this.blaetter[n] = new Blatt(n, []); return this.blaetter[n]; }
  getSpreadsheetTimeZone() { return TZ; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; }
}

/** Lädt Code.gs in eine abgeschottete Umgebung mit nachgebauten Diensten. */
export function ladeServer({ codePfad, tabelle, jetzt, beiFlush }) {
  const props = {};
  const log = [];
  const Aussen = Date;
  const FixDate = class extends Date {
    constructor(...a) { if (a.length === 0) super(jetzt()); else super(...a); }
    static now() { return jetzt(); }
    // Wie in Apps Script: Werte aus getValues() sind „instanceof Date“.
    static [Symbol.hasInstance](x) { return x instanceof Aussen; }
  };
  const ctx = {
    Date: FixDate,
    Math, JSON, Number, String, Object, Array, Error, isFinite, parseInt, parseFloat, RegExp,
    SpreadsheetApp: {
      openById: (id) => { if (id !== tabelle.id) throw new Error('Unbekannte Tabelle ' + id); return tabelle; },
      getActiveSpreadsheet: () => tabelle,
      // Google rechnet beim Speichern die Formeln neu; der Nachbau ruft dafür beiFlush auf.
      flush: () => { if (beiFlush) beiFlush(); }
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
      deleteProperty: (k) => { delete props[k]; }
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, tz, f) => formatDate(d, tz, f),
      parseDate: (s, tz, f) => { if (f !== 'yyyy-MM-dd') throw new Error('parseDate-Format'); return mitternacht(s, tz); }
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (s) => ({ inhalt: s, setMimeType() { return this; }, getContent() { return this.inhalt; } })
    },
    HtmlService: { createHtmlOutput: (h) => ({ html: h, setTitle() { return this; }, getContent() { return this.html; } }) },
    Logger: { log: (m) => log.push(m) }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(codePfad, 'utf8'), ctx, { filename: 'Code.gs' });
  return {
    ctx, props, log,
    post(obj) { return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(obj) } }).getContent()); },
    postRoh(text) { return JSON.parse(ctx.doPost({ postData: { contents: text } }).getContent()); },
    get(params) { const r = ctx.doGet({ parameter: params || {} }); return r.getContent(); }
  };
}
