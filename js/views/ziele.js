// Ziele: Rang, Pflege-Serie, Urlaubskasse, Abzeichen, Raten.
import { html, useState } from '../lib.js';
import { oeffne } from '../store.js';
import { Icon, Ring, Balken, Pill } from '../ui.js';
import { Zahnrad, Stempelkarte, PlanChart } from '../charts.js';
import { eur, eur0, zahl, monatLang, datum, PUNKTE_INFO, RAENGE } from '../logic.js';
import { Seitenkopf } from './teile.js';
import { prognoseText } from './urlaub.js';

export function Ziele({ m }) {
  const sp = m.spiel;
  const [punkteOffen, setPunkteOffen] = useState(false);
  const erreicht = sp.abzeichen.filter((a) => a.erreicht).length;
  return html`<div class="seite">
    <${Seitenkopf} titel="Ziele" unter=${m.istUrlaub ? "Punkte, Abzeichen und euer Urlaub" : m.hatUrlaub ? "Pflege lohnt sich: Punkte, Ränge und dein Urlaub" : "Pflege lohnt sich: Punkte, Ränge und Abzeichen"} />
    <div class="raster-2">
      <section class="karte rang-karte">
        <${Zahnrad} stufe=${sp.rang.stufe} groesse=${92} />
        <div class="rang-text">
          <span class="ueberzeile">Dein Rang</span>
          <h2>${sp.rang.name}</h2>
          <p class="rang-xp"><b>${zahl(sp.xp)}</b> Punkte</p>
          ${sp.rang.naechster ? html`<${Balken} anteil=${sp.rang.fortschritt} ton="sun" hoehe=${10} />
            <p class="leise-text">Noch <b>${zahl(sp.rang.fehlt)}</b> Punkte bis <b>${sp.rang.naechster.name}</b></p>`
            : html`<p class="leise-text">Höchster Rang erreicht. Respekt!</p>`}
          <button class="text-knopf" onClick=${() => setPunkteOffen(!punkteOffen)} aria-expanded=${punkteOffen}>
            So sammelst du Punkte<${Icon} name="chevron" size=${16} klasse=${punkteOffen ? 'gedreht' : ''} /></button>
        </div>
        ${punkteOffen ? html`<div class="punkte-info">
          <table><tbody>${PUNKTE_INFO.map(([t, p]) => html`<tr><td>${t}</td><td>+${p}</td></tr>`)}</tbody></table>
          <p class="leise-text">Ränge: ${RAENGE.map((r) => `${r.name} (${zahl(r.ab)})`).join(' · ')}</p>
        </div>` : null}
      </section>

      ${m.istUrlaub ? null : html`<section class="karte serie-karte">
        <div class="serie-kopf">
          <div class=${'serie-flamme' + (sp.serie.heuteDabei ? ' an' : '')}><${Icon} name="flame" size=${30} /></div>
          <div>
            <span class="ueberzeile">Pflege-Serie</span>
            <h2>${sp.serie.tage} ${sp.serie.tage === 1 ? 'Tag' : 'Tage'} am Stück</h2>
            <p class="leise-text">${sp.serie.heuteDabei ? 'Heute erledigt.' : 'Heute noch offen: eintragen oder Tag abhaken.'} Rekord: ${sp.serie.rekord} ${sp.serie.rekord === 1 ? 'Tag' : 'Tage'}.</p>
          </div>
        </div>
        <${Stempelkarte} kalender=${sp.kalender} />
      </section>`}
    </div>

    ${m.hatUrlaub || m.istUrlaub ? html`<section class="karte urlaub-karte">
      <div class="urlaub-kopf">
        <${Ring} anteil=${m.urlaub.anteil} groesse=${132} dicke=${13} ton="sun" label=${`Urlaubskasse zu ${Math.round(m.urlaub.anteil * 100)} Prozent gefüllt`}>
          <${Icon} name="suitcase" size=${26} />
          <b>${Math.round(m.urlaub.anteil * 100)} %</b>
        </${Ring}>
        <div class="urlaub-text">
          <span class="ueberzeile">Urlaubskasse</span>
          <h2>${eur(m.urlaub.stand)}${m.urlaub.ziel > 0 ? html` <small>von ${eur0(m.urlaub.ziel)}</small>` : null}</h2>
          <p class="leise-text">${m.istUrlaub ? prognoseText(m) : m.urlaub.stand >= m.urlaub.ziel && m.urlaub.ziel > 0 ? 'Ziel erreicht. Ab in den Urlaub!'
            : m.urlaub.prognose ? html`Nach Plan erreichst du dein Ziel <b>Ende ${monatLang(m.urlaub.prognose)}</b>. Jeder Euro Überschuss beim Monatsabschluss bringt dich schneller hin.`
              : 'Mit dem aktuellen Plan wird das Ziel in den nächsten zwei Jahren nicht erreicht.'}</p>
          <button class="btn klein" onClick=${() => oeffne('ziel')}><${Icon} name="target" size=${16} />${m.urlaub.ziel > 0 ? 'Ziel ändern' : 'Ziel festlegen'}</button>
        </div>
      </div>
      ${m.istUrlaub ? null : html`<${PlanChart} plan=${m.urlaub.plan} ziel=${m.urlaub.ziel} stand=${m.urlaub.stand} monatStart=${m.monatStart}
        urlaubIst=${(m.kategorien.find((k) => k.typ === 'Sparen') || {}).ist || 0} />
      <p class="leise-text">Linie: Stand der Urlaubskasse, wenn du jeden Monat den festen Betrag überweist. Punkte: Eine Rate endet, ab dann geht ihr Betrag zusätzlich in die Urlaubskasse.</p>`}
    </section>` : null}

    <section class="karte">
      <div class="karten-kopf zwischen"><h2 class="karten-titel">Abzeichen</h2><span class="leise-text">${erreicht} von ${sp.abzeichen.length}</span></div>
      <ul class="abzeichen">${sp.abzeichen.map((a) => html`<li class=${'abzeichen-eintrag' + (a.erreicht ? ' erreicht' : '')}>
        <div class="medaille" aria-hidden="true"><${Icon} name=${a.icon} size=${24} /></div>
        <div class="abzeichen-text">
          <b>${a.name}</b><span>${a.text}</span>
          ${a.erreicht ? null : a.soll > 1 ? html`<div class="abzeichen-fortschritt"><${Balken} anteil=${a.fortschritt} ton="sun" /><small>${zahl(Math.floor(a.ist))} / ${zahl(a.soll)}</small></div>` : null}
        </div>
        ${a.erreicht ? html`<span class="haken" role="img" aria-label="erreicht"><${Icon} name="check" size=${16} /></span>` : null}
      </li>`)}</ul>
    </section>

    ${m.raten.length ? html`<section class="karte">
      <h2 class="karten-titel">Raten</h2>
      <ul class="raten">${m.raten.map((r) => html`<li class="rate">
        <div class="rate-kopf"><b>${r.rate}</b><span>${eur(r.betrag)} im Monat</span></div>
        ${r.ende ? html`<p class="leise-text">Noch ${r.rest_raten} ${r.rest_raten === 1 ? 'Rate' : 'Raten'} bis ca. ${datum(r.ende)} · Restschuld ca. ${eur0(r.restschuld)}</p>
          ${r.in_urlaub === 'Ja' && m.hatUrlaub ? html`<${Pill} ton="sun" klein>danach +${eur0(r.betrag)} pro Monat für die Urlaubskasse</${Pill}>` : null}`
          : html`<p class="leise-text">Läuft dauerhaft.</p>`}
      </li>`)}</ul>
    </section>` : null}
  </div>`;
}
