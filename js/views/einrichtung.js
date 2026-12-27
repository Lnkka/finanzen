// Erster Start: mit der eigenen Tabelle verbinden oder die Demo ausprobieren.
import { html, useState } from '../lib.js';
import { verbinden, verbindungUebernehmen, demoStarten, schliesse, toast } from '../store.js';
import { adresseGueltig, NetzFehler, ServerFehler } from '../api.js';
import { verbindungslinkLesen } from '../logic.js';
import { Icon } from '../ui.js';
import { Logo } from './teile.js';
import { KontoNeu } from './eigenes.js';

/** Formular „Web-App-Adresse einfügen“. weiteres = es gibt schon ein Konto, dieses kommt als Reiter dazu. */
export function VerbindenFormular({ weiteres = false }) {
  const [url, setUrl] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const [anleitung, setAnleitung] = useState(false);

  const los = async (e) => {
    if (e) e.preventDefault();
    const u = url.trim();
    if (u.includes('#verbinden=')) {
      // Link von einem verbundenen Gerät, auch aus einer anderen Kopie der App
      const v = verbindungslinkLesen(u);
      if (!v) { setFehler('Der Verbindungslink ist unvollständig. Kopier ihn auf dem anderen Gerät noch einmal.'); return; }
      const r = verbindungUebernehmen(v);
      if (!r) { setFehler('Einen Moment, es wird noch gespeichert. Bitte gleich noch einmal versuchen.'); return; }
      if (weiteres) schliesse();
      toast({ text: r === 'bekannt' ? 'Dieses Konto ist hier schon verbunden.' : r === 'erstes' ? 'Konto verbunden. Willkommen!' : 'Konto verbunden. Du wechselst oben über die Reiter.', dauer: 5000 });
      return;
    }
    if (!adresseGueltig(u)) {
      setFehler('Das ist keine Web-App-Adresse. Sie beginnt mit https://script.google.com/macros/s/ und endet auf /exec.');
      return;
    }
    setFehler('');
    setLaeuft(true);
    try {
      await verbinden(u);
      if (weiteres) { schliesse(); toast({ text: 'Konto verbunden. Du wechselst oben über die Reiter.', dauer: 5000 }); }
    } catch (err) {
      setLaeuft(false);
      if (err instanceof ServerFehler && err.code === 'gesperrt') {
        setFehler('Mit dieser Tabelle ist schon ein Gerät verbunden. Öffne dort Mehr → Gerät verbinden und scanne den QR-Code mit diesem Gerät.');
      } else if (err instanceof NetzFehler) {
        setFehler('Die Adresse antwortet nicht. Prüfe die Internetverbindung und ob die Bereitstellung bei „Zugriff“ auf „Jeder“ steht.');
      } else {
        setFehler(err.message || 'Das hat nicht geklappt.');
      }
    }
  };

  return html`<form class=${weiteres ? 'konto-formular' : 'karte einrichtung-karte'} onSubmit=${los}>
    ${weiteres ? html`<p class="leise-text">Jedes Konto ist eine eigene Google-Tabelle mit eigenem Schlüssel. Füg die Web-App-Adresse der zweiten Tabelle ein, zum Beispiel vom Haushaltskonto.</p>`
      : html`<h2>Mit deiner Tabelle verbinden</h2>
      <p class="leise-text">Einmalig am PC: Das Server-Skript in deiner Google-Tabelle als Web-App bereitstellen und die Adresse hier einfügen.</p>`}
    <button type="button" class="text-knopf" aria-expanded=${anleitung} onClick=${() => setAnleitung(!anleitung)}>
      So geht's<${Icon} name="chevron" size=${16} klasse=${anleitung ? 'gedreht' : ''} /></button>
    ${anleitung ? html`<ol class="schritte">
      <li>Öffne das Server-Skript: in der Tabelle <b>Erweiterungen → Apps Script</b>.</li>
      <li>Oben rechts <b>Bereitstellen → Neue Bereitstellung</b>. Beim Zahnrad <b>Web-App</b> wählen.</li>
      <li><b>Ausführen als: Ich</b> und <b>Zugriff: Jeder</b> einstellen, dann <b>Bereitstellen</b>.</li>
      <li>Zugriff erlauben. Google warnt, weil das Skript von dir selbst stammt: <b>Erweitert → Zu „…“ wechseln → Zulassen</b>.</li>
      <li>Die <b>Web-App-URL</b> kopieren (endet auf /exec) und unten einfügen.</li>
    </ol>` : null}
    <label class="feld">
      <span>Web-App-Adresse oder Verbindungslink</span>
      <input class="eingabe" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec"
        value=${url} onInput=${(e) => { setUrl(e.target.value); setFehler(''); }} aria-invalid=${!!fehler} aria-describedby=${fehler ? 'einrichtung-fehler' : undefined} />
    </label>
    ${fehler ? html`<p class="feld-fehler" id="einrichtung-fehler" role="alert">${fehler}</p>` : null}
    <button class="btn primaer gross breit" type="submit" disabled=${laeuft || !url.trim()}>
      ${laeuft ? html`<span class="lader" aria-hidden="true"></span>Verbinde …` : html`<${Icon} name="link" size=${20} />Verbinden`}
    </button>
    <p class="hinweis-klein"><${Icon} name="qr" size=${16} />${weiteres
      ? html`<span>Ist das Konto schon auf einem anderen Gerät verbunden? Dort <b>Mehr → Gerät verbinden</b> öffnen und den QR-Code mit diesem Gerät scannen. Oder dort <b>Link kopieren</b> und ihn hier einfügen.</span>`
      : html`<span>Zweites Gerät? Am verbundenen Gerät <b>Mehr → Gerät verbinden</b> öffnen und den QR-Code scannen. Oder dort <b>Link kopieren</b> und ihn hier einfügen.</span>`}</p>
  </form>`;
}

export function Einrichtung() {
  const [eigenes, setEigenes] = useState(false);
  if (eigenes) return html`<div class="einrichtung"><section class="karte einrichtung-karte"><h2>Eigenes Konto anlegen</h2><${KontoNeu} zurueck=${() => setEigenes(false)} /></section></div>`;
  return html`<div class="einrichtung">
    <div class="einrichtung-held">
      <${Logo} groesse=${64} />
      <h1>Finanzen</h1>
      <p>Dein Geld im Griff, am Handy und am PC.</p>
    </div>
    <ul class="vorteile">
      <li><span class="vorteil-icon"><${Icon} name="pen" size=${20} /></span><div><b>In Sekunden eintragen</b><span>Betrag, Kategorie, fertig. Auch offline.</span></div></li>
      <li><span class="vorteil-icon"><${Icon} name="wallet" size=${20} /></span><div><b>Sehen, was heute drin ist</b><span>Budget, Puffer und Prioritäten auf einen Blick.</span></div></li>
      <li><span class="vorteil-icon sonne"><${Icon} name="trophy" size=${20} /></span><div><b>Pflege lohnt sich</b><span>Punkte, Ränge, Abzeichen und eine volle Urlaubskasse.</span></div></li>
    </ul>

    <${VerbindenFormular} />

    <section class="karte einrichtung-karte">
      <h2>Ohne Google-Tabelle starten</h2>
      <p class="leise-text">Leg direkt hier ein eigenes Konto an. Es liegt nur auf diesem Gerät.</p>
      <button class="btn breit" onClick=${() => { setEigenes(true); window.scrollTo({ top: 0 }); }}><${Icon} name="wallet" size=${20} />Eigenes Konto anlegen</button>
    </section>

    <div class="einrichtung-demo">
      <button class="btn leise" onClick=${demoStarten}><${Icon} name="sparkles" size=${18} />Erst mal mit Beispieldaten ausprobieren</button>
    </div>
  </div>`;
}
