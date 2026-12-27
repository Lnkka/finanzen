/**
 * Finanzen-App: Server in deiner Google-Tabelle
 * ===============================================
 * Dieses Skript ist die Brücke zwischen der App (PC und Handy) und deiner
 * Google-Tabelle „Finanzen“. Es rechnet nichts selbst: Alle Zahlen kommen aus
 * der Tabelle (Blatt „Export“). Das Skript liest sie und schreibt neue
 * Buchungen, Importe und Punkte zurück.
 *
 * Einrichtung (einmalig):
 *   1. Bereitstellen → Neue Bereitstellung → Typ: Web-App
 *      Ausführen als: Ich · Zugriff: Jeder → Bereitstellen
 *   2. Zugriff erlauben (Google warnt, weil das Skript von dir selbst stammt:
 *      „Erweitert“ → „Zu … wechseln“ → „Zulassen“).
 *   3. Die Web-App-URL kopieren und in der App einfügen.
 *
 * Sicherheit: Wer die Adresse kennt, kommt ohne Schlüssel nicht an deine
 * Daten. Den Schlüssel bekommt nur das erste Gerät, das sich verbindet.
 * Weitere Geräte verbindest du über den QR-Code in der App.
 * Neues Gerät ohne QR-Code: Funktion „neuesGeraetErlauben“ oben auswählen
 * und auf „Ausführen“ klicken. Dann ist für 15 Minuten eine Verbindung möglich.
 */

var FZ_VERSION = '1.7.0';
var FZ_TABELLE_ID = ''; // leer lassen, wenn das Skript an der Tabelle hängt; sonst die ID aus der Tabellen-Adresse

var FZ_BLATT = {
  export: 'Export',
  buchungen: 'Buchungen',
  kategorien: 'Kategorien',
  regeln: 'Regeln',
  einstellungen: 'Einstellungen',
  abschluss: 'Monatsabschluss',
  aktivitaet: 'Aktivität'
};

var FZ_PUNKTE = { start: 50, eintrag: 10, checkin: 5, import: 50, zuordnen: 5, abschluss: 100 };
var FZ_MAX_BUCHUNGEN = 250;
var FZ_FRUEH = 8; // so viele Tage vor dem Stichtag zählt die Start-Einnahme schon zum neuen Budgetmonat
var FZ_START_EINNAHME = 'Übergangsgeld'; // gilt, wenn im Blatt Einstellungen nichts anderes steht

// ---------------------------------------------------------------------------
// Einstieg
// ---------------------------------------------------------------------------

function doGet(e) {
  if (e && e.parameter && e.parameter.a) {
    return antworte_(sicher_(function () { return verarbeite_(e.parameter); }));
  }
  var verbunden = !!PropertiesService.getScriptProperties().getProperty('FZ_SCHLUESSEL');
  var html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<div style="font:16px/1.5 system-ui,sans-serif;max-width:34em;margin:10vh auto;padding:0 20px;color:#102230">' +
    '<h1 style="font-size:22px;margin:0 0 8px">Finanzen-App: Server läuft</h1>' +
    '<p style="margin:0 0 12px">Version ' + FZ_VERSION + '. ' +
    (verbunden ? 'Mindestens ein Gerät ist verbunden.' : 'Noch kein Gerät verbunden.') + '</p>' +
    '<p style="margin:0;color:#4d5f6b">Kopiere die Adresse dieser Seite aus der Adresszeile (sie endet auf <b>/exec</b>) ' +
    'und füge sie in der App unter „Mit meiner Tabelle verbinden“ ein.</p></div>';
  return HtmlService.createHtmlOutput(html).setTitle('Finanzen-App Server');
}

function doPost(e) {
  return antworte_(sicher_(function () {
    var text = (e && e.postData && e.postData.contents) || '{}';
    var anfrage;
    try {
      anfrage = JSON.parse(text);
    } catch (err) {
      return fehler_('anfrage', 'Die Anfrage war kein gültiges JSON.');
    }
    return verarbeite_(anfrage);
  }));
}

function antworte_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sicher_(fn) {
  try {
    return fn();
  } catch (err) {
    var text = (err && err.message) ? err.message : String(err);
    if (err && err.fzCode) return fehler_(err.fzCode, text);
    return fehler_('intern', 'Unerwarteter Fehler im Server: ' + text);
  }
}

function fehler_(code, text) {
  return { ok: false, fehler: code, text: text, version: FZ_VERSION };
}

function wirf_(code, text) {
  var err = new Error(text);
  err.fzCode = code;
  throw err;
}

function verarbeite_(q) {
  q = q || {};
  var aktion = String(q.a || '');
  if (aktion === 'ping') return { ok: true, version: FZ_VERSION };
  if (aktion === 'verbinden') return verbinden_();
  if (!schluesselOk_(q.k)) {
    return fehler_('schluessel', 'Dieses Gerät ist nicht (mehr) verbunden. Verbinde es neu über den QR-Code eines verbundenen Geräts.');
  }
  switch (aktion) {
    case 'laden':
      return { ok: true, version: FZ_VERSION, daten: daten_() };
    case 'eintragen':
      return mitSperre_(function () { var info = eintragen_(q.e); return erfolg_(info); });
    case 'loeschen':
      return mitSperre_(function () { var info = loeschen_(q.id); return erfolg_(info); });
    case 'checkin':
      return mitSperre_(function () { var info = checkin_(q.datum); return erfolg_(info); });
    case 'importBasis':
      return { ok: true, version: FZ_VERSION, basis: importBasis_() };
    case 'importieren':
      return mitSperre_(function () { var info = importieren_(q); return erfolg_(info); });
    case 'zuordnen':
      return mitSperre_(function () { var info = zuordnen_(q); return erfolg_(info); });
    case 'abschluss':
      return mitSperre_(function () { var info = abschluss_(q); return erfolg_(info); });
    case 'ziel':
      return mitSperre_(function () { var info = ziel_(q); return erfolg_(info); });
    case 'kategorie':
      return mitSperre_(function () { var info = kategorie_(q); return erfolg_(info); });
    default:
      return fehler_('aktion', 'Unbekannte Aktion: ' + aktion);
  }
}

function erfolg_(info) {
  SpreadsheetApp.flush();
  return { ok: true, version: FZ_VERSION, info: info || {}, daten: daten_() };
}

function mitSperre_(fn) {
  var sperre = LockService.getScriptLock();
  if (!sperre.tryLock(25000)) {
    return fehler_('beschaeftigt', 'Die Tabelle ist gerade beschäftigt. Bitte gleich noch einmal versuchen.');
  }
  try {
    return fn();
  } finally {
    sperre.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Verbindung und Schlüssel
// ---------------------------------------------------------------------------

function verbinden_() {
  var props = PropertiesService.getScriptProperties();
  var schluessel = props.getProperty('FZ_SCHLUESSEL');
  var offenBis = Number(props.getProperty('FZ_KOPPELN_BIS') || 0);
  if (schluessel && Date.now() > offenBis) {
    return fehler_('gesperrt', 'Es ist schon ein Gerät verbunden. Verbinde dieses Gerät über den QR-Code in der App ' +
      '(Mehr → Handy oder PC verbinden).');
  }
  if (!schluessel) {
    schluessel = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('FZ_SCHLUESSEL', schluessel);
  }
  props.deleteProperty('FZ_KOPPELN_BIS');
  var sperre = LockService.getScriptLock();
  if (sperre.tryLock(25000)) {
    try {
      aktivitaet_(tabelle_(), 'start', FZ_PUNKTE.start, 'App verbunden', 'start', null);
      SpreadsheetApp.flush();
    } finally {
      sperre.releaseLock();
    }
  }
  return { ok: true, version: FZ_VERSION, k: schluessel, daten: daten_() };
}

function schluesselOk_(k) {
  var soll = PropertiesService.getScriptProperties().getProperty('FZ_SCHLUESSEL');
  if (!soll || typeof k !== 'string' || k.length !== soll.length) return false;
  var unterschied = 0;
  for (var i = 0; i < soll.length; i++) unterschied |= soll.charCodeAt(i) ^ k.charCodeAt(i);
  return unterschied === 0;
}

/** Im Editor ausführen: erlaubt für 15 Minuten, ein weiteres Gerät nur mit der Adresse zu verbinden. */
function neuesGeraetErlauben() {
  PropertiesService.getScriptProperties().setProperty('FZ_KOPPELN_BIS', String(Date.now() + 15 * 60 * 1000));
  Logger.log('Für die nächsten 15 Minuten kann sich ein Gerät mit der Web-App-Adresse verbinden.');
}

/** Im Editor ausführen: trennt alle Geräte. Danach verbindet sich das nächste Gerät neu. */
function alleGeraeteTrennen() {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty('FZ_SCHLUESSEL');
  props.deleteProperty('FZ_KOPPELN_BIS');
  Logger.log('Alle Geräte sind getrennt. Das nächste Gerät, das sich verbindet, bekommt einen neuen Schlüssel.');
}

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

function tabelle_() {
  // Ohne eingetragene ID: das Skript hängt an der Tabelle (Erweiterungen → Apps Script).
  return FZ_TABELLE_ID ? SpreadsheetApp.openById(FZ_TABELLE_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function blatt_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) wirf_('tabelle', 'Das Blatt „' + name + '“ fehlt in der Tabelle.');
  return sh;
}

function zeitzone_(ss) {
  return ss.getSpreadsheetTimeZone() || 'Europe/Berlin';
}

function iso_(d, tz) {
  return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}

function heute_(tz) {
  return iso_(new Date(), tz);
}

function datum_(iso, tz) {
  return Utilities.parseDate(iso, tz, 'yyyy-MM-dd');
}

function wert_(v, tz) {
  if (v instanceof Date) return iso_(v, tz);
  if (v === '' || v === null || v === undefined) return null;
  return v;
}

function zahl_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(String(v).replace(/\./g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}

function rund_(n) {
  return Math.round(n * 100) / 100;
}

/** Liest einen Tabellenblock: erste Zeile = Spaltennamen. */
function block_(werte, r0, r1, c0, c1, tz) {
  var kopf = werte[r0].slice(c0, c1).map(function (k) { return String(k || '').trim(); });
  var zeilen = [];
  for (var r = r0 + 1; r < Math.min(r1, werte.length); r++) {
    var obj = {};
    var leer = true;
    for (var c = c0; c < c1; c++) {
      var name = kopf[c - c0];
      if (!name) continue;
      var v = wert_(werte[r][c], tz);
      if (v !== null) leer = false;
      obj[name] = v;
    }
    if (!leer) zeilen.push(obj);
  }
  return zeilen;
}

function daten_() {
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  var ex = blatt_(ss, FZ_BLATT.export).getRange(1, 1, 60, 48).getValues();

  var kz = {};
  for (var r = 1; r < 40; r++) {
    var key = String(ex[r][0] || '').trim();
    if (!key) continue;
    kz[key] = { w: zahl_(ex[r][1]), t: ex[r][2] === '' ? null : String(wert_(ex[r][2], tz)) };
  }

  var einst = blatt_(ss, FZ_BLATT.einstellungen).getRange(1, 1, 12, 3).getValues();
  var konto = konto_(ss);
  var buch = buchungenLesen_(ss, tz);

  return {
    stand: Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    heute: heute_(tz),
    tabelleUrl: ss.getUrl(),
    kz: kz,
    kategorien: block_(ex, 0, 60, 4, 14, tz).filter(function (z) { return z.kategorie; }),
    verlauf: block_(ex, 0, 25, 14, 24, tz).filter(function (z) { return z.monat; }),
    urlaubsplan: block_(ex, 0, 26, 25, 29, tz).filter(function (z) { return z.monat; }),
    toepfe: block_(ex, 29, 33, 25, 30, tz).filter(function (z) { return z.topf; }),
    raten: block_(ex, 0, 7, 30, 36, tz).filter(function (z) { return z.rate; }),
    eingabe: block_(ex, 0, 40, 45, 48, tz).filter(function (z) { return z.kategorie; }),
    typen: kategorienMap_(ss),
    katListe: katListe_(ss),
    buchungen: buch.liste,
    unbekannt: buch.unbekannt,
    zaehler: buch.zaehler,
    summen: buch.summen,
    abschluss: abschlussLesen_(ss, tz),
    aktivitaet: aktivitaetLesen_(ss, tz),
    einstellungen: {
      stichtag: zahl_(einst[1][1]) || 23,
      sockel: zahl_(einst[4][1]) || 0,
      urlaubGrund: zahl_(einst[5][1]) || 0,
      urlaubsziel: zahl_(einst[8][1]) || 0,
      planStart: wert_(einst[10][1], tz),
      abgleichBank: zahl_(einst[7][1]),
      abgleichDatum: wert_(einst[7][2], tz),
      konto: konto
    }
  };
}

function buchungZeile_(z, tz) {
  return {
    datum: wert_(z[0], tz),
    betrag: zahl_(z[1]),
    wer: String(z[2] || ''),
    zweck: String(z[3] || ''),
    kategorie: String(z[4] || ''),
    quelle: String(z[5] || ''),
    status: String(z[6] || ''),
    bm: wert_(z[7], tz),
    zaehlt: String(z[8] || ''),
    id: String(z[9] || '')
  };
}

function buchungenRoh_(ss) {
  var sh = blatt_(ss, FZ_BLATT.buchungen);
  var letzte = sh.getLastRow();
  if (letzte < 2) return { sh: sh, werte: [] };
  return { sh: sh, werte: sh.getRange(2, 1, letzte - 1, 11).getValues() };
}

function buchungenLesen_(ss, tz) {
  var roh = buchungenRoh_(ss);
  var alle = [];
  for (var i = 0; i < roh.werte.length; i++) {
    var z = roh.werte[i];
    if (z[0] === '' && z[9] === '') continue;
    alle.push(buchungZeile_(z, tz));
  }
  alle.sort(function (a, b) {
    var x = a.datum || '', y = b.datum || '';
    return x < y ? 1 : x > y ? -1 : 0;
  });
  var sparen = 0, eintraege = 0, summen = {};
  for (var j = 0; j < alle.length; j++) {
    var b = alle[j];
    if (b.kategorie === 'Urlaubskasse' && b.zaehlt === 'Ja' && b.betrag !== null && b.betrag < 0) sparen += -b.betrag;
    if (b.quelle === 'Handy') eintraege++;
    if (b.zaehlt === 'Ja' && b.betrag !== null) summen[b.kategorie || 'Unbekannt'] = rund_((summen[b.kategorie || 'Unbekannt'] || 0) + b.betrag);
  }
  return {
    liste: alle.slice(0, FZ_MAX_BUCHUNGEN),
    summen: summen, // je Kategorie über alle Buchungen, nicht nur die mitgeschickten
    unbekannt: alle.filter(function (x) { return x.kategorie === 'Unbekannt' || x.kategorie === ''; }).slice(0, 200),
    zaehler: { buchungen: alle.length, eintraege: eintraege, gespart: rund_(sparen) }
  };
}

/** Alle Zeilen aus dem Blatt Monatsabschluss (ab Zeile 5), egal wie weit es reicht. */
function abschlussZeilen_(sh, spalten) {
  var letzte = sh.getLastRow();
  return letzte < 5 ? [] : sh.getRange(5, 1, letzte - 4, spalten).getValues();
}

function abschlussLesen_(ss, tz) {
  var sh = ss.getSheetByName(FZ_BLATT.abschluss);
  if (!sh) return [];
  var werte = abschlussZeilen_(sh, 10);
  var heute = heute_(tz);
  var liste = [];
  for (var i = 0; i < werte.length; i++) {
    var z = werte[i];
    if (!(z[0] instanceof Date)) continue;
    if (tageZwischen_(heute, iso_(z[0], tz)) > 40) continue; // Monate, die noch weit weg sind, braucht die App nicht
    liste.push({
      monat: iso_(z[0], tz), bis: wert_(z[1], tz), einnahmen: zahl_(z[2]), ausgaben: zahl_(z[3]),
      ergebnis: zahl_(z[4]), urlaub: zahl_(z[5]), kontostand: zahl_(z[6]), sockel: zahl_(z[7]),
      extra: zahl_(z[8]), erledigt: String(z[9] || '') === 'Ja'
    });
  }
  return liste;
}

function aktivitaetsBlatt_(ss) {
  var sh = ss.getSheetByName(FZ_BLATT.aktivitaet);
  if (sh) return sh;
  sh = ss.insertSheet(FZ_BLATT.aktivitaet);
  sh.getRange(1, 1, 1, 6).setValues([['Zeit', 'Datum', 'Art', 'Punkte', 'Info', 'ID']]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, 2, 999, 1).setNumberFormat('dd.mm.yyyy');
  sh.getRange(2, 1, 999, 1).setNumberFormat('dd.mm.yyyy hh:mm');
  sh.setTabColor('#90A4AE');
  return sh;
}

function aktivitaetLesen_(ss, tz) {
  var sh = ss.getSheetByName(FZ_BLATT.aktivitaet);
  if (!sh || sh.getLastRow() < 2) return [];
  var werte = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
  var liste = [];
  for (var i = 0; i < werte.length; i++) {
    var z = werte[i];
    var d = wert_(z[1], tz);
    if (!d) continue;
    liste.push({ d: String(d), a: String(z[2] || ''), p: zahl_(z[3]) || 0 });
  }
  return liste;
}

/** Schreibt einen Eintrag ins Aktivitäts-Log. Mit ID nur einmal. Gibt true zurück, wenn neu. */
function aktivitaet_(ss, art, punkte, info, id, datumIso) {
  var tz = zeitzone_(ss);
  var sh = aktivitaetsBlatt_(ss);
  var letzte = sh.getLastRow();
  if (id && letzte >= 2) {
    var ids = sh.getRange(2, 6, letzte - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return false;
  }
  var tag = datumIso ? datum_(datumIso, tz) : datum_(heute_(tz), tz);
  platzBis_(sh, letzte + 1);
  sh.getRange(letzte + 1, 1, 1, 6).setValues([[new Date(), tag, art, punkte, text_(info), id ? text_(id) : '']]);
  return true;
}

function aktivitaetEntfernen_(ss, id) {
  var sh = ss.getSheetByName(FZ_BLATT.aktivitaet);
  if (!sh || sh.getLastRow() < 2) return;
  var ids = sh.getRange(2, 6, sh.getLastRow() - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) sh.deleteRow(i + 2);
}

// ---------------------------------------------------------------------------
// Schreiben: Hilfen
// ---------------------------------------------------------------------------

/** Text so schreiben, dass Google ihn nie als Formel, Zahl oder Datum liest. */
function text_(s) {
  s = String(s === null || s === undefined ? '' : s);
  return s === '' ? '' : "'" + s;
}

function pruefeText_(s, max, name) {
  if (s === undefined || s === null) return '';
  if (typeof s !== 'string') wirf_('eingabe', name + ' muss Text sein.');
  s = s.replace(/[\u0000-\u001f]/g, ' ').trim();
  if (s.length > max) s = s.slice(0, max);
  return s;
}

function pruefeIso_(s, name) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) wirf_('eingabe', name + ' ist kein gültiges Datum.');
  var t = s.split('-').map(Number);
  var d = new Date(Date.UTC(t[0], t[1] - 1, t[2]));
  if (d.getUTCFullYear() !== t[0] || d.getUTCMonth() !== t[1] - 1 || d.getUTCDate() !== t[2]) wirf_('eingabe', name + ' ist kein gültiges Datum.');
  return s;
}

function tageZwischen_(a, b) {
  var x = a.split('-').map(Number), y = b.split('-').map(Number);
  return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 86400000);
}

/**
 * Angaben zum Konto aus dem Blatt Einstellungen (Zeilen 13 bis 16, jeweils Bezeichnung in A und Wert in B):
 * Name, Art (privat, haushalt oder urlaub), die Einnahme, mit der ein neuer Budgetmonat beginnt, und
 * eine Einnahme, die im Voraus kommt (Zeile 16: Kategorie in B, ab welchem Tag in C). Sie zählt ab
 * diesem Tag schon für den nächsten Monat, ohne dass der Monat früher beginnt.
 * Fehlen die Zeilen, gilt ein privates Konto mit dem Übergangsgeld als Start-Einnahme.
 */
function konto_(ss) {
  var sh = blatt_(ss, FZ_BLATT.einstellungen);
  var z = sh.getRange(13, 1, 5, 3).getValues();
  var hat = function (i) { return String(z[i][0] || '').trim() !== ''; };
  var art = hat(1) ? String(z[1][1] || '').trim().toLowerCase() : 'privat';
  var vorabKat = hat(3) ? String(z[3][1] || '').trim() : '';
  var vorabAb = Math.round(zahl_(z[3][2]) || 15);
  return {
    name: hat(0) ? String(z[0][1] || '').trim().slice(0, 30) : '',
    art: art === 'haushalt' || art === 'urlaub' ? art : 'privat',
    startEinnahme: hat(2) ? String(z[2][1] || '').trim() : FZ_START_EINNAHME,
    vorab: vorabKat ? { kat: vorabKat, ab: Math.max(2, Math.min(28, vorabAb)) } : null,
    // Neues Konto: Bis zum ersten Kontoauszug gilt der genannte Kontostand (Urlaubskonto oder B17 = ja)
    uebernimmt: art === 'urlaub' || String(z[4][1] || '').trim().toLowerCase() === 'ja'
  };
}

function stichtag_(ss) {
  return zahl_(blatt_(ss, FZ_BLATT.einstellungen).getRange(2, 2).getValue()) || 23;
}

/**
 * Kennung des Budgetmonats (sein Stichtag) für ein Datum.
 * Der Monat wechselt an dem Tag, an dem das Übergangsgeld wirklich eingeht: „wechsel“ nennt je Monat
 * diesen Tag. Spätestens am Stichtag beginnt der neue Monat in jedem Fall.
 */
function budgetmonat_(iso, kategorie, S, wechsel, startKat, vorab) {
  if (startKat === undefined) startKat = FZ_START_EINNAHME;
  var t = iso.split('-').map(Number);
  var y = t[0], m = t[1], d = t[2];
  if (d < S) m -= 1;
  // Im Voraus gezahlte Einnahme (z. B. Haushaltsgeld am 20. für den nächsten Monat)
  if (vorab && vorab.kat && kategorie === vorab.kat && d >= vorab.ab && (S === 1 || d < S)) return monatKennung_(y, m + 1, S);
  var nominal = monatKennung_(y, m, S);
  if (startKat && kategorie === startKat) return (d < S && d >= S - FZ_FRUEH) ? monatKennung_(y, m + 1, S) : nominal;
  if (wechsel) {
    var naechster = monatKennung_(y, m + 1, S);
    if (wechsel[naechster] && iso >= wechsel[naechster]) return naechster;
  }
  return nominal;
}

function monatKennung_(y, m, S) {
  while (m < 1) { m += 12; y -= 1; }
  while (m > 12) { m -= 12; y += 1; }
  return y + '-' + (m < 10 ? '0' : '') + m + '-' + (S < 10 ? '0' : '') + S;
}

/**
 * Ordnet die Buchungen der letzten Wochen neu den Budgetmonaten zu, nachdem sich etwas geändert hat.
 * Nötig, weil erst der Geldeingang festlegt, wann ein Monat wirklich begonnen hat.
 */
function monateNeuZuordnen_(ss) {
  var tz = zeitzone_(ss);
  var S = stichtag_(ss);
  var konto = konto_(ss);
  var startKat = konto.startEinnahme;
  var roh = buchungenRoh_(ss);
  if (!roh.werte.length) return 0;
  var zeilen = roh.werte.map(function (z) { return { iso: z[0] instanceof Date ? iso_(z[0], tz) : '', kat: String(z[4] || ''), betrag: zahl_(z[1]), zaehlt: String(z[8] || '') }; });
  var wechsel = {};
  zeilen.forEach(function (z) {
    if (!startKat || !z.iso || z.kat !== startKat || z.zaehlt !== 'Ja' || !(z.betrag > 0)) return;
    var kennung = budgetmonat_(z.iso, z.kat, S, null, startKat);
    if (!wechsel[kennung] || z.iso < wechsel[kennung]) wechsel[kennung] = z.iso;
  });
  var heute = heute_(tz);
  var spalte = [], anders = 0;
  for (var i = 0; i < zeilen.length; i++) {
    var z = zeilen[i], alt = roh.werte[i][7];
    if (!z.iso || tageZwischen_(z.iso, heute) > 75) { spalte.push([alt]); continue; }
    var soll = budgetmonat_(z.iso, z.kat, S, wechsel, startKat, konto.vorab);
    if (alt instanceof Date && iso_(alt, tz) === soll) { spalte.push([alt]); continue; }
    spalte.push([datum_(soll, tz)]);
    anders++;
  }
  if (anders) roh.sh.getRange(2, 8, spalte.length, 1).setValues(spalte);
  return anders;
}

function kategorienMap_(ss) {
  var sh = blatt_(ss, FZ_BLATT.kategorien);
  var werte = sh.getRange(2, 1, 50, 2).getValues();
  var map = {};
  for (var i = 0; i < werte.length; i++) {
    var name = String(werte[i][0] || '').trim();
    if (name) map[name] = String(werte[i][1] || '').trim();
  }
  return map;
}

function idSpalte_(sh) {
  var letzte = sh.getLastRow();
  if (letzte < 2) return [];
  return sh.getRange(2, 10, letzte - 1, 1).getValues().map(function (z) { return String(z[0]); });
}

function buchungenSortieren_(sh) {
  var letzte = sh.getLastRow();
  if (letzte > 2) sh.getRange(2, 1, letzte - 1, 11).sort({ column: 1, ascending: false });
}

/** Sorgt dafür, dass das Blatt bis zu dieser Zeile reicht. Sonst bricht Google beim Schreiben ab. */
function platzBis_(sh, zeile) {
  var max = sh.getMaxRows();
  if (zeile > max) sh.insertRowsAfter(max, zeile - max + 200);
}

function zeilenAnhaengen_(sh, zeilen) {
  if (!zeilen.length) return;
  var start = sh.getLastRow() + 1;
  platzBis_(sh, start + zeilen.length - 1);
  if (start > 2) sh.getRange(2, 1, 1, 11).copyFormatToRange(sh, 1, 11, start, start + zeilen.length - 1);
  sh.getRange(start, 1, zeilen.length, 11).setValues(zeilen);
}

// ---------------------------------------------------------------------------
// Aktionen
// ---------------------------------------------------------------------------

function eintragen_(e) {
  if (!e || typeof e !== 'object') wirf_('eingabe', 'Kein Eintrag übergeben.');
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  var id = String(e.id || '');
  if (!/^H-[A-Za-z0-9-]{4,40}$/.test(id)) wirf_('eingabe', 'Ungültige Eintrags-ID.');
  var datum = pruefeIso_(e.datum, 'Das Datum');
  var abstand = tageZwischen_(heute_(tz), datum);
  if (abstand > 1 || abstand < -62) wirf_('eingabe', 'Das Datum muss zwischen vor zwei Monaten und morgen liegen.');
  var betrag = Number(e.betrag);
  if (!isFinite(betrag) || betrag <= 0 || betrag > 100000) wirf_('eingabe', 'Der Betrag muss größer als 0 sein.');
  betrag = rund_(betrag);
  var art = String(e.art || '');
  if (['Karte', 'Bar', 'Einnahme'].indexOf(art) < 0) wirf_('eingabe', 'Unbekannte Zahlart.');
  var kategorie = pruefeText_(e.kategorie, 60, 'Die Kategorie');
  var typ = kategorienMap_(ss)[kategorie];
  if (!typ) wirf_('eingabe', 'Die Kategorie „' + kategorie + '“ gibt es in der Tabelle nicht.');
  if ((typ === 'Einnahme') !== (art === 'Einnahme')) wirf_('eingabe', 'Zahlart und Kategorie passen nicht zusammen.');
  var notiz = pruefeText_(e.notiz, 120, 'Die Notiz');

  var sh = blatt_(ss, FZ_BLATT.buchungen);
  if (idSpalte_(sh).indexOf(id) >= 0) return { doppelt: true };

  var bar = art === 'Bar';
  var kt = konto_(ss);
  var bm = budgetmonat_(datum, kategorie, stichtag_(ss), null, kt.startEinnahme, kt.vorab);
  zeilenAnhaengen_(sh, [[
    datum_(datum, tz), (art === 'Einnahme' ? 1 : -1) * betrag, text_('Handy-Eintrag (' + art + ')'), text_(notiz),
    kategorie, 'Handy', bar ? 'bar' : 'offen', datum_(bm, tz), bar ? 'Nein' : 'Ja', text_(id), ''
  ]]);
  buchungenSortieren_(sh);
  monateNeuZuordnen_(ss);
  var neu = aktivitaet_(ss, 'eintrag', FZ_PUNKTE.eintrag, kategorie + ' ' + betrag.toFixed(2), id, null);
  return { punkte: neu ? FZ_PUNKTE.eintrag : 0 };
}

function loeschen_(id) {
  id = String(id || '');
  if (!/^H-[A-Za-z0-9-]{4,40}$/.test(id)) wirf_('eingabe', 'Nur eigene Einträge lassen sich löschen.');
  var ss = tabelle_();
  var sh = blatt_(ss, FZ_BLATT.buchungen);
  var letzte = sh.getLastRow();
  if (letzte < 2) return { geloescht: false };
  var werte = sh.getRange(2, 1, letzte - 1, 11).getValues();
  for (var i = 0; i < werte.length; i++) {
    if (String(werte[i][9]) !== id) continue;
    var status = String(werte[i][6]);
    if (String(werte[i][5]) !== 'Handy' || (status !== 'offen' && status !== 'bar')) {
      wirf_('eingabe', 'Dieser Eintrag ist schon mit der Bankbuchung zusammengeführt und lässt sich hier nicht mehr löschen.');
    }
    sh.deleteRow(i + 2);
    aktivitaetEntfernen_(ss, id);
    return { geloescht: true };
  }
  return { geloescht: false };
}

function checkin_(datum) {
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  datum = pruefeIso_(datum, 'Das Datum');
  var abstand = tageZwischen_(heute_(tz), datum);
  if (abstand > 0 || abstand < -1) wirf_('eingabe', 'Abhaken geht nur für heute oder gestern.');
  var neu = aktivitaet_(ss, 'checkin', FZ_PUNKTE.checkin, 'Tag abgehakt', 'checkin-' + datum, datum);
  return { punkte: neu ? FZ_PUNKTE.checkin : 0 };
}

function importBasis_() {
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  var roh = buchungenRoh_(ss);
  var ids = [], offen = [];
  for (var i = 0; i < roh.werte.length; i++) {
    var b = buchungZeile_(roh.werte[i], tz);
    if (b.id) ids.push(b.id);
    if (b.quelle === 'Handy' && b.status === 'offen' && b.datum && b.betrag !== null) {
      offen.push({ id: b.id, datum: b.datum, betrag: b.betrag, kategorie: b.kategorie, zweck: b.zweck });
    }
  }
  var rs = blatt_(ss, FZ_BLATT.regeln);
  var regeln = rs.getLastRow() < 2 ? [] : rs.getRange(2, 1, rs.getLastRow() - 1, 2).getValues()
    .map(function (z) { return [String(z[0] || '').trim(), String(z[1] || '').trim()]; })
    .filter(function (z) { return z[0] && z[1]; });
  var kategorien = Object.keys(kategorienMap_(ss));
  return { ids: ids, offen: offen, regeln: regeln, kategorien: kategorien, stichtag: stichtag_(ss), heute: heute_(tz) };
}

function regelnEinfuegen_(ss, regeln, katMap) {
  if (!regeln || !regeln.length) return 0;
  var sh = blatt_(ss, FZ_BLATT.regeln);
  var vorhanden = {};
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (z) { vorhanden[String(z[0]).trim().toLowerCase()] = true; });
  }
  var neu = [];
  for (var i = 0; i < regeln.length && i < 50; i++) {
    var r = regeln[i];
    if (!r || r.length < 2) continue;
    var begriff = pruefeText_(r[0], 60, 'Der Suchbegriff').toLowerCase();
    var kat = pruefeText_(r[1], 60, 'Die Kategorie');
    if (begriff.length < 3 || !katMap[kat] || vorhanden[begriff]) continue;
    vorhanden[begriff] = true;
    neu.push([text_(begriff), kat]);
  }
  if (!neu.length) return 0;
  sh.insertRowsBefore(2, neu.length);
  if (sh.getLastRow() > neu.length + 1) {
    sh.getRange(neu.length + 2, 1, 1, 2).copyFormatToRange(sh, 1, 2, 2, neu.length + 1);
  }
  sh.getRange(2, 1, neu.length, 2).setValues(neu);
  return neu.length;
}

/** Summen für den Kontostand: Bankbuchungen nach dem Startdatum und eigene Einträge, die noch nicht bei der Bank sind. */
function standSummen_(ss, tz) {
  var start = wert_(blatt_(ss, FZ_BLATT.einstellungen).getRange(3, 2).getValue(), tz) || '';
  var werte = buchungenRoh_(ss).werte, r = { anzahlBank: 0, bank: 0, offen: 0 };
  for (var i = 0; i < werte.length; i++) {
    var b = buchungZeile_(werte[i], tz);
    if (b.betrag === null) continue;
    if (b.quelle === 'Bank') { r.anzahlBank++; if (b.datum > start) r.bank += b.betrag; }
    if (b.status === 'offen') r.offen += b.betrag;
  }
  return r;
}

/**
 * Neue Konten (siehe konto_, uebernimmt): Solange kein Kontoauszug eingelesen war, gilt der genannte Kontostand, der Startkontostand wird danach
 * gerechnet. Ohne Angabe bleibt beim ersten Kontoauszug der bisherige Stand. Danach wird nur noch verglichen.
 */
function standUebernehmen_(ss, tz, vorher, startVorher, genannt) {
  var jetzt = standSummen_(ss, tz);
  if (genannt === null && (!jetzt.anzahlBank || !startVorher)) return null;
  var bank = genannt !== null ? genannt : startVorher + vorher.offen - jetzt.offen;
  blatt_(ss, FZ_BLATT.einstellungen).getRange(4, 2).setValue(rund_(bank - (jetzt.anzahlBank ? jetzt.bank : jetzt.offen)));
  return rund_(bank);
}

function importieren_(q) {
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  var katMap = kategorienMap_(ss);
  var S = stichtag_(ss);
  var kontoAng = konto_(ss);
  var startKat = kontoAng.startEinnahme;
  var zeilen = Array.isArray(q.zeilen) ? q.zeilen : [];
  if (zeilen.length > 3000) wirf_('eingabe', 'Zu viele Buchungen auf einmal (höchstens 3000).');

  var genannt = q.kontostand === null || q.kontostand === undefined || q.kontostand === '' ? null : Number(q.kontostand);
  if (genannt !== null && (!isFinite(genannt) || Math.abs(genannt) > 10000000)) wirf_('eingabe', 'Der Kontostand ist keine gültige Zahl.');
  var standVorher = kontoAng.uebernimmt ? standSummen_(ss, tz) : null;
  var startVorher = standVorher ? zahl_(blatt_(ss, FZ_BLATT.einstellungen).getRange(4, 2).getValue()) || 0 : 0;

  var sh = blatt_(ss, FZ_BLATT.buchungen);
  var ids = {};
  idSpalte_(sh).forEach(function (x) { ids[x] = true; });
  var neu = [], doppelt = 0;
  for (var i = 0; i < zeilen.length; i++) {
    var z = zeilen[i] || {};
    var id = String(z.id || '');
    if (!/^[0-9a-f]{32}$/.test(id)) wirf_('eingabe', 'Ungültige Buchungs-ID in Zeile ' + (i + 1) + '.');
    if (ids[id]) { doppelt++; continue; }
    ids[id] = true;
    var datum = pruefeIso_(z.datum, 'Das Datum in Zeile ' + (i + 1));
    var betrag = Number(z.betrag);
    if (!isFinite(betrag) || Math.abs(betrag) > 1000000) wirf_('eingabe', 'Ungültiger Betrag in Zeile ' + (i + 1) + '.');
    var kategorie = pruefeText_(z.kategorie, 60, 'Die Kategorie') || 'Unbekannt';
    if (!katMap[kategorie]) kategorie = 'Unbekannt';
    neu.push([
      datum_(datum, tz), rund_(betrag), text_(pruefeText_(z.wer, 200, 'Der Empfänger')),
      text_(pruefeText_(z.zweck, 300, 'Der Zweck')), kategorie, 'Bank', 'gebucht',
      datum_(budgetmonat_(datum, kategorie, S, null, startKat, kontoAng.vorab), tz), 'Ja', text_(id), text_(pruefeText_(z.text, 400, 'Der Buchungstext'))
    ]);
  }
  zeilenAnhaengen_(sh, neu);

  var zusammen = 0;
  var handyIds = Array.isArray(q.zusammen) ? q.zusammen.map(String) : [];
  if (handyIds.length) {
    var werte = sh.getRange(2, 1, sh.getLastRow() - 1, 11).getValues();
    for (var r = 0; r < werte.length; r++) {
      if (handyIds.indexOf(String(werte[r][9])) < 0) continue;
      if (String(werte[r][5]) !== 'Handy' || String(werte[r][6]) !== 'offen') continue;
      sh.getRange(r + 2, 7).setValue('zusammengeführt');
      sh.getRange(r + 2, 9).setValue('Nein');
      zusammen++;
    }
  }
  if (neu.length) buchungenSortieren_(sh);
  if (neu.length) monateNeuZuordnen_(ss);

  var regeln = regelnEinfuegen_(ss, q.regeln, katMap);

  if (genannt !== null) {
    blatt_(ss, FZ_BLATT.einstellungen).getRange(8, 2, 1, 2).setValues([[rund_(genannt), datum_(heute_(tz), tz)]]);
  }
  var stand = standVorher && !standVorher.anzahlBank ? standUebernehmen_(ss, tz, standVorher, startVorher, genannt) : null;

  var punkte = 0;
  if (neu.length) {
    if (aktivitaet_(ss, 'import', FZ_PUNKTE.import, 'Import: ' + neu.length + ' Buchungen', 'import-' + Date.now(), null)) punkte += FZ_PUNKTE.import;
  }
  var zugeordnet = Math.max(0, Math.min(40, Math.floor(Number(q.zugeordnet) || 0)));
  if (zugeordnet && neu.length) {
    if (aktivitaet_(ss, 'zuordnen', FZ_PUNKTE.zuordnen * zugeordnet, zugeordnet + ' Buchungen zugeordnet', 'zuordnen-import-' + Date.now(), null)) {
      punkte += FZ_PUNKTE.zuordnen * zugeordnet;
    }
  }
  var ergebnis = { neu: neu.length, doppelt: doppelt, zusammen: zusammen, regeln: regeln, punkte: punkte };
  if (stand !== null) ergebnis.stand = stand;
  return ergebnis;
}

function zuordnen_(q) {
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  var id = String(q.id || '');
  if (!id) wirf_('eingabe', 'Keine Buchung angegeben.');
  var katMap = kategorienMap_(ss);
  var kategorie = pruefeText_(q.kategorie, 60, 'Die Kategorie');
  if (!katMap[kategorie]) wirf_('eingabe', 'Die Kategorie „' + kategorie + '“ gibt es in der Tabelle nicht.');
  var sh = blatt_(ss, FZ_BLATT.buchungen);
  var werte = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 11).getValues();
  for (var i = 0; i < werte.length; i++) {
    if (String(werte[i][9]) !== id) continue;
    var war = String(werte[i][4]);
    var datum = wert_(werte[i][0], tz);
    sh.getRange(i + 2, 5).setValue(kategorie);
    if (datum) { var kt = konto_(ss); sh.getRange(i + 2, 8).setValue(datum_(budgetmonat_(datum, kategorie, stichtag_(ss), null, kt.startEinnahme, kt.vorab), tz)); }
    SpreadsheetApp.flush();
    monateNeuZuordnen_(ss);
    var regeln = 0;
    if (q.regel) regeln = regelnEinfuegen_(ss, [[q.regel, kategorie]], katMap);
    var punkte = 0;
    if ((war === 'Unbekannt' || war === '') && aktivitaet_(ss, 'zuordnen', FZ_PUNKTE.zuordnen, 'Zugeordnet: ' + kategorie, 'zuordnen-' + id, null)) {
      punkte = FZ_PUNKTE.zuordnen;
    }
    return { punkte: punkte, regeln: regeln };
  }
  wirf_('eingabe', 'Die Buchung wurde nicht gefunden.');
}

function abschluss_(q) {
  var ss = tabelle_();
  var tz = zeitzone_(ss);
  var monat = pruefeIso_(q.monat, 'Der Monat');
  var k = Number(q.kontostand);
  if (!isFinite(k) || Math.abs(k) > 10000000) wirf_('eingabe', 'Der Kontostand ist keine gültige Zahl.');
  var sh = blatt_(ss, FZ_BLATT.abschluss);
  var werte = abschlussZeilen_(sh, 1);
  for (var i = 0; i < werte.length; i++) {
    if (!(werte[i][0] instanceof Date) || iso_(werte[i][0], tz) !== monat) continue;
    sh.getRange(5 + i, 7).setValue(rund_(k));
    sh.getRange(5 + i, 10).setValue('Ja');
    var neu = aktivitaet_(ss, 'abschluss', FZ_PUNKTE.abschluss, 'Monatsabschluss ' + monat, 'abschluss-' + monat, null);
    return { punkte: neu ? FZ_PUNKTE.abschluss : 0 };
  }
  wirf_('eingabe', 'Diesen Budgetmonat gibt es im Blatt Monatsabschluss nicht.');
}

function ziel_(q) {
  var ss = tabelle_();
  var betrag = Number(q.betrag);
  if (!isFinite(betrag) || betrag < 50 || betrag > 100000) wirf_('eingabe', 'Das Urlaubsziel muss zwischen 50 und 100.000 € liegen.');
  blatt_(ss, FZ_BLATT.einstellungen).getRange(9, 2).setValue(Math.round(betrag));
  return {};
}

// ---------------------------------------------------------------------------
// Kategorien anlegen und ändern
// ---------------------------------------------------------------------------

var FZ_KAT_TYPEN = ['Einnahme', 'Muss', 'Wichtig', 'Wunsch'];
var FZ_KAT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} &\/.,()+'-]{1,39}$/u;

/** Alle Kategorien aus dem Blatt Kategorien, mit dem Hinweis, ob das Budget aus einer Formel kommt. */
function katListe_(ss) {
  var sh = blatt_(ss, FZ_BLATT.kategorien);
  var werte = sh.getRange(2, 1, 50, 6).getValues();
  var formeln = sh.getRange(2, 4, 50, 1).getFormulas();
  var liste = [];
  for (var i = 0; i < werte.length; i++) {
    var z = werte[i];
    var name = String(z[0] || '').trim();
    if (!name) continue;
    liste.push({
      name: name,
      typ: String(z[1] || '').trim(),
      topf: String(z[2] || '').trim() === 'Ja',
      budget: zahl_(z[3]) || 0,
      formular: z[4] !== '' && z[4] !== null,
      fest: !!formeln[i][0],
      hinweis: String(z[5] || '').trim()
    });
  }
  return liste;
}

/**
 * Legt eine Kategorie an (ohne q.alt) oder ändert Typ, Budget, Hinweis und das Angebot im Eintragen-Formular
 * einer bestehenden (q.alt = ihr Name). Namen werden nie geändert, damit alte Buchungen ihre Zuordnung behalten.
 */
function kategorie_(q) {
  var ss = tabelle_();
  var sh = blatt_(ss, FZ_BLATT.kategorien);
  var werte = sh.getRange(2, 1, 50, 6).getValues();
  var formeln = sh.getRange(2, 4, 50, 1).getFormulas();
  var klein = function (s) { return String(s || '').trim().toLowerCase(); };
  var zeileVon = function (n) {
    for (var i = 0; i < werte.length; i++) if (klein(werte[i][0]) === klein(n)) return i;
    return -1;
  };
  var typ = String(q.typ || '');
  if (FZ_KAT_TYPEN.indexOf(typ) < 0) wirf_('eingabe', 'Der Typ muss Einnahme, Muss, Wichtig oder Wunsch sein.');
  var budget = Number(q.budget);
  if (!isFinite(budget) || budget < 0 || budget > 100000) wirf_('eingabe', 'Das Budget muss zwischen 0 und 100.000 € liegen.');
  budget = rund_(budget);
  var hinweis = pruefeText_(q.hinweis, 80, 'Der Hinweis');
  var formular = q.formular === true;
  // Neue Einträge im Formular: Einnahmen ab 30, Ausgaben davor, jeweils hinten an
  var reihenfolge = function (t) {
    var einnahme = t === 'Einnahme', max = einnahme ? 29 : 0;
    for (var i = 0; i < werte.length; i++) {
      var r = zahl_(werte[i][4]);
      if (r === null || werte[i][4] === '') continue;
      if (einnahme ? r >= 30 : r < 30) max = Math.max(max, r);
    }
    return einnahme ? max + 1 : Math.min(29, max + 1);
  };

  var alt = pruefeText_(q.alt, 40, 'Die Kategorie');
  if (!alt) {
    var name = pruefeText_(q.name, 40, 'Der Name');
    if (!FZ_KAT_NAME.test(name)) wirf_('eingabe', 'Der Name braucht 2 bis 40 Zeichen: Buchstaben, Ziffern, Leerzeichen und & / . , ( ) + \' -');
    if (zeileVon(name) >= 0) wirf_('eingabe', 'Die Kategorie „' + name + '“ gibt es schon.');
    var frei = -1;
    for (var i = 0; i < werte.length; i++) if (String(werte[i][0] || '').trim() === '') { frei = i; break; }
    if (frei < 0) wirf_('eingabe', 'Im Blatt Kategorien ist kein Platz mehr. Es passen höchstens 50 Kategorien hinein.');
    var zeile = frei + 2;
    sh.getRange(zeile, 1, 1, 6).setValues([[text_(name), typ, 'Nein', budget, formular ? reihenfolge(typ) : '', text_(hinweis)]]);
    if (zeile > 2) sh.getRange(zeile - 1, 1, 1, 6).copyFormatToRange(sh, 1, 6, zeile, zeile);
    return { neu: true, name: name };
  }

  var j = zeileVon(alt);
  if (j < 0) wirf_('eingabe', 'Die Kategorie „' + alt + '“ gibt es nicht mehr.');
  var war = String(werte[j][1] || '').trim();
  if (FZ_KAT_TYPEN.indexOf(war) < 0) wirf_('eingabe', 'Diese Kategorie gehört zu den festen Kategorien der App und lässt sich nicht ändern.');
  if ((war === 'Einnahme') !== (typ === 'Einnahme')) wirf_('eingabe', 'Aus einer Einnahme wird keine Ausgabe und umgekehrt. Leg dafür eine neue Kategorie an.');
  var z = j + 2;
  if (formeln[j][0]) {
    if (Math.abs(budget - (zahl_(werte[j][3]) || 0)) > 0.005) wirf_('eingabe', 'Das Budget dieser Kategorie kommt aus einer Formel, zum Beispiel aus dem Blatt Raten. Ändere es dort.');
  } else {
    sh.getRange(z, 4).setValue(budget);
  }
  sh.getRange(z, 2).setValue(typ);
  if (!formular) sh.getRange(z, 5).setValue('');
  else if (werte[j][4] === '' || werte[j][4] === null) sh.getRange(z, 5).setValue(reihenfolge(typ));
  if (q.hinweis !== undefined) sh.getRange(z, 6).setValue(text_(hinweis));
  return { neu: false, name: String(werte[j][0]).trim() };
}
