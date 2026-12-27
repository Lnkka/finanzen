// Kleine Bausteine, die mehrere Bildschirme nutzen.
import { html } from '../lib.js';
import { Icon, Pill } from '../ui.js';
import { eur, datumKurz, tagLabel, monatName } from '../logic.js';
import { oeffne } from '../store.js';

/** Anzeigename eines Kontos: der Name aus der Tabelle, sonst ein sinnvoller Standard. */
export function kontoName(k, i) {
  if (k && k.name) return k.name;
  if (k && k.art === 'haushalt') return 'Haushalt';
  if (k && k.art === 'urlaub') return 'Urlaub';
  return i === 0 ? 'Mein Konto' : `Konto ${i + 1}`;
}

export const PRIO_KLASSE = { Muss: 'muss', Wichtig: 'wichtig', Wunsch: 'wunsch', Sparen: 'sparen', 'Prüfen': 'pruefen', Einnahme: 'einnahme' };

export function typVon(m, kategorie) {
  const k = m.kategorien.find((x) => x.kategorie === kategorie);
  if (k) return k.typ;
  const e = m.eingabe.find((x) => x.kategorie === kategorie);
  return e ? e.typ : '';
}

const STATUS_TEXT = { offen: 'wartet auf Bank', bar: 'bar bezahlt', 'zusammengeführt': 'mit Bank verbunden', sendet: 'wird gespeichert …', wartet: 'offline, wartet' };
const STATUS_TON = { offen: 'info', bar: 'neutral', 'zusammengeführt': 'neutral', sendet: 'info', wartet: 'warn' };

export function BuchungZeile({ b, m, kompakt }) {
  const typ = typVon(m, b.kategorie);
  const eigen = b.quelle === 'Handy';
  const titel = eigen ? (b.zweck || b.kategorie) : b.wer;
  const unter = eigen ? (b.zweck ? `${b.kategorie} · selbst eingetragen` : 'selbst eingetragen') : `${b.kategorie || 'ohne Kategorie'}${b.zweck ? ' · ' + b.zweck : ''}`;
  return html`<li class="buchung">
    <button class="buchung-knopf" onClick=${() => oeffne({ art: 'buchung', id: b.id })} aria-label=${`${titel}, ${eur(b.betrag)}, ${b.kategorie}`}>
      <span class=${'buchung-punkt f-' + (PRIO_KLASSE[typ] || 'neutral')} aria-hidden="true">
        <${Icon} name=${b.betrag > 0 ? 'in' : eigen ? (b.status === 'bar' ? 'cash' : 'pen') : 'card'} size=${16} />
      </span>
      <span class="buchung-text">
        <span class="buchung-titel">${titel}</span>
        <span class="buchung-unter">${kompakt ? tagLabel(b.datum, m.heute) + ' · ' : ''}${unter}</span>
      </span>
      <span class="buchung-rechts">
        <span class=${'buchung-betrag' + (b.betrag > 0 ? ' pos' : '')}>${eur(b.betrag)}</span>
        ${STATUS_TEXT[b.status] && !(b.status === 'offen' && (m.konto.lokal || m.konto.uebernimmt) && !m.letzteBank) ? html`<${Pill} ton=${STATUS_TON[b.status]} klein>${STATUS_TEXT[b.status]}</${Pill}>` : b.kategorie === 'Unbekannt' ? html`<${Pill} ton="warn" klein>zuordnen</${Pill}>` : null}
      </span>
    </button>
  </li>`;
}

/** Buchungsliste, nach Tagen gruppiert. */
export function BuchungsListe({ liste, m }) {
  const gruppen = [];
  for (const b of liste) {
    const g = gruppen[gruppen.length - 1];
    if (g && g.datum === b.datum) g.liste.push(b); else gruppen.push({ datum: b.datum, liste: [b] });
  }
  return html`<div class="buchungsliste">${gruppen.map((g) => html`<section class="tag-gruppe">
    <h2 class="tag-titel"><span>${tagLabel(g.datum, m.heute)}</span><span class="tag-summe">${eur(g.liste.filter((b) => b.status !== 'zusammengeführt').reduce((s, b) => s + b.betrag, 0))}</span></h2>
    <ul class="liste">${g.liste.map((b) => html`<${BuchungZeile} b=${b} m=${m} />`)}</ul>
  </section>`)}</div>`;
}

export function Seitenkopf({ titel, unter, zurueck, rechts }) {
  return html`<header class="seitenkopf">
    ${zurueck ? html`<button class="knopf-rund zurueck" onClick=${() => history.length > 1 ? history.back() : (location.hash = zurueck)} aria-label="Zurück"><${Icon} name="back" /></button>` : null}
    <div class="seitenkopf-text"><h1>${titel}</h1>${unter ? html`<p class="unterzeile">${unter}</p>` : null}</div>
    ${rechts || null}
  </header>`;
}

export function monatsZeitraum(m) {
  return `${datumKurz(m.monatBeginn || m.monatStart)} bis ${datumKurz(m.monatEnde)} · ${monatName(m.monatEnde)}`;
}

/** App-Zeichen: Verlaufslinie nach oben und eine Sonne für die Urlaubskasse. */
export function Logo({ groesse = 40 }) {
  return html`<svg class="logo" width=${groesse} height=${groesse} viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="logoVerlauf" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0e7490" /><stop offset="1" stop-color="#0f9f8f" /></linearGradient></defs>
    <rect width="100" height="100" rx="24" fill="url(#logoVerlauf)" />
    <circle cx="70" cy="31" r="11" fill="#fbbf24" />
    <path d="M24 68 40 53l14 8 22-20" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M26 79h48" stroke="#fff" stroke-opacity=".55" stroke-width="6" stroke-linecap="round" />
  </svg>`;
}
