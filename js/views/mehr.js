// Mehr: Buchungen, Verlauf, Import, Kauf-Check, Geräte, Design, Hilfe.
import { html, useState, useMemo, useEffect } from '../lib.js';
import { zustand, navigiere, oeffne, designSetzen, trennen, laden, toast, istLokal } from '../store.js';
import { Icon, Leer, Pill } from '../ui.js';
import { VerlaufChart } from '../charts.js';
import { eur, eur0, datum, bmName, bmZeitraum, PUNKTE_INFO } from '../logic.js';
import { Seitenkopf, BuchungsListe, kontoName } from './teile.js';

export const VERSION = '1.0.0';

// ------------------------------------------------------------------ Menü

function Eintrag({ icon, titel, text, onClick, href, extra }) {
  return html`<li>
    ${href ? html`<a class="menue-eintrag" href=${href} target="_blank" rel="noopener">
        <span class="menue-icon"><${Icon} name=${icon} size=${20} /></span><span class="menue-text"><b>${titel}</b>${text ? html`<small>${text}</small>` : null}</span><${Icon} name="arrowin" size=${18} /></a>`
      : html`<button class="menue-eintrag" onClick=${onClick}>
        <span class="menue-icon"><${Icon} name=${icon} size=${20} /></span><span class="menue-text"><b>${titel}</b>${text ? html`<small>${text}</small>` : null}</span>${extra || html`<${Icon} name="chevron" size=${18} />`}</button>`}
  </li>`;
}

export function Mehr({ m }) {
  const z = zustand;
  const demo = z.verbindung && z.verbindung.demo;
  const lokal = istLokal();
  const installiert = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches;
  return html`<div class="seite mehr">
    <${Seitenkopf} titel="Mehr" />
    <div class="raster-2">
      <section class="karte menue">
        <h2 class="karten-titel">Auswerten</h2>
        <ul>
          <${Eintrag} icon="list" titel="Alle Buchungen" text="Suchen, filtern, Kategorie ändern" onClick=${() => navigiere('buchungen')} />
          <${Eintrag} icon="chart" titel="Verlauf" text="Einnahmen und Ausgaben je Monat" onClick=${() => navigiere('verlauf')} />
          ${m.istUrlaub ? null : html`<${Eintrag} icon="scale" titel="Kauf-Check" text="Kann ich mir das gerade leisten?" onClick=${() => oeffne('kaufcheck')} />`}
          ${m.unbekanntListe.length ? html`<${Eintrag} icon="help" titel="Buchungen zuordnen" text=${`${m.unbekanntListe.length} ohne Kategorie`} onClick=${() => oeffne('zuordnen')}
            extra=${html`<${Pill} ton="warn" klein>${m.unbekanntListe.length}</${Pill}>`} />` : null}
        </ul>
      </section>
      <section class="karte menue">
        <h2 class="karten-titel">Pflegen</h2>
        <ul>
          <${Eintrag} icon="upload" titel="Kontoauszug importieren" text="CSV-Export der Bank, etwa einmal im Monat" onClick=${() => navigiere('import')} />
          <${Eintrag} icon="grid" titel=${m.istUrlaub ? "Kategorien" : "Kategorien und Budgets"} text=${m.istUrlaub ? "Neue Kategorie anlegen oder ändern" : "Neue Kategorie anlegen, Budgets ändern"} onClick=${() => oeffne('kategorien')} />
          ${m.hatUrlaub || m.istUrlaub ? html`<${Eintrag} icon="target" titel=${m.urlaub.ziel > 0 ? 'Urlaubsziel ändern' : 'Urlaubsziel festlegen'} text=${m.urlaub.ziel > 0 ? `Aktuell ${eur0(m.urlaub.ziel)}` : 'Wie viel wollt ihr sparen?'} onClick=${() => oeffne('ziel')} />` : null}
          ${m.tabelleUrl ? html`<${Eintrag} icon="table" titel="Tabelle öffnen" text=${m.istUrlaub ? "Kategorien und Regeln bearbeiten" : "Budgets, Kategorien, Regeln und Raten bearbeiten"} href=${m.tabelleUrl} />` : null}
        </ul>
      </section>
      <section class="karte menue">
        <h2 class="karten-titel">App</h2>
        <ul>
          ${lokal ? html`<${Eintrag} icon="settings" titel="Konto einstellen" text="Name, Monatsbeginn, Sparbetrag" onClick=${() => oeffne('kontoEinstellen')} />
          <${Eintrag} icon="install" titel="Sichern und umziehen" text=${m.konto.sicherung ? `Letzte Sicherung: ${datum(m.konto.sicherung)}` : 'Noch keine Sicherung'} onClick=${() => oeffne('sicherung')} />` : null}
          ${!demo ? html`<${Eintrag} icon="wallet" titel="Eigenes Konto anlegen" text="Nur auf diesem Gerät, für niemanden sonst sichtbar" onClick=${() => oeffne('kontoNeu')} />` : null}
          ${!demo && !lokal ? html`<${Eintrag} icon="qr" titel="Gerät verbinden" text=${m.istUrlaub ? "QR-Code für das andere Handy, zeigt nur dieses Konto" : "Handy oder PC per QR-Code dazunehmen"} onClick=${() => oeffne('geraet')} />` : null}
          ${!demo ? html`<${Eintrag} icon="plus" titel="Weiteres Konto verbinden" text="Zum Beispiel das Haushaltskonto, als eigener Reiter" onClick=${() => oeffne('konto')} />` : null}
          ${!installiert ? html`<${Eintrag} icon="install" titel="Als App installieren" text="Eigenes Symbol, startet ohne Browserleiste" onClick=${() => oeffne('installieren')} />` : null}
          <${Eintrag} icon="refresh" titel="Jetzt aktualisieren" text=${m.stand ? `Stand: ${datum(m.stand.slice(0, 10))}, ${m.stand.slice(11, 16)} Uhr` : ''} onClick=${() => laden()} />
          <${Eintrag} icon="help" titel="Hilfe" text="Punkte, Budgetmonat, Import, Datenschutz" onClick=${() => oeffne('hilfe')} />
        </ul>
        <div class="design-wahl">
          <span>Darstellung</span>
          <div class="segment klein" role="radiogroup" aria-label="Darstellung">
            ${[['auto', 'Automatisch', 'auto'], ['hell', 'Hell', 'sun'], ['dunkel', 'Dunkel', 'moon']].map(([id, text, icon]) => html`
              <button role="radio" aria-checked=${z.design === id} class=${'segment-knopf' + (z.design === id ? ' an' : '')} onClick=${() => designSetzen(id)}>
                <${Icon} name=${icon} size=${16} />${text}</button>`)}
          </div>
        </div>
      </section>
      <section class="karte menue">
        <h2 class="karten-titel">Verbindung</h2>
        <${Verbindung} demo=${demo} />
        <p class="leise-text version">Finanzen-App ${VERSION}</p>
      </section>
    </div>
  </div>`;
}

function Verbindung({ demo }) {
  const [frage, setFrage] = useState(false);
  if (demo) {
    return html`<p class="leise-text">Du siehst Beispieldaten. Nichts davon wird gespeichert.</p>
      <button class="btn primaer breit" onClick=${trennen}><${Icon} name="link" size=${18} />Mit meiner Tabelle verbinden</button>`;
  }
  const mehrere = zustand.konten.length > 1;
  if (istLokal()) {
    const eigen = (zustand.konten.find((k) => k.id === zustand.konto) || {}).name;
    return html`<p class="leise-text"><b>${eigen}</b> liegt nur auf diesem Gerät. Es gibt keine Kopie im Internet.</p>
      ${frage ? html`<div class="frage-zeile" role="alert"><span>„${eigen}“ mit allen Buchungen endgültig löschen? Ohne Sicherung lässt sich das nicht rückgängig machen.${mehrere ? ' Die anderen Konten bleiben.' : ''}</span>
          <button class="btn gefahr" onClick=${trennen}>Löschen</button><button class="btn" onClick=${() => oeffne('sicherung')}>Erst sichern</button><button class="btn leise" onClick=${() => setFrage(false)}>Nein</button></div>`
        : html`<button class="btn leise breit gefahr-text" onClick=${() => setFrage(true)}><${Icon} name="trash" size=${18} />„${eigen}“ löschen</button>`}`;
  }
  const name = kontoName(zustand.konten.find((k) => k.id === zustand.konto), zustand.konten.findIndex((k) => k.id === zustand.konto));
  return html`<p class="leise-text">${mehrere ? html`Dieses Gerät ist mit ${zustand.konten.length} Konten verbunden. Vorn ist gerade <b>${name}</b>.` : 'Dieses Gerät ist mit deiner Google-Tabelle verbunden.'} Die Daten liegen nur in der Tabelle und als Zwischenspeicher auf diesem Gerät.</p>
    ${frage ? html`<div class="frage-zeile" role="alert"><span>${mehrere ? `„${name}“ auf diesem Gerät trennen? Die anderen Konten bleiben.` : 'Wirklich trennen? Danach musst du das Gerät neu verbinden.'}${zustand.ausstehend.length
        ? html` <strong>${zustand.ausstehend.length === 1 ? 'Ein Eintrag ist' : zustand.ausstehend.length + ' Einträge sind'} noch nicht übertragen und gehen dabei verloren.</strong>` : ''}</span>
        <button class="btn gefahr" onClick=${trennen}>Trennen</button><button class="btn leise" onClick=${() => setFrage(false)}>Nein</button></div>`
      : html`<button class="btn leise breit gefahr-text" onClick=${() => setFrage(true)}><${Icon} name="logout" size=${18} />${mehrere ? `„${name}“ trennen` : 'Dieses Gerät trennen'}</button>`}`;
}

// ------------------------------------------------------------------ Alle Buchungen

const FILTER = [
  ['alle', 'Alle'], ['aus', 'Ausgaben'], ['ein', 'Einnahmen'], ['eigen', 'Selbst eingetragen'], ['ohne', 'Ohne Kategorie']
];

export function Buchungen({ m }) {
  const [suche, setSuche] = useState('');
  const [filter, setFilter] = useState('alle');
  const [anzahl, setAnzahl] = useState(60);
  const liste = useMemo(() => {
    const s = suche.trim().toLowerCase();
    return m.buchungen.filter((b) => {
      if (filter === 'aus' && !(b.betrag < 0)) return false;
      if (filter === 'ein' && !(b.betrag > 0)) return false;
      if (filter === 'eigen' && b.quelle !== 'Handy') return false;
      if (filter === 'ohne' && b.kategorie !== 'Unbekannt' && b.kategorie) return false;
      if (!s) return true;
      return `${b.wer} ${b.zweck} ${b.kategorie} ${String(Math.abs(b.betrag)).replace('.', ',')}`.toLowerCase().includes(s);
    });
  }, [m.buchungen, suche, filter]);
  const summe = liste.filter((b) => b.status !== 'zusammengeführt' && b.zaehlt !== 'Nein').reduce((x, b) => x + b.betrag, 0);
  return html`<div class="seite">
    <${Seitenkopf} titel="Buchungen" unter=${`Die letzten ${m.buchungen.length} Buchungen`} zurueck="mehr" />
    <div class="suchleiste">
      <label class="suche"><${Icon} name="search" size=${18} /><span class="sr-only">Suchen</span>
        <input type="search" placeholder="Suchen: Empfänger, Kategorie, Betrag" value=${suche} onInput=${(e) => { setSuche(e.target.value); setAnzahl(60); }} /></label>
      <div class="filter" role="radiogroup" aria-label="Filter">
        ${FILTER.map(([id, text]) => html`<button role="radio" aria-checked=${filter === id} class=${'chip-wahl' + (filter === id ? ' an' : '')} onClick=${() => { setFilter(id); setAnzahl(60); }}>${text}</button>`)}
      </div>
    </div>
    ${liste.length ? html`<p class="leise-text treffer">${liste.length} ${liste.length === 1 ? 'Buchung' : 'Buchungen'}${suche || filter !== 'alle' ? html` · zusammen <b>${eur(summe)}</b>` : ''}</p>
      <section class="karte ohne-rand"><${BuchungsListe} liste=${liste.slice(0, anzahl)} m=${m} /></section>
      ${liste.length > anzahl ? html`<button class="btn breit" onClick=${() => setAnzahl(anzahl + 100)}>Weitere ${Math.min(100, liste.length - anzahl)} zeigen</button>` : null}`
      : html`<section class="karte"><${Leer} icon="search" titel="Nichts gefunden" text="Probier einen anderen Suchbegriff oder Filter." /></section>`}
  </div>`;
}

// ------------------------------------------------------------------ Verlauf

export function Verlauf({ m }) {
  const fertigeMonate = m.verlauf.filter((v) => v.status === 'fertig');
  const letzte = fertigeMonate.slice(-6);
  const median = (werte) => { const s = [...werte].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
  const typ = letzte.length ? { ein: median(letzte.map((v) => v.einnahmen)), aus: median(letzte.map((v) => v.ausgaben)) } : null;
  const plus = fertigeMonate.filter((v) => v.ergebnis >= 0).length;
  const abschluss = new Map(m.abschlussListe.map((a) => [a.monat, a]));
  return html`<div class="seite">
    <${Seitenkopf} titel="Verlauf" unter=${m.istUrlaub ? 'Einzahlungen und Ausgaben je Monat' : 'Einnahmen und Ausgaben je Budgetmonat'} zurueck="mehr" />
    <section class="karte">
      <div class="legende-reihe">
        ${m.istUrlaub ? html`<span><i class="f-wunsch"></i>Ausgaben</span><span><i class="strich"></i>Einzahlungen</span>`
          : html`<span><i class="f-muss"></i>Muss</span><span><i class="f-wichtig"></i>Wichtig</span><span><i class="f-wunsch"></i>Wunsch</span><span><i class="strich"></i>Einnahmen</span>`}
      </div>
      <${VerlaufChart} verlauf=${m.verlauf} />
      <p class="leise-text">Tippe auf eine Säule für die Zahlen. Die Zahl über der Säule ist das Ergebnis des Monats.</p>
    </section>
    ${typ ? html`<div class="kennzahlen">
      <div class="kennzahl"><span>Einnahmen</span><b>${eur0(typ.ein)}</b><small>typisch pro Monat</small></div>
      <div class="kennzahl"><span>Ausgaben</span><b>${eur0(typ.aus)}</b><small>typisch pro Monat</small></div>
      <div class="kennzahl"><span>Im Plus</span><b>${plus} von ${fertigeMonate.length}</b><small>Monaten</small></div>
    </div>` : null}
    <section class="karte">
      <h2 class="karten-titel">Monate</h2>
      <ul class="monats-liste">${[...m.verlauf].reverse().map((v) => {
        const a = abschluss.get(v.monat);
        return html`<li class="monat-zeile">
          <div class="monat-name"><b>${bmName(v.monat)}</b><small>${bmZeitraum(v.monat)}${v.status === 'laufend' ? ' · läuft' : ''}</small></div>
          <div class="monat-zahlen"><span>+${eur0(v.einnahmen)}</span><span>−${eur0(v.ausgaben)}</span></div>
          <div class="monat-ergebnis"><b class=${v.ergebnis < 0 ? 'neg' : 'pos'}>${v.ergebnis > 0 ? '+' : ''}${eur0(v.ergebnis)}</b>
            ${a && a.erledigt ? html`<${Pill} ton="good" klein>abgeschlossen</${Pill}>` : null}</div>
        </li>`;
      })}</ul>
    </section>
  </div>`;
}

// ------------------------------------------------------------------ Gerät verbinden (QR-Code)

const base64url = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function GeraetBlatt() {
  const v = zustand.verbindung || {};
  const [zeigen, setZeigen] = useState(false);
  const [svg, setSvg] = useState('');
  const link = `${location.origin}${location.pathname}#verbinden=${base64url(JSON.stringify({ u: v.url, k: v.k }))}`;
  useEffect(() => {
    if (!zeigen) return undefined;
    let aktiv = true;
    // Der QR-Baustein wird erst geladen, wenn er gebraucht wird
    import('../../vendor/qrcode.js').then(({ default: qrcode }) => {
      const q = qrcode(0, 'M');
      q.addData(link);
      q.make();
      if (aktiv) setSvg(q.createSvgTag({ cellSize: 6, margin: 3, scalable: true }));
    }).catch(() => { if (aktiv) setSvg(''); });
    return () => { aktiv = false; };
  }, [zeigen, link]);
  const kopieren = async () => {
    try { await navigator.clipboard.writeText(link); toast({ ton: 'info', text: 'Link kopiert. Nur an Personen schicken, die dieses Konto sehen dürfen.', dauer: 4000 }); }
    catch (e) { toast({ ton: 'bad', text: 'Kopieren ging nicht. Nimm den QR-Code.' }); }
  };
  return html`<div class="geraet">
    <p class="leise-text">Scanne den Code mit der Kamera des anderen Geräts. Die App öffnet sich dort und ist sofort mit diesem Konto verbunden. Hat das Gerät schon ein anderes Konto, kommt dieses als Reiter dazu.</p>
    <p class="wirkung ton-warn"><${Icon} name="alert" size=${18} /><span>Der Code ist der Schlüssel zu diesem Konto. Zeig ihn nur Geräten, die dieses Konto sehen dürfen.</span></p>
    ${zeigen ? html`${svg ? html`<div class="qr" role="img" aria-label="QR-Code zum Verbinden" dangerouslySetInnerHTML=${{ __html: svg }}></div>` : html`<div class="qr"><span class="lader gross" aria-hidden="true"></span></div>`}
      <button class="btn leise breit" onClick=${kopieren}><${Icon} name="copy" size=${18} />Stattdessen Link kopieren</button>`
      : html`<button class="btn primaer gross breit" onClick=${() => setZeigen(true)}><${Icon} name="qr" size=${20} />QR-Code zeigen</button>`}
  </div>`;
}

// ------------------------------------------------------------------ Installieren

export function InstallierenBlatt() {
  const ereignis = zustand.installieren;
  const android = /Android/i.test(navigator.userAgent);
  const ios = /iPhone|iPad/i.test(navigator.userAgent);
  const los = async () => {
    try { ereignis.prompt(); await ereignis.userChoice; } catch (e) { /* abgebrochen */ }
  };
  return html`<div class="installieren">
    ${ereignis ? html`<p class="leise-text">Ein Klick, und die App bekommt ein eigenes Symbol auf ${android ? 'dem Startbildschirm' : 'dem Desktop und im Startmenü'}.</p>
      <button class="btn primaer gross breit" onClick=${los}><${Icon} name="install" size=${20} />Jetzt installieren</button>` : null}
    <h3 class="abschnitt-titel">${ereignis ? 'Oder von Hand' : 'So geht es'}</h3>
    <ul class="schritte">
      ${android || !ios ? html`<li><b>Android (Chrome):</b> oben rechts ⋮ → <b>App installieren</b> oder <b>Zum Startbildschirm hinzufügen</b>.</li>` : null}
      ${!android && !ios ? html`<li><b>PC (Chrome oder Edge):</b> rechts in der Adresszeile auf das Symbol <b>App installieren</b> klicken, oder im Menü ⋮ → <b>Streamen, speichern und teilen → Seite als App installieren</b>.</li>` : null}
      ${ios ? html`<li><b>iPhone (Safari):</b> Teilen → <b>Zum Home-Bildschirm</b>.</li>` : null}
    </ul>
    <p class="leise-text">Danach startet die App wie ein normales Programm, mit eigenem Fenster und Symbol. Updates kommen automatisch.</p>
  </div>`;
}

// ------------------------------------------------------------------ Hilfe

export function HilfeBlatt({ m }) {
  return html`<div class="hilfe">
    ${m.hatUrlaub ? html`<details open><summary>Was heißt „Unterm Strich jetzt noch da“?</summary>
      <p>Vom Einkommen gehen zuerst die festen Kosten, die Rücklagen für Töpfe und die Urlaubskasse ab. Das ist dein Budget im Monat. Was du davon schon ausgegeben hast, wird abgezogen, der Rest ist jetzt noch da. Bar-Einträge ändern die Zahl nicht, denn Bargeld zählt schon beim Abheben.</p></details>` : null}
    ${m.istUrlaub ? html`<details open><summary>Wie funktioniert die gemeinsame Kasse?</summary>
      <p>Jede Einzahlung und jede Ausgabe tragt ihr ein oder lest sie mit dem Kontoauszug ein. Alle, die mit diesem Konto verbunden sind, sehen und ändern dasselbe. Eure anderen Konten sieht man hier nicht.</p></details>
    <details><summary>Wie stimmt der Stand mit der Bank überein?</summary>
      <p>Unter Kontoauszug importieren kannst du den Kontostand aus der Bank-App eintragen. Solange kein Kontoauszug eingelesen ist, übernimmt die App diese Zahl. Danach vergleicht sie nur noch und meldet Unterschiede.</p></details>` : html`<details open=${!m.hatUrlaub}><summary>Was heißt „Heute drin“?</summary>
      <p>Das Geld für den Alltag (Lebensmittel, Dampfen, Essen gehen, Shopping und alles andere, was du unterwegs einträgst), das bis zum Ende des Budgetmonats noch übrig ist, geteilt durch die restlichen Tage. Fixkosten und Töpfe sind schon abgezogen.</p></details>
    ${m.S > 1 ? html`<details><summary>Warum geht der Monat vom ${m.S}. bis zum ${m.S - 1}.?</summary>
      <p>Weil dein Geld um den ${m.S}. kommt. So gehört jede Ausgabe zu dem Geld, von dem sie bezahlt wird. Der Monat heißt nach dem Kalendermonat, in dem er überwiegend liegt.</p></details>` : null}
    <details><summary>Was ist der Puffer im Plan?</summary>
      <p>Was vom Einkommen übrig bleibt, wenn alle Budgets, Töpfe und die Urlaubskasse eingeplant sind. Gibst du in einer Kategorie mehr aus als geplant, schrumpft der Puffer.</p></details>`}
    <details><summary>Karte, Bar, Einnahme: Was ist der Unterschied?</summary>
      <p><b>Karte:</b> zählt sofort im Budget und wird beim nächsten Kontoauszug mit der Bankbuchung verbunden, damit nichts doppelt zählt.</p>
      <p><b>Bar:</b> das Geld ist schon als Bargeld-Abhebung verbucht. Der Eintrag zeigt nur, wofür das Bargeld draufgeht.</p>
      <p><b>Einnahme:</b> Geld, das reinkommt, zum Beispiel aus einem Verkauf.</p></details>
    <details><summary>Wie sammle ich Punkte?</summary>
      <table class="punkte-tabelle"><tbody>${PUNKTE_INFO.map(([t, p]) => html`<tr><td>${t}</td><td>+${p}</td></tr>`)}</tbody></table>
      <p>Die Pflege-Serie zählt Tage am Stück, an denen du etwas eingetragen, abgehakt, importiert oder zugeordnet hast.</p></details>
    <details><summary>Wo liegen meine Daten?</summary>
      <p>${m.konto.lokal ? 'Dieses Konto liegt nur auf diesem Gerät, es gibt keine Google-Tabelle dazu. Sichere es ab und zu als Datei.' : 'Nur in deiner Google-Tabelle.'}${m.konto.lokal ? '' : ' Die App speichert auf dem Gerät eine Kopie, damit sie schnell startet und offline funktioniert.'} Andere Server sind nicht beteiligt.</p></details>
    ${m.konto.lokal ? null : html`<details><summary>Ein Gerät ist verloren gegangen</summary>
      <p>Im Server-Skript (Apps Script) oben die Funktion <b>alleGeraeteTrennen</b> auswählen und <b>Ausführen</b>. Danach verbindest du deine Geräte neu.</p></details>`}
  </div>`;
}

