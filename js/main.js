// App-Rahmen: Navigation, Seiten, Blätter, Hinweise, Start und Hintergrund-Aufgaben.
import { html, render, useMemo, useEffect } from './lib.js';
import {
  zustand, setze, useZustand, laden, aktualisierenWennAlt, abarbeiten, oeffne, schliesse, navigiere, toast, toastZu,
  verbindungUebernehmen, wendeDesignAn, trennen
} from './store.js';
import { modell, heuteIso, eur0 } from './logic.js';
import { Icon, Blatt, Leer } from './ui.js';
import { Logo } from './views/teile.js';
import { Start } from './views/start.js';
import { Budget } from './views/budget.js';
import { Ziele } from './views/ziele.js';
import { Mehr, Buchungen, Verlauf, GeraetBlatt, InstallierenBlatt, HilfeBlatt } from './views/mehr.js';
import { EintragBlatt, BuchungBlatt, KategorieBlatt, ZuordnenBlatt, ZielBlatt, KaufCheckBlatt } from './views/eintragen.js';
import { Import } from './views/importieren.js';
import { Einrichtung } from './views/einrichtung.js';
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
    <span class="nav-icon"><${Icon} name=${n.icon} size=${23} />${n.id === 'ziele' && m && !m.spiel.serie.heuteDabei ? html`<i class="nav-punkt" aria-label="heute noch offen"></i>` : null}</span>
    <span class="nav-text">${n.text}</span></a>`;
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
  if (z.laedt) { text = 'Aktualisiere …'; ton = 'dreht'; }
  else if (!z.online) { text = warten ? `Offline · ${warten} wartet` : 'Offline'; icon = 'cloudoff'; ton = 'warn'; }
  else if (warten) { text = `${warten} wartet auf Übertragung`; icon = 'cloudoff'; ton = 'warn'; }
  else text = z.geladenUm ? `Aktuell · ${new Date(z.geladenUm).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'Bereit';
  return html`<button class=${'sync ' + ton} onClick=${() => laden()} title="Jetzt aktualisieren" aria-label=${text + '. Jetzt aktualisieren'}>
    <${Icon} name=${icon} size=${16} /><span>${text}</span></button>`;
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

/** Wartende neue Version aktivieren; die Seite lädt danach von selbst neu (controllerchange). */
async function neueVersionAktivieren() {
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
    case 'ziel': return blatt('Urlaubsziel', html`<${ZielBlatt} m=${m} />`);
    case 'kaufcheck': return blatt('Kauf-Check', html`<${KaufCheckBlatt} m=${m} />`);
    case 'geraet': return blatt('Gerät verbinden', html`<${GeraetBlatt} />`);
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

function App() {
  const z = useZustand();
  const heute = heuteIso();
  const m = useMemo(() => (z.daten ? modell(z.daten, { heute, ausstehend: z.ausstehend }) : null), [z.daten, z.ausstehend, heute]);
  useEffect(() => { document.title = z.route === 'start' || !m ? 'Finanzen' : `${titelVon(z.route)} · Finanzen`; }, [z.route, m]);

  if (!z.verbindung) return html`<div class="app ohne-nav"><main id="inhalt"><${Einrichtung} /></main><${Toast} t=${z.toast} /></div>`;

  let seite;
  if (!m) seite = html`<${Laden} />`;
  else {
    switch (z.route) {
      case 'budget': seite = html`<${Budget} m=${m} />`; break;
      case 'ziele': seite = html`<${Ziele} m=${m} />`; break;
      case 'mehr': seite = html`<${Mehr} m=${m} />`; break;
      case 'buchungen': seite = html`<${Buchungen} m=${m} />`; break;
      case 'verlauf': seite = html`<${Verlauf} m=${m} />`; break;
      case 'import': seite = html`<${Import} m=${m} />`; break;
      default: seite = html`<${Start} m=${m} />`;
    }
  }
  return html`<div class="app">
    <a class="sprung" href="#inhalt" onClick=${(e) => { e.preventDefault(); const el = document.getElementById('inhalt'); if (el) el.focus(); }}>Zum Inhalt</a>
    <${Navigation} route=${z.route} m=${m} />
    <main id="inhalt" tabindex="-1">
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
    if (verbindungUebernehmen(v)) toast({ text: 'Gerät verbunden. Willkommen!', dauer: 4000 });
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
  setze({ route: routeAusHash() });

  render(html`<${App} />`, document.getElementById('app'));
  const huelle = document.getElementById('start-huelle');
  if (huelle) huelle.remove();

  if (zustand.verbindung) laden({ still: !!zustand.daten });
  if (direktEintragen && zustand.verbindung) oeffne('eintragen');

  addEventListener('hashchange', () => {
    if (location.hash.startsWith('#verbinden=')) { einrichtungslink(); setze({ route: 'start' }); return; }
    if (location.hash === '#eintragen') { history.replaceState(null, '', '#start'); setze({ route: 'start' }); oeffne('eintragen'); return; }
    setze({ route: routeAusHash() });
  });
  addEventListener('online', () => { setze({ online: true }); abarbeiten(); aktualisierenWennAlt(15000); });
  addEventListener('offline', () => setze({ online: false }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') aktualisierenWennAlt(60000); });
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
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (neuLaden || !hatteSteuerung) return; neuLaden = true; location.reload(); });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      const melden = (w) => { if (w && navigator.serviceWorker.controller) setze({ update: true }); };
      if (reg.waiting) melden(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') melden(w); });
      });
      // Nach neuen Versionen sehen: stündlich und wenn die App wieder in den Vordergrund kommt
      let zuletzt = Date.now();
      const pruefen = () => { if (Date.now() - zuletzt > 30 * 60 * 1000) { zuletzt = Date.now(); reg.update().catch(() => {}); } };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pruefen(); });
      setInterval(pruefen, 60 * 60 * 1000);
    }).catch(() => { /* ohne Offline-Modus weiter */ });
  }
}

starten();

export { eur0 };
