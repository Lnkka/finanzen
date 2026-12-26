// Eigenes Konto nur auf diesem Gerät: anlegen, einstellen, als Datei sichern und wieder einlesen.
import { html, useState } from '../lib.js';
import { lokalesKontoAnlegen, sicherungPruefen, sicherungEinspielen, sichern, kontoEinstellen, navigiere, schliesse, toast } from '../store.js';
import { VORLAGE } from '../lokal.js';
import { Icon } from '../ui.js';
import { eur0, datum, zahlAusEingabe } from '../logic.js';

const BEGINN = [1, ...Array.from({ length: 19 }, (_, i) => i + 10)];

function Betrag({ titel, zusatz, wert, setze, minus = false, falsch = false, platz = '0' }) {
  return html`<label class="feld">
    <span>${titel}${zusatz ? html` <small>${zusatz}</small>` : null}</span>
    <div class="eingabe-euro">
      <input class="eingabe" inputmode=${minus ? 'text' : 'decimal'} placeholder=${platz} value=${wert} aria-invalid=${falsch}
        onInput=${(e) => setze(e.target.value.replace(minus ? /[^\d,.\-−]/g : /[^\d,.]/g, '').slice(0, 12))} />
      <span aria-hidden="true">€</span>
    </div>
  </label>`;
}
function Beginn({ wert, setze }) {
  return html`<label class="feld">
    <span>Dein Monat beginnt am</span>
    <select class="eingabe" value=${String(wert)} onChange=${(e) => setze(Number(e.target.value))}>
      ${BEGINN.map((t) => html`<option value=${String(t)}>${t === 1 ? '1. (normaler Kalendermonat)' : `${t}.`}</option>`)}
    </select>
    <small class="leise-text">${wert === 1 ? 'Einkommen, das ab dem 20. kommt, zählt schon für den nächsten Monat.' : `Nimm den Tag, an dem dein Geld spätestens da ist. Kommt es ein paar Tage früher, zählt es schon für den neuen Monat.`}</small>
  </label>`;
}
// Leeres Feld = 0, ungültige Eingabe = null
const alsBetrag = (t) => { if (!String(t || '').trim()) return 0; const v = zahlAusEingabe(t); return v !== null && v >= 0 && v <= 100000 ? v : null; };

/** Konto anlegen in zwei Schritten. zurueck: nur auf dem Startbildschirm ohne Konto. */
export function KontoNeu({ zurueck }) {
  const [schritt, setSchritt] = useState(1);
  const [name, setName] = useState('');
  const [stand, setStand] = useState('');
  const [einkommen, setEinkommen] = useState('');
  const [beginn, setBeginn] = useState(1);
  const [sparen, setSparen] = useState('');
  const [budgets, setBudgets] = useState({});
  const [fehler, setFehler] = useState('');
  const [einlesen, setEinlesen] = useState(false);

  const standWert = zahlAusEingabe(stand), einWert = alsBetrag(einkommen), sparWert = alsBetrag(sparen);
  const werte = Object.fromEntries(VORLAGE.map((v) => [v.name, alsBetrag(budgets[v.name])]));
  const verplant = Object.values(werte).reduce((s, v) => s + (v || 0), 0) + (sparWert || 0);
  const uebrig = (einWert || 0) - verplant;

  const weiter = (e) => {
    e.preventDefault();
    if (standWert === null) { setFehler('Bitte den Kontostand eingeben, z. B. 412,35 oder -20.'); return; }
    if (einWert === null) { setFehler('Das Einkommen ist keine gültige Zahl.'); return; }
    setFehler('');
    setSchritt(2);
    requestAnimationFrame(() => { const el = document.getElementById('konto-neu'); if (el) el.scrollIntoView({ block: 'start' }); });
  };
  const anlegen = (e) => {
    e.preventDefault();
    if (sparWert === null || Object.values(werte).some((v) => v === null)) { setFehler('Ein Betrag ist keine gültige Zahl.'); return; }
    try {
      lokalesKontoAnlegen({ name, kontostand: standWert, einkommen: einWert, beginn, sparen: sparWert, budgets: werte });
      navigiere('start');
    } catch (x) { setFehler(x.message || 'Das hat nicht geklappt.'); }
  };
  if (einlesen) return html`<div class="konto-formular"><${SicherungEinlesen} /><button type="button" class="btn leise" onClick=${() => setEinlesen(false)}>Zurück</button></div>`;

  const felder = (fest) => VORLAGE.filter((v) => !!v.fest === fest).map((v) => html`<${Betrag} key=${v.name} titel=${v.name} wert=${budgets[v.name] || ''}
    falsch=${werte[v.name] === null} setze=${(t) => setBudgets({ ...budgets, [v.name]: t })} />`);

  return html`<form class="konto-formular" id="konto-neu" onSubmit=${schritt === 1 ? weiter : anlegen}>
    ${schritt === 1 ? html`
      <p class="wirkung ton-info"><${Icon} name="unlock" size=${18} /><span>Dieses Konto liegt <b>nur auf diesem Gerät</b>. Auf anderen Geräten taucht es nicht auf, auch nicht bei Leuten, mit denen du ein anderes Konto teilst.</span></p>
      <label class="feld"><span>Name</span>
        <input class="eingabe" maxlength="30" placeholder="z. B. Mein Konto" value=${name} onInput=${(e) => setName(e.target.value)} /></label>
      <${Betrag} titel="Kontostand jetzt" zusatz="laut Bank-App" minus=${true} platz="z. B. 412,35" wert=${stand} setze=${(t) => { setStand(t); setFehler(''); }} falsch=${!!fehler && standWert === null} />
      <${Betrag} titel="Einkommen im Monat" zusatz="ungefähr" wert=${einkommen} setze=${setEinkommen} falsch=${einWert === null} />
      <${Beginn} wert=${beginn} setze=${setBeginn} />
      ${fehler ? html`<p class="feld-fehler" role="alert">${fehler}</p>` : null}
      <button class="btn primaer gross breit" type="submit">Weiter<${Icon} name="chevron" size=${18} /></button>
      <button type="button" class="text-knopf" onClick=${() => setEinlesen(true)}>Ich habe schon eine Sicherung<${Icon} name="chevron" size=${16} /></button>
      ${zurueck ? html`<button type="button" class="btn leise" onClick=${zurueck}>Zurück</button>` : null}`
    : html`
      <p class="leise-text">Grobe Zahlen reichen. Leer lassen geht auch, alles lässt sich später ändern.</p>
      <h3 class="abschnitt-titel">Geht jeden Monat fest ab</h3>
      <div class="betrag-raster">${felder(true)}</div>
      <h3 class="abschnitt-titel">Dafür willst du höchstens ausgeben</h3>
      <div class="betrag-raster">${felder(false)}</div>
      <h3 class="abschnitt-titel">Sparen</h3>
      <${Betrag} titel="In die Urlaubskasse" zusatz="pro Monat" wert=${sparen} setze=${setSparen} falsch=${sparWert === null} />
      <p class=${'wirkung ' + (uebrig < 0 ? 'ton-bad' : 'ton-good')}><${Icon} name=${uebrig < 0 ? 'alert' : 'check'} size=${18} />
        <span>${uebrig < 0 ? html`<b>${eur0(-uebrig)}</b> mehr verplant, als reinkommt` : html`<b>${eur0(uebrig)}</b> bleiben unverplant`}</span></p>
      ${fehler ? html`<p class="feld-fehler" role="alert">${fehler}</p>` : null}
      <button class="btn primaer gross breit" type="submit"><${Icon} name="check" size=${20} />Konto anlegen</button>
      <button type="button" class="btn leise" onClick=${() => { setFehler(''); setSchritt(1); }}>Zurück</button>`}
  </form>`;
}

function SicherungEinlesen() {
  const [fehler, setFehler] = useState('');
  const [frage, setFrage] = useState(null);
  const los = (p) => {
    try { sicherungEinspielen(p); navigiere('start'); toast({ text: 'Sicherung eingelesen.', dauer: 4000 }); } catch (e) { setFehler(e.message); setFrage(null); }
  };
  const datei = async (f) => {
    if (!f) return;
    setFehler('');
    try { const p = await sicherungPruefen(f); if (p.vorhanden === null) los(p); else setFrage(p); } catch (e) { setFehler(e.message || 'Die Datei ließ sich nicht lesen.'); }
  };
  return html`<div class="konto-formular">
    <p class="leise-text">Wähl die Datei „Finanzen-Sicherung-….json“. Das Konto erscheint dann auf diesem Gerät. Es ist eine Kopie: Spätere Einträge auf dem anderen Gerät kommen hier nicht von selbst an.</p>
    ${frage ? html`<div class="frage-zeile" role="alert"><span>„${frage.stand.name}“ gibt es hier schon. Durch die Sicherung${frage.stand.sicherung ? ` vom ${datum(frage.stand.sicherung)}` : ''} ersetzen? Neuere Einträge auf diesem Gerät gehen dabei verloren.</span>
        <button type="button" class="btn gefahr" onClick=${() => los(frage)}>Ersetzen</button><button type="button" class="btn leise" onClick=${() => setFrage(null)}>Nein</button></div>`
      : html`<label class="btn breit datei-knopf"><${Icon} name="upload" size=${18} />Sicherung auswählen
        <input type="file" class="sr-only" accept=".json,application/json" onChange=${(e) => { datei(e.target.files[0]); e.target.value = ''; }} /></label>`}
    ${fehler ? html`<p class="feld-fehler" role="alert">${fehler}</p>` : null}
  </div>`;
}

export function SicherungBlatt({ m }) {
  const [laeuft, setLaeuft] = useState(false);
  const los = async () => { setLaeuft(true); try { await sichern(); } catch (e) { /* Hinweis kommt als Toast */ } finally { setLaeuft(false); } };
  return html`<div class="konto-formular">
    <p class="leise-text">Dieses Konto gibt es nur auf diesem Gerät. Geht es kaputt oder löschst du die Browserdaten, ist ohne Sicherung alles weg.</p>
    <p class="leise-text">${m.konto.sicherung ? html`Letzte Sicherung: <b>${datum(m.konto.sicherung)}</b>` : html`<b>Noch keine Sicherung.</b>`}</p>
    <button class="btn primaer gross breit" disabled=${laeuft} onClick=${los}><${Icon} name="install" size=${20} />Jetzt als Datei sichern</button>
    <p class="wirkung ton-warn"><${Icon} name="alert" size=${18} /><span>In der Datei stehen alle Buchungen im Klartext. Leg sie so ab, dass nur du sie öffnen kannst.</span></p>
    <h3 class="abschnitt-titel">Auf ein anderes Gerät bringen</h3>
    <p class="leise-text">Datei auf das andere Gerät schicken, dort <b>Mehr → Eigenes Konto anlegen → Ich habe schon eine Sicherung</b>.</p>
    <h3 class="abschnitt-titel">Sicherung einlesen</h3>
    <${SicherungEinlesen} />
  </div>`;
}

export function KontoEinstellenBlatt({ m }) {
  const spar = m.kategorien.find((k) => k.typ === 'Sparen');
  const [name, setName] = useState(m.konto.name);
  const [beginn, setBeginn] = useState(m.S);
  const [sparen, setSparen] = useState(spar && spar.plan_budget ? String(spar.plan_budget).replace('.', ',') : '');
  const [laeuft, setLaeuft] = useState(false);
  const wert = alsBetrag(sparen), ok = name.trim() && wert !== null;
  const los = async (e) => {
    e.preventDefault();
    if (!ok || laeuft) return;
    setLaeuft(true);
    try { await kontoEinstellen({ name: name.trim(), beginn, sparen: wert }); schliesse(); } catch (x) { setLaeuft(false); }
  };
  return html`<form class="konto-formular" onSubmit=${los}>
    <label class="feld"><span>Name</span><input class="eingabe" maxlength="30" value=${name} onInput=${(e) => setName(e.target.value)} /></label>
    <${Beginn} wert=${beginn} setze=${setBeginn} />
    <${Betrag} titel="In die Urlaubskasse" zusatz="pro Monat" wert=${sparen} setze=${setSparen} falsch=${wert === null} />
    <button class="btn primaer gross breit" type="submit" disabled=${!ok || laeuft}>Speichern</button>
  </form>`;
}
