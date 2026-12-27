// Gemeinsames Urlaubskonto: Stand und Ziel, wer hat eingezahlt, wofür ging Geld raus. Kein Monatsbudget, keine Tagespflege.
import { html } from '../lib.js';
import { oeffne, navigiere } from '../store.js';
import { Icon, Zahl, Balken } from '../ui.js';
import { eur, eur0, monatLang } from '../logic.js';
import { Seitenkopf } from './teile.js';

/** Rest zum gerundeten Stand, damit beide Zahlen zusammen das Ziel ergeben. */
const fehlt = (u) => eur0(Math.max(1, u.ziel - Math.round(u.stand)));

export function UrlaubHeld({ m }) {
  const u = m.urlaub, k = m.kasse;
  const fertig = u.ziel > 0 && u.stand >= u.ziel;
  return html`<section class="held" aria-labelledby="held-titel">
    <div class="held-glanz" aria-hidden="true"></div>
    <p class="held-label" id="held-titel">In eurer Urlaubskasse</p>
    <p class=${'held-zahl' + (u.stand < 0 ? ' neg' : '')}><${Zahl} wert=${u.stand} format=${eur0} /></p>
    ${u.ziel > 0 ? html`<p class="held-sub">${fertig ? html`Euer Ziel von <b>${eur0(u.ziel)}</b> ist erreicht. Ab in den Urlaub!`
        : html`Noch <b>${fehlt(u)}</b> bis zu eurem Ziel von <b>${eur0(u.ziel)}</b>`}</p>
      <div class="held-tempo"><div class="tempo-zeile"><span>Geschafft</span><${Balken} anteil=${u.anteil} ton="hell" /><b>${Math.round(u.anteil * 100)} %</b></div></div>`
      : html`<button class="held-hinweis" onClick=${() => oeffne('ziel')}><${Icon} name="target" size=${15} />Wie viel soll es werden? Ziel festlegen</button>`}
    <div class="held-knoepfe">
      <button class="btn" onClick=${() => oeffne({ art: 'eintragen', vorgabe: { art: 'Einnahme' } })}><${Icon} name="plus" size=${18} />Einzahlung</button>
      <button class="btn" onClick=${() => oeffne('eintragen')}><${Icon} name="card" size=${18} />Ausgabe</button>
    </div>
    <div class="held-fuss">
      <div><span>Eingezahlt</span><b>${eur(k.summeEin)}</b></div>
      <div><span>Ausgegeben</span><b>${eur(k.summeAus)}</b></div>
    </div>
  </section>`;
}

/** Zeilen mit Betrag und Balken, der Balken zeigt den Anteil an der Summe. */
function Anteile({ liste, summe, ton }) {
  return html`<ul class="kassen-liste">${liste.map((x) => html`<li key=${x.name}>
    <span class="kassen-name">${x.name}</span><b>${eur(x.betrag)}</b>
    <${Balken} anteil=${summe > 0 ? Math.max(0, Math.min(1, x.betrag / summe)) : 0} ton=${ton} /></li>`)}</ul>`;
}

export function Einzahlungen({ m }) {
  const k = m.kasse;
  // Noch gar nichts passiert: Hier geht es los, auch wenn auf dem Konto schon Geld liegt
  const leer = !k.start && !m.buchungen.length;
  return html`<section class="karte einzahlungen">
    <h2 class="karten-titel">Eingezahlt</h2>
    <${Anteile} liste=${k.ein} summe=${k.summeEin} ton="good" />
    ${k.start ? html`<p class="leise-text">Beim Einrichten waren schon ${eur(k.start)} auf dem Konto.</p>` : null}
    ${leer ? html`<p class="leise-text">Ist auf dem Konto schon Geld?</p>
      <button class="btn breit" onClick=${() => navigiere('import')}><${Icon} name="scale" size=${18} />Kontostand übernehmen</button>` : null}
  </section>`;
}

/** Ersetzt beim Urlaubskonto den Reiter „Budget“. */
export function Kasse({ m }) {
  const u = m.urlaub, k = m.kasse;
  return html`<div class="seite">
    <${Seitenkopf} titel="Kasse" unter="Was reinkam und wofür Geld rausging, seit Beginn" />
    <div class="kennzahlen">
      <div class="kennzahl"><span>Eingezahlt</span><b>${eur0(k.summeEin)}</b><small>insgesamt</small></div>
      <div class="kennzahl"><span>Ausgegeben</span><b>${eur0(k.summeAus)}</b><small>insgesamt</small></div>
      <div class="kennzahl"><span>Kontostand</span><b class=${u.stand < 0 ? 'neg' : ''}>${eur0(u.stand)}</b><small>jetzt</small></div>
    </div>
    <div class="raster-2">
      <${Einzahlungen} m=${m} />
      <section class="karte">
        <h2 class="karten-titel">Ausgegeben</h2>
        ${k.aus.length ? html`<${Anteile} liste=${k.aus} summe=${k.aus.reduce((s, x) => s + Math.max(0, x.betrag), 0)} ton="sun" />`
          : html`<p class="leise-text">Noch keine Ausgaben. Anzahlung, Flug oder Unterkunft tragt ihr mit „Ausgabe“ ein.</p>`}
      </section>
    </div>
    <section class="karte">
      <h2 class="karten-titel">Wann ist es so weit?</h2>
      <p class="leise-text">${prognoseText(m)}</p>
      <button class="btn klein kasse-ziel" onClick=${() => oeffne('ziel')}><${Icon} name="target" size=${16} />${u.ziel > 0 ? 'Ziel ändern' : 'Ziel festlegen'}</button>
    </section>
    <div class="budget-knoepfe">
      <button class="btn leise" onClick=${() => oeffne('kategorien')}><${Icon} name="pen" size=${18} />Kategorien</button>
      <button class="btn leise" onClick=${() => navigiere('verlauf')}><${Icon} name="chart" size=${18} />Verlauf je Monat</button>
    </div>
  </div>`;
}

export function prognoseText(m) {
  const u = m.urlaub, k = m.kasse;
  if (!(u.ziel > 0)) return 'Legt ein Ziel fest, dann seht ihr, wie weit ihr seid.';
  if (u.stand >= u.ziel) return 'Ziel erreicht. Ab in den Urlaub!';
  if (!k.proMonat) return `Es fehlen noch ${fehlt(u)}. Nach dem ersten vollen Monat mit Einzahlungen schätzt die App, wann ihr das Ziel erreicht.`;
  return html`Zuletzt habt ihr im Schnitt <b>${eur0(k.proMonat)}</b> im Monat eingezahlt. ${u.prognose ? html`Geht das so weiter und kommt nichts dazwischen, ist das Ziel <b>etwa im ${monatLang(u.prognose)}</b> erreicht.` : 'In diesem Tempo dauert es noch mehr als fünf Jahre.'}`;
}
