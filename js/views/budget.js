// Budget: Kategorien des laufenden Budgetmonats mit Ampel, Anteile am Einkommen, Töpfe.
import { html } from '../lib.js';
import { oeffne } from '../store.js';
import { katAenderbar } from './kategorien.js';
import { Icon, Balken, Pill } from '../ui.js';
import { Stapel } from '../charts.js';
import { eur, eur0, prozent, monatLang } from '../logic.js';
import { Seitenkopf, monatsZeitraum, PRIO_KLASSE } from './teile.js';

const STATUS_TEXT = { 'drüber': 'drüber', ungeplant: 'ungeplant', knapp: 'knapp', erreicht: 'ausgeschöpft', 'im Rahmen': 'im Rahmen', Topf: 'Topf', 'überwiesen': 'überwiesen', 'noch offen': 'noch offen', zuordnen: 'zuordnen' };

export function Budget({ m }) {
  return html`<div class="seite">
    <${Seitenkopf} titel="Budget" unter=${`${monatsZeitraum(m)} · noch ${m.tageRest} ${m.tageRest === 1 ? 'Tag' : 'Tage'}`} />
    <div class="kennzahlen">
      <div class="kennzahl"><span>Einnahmen</span><b>${eur0(m.einnahmen)}</b><small>geplant ${eur0(m.einnahmenPlan)}</small></div>
      <div class="kennzahl"><span>Ausgaben</span><b>${eur0(m.ausgaben)}</b><small>bisher im Monat</small></div>
      <div class="kennzahl"><span>Puffer im Plan</span><b class=${m.frei < 0 ? 'neg' : 'pos'}>${eur0(m.frei)}</b><small>${m.frei < 0 ? 'über dem Plan' : 'nicht verplant'}</small></div>
    </div>
    <${Rechnung} m=${m} />
    <section class="karte">
      <h2 class="karten-titel">Wofür das Geld geht</h2>
      <${Stapel} teile=${m.prioritaeten} />
      <ul class="legende">${m.prioritaeten.map((p) => html`<li>
        <span class=${'legende-punkt f-' + (p.typ === 'Übrig' ? 'uebrig' : PRIO_KLASSE[p.typ])}></span>
        <span class="legende-name">${p.typ === 'Sparen' && m.hatUrlaub ? 'Urlaubskasse' : p.typ}</span>
        <b class=${p.betrag < 0 ? 'neg' : ''}>${eur(p.betrag)}</b>
        <span class="legende-anteil">${prozent(p.anteil)}</span></li>`)}</ul>
      <p class="leise-text">Anteile am Einkommen dieses Budgetmonats. „Übrig“ ist, was von den Einnahmen noch nicht ausgegeben ist.</p>
    </section>
    <div class="raster-2">
      ${m.gruppen.map((g) => html`<section class="karte">
        <div class="gruppen-kopf">
          <span class=${'gruppen-punkt f-' + PRIO_KLASSE[g.typ]}></span>
          <div><h2>${g.name}</h2><p>${g.text}</p></div>
          <b>${eur0(g.liste.reduce((s, k) => s + k.ist, 0))}<small> / ${eur0(g.liste.reduce((s, k) => s + k.plan_budget, 0))}</small></b>
        </div>
        <ul class="kat-liste">${g.liste.map((k) => html`<${KatZeile} k=${k} />`)}</ul>
      </section>`)}
    </div>
    <div class="budget-knoepfe">
      <button class="btn leise" onClick=${() => oeffne({ art: 'katNeu' })}><${Icon} name="plus" size=${18} />Neue Kategorie</button>
      <button class="btn leise" onClick=${() => oeffne('kategorien')}><${Icon} name="pen" size=${18} />Kategorien und Budgets</button>
    </div>
    ${m.toepfe.length ? html`<section class="karte">
      <h2 class="karten-titel">Töpfe</h2>
      <p class="leise-text">Rücklagen für Kosten, die nicht jeden Monat anfallen. Jeden Monat kommt der Monatsbetrag dazu.</p>
      <div class="toepfe">${m.toepfe.map((t) => html`<div class="topf">
        <span class="ueberzeile">${t.topf}</span>
        <b class=${t.stand < 0 ? 'neg' : ''}>${eur(t.stand || 0)}</b>
        <small>${eur0(t.monatlich || 0)} pro Monat · bisher ${eur0(t.eingezahlt || 0)} rein, ${eur0(t.ausgegeben || 0)} raus</small>
      </div>`)}</div>
    </section>` : null}
  </div>`;
}

// Eigener Baustein (nicht in Rechnung), damit aufgeklappte Zeilen beim Aktualisieren offen bleiben
function Posten({ m, titel, block, minus = true, ton = '' }) {
  return html`<details class=${'rechnung-posten ' + ton}>
    <summary><span>${minus ? '− ' : ''}${titel}</span><b>${eur(block.summe)}</b></summary>
    <ul>${block.liste.map((x) => html`<li>${katAenderbar(m, x.name)
      ? html`<button type="button" class="rechnung-zeile" onClick=${() => oeffne({ art: 'katAendern', name: x.name })} aria-label=${`${x.name}, ${eur(x.betrag)}: ändern oder aus dem Plan nehmen`}>
          <span>${x.name}</span><span>${eur(x.betrag)}<${Icon} name="chevron" size=${14} /></span></button>`
      : html`<div class="rechnung-zeile fest" title="Kommt aus dem Blatt Raten"><span>${x.name}</span><span>${eur(x.betrag)}</span></div>`}</li>`)}</ul>
  </details>`;
}

// Was bleibt übrig? Einkommen minus feste Kosten minus Grundbedarf, und wofür der Rest verplant ist
function Rechnung({ m }) {
  const r = m.rechnung;
  if (!r || !(r.einkommen > 0)) return null;
  return html`<section class="karte rechnung" aria-labelledby="rechnung-titel">
    <h2 class="karten-titel" id="rechnung-titel">Was bleibt übrig?</h2>
    <p class="leise-text">Nach Plan, pro Monat. Tippe auf eine Zeile für die Einzelposten, auf einen Posten, um ihn zu ändern oder aus dem Plan zu nehmen.</p>
    <div class="rechnung-liste">
      <${Posten} m=${m} titel="Einkommen" block=${{ summe: r.einkommen, liste: r.quellen }} minus=${false} ton="plus" />
      <${Posten} m=${m} titel="Feste Kosten" block=${r.fest} />
      <div class="rechnung-zwischen"><span>Nach den festen Kosten</span><b>${eur(r.nachFest)}</b></div>
      <${Posten} m=${m} titel="Grundbedarf" block=${r.grund} />
      <div class="rechnung-frei"><span>Frei verfügbar</span><b class=${r.frei < 0 ? 'neg' : ''}>${eur(r.frei)}</b></div>
    </div>
    <p class="rechnung-unter">Davon verplant</p>
    <div class="rechnung-liste">
      <${Posten} m=${m} titel="Wichtiges" block=${r.wichtig} minus=${false} />
      <${Posten} m=${m} titel="Wünsche" block=${r.wunsch} minus=${false} />
      ${r.sparen.summe > 0 ? html`<${Posten} m=${m} titel=${m.hatUrlaub ? 'Urlaubskasse' : 'Sparen'} block=${r.sparen} minus=${false} ton="sun" />` : null}
      <div class="rechnung-zwischen"><span>Puffer, nicht verplant</span><b class=${r.puffer < 0 ? 'neg' : 'pos'}>${eur(r.puffer)}</b></div>
    </div>
    ${r.ausblick.length ? html`<div class="rechnung-ausblick">
      <p class="rechnung-unter">Wenn die Raten enden</p>
      <ul>${r.ausblick.map((a) => html`<li>
        <span><b>${a.name}</b><small>letzte Rate ${monatLang(a.ende)} · +${eur0(a.betrag)}</small></span>
        <span class="rechnung-danach">frei verfügbar <b>${eur0(a.freiDanach)}</b></span>
      </li>`)}</ul>
    </div>` : null}
    <p class="hinweis-klein"><${Icon} name="info" size=${16} /><span>Feste Kosten sind die Muss-Kategorien, die du nicht unterwegs einträgst, also Überweisungen, Lastschriften und Raten. Grundbedarf sind die Muss-Kategorien aus dem Eintragen-Formular.</span></p>
  </section>`;
}

function KatZeile({ k }) {
  const rest = k.rest;
  const topf = k.topf === 'Ja';
  let unter;
  if (k.typ === 'Sparen') unter = k.status === 'überwiesen' ? 'diesen Monat überwiesen' : `${eur0(k.plan_budget)} geplant`;
  else if (topf) unter = `Topf · ${eur0(k.plan_budget)} pro Monat`;
  else if (k.plan_budget === 0) unter = 'nicht geplant';
  else if (rest >= 0) unter = `noch ${eur0(rest)}`;
  else unter = `${eur0(-rest)} drüber`;
  return html`<li>
    <button class="kat-zeile" onClick=${() => oeffne({ art: 'kategorie', name: k.kategorie })} aria-label=${`${k.kategorie}: ${eur(k.ist)} von ${eur(k.plan_budget)}`}>
      <div class="kat-oben">
        <span class="kat-name">${k.kategorie}</span>
        <span class="kat-zahl"><b>${eur0(k.ist)}</b><small> / ${eur0(k.plan_budget)}</small></span>
      </div>
      ${k.status === 'drüber' ? html`<span class="ueber-balken" aria-hidden="true"><i style=${`width:${(k.plan_budget / k.ist * 100).toFixed(1)}%`}></i></span>`
        : html`<${Balken} anteil=${k.anteil} ton=${topf ? 'neutral' : k.ton === 'neutral' ? 'brand' : k.ton} />`}
      <div class="kat-unten">
        <span class=${'kat-unter' + (rest < 0 && !topf ? ' neg' : '')}>${unter}</span>
        ${['drüber', 'ungeplant', 'knapp', 'zuordnen'].includes(k.status) ? html`<${Pill} ton=${k.ton} klein>${STATUS_TEXT[k.status]}</${Pill}>` : null}
      </div>
    </button>
  </li>`;
}

export { Icon };
