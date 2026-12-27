// App-Rahmen: Navigation, Seiten, Blätter, Hinweise, Start und Hintergrund-Aufgaben.
import { html, render, useMemo, useEffect } from './lib.js';
import {
  zustand, setze, useZustand, laden, aktualisierenWennAlt, abarbeiten, oeffne, schliesse, navigiere, toast, toastZu,
  verbindungUebernehmen, wendeDesignAn, trennen, kontoWechseln, istLokal, geteiltAnnehmen
} from './store.js';
import { modell, heuteIso, eur0 } from './logic.js';
import { Icon, Blatt, Leer } from './ui.js';
import { Logo, kontoName } from './views/teile.js';
import { Start } from './views/start.js';
import { Budget } from './views/budget.js';
import { Ziele } from './views/ziele.js';
import { Mehr, Buchungen, Verlauf, GeraetBlatt, InstallierenBlatt, HilfeBlatt } from './views/mehr.js';
import { EintragBlatt, BuchungBlatt, KategorieBlatt, ZuordnenBlatt, ZielBlatt, KaufCheckBlatt } from './views/eintragen.js';
import { KategorienBlatt, KatNeuBlatt, KatAendernBlatt } from './views/kategorien.js';
import { Import } from './views/importieren.js';
import { Einrichtung, VerbindenFormular } from './views/einrichtung.js';
import { KontoNeu, SicherungBlatt, KontoEinstellenBlatt } from './views/eigenes.js';
import { Feier } from './views/feier.js';

const ROUTEN = ['start', 'budget', 'ziele', 'mehr', 'buchungen', 'verlauf', 'import'];
const HAUPT = [
  { id: 'start', text: 'Start', icon: 'home' },
  { id: 'budget', text: 'Budget', icon: 'wallet' },
  { id: 'ziele', text: 'Ziele', icon: 'trophy' },
  { id: 'mehr', text: 'Mehr', icon: 'grid' }
];
const UNTER = { buchungen: 'mehr', verlauf: 'mehr', import: 'mehr' };

function routeAusHash() {
  const r = location.hash.replace(/^#/, '');
  return ROUTEN.includes(r) ? r : 'start';
}

// ------------------------------------------------------------------ Bausteine

function Navigation({ route, m }) {
  const aktiv = UNTER[route] || route;
  const knopf = (n) => html`<a href=${'#' + n.id} class=${'nav-knopf' + (aktiv === n.id ? ' an' : '')} aria-current=${aktiv === n.id ? 'page' : undefined}
    onClick=${(e) => { e.preventDefault(); navigiere(n.id); }}>
    <span class="nav-icon"><${Icon} name=${n.icon} size=${23} />${n.id === 'ziele' && m && !m.istUrlaub && !m.spiel.serie.heuteDabei ? html`<i class="nav-punkt" aria-label="heute noch offen"></i>` : null}</span>
    <span class="nav-text">${n.id === 'budget' && m && m.istUrlaub ? 'Kasse' : n.text}</span></a>`;
  return html`<nav class="navigation" aria-label="Hauptmenü">
    <div class="nav-marke"><${Logo} groesse=${34} /><b>Finanzen</b></div>
    ${knopf(HAUPT[0])}${knopf(HAUPT[1])}
    <button class="nav-plus" onClick=${() => oeffne('eintragen')} aria-label="Ausgabe eintragen">
      <span class="nav-plus-kreis"><${Icon} name="plus" size=${28} /></span><span class="nav-plus-text">Eintragen</span></button>
    ${knopf(HAUPT[2])}${knopf(HAUPT[3])}
    <${SyncStatus} />
  </nav>`;
}

function SyncStatus() {
  const z = zustand;
  const warten = z.ausstehend.filter((e) => e.zustand === 'wartet').length;
  let text, icon = 'refresh', ton = '';
  if (istLokal()) { text = 'Nur auf diesem Gerät'; icon = 'check'; }
  else if (z.laedt) { text = 'Aktualisiere …'; ton = 'dreht'; }
  else if (!z.online) { text = warten ? `Offline · ${warten} wartet` : 'Offline'; icon = 'cloudoff'; ton = 'warn'; }
  else if (warten) { text = `${warten} wartet auf Übertragung`; icon = 'cloudoff'; ton = 'warn'; }
  else text = z.geladenUm ? `Aktuell · ${new Date(z.geladenUm).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'Bereit';
  return html`<button class=${'sync ' + ton} onClick=${() => laden()} title="Jetzt aktualisieren" aria-label=${text + '. Jetzt aktualisieren'}>
    <${Icon} name=${icon} size=${16} /><span>${text}</span></button>`;
}

/** Reiter zum Wechseln zwischen den Konten, mit + für ein eigenes Konto. Bei nur einem Konto steht dort nur der Knopf zum Anlegen. */
function KontoReiter() {
  const z = zustand;
  if (z.verbindung && z.verbindung.demo) return null;
  if (z.konten.length < 2) {
    // Nur auf der Startseite, damit es sonst nicht stört
    return z.route === 'start' && z.daten ? html`<div class="konto-dazu"><button class="text-knopf" onClick=${() => oeffne('kontoNeu')}><${Icon} name="plus" size=${16} />Eigenes Konto</button></div>` : null;
  }
  const taste = (e, i) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const ziel = z.konten[(i + d + z.konten.length) % z.konten.length];
    if (kontoWechseln(ziel.id)) requestAnimationFrame(() => { const el = document.querySelector('.konto-reiter [aria-selected="true"]'); if (el) el.focus(); });
  };
  return html`<div class="konto-leiste"><div class="konto-reiter" role="tablist" aria-label="Konto">
    ${z.konten.map((k, i) => html`<button role="tab" aria-selected=${k.id === z.konto} tabindex=${k.id === z.konto ? 0 : -1}
      class=${'konto-knopf' + (k.id === z.konto ? ' an' : '')} onClick=${() => kontoWechseln(k.id)} onKeyDown=${(e) => taste(e, i)}>
      <${Icon} name=${k.art === 'haushalt' ? 'home' : k.art === 'urlaub' ? 'suitcase' : 'wallet'} size=${16} /><span>${kontoName(k, i)}</span></button>`)}
  </div>
  ${z.daten ? html`<button class="konto-plus" onClick=${() => oeffne('kontoNeu')} aria-label="Eigenes Konto anlegen" title="Eigenes Konto anlegen"><${Icon} name="plus" size=${20} /></button>` : null}</div>`;
}

function Toast({ t }) {
  if (!t) return null;
  return html`<div class=${'toast ton-' + t.ton} role="status" key=${t.id}>
    <span class="toast-text">${t.text}</span>
    ${t.punkte ? html`<span class="punkte-marke hupf">+${t.punkte}</span>` : null}
    ${t.aktion ? html`<button class="toast-aktion" onClick=${() => { toastZu(); t.aktion.fn(); }}>${t.aktion.label}</button>` : null}
    <button class="toast-zu" onClick=${toastZu} aria-label="Hinweis schließen"><${Icon} name="x" size=${16} /></button>
  </div>`;
}

let selbst = false; // dieses Fenster hat das Update angestoßen
/** Wartende neue Version aktivieren; die Seite lädt danach von selbst neu (controllerchange). */
async function neueVersionAktivieren() {
  selbst = true;
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg && reg.waiting) { reg.waiting.postMessage('aktivieren'); return; }
  } catch (e) { /* dann einfach neu laden */ }
  location.reload();
}

function Banner() {
  const z = zustand;
  if (z.update) {
    return html`<div class="banner ton-info" role="status"><${Icon} name="sparkles" size=${18} /><span>Eine neue Version ist da.</span>
      <button class="btn klein" onClick=${neueVersionAktivieren}>Neu laden</button></div>`;
  }
  if (z.fehler && z.fehler.code === 'schluessel') {
    return html`<div class="banner ton-bad" role="alert"><${Icon} name="alert" size=${18} /><span>${z.fehler.text}</span>
      <button class="btn klein" onClick=${trennen}>Neu verbinden</button></div>`;
  }
  if (z.verbindung && z.verbindung.demo) {
    return html`<div class="banner ton-sun"><${Icon} name="sparkles" size=${18} /><span>Beispieldaten. Nichts wird gespeichert.</span>
      <button class="btn klein" onClick=${trennen}>Eigene Tabelle verbinden</button></div>`;
  }
  return null;
}

function Overlay({ o, m }) {
  const art = typeof o === 'string' ? o : o.art;
  const zu = schliesse;
  const blatt = (titel, inhalt, extra = {}) => html`<${Blatt} titel=${titel} schliessen=${zu} key=${art + (o.id || o.name || '')} ...${extra}>${inhalt}</${Blatt}>`;
  switch (art) {
    case 'eintragen': return blatt('Eintragen', html`<${EintragBlatt} m=${m} vorgabe=${o.vorgabe || {}} />`, { klasse: 'eintrag-blatt' });
    case 'buchung': return blatt('Buchung', html`<${BuchungBlatt} m=${m} id=${o.id} />`);
    case 'kategorie': return blatt(o.name, html`<${KategorieBlatt} m=${m} name=${o.name} />`);
    case 'zuordnen': return blatt('Zuordnen', html`<${ZuordnenBlatt} m=${m} />`);
    case 'kategorien': return blatt('Kategorien', html`<${KategorienBlatt} m=${m} />`);
    case 'katNeu': return blatt('Neue Kategorie', html`<${KatNeuBlatt} m=${m} zurueck=${o.zurueck} />`);
    case 'katAendern': return blatt(o.name, html`<${KatAendernBlatt} m=${m} name=${o.name} zurueck=${o.zurueck} />`);
    case 'ziel': return blatt('Urlaubsziel', html`<${ZielBlatt} m=${m} />`);
    case 'kaufcheck': return blatt('Kauf-Check', html`<${KaufCheckBlatt} m=${m} />`);
    case 'geraet': return blatt('Gerät verbinden', html`<${GeraetBlatt} />`);
    case 'konto': return blatt('Weiteres Konto verbinden', html`<${VerbindenFormular} weiteres=${true} />`);
    case 'kontoNeu': return blatt('Eigenes Konto anlegen', html`<${KontoNeu} />`);
    case 'kontoEinstellen': return blatt('Konto einstellen', html`<${KontoEinstellenBlatt} m=${m} />`);
    case 'sicherung': return blatt('Sichern und umziehen', html`<${SicherungBlatt} m=${m} />`);
    case 'installieren': return blatt('Als App installieren', html`<${InstallierenBlatt} />`);
    case 'hilfe': return blatt('Hilfe', html`<${HilfeBlatt} m=${m} />`, { breit: true });
    default: return null;
  }
}

function Laden() {
  const z = zustand;
  if (z.fehler) {
    return html`<div class="seite mitte"><section class="karte"><${Leer} icon="cloudoff" titel="Keine Verbindung zur Tabelle" text=${z.fehler.text}>
      <div class="knopf-reihe"><button class="btn primaer" onClick=${() => laden()}><${Icon} name="refresh" size=${18} />Nochmal versuchen</button>
      <button class="btn leise" onClick=${trennen}>Verbindung trennen</button></div></${Leer}></section></div>`;
  }
  return html`<div class="seite geruest" aria-busy="true" aria-label="Lade deine Zahlen">
    <div class="geruest-zeile kurz"></div><div class="geruest-held"></div><div class="geruest-karte"></div><div class="geruest-karte"></div>
  </div>`;
}

// ------------------------------------------------------------------ App

const SEITEN = { start: Start, budget: Budget, ziele: Ziele, mehr: Mehr, buchungen: Buchungen, verlauf: Verlauf, import: Import };

function App() {
  const z = useZustand();
  const heute = heuteIso();
  const m = useMemo(() => (z.daten ? modell(z.daten, { heute, ausstehend: z.ausstehend }) : null), [z.daten, z.ausstehend, heute]);
  useEffect(() => { document.title = z.route === 'start' || !m ? 'Finanzen' : `${titelVon(z.route)} · Finanzen`; }, [z.route, m]);

  if (!z.verbindung) return html`<div class="app ohne-nav"><main id="inhalt"><${Einrichtung} /></main><${Toast} t=${z.toast} /></div>`;

  let seite;
  if (!m) seite = html`<${Laden} />`;
  else {
    // key je Konto: Eingaben und Importvorschau dürfen beim Wechsel des Reiters nicht ins andere Konto mitwandern
    const Seite = SEITEN[z.route] || Start;
    seite = html`<${Seite} m=${m} key=${z.route + '|' + z.konto} />`;
  }
  return html`<div class="app">
    <a class="sprung" href="#inhalt" onClick=${(e) => { e.preventDefault(); const el = document.getElementById('inhalt'); if (el) el.focus(); }}>Zum Inhalt</a>
    <${Navigation} route=${z.route} m=${m} />
    <main id="inhalt" tabindex="-1">
      <${KontoReiter} />
      <${Banner} />
      ${seite}
    </main>
    ${z.overlay && m ? html`<${Overlay} o=${z.overlay} m=${m} />` : null}
    ${z.feiern.length ? html`<${Feier} f=${z.feiern[0]} mehr=${z.feiern.length > 1} />` : null}
    <${Toast} t=${z.toast} />
  </div>`;
}

function titelVon(route) {
  return { budget: 'Budget', ziele: 'Ziele', mehr: 'Mehr', buchungen: 'Buchungen', verlauf: 'Verlauf', import: 'Import' }[route] || 'Finanzen';
}

// ------------------------------------------------------------------ Start

function einrichtungslink() {
  const h = location.hash;
  if (!h.startsWith('#verbinden=')) return false;
  try {
    const roh = h.slice('#verbinden='.length).replace(/-/g, '+').replace(/_/g, '/');
    const v = JSON.parse(decodeURIComponent(escape(atob(roh))));
    const r = verbindungUebernehmen(v);
    if (r === 'weiteres') toast({ text: 'Weiteres Konto verbunden. Du wechselst oben über die Reiter.', dauer: 5000 });
    else if (r) toast({ text: 'Gerät verbunden. Willkommen!', dauer: 4000 });
    else toast({ ton: 'bad', text: 'Gerade wird noch gespeichert. Bitte den QR-Code gleich noch einmal scannen.' });
  } catch (e) {
    toast({ ton: 'bad', text: 'Der Verbindungs-Code ist ungültig. Bitte den QR-Code neu scannen.' });
  }
  // Schlüssel sofort aus Adresszeile und Verlauf entfernen
  history.replaceState(null, '', location.pathname + location.search + '#start');
  return true;
}

function starten() {
  wendeDesignAn();
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', wendeDesignAn); } catch (e) { /* alte Browser */ }

  einrichtungslink();
  let direktEintragen = false;
  if (location.hash === '#eintragen') { direktEintragen = true; history.replaceState(null, '', location.pathname + location.search + '#start'); }
  // Über „Teilen“ geöffnet: Die Datei liegt im Offline-Speicher bereit
  const geteilt = new URLSearchParams(location.search).has('geteilt');
  if (geteilt) history.replaceState(null, '', location.pathname + '#import');
  setze({ route: routeAusHash() });

  render(html`<${App} />`, document.getElementById('app'));
  const huelle = document.getElementById('start-huelle');
  if (huelle) huelle.remove();

  if (zustand.verbindung) laden({ still: !!zustand.daten });
  if (direktEintragen && zustand.verbindung) oeffne('eintragen');
  if (geteilt && zustand.verbindung) geteiltAnnehmen();

  addEventListener('hashchange', () => {
    if (location.hash.startsWith('#verbinden=')) { einrichtungslink(); setze({ route: 'start' }); return; }
    if (location.hash === '#eintragen') { history.replaceState(null, '', '#start'); setze({ route: 'start' }); oeffne('eintragen'); return; }
    setze({ route: routeAusHash() });
  });
  addEventListener('online', () => { setze({ online: true }); abarbeiten(); aktualisierenWennAlt(0); });
  addEventListener('offline', () => setze({ online: false }));
  // Sobald die App nach vorn kommt, frische Zahlen holen: aus dem Hintergrund, aus dem Browser-Zwischenspeicher
  // und am PC beim Klick zurück ins Fenster. Solange sie offen ist, alle zwei Minuten.
  const sichtbar = () => document.visibilityState === 'visible';
  document.addEventListener('visibilitychange', () => { if (sichtbar()) aktualisierenWennAlt(2000); });
  addEventListener('pageshow', (e) => { if (e.persisted) aktualisierenWennAlt(2000); });
  addEventListener('focus', () => { if (sichtbar()) aktualisierenWennAlt(10000); });
  setInterval(() => { if (sichtbar() && zustand.online) aktualisierenWennAlt(115000); }, 120000);
  setInterval(() => { if (zustand.ausstehend.some((e) => e.zustand === 'wartet')) abarbeiten(); }, 30000);
  // Tastenkürzel am PC: N = neue Ausgabe
  addEventListener('keydown', (e) => {
    if (e.key !== 'n' && e.key !== 'N') return;
    if (e.ctrlKey || e.metaKey || e.altKey || zustand.overlay || !zustand.verbindung || !zustand.daten) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    oeffne('eintragen');
  });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); setze({ installieren: e }); });
  addEventListener('appinstalled', () => { setze({ installieren: null }); toast({ text: 'Installiert. Du findest die App jetzt bei deinen Programmen.' }); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let neuLaden = false;
    const hatteSteuerung = !!navigator.serviceWorker.controller;
    // Nur nach einem Update neu laden, nicht beim allerersten Start
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (neuLaden || !hatteSteuerung) return;
      // Ein anderes Fenster hat aktualisiert, hier wird aber gerade etwas eingegeben: nicht wegwerfen, nur anbieten
      if (!selbst && !ruhig()) { setze({ update: true }); return; }
      neuLaden = true; location.reload();
    });
    // Neue Fassung direkt nach dem Öffnen gefunden und noch nichts angefasst: gleich übernehmen. Sonst nur anbieten.
    let beruehrt = false;
    for (const art of ['pointerdown', 'keydown']) addEventListener(art, () => { beruehrt = true; }, { capture: true, passive: true });
    const ruhig = () => !zustand.overlay && !zustand.feiern.length && zustand.route !== 'import' && !!zustand.verbindung && !zustand.verbindung.demo
      && !zustand.ausstehend.some((e) => e.zustand === 'sendet') && !document.querySelector('input:focus, textarea:focus, select:focus');
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      const melden = (w) => { if (!w || !navigator.serviceWorker.controller) return; setze({ update: true }); if (!beruehrt && ruhig()) neueVersionAktivieren(); };
      if (reg.waiting) melden(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') melden(w); });
      });
      // Nach neuen Versionen sehen: stündlich und wenn die App wieder in den Vordergrund kommt (höchstens alle 5 Minuten)
      let zuletzt = Date.now();
      const pruefen = () => { if (Date.now() - zuletzt > 5 * 60 * 1000) { zuletzt = Date.now(); reg.update().catch(() => {}); } };
      document.addEventListener('visibilitychange', () => { if (!sichtbar()) return; beruehrt = false; if (reg.waiting) melden(reg.waiting); else pruefen(); });
      setInterval(pruefen, 60 * 60 * 1000);
    }).catch(() => { /* ohne Offline-Modus weiter */ });
  }
}

starten();

export { eur0 };
