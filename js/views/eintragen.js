// Blätter für den Alltag: Ausgabe eintragen, Buchung ansehen, Kategorie ansehen, Zuordnen, Ziel, Kauf-Check.
import { html, useState, useMemo, useRef } from '../lib.js';
import { schliesse, oeffne, eintragen, loeschen, zuordnen, zielSetzen } from '../store.js';
import { Icon, Pill, Balken, Leer, vibriere } from '../ui.js';
import {
  eur, eur0, datum, datumKurz, datumLang, plusTage, betragAusEingabe, eingabeKategorien, budgetmonat,
  PRIO_NAME, bmName, bmZeitraum, zielKategorien, wirkung, tageZwischen
} from '../logic.js';
import { regelVorschlag } from '../import.js';
import { BuchungsListe, PRIO_KLASSE, typVon } from './teile.js';
import { NeueKategorie, katAenderbar } from './kategorien.js';

const ARTEN = [
  { id: 'Karte', icon: 'card', text: 'Karte' },
  { id: 'Bar', icon: 'cash', text: 'Bar' },
  { id: 'Einnahme', icon: 'in', text: 'Einnahme' }
];

const nurBetrag = (s) => s.replace(/[^\d,.]/g, '').slice(0, 10);

// ------------------------------------------------------------------ Eintragen

export function EintragBlatt({ m, vorgabe = {} }) {
  const [art, setArt] = useState(vorgabe.art || 'Karte');
  const [text, setText] = useState(vorgabe.betrag ? String(vorgabe.betrag).replace('.', ',') : '');
  const [kategorie, setKategorie] = useState(vorgabe.kategorie || null);
  const [notiz, setNotiz] = useState('');
  const [tag, setTag] = useState(m.heute);
  const [versucht, setVersucht] = useState(false);
  const betragRef = useRef(null);
  const betrag = betragAusEingabe(text);
  const liste = useMemo(() => eingabeKategorien(m, art), [m, art]);
  const fehltBetrag = versucht && betrag === null;
  const fehltKategorie = versucht && !kategorie;

  const wahlArt = (a) => {
    if ((a === 'Einnahme') !== (art === 'Einnahme')) setKategorie(null);
    setArt(a);
    vibriere(6);
  };
  const wahlKategorie = (name) => {
    setKategorie(name);
    vibriere(8);
    if (betrag === null && betragRef.current) betragRef.current.focus();
    else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  };
  const speichern = () => {
    setVersucht(true);
    if (betrag === null) { if (betragRef.current) betragRef.current.focus(); return; }
    if (!kategorie) return;
    eintragen({ betrag, art, kategorie, notiz, datum: tag });
    schliesse();
  };
  const gestern = plusTage(m.heute, -1);
  const anderesDatum = tag !== m.heute && tag !== gestern;

  return html`<div class="eintrag">
    <div class="segment" role="radiogroup" aria-label="Wie bezahlt?">
      ${ARTEN.map((a) => html`<button role="radio" aria-checked=${art === a.id} class=${'segment-knopf' + (art === a.id ? ' an' : '')} onClick=${() => wahlArt(a.id)}>
        <${Icon} name=${a.icon} size=${18} />${a.id === 'Einnahme' && m.istUrlaub ? 'Einzahlung' : a.text}</button>`)}
    </div>

    <label class=${'betrag-feld' + (fehltBetrag ? ' fehler' : '') + (art === 'Einnahme' ? ' einnahme' : '')}>
      <span class="sr-only">Betrag in Euro</span>
      <input ref=${betragRef} class="betrag-eingabe" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0,00"
        value=${text} data-autofokus aria-invalid=${fehltBetrag}
        onInput=${(e) => { const v = nurBetrag(e.target.value); if (v !== e.target.value) e.target.value = v; setText(v); }}
        onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); if (kategorie) speichern(); else e.target.blur(); } }} />
      <span class="betrag-euro" aria-hidden="true">€</span>
    </label>
    ${fehltBetrag ? html`<p class="feld-fehler" role="alert">Bitte einen Betrag eingeben, z. B. 12,50.</p>` : null}

    <div class="eintrag-abschnitt">
      <p class="abschnitt-titel">${art === 'Einnahme' ? (m.istUrlaub ? 'Von wem?' : 'Woher?') : 'Wofür?'}</p>
      <div class=${'kat-chips' + (fehltKategorie ? ' fehler' : '')} role="radiogroup" aria-label="Kategorie">
        ${liste.map((k) => html`<button role="radio" aria-checked=${kategorie === k.name} class=${'kat-chip' + (kategorie === k.name ? ' an' : '')} onClick=${() => wahlKategorie(k.name)}>
          <span class=${'kat-chip-punkt f-' + (PRIO_KLASSE[k.typ] || 'neutral')} aria-hidden="true"></span>
          <span class="kat-chip-name">${k.name}</span>
          ${k.rest !== null && art === 'Karte' ? html`<span class=${'kat-chip-rest' + (k.rest < 0 ? ' neg' : '')}>${k.rest < 0 ? `${eur0(-k.rest)} drüber` : `noch ${eur0(k.rest)}`}</span>`
            : k.topf && art === 'Karte' ? html`<span class="kat-chip-rest">Topf</span>` : null}
        </button>`)}
        ${kategorie && !liste.some((k) => k.name === kategorie) ? html`<button role="radio" aria-checked="true" class="kat-chip an">
          <span class=${'kat-chip-punkt f-' + (PRIO_KLASSE[(m.typen || {})[kategorie]] || 'neutral')} aria-hidden="true"></span><span class="kat-chip-name">${kategorie}</span></button>` : null}
        <${NeueKategorie} m=${m} nur=${art === 'Einnahme' ? 'Einnahme' : 'Ausgabe'} waehle=${wahlKategorie} key=${art} />
      </div>
      ${fehltKategorie ? html`<p class="feld-fehler" role="alert">Bitte eine Kategorie antippen.</p>` : null}
    </div>

    ${art === 'Bar' ? html`<p class="wirkung ton-info"><${Icon} name="info" size=${18} /><span>Bar bezahlt zählt nicht noch einmal: Das Geld ist schon als Bargeld-Abhebung verbucht. So siehst du, wofür dein Bargeld draufgeht.</span></p>` : null}

    <div class="eintrag-abschnitt">
      <label class="feld">
        <span>Notiz <small>(optional)</small></span>
        <input class="eingabe" maxlength="120" placeholder=${m.istUrlaub ? (art === 'Einnahme' ? 'z. B. Weihnachtsgeld' : 'z. B. Anzahlung Hotel') : art === 'Einnahme' ? 'z. B. Kleinanzeigen' : 'z. B. Rewe, Tankstelle'} value=${notiz}
          onInput=${(e) => setNotiz(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); speichern(); } }} />
      </label>
    </div>

    <div class="eintrag-abschnitt">
      <p class="abschnitt-titel">Wann?</p>
      <div class="datum-chips">
        <button class=${'chip-wahl' + (tag === m.heute ? ' an' : '')} aria-pressed=${tag === m.heute} onClick=${() => setTag(m.heute)}>Heute</button>
        <button class=${'chip-wahl' + (tag === gestern ? ' an' : '')} aria-pressed=${tag === gestern} onClick=${() => setTag(gestern)}>Gestern</button>
        <label class=${'chip-wahl datum-wahl' + (anderesDatum ? ' an' : '')}
          onClick=${(e) => { const i = e.currentTarget.querySelector('input'); if (i && i.showPicker && e.target !== i) { e.preventDefault(); try { i.showPicker(); } catch (x) { i.focus(); } } }}>
          <${Icon} name="calendar" size=${16} /><span>${anderesDatum ? datumKurz(tag) : 'Anderer Tag'}</span>
          <input type="date" min=${plusTage(m.heute, -60)} max=${m.heute} value=${tag} aria-label="Datum wählen"
            onInput=${(e) => { const v = e.target.value; if (v && v <= m.heute && tageZwischen(v, m.heute) <= 60) setTag(v); }} />
        </label>
      </div>
    </div>

    <div class="blatt-fuss">
      ${art === 'Karte' && kategorie && betrag !== null && m.planAktiv && budgetmonat(tag, kategorie, m.S, m.beginn, m.startKat, m.vorab) === m.monatStart
        ? html`<${WirkungZeile} m=${m} kategorie=${kategorie} betrag=${betrag} />` : null}
      <button class="btn primaer gross breit" onClick=${speichern}>
        <${Icon} name="check" size=${20} />Speichern<span class="punkte-marke">+10</span>
      </button>
    </div>
  </div>`;
}

function WirkungZeile({ m, kategorie, betrag }) {
  const w = wirkung(m, kategorie, betrag);
  if (!w) return null;
  let text;
  if (w.art === 'topf') {
    text = w.nach >= 0 ? html`Wird aus dem Topf bezahlt. Danach noch <b>${eur(w.nach)}</b> im Topf.`
      : html`Im Topf sind nur ${eur(w.stand)}. Der Rest (${eur(-w.nach)}) geht vom Puffer ab.`;
  } else if (w.art === 'ungeplant') {
    text = html`Für ${kategorie} ist nichts eingeplant. Das geht vom Puffer ab${w.puffer >= 0 ? html` (danach noch <b>${eur0(w.puffer)}</b>)` : ', und der reicht nicht'}.`;
  } else if (w.ton === 'good') {
    text = html`Passt. Danach noch <b>${eur(w.nach)}</b> für ${kategorie}.`;
  } else if (w.ton === 'warn') {
    text = html`Knapp. Danach nur noch <b>${eur(w.nach)}</b> für ${kategorie}.`;
  } else {
    text = html`<b>${eur(-w.nach)}</b> über dem Budget für ${kategorie}.${w.k.typ === 'Wunsch' ? ' Lässt sich das verschieben?' : ' Das geht vom Puffer ab.'}`;
  }
  const icon = w.ton === 'good' ? 'check' : w.ton === 'bad' ? 'alert' : 'info';
  return html`<div class=${'wirkung ton-' + w.ton} role="status">
    <${Icon} name=${icon} size=${18} />
    <span>${text}${w.proTagNach !== null && m.tageRest > 0 ? html`<small>Heute drin danach: ${eur0(Math.max(0, w.proTagNach))} pro Tag statt ${eur0(Math.max(0, m.alltag.proTag))}.</small>` : null}</span>
  </div>`;
}

// ------------------------------------------------------------------ Buchung ansehen und ändern

const STATUS_LANG = {
  offen: 'Selbst eingetragen. Wird beim nächsten Kontoauszug mit der Bankbuchung verbunden.',
  bar: 'Bar bezahlt. Zählt nicht im Kontostand, weil die Abhebung schon gebucht ist.',
  'zusammengeführt': 'Mit der Bankbuchung verbunden. Gezählt wird die Bankbuchung.',
  sendet: 'Wird gerade gespeichert.',
  wartet: 'Offline gespeichert. Wird übertragen, sobald wieder Netz da ist.',
  gebucht: 'Vom Kontoauszug.'
};

export function BuchungBlatt({ m, id }) {
  const b = m.buchungen.find((x) => x.id === id);
  const [aendern, setAendern] = useState(false);
  const [merkenWahl, setMerken] = useState(null);
  const [frage, setFrage] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  if (!b) return html`<${Leer} icon="search" titel="Buchung nicht gefunden" text="Sie wurde vielleicht gerade gelöscht." />`;
  const eigen = b.quelle === 'Handy';
  const ausstehend = b.status === 'sendet' || b.status === 'wartet';
  const loeschbar = eigen && (b.status === 'offen' || b.status === 'bar' || ausstehend);
  const aenderbar = !ausstehend && b.status !== 'zusammengeführt' && !!b.id;
  const typ = typVon(m, b.kategorie) || (m.typen && m.typen[b.kategorie]) || '';
  const regel = eigen ? { begriff: '', an: false } : regelVorschlag(b, m.buchungen);
  const sw = regel.begriff;
  const merken = merkenWahl === null ? regel.an : merkenWahl;
  const titel = eigen ? (b.zweck || b.kategorie) : b.wer;

  const neueKategorie = async (kat) => {
    if (kat === b.kategorie) { setAendern(false); return; }
    setLaeuft(true);
    try {
      await zuordnen(b.id, kat, merken && sw.length >= 3 ? sw : '');
      schliesse();
    } catch (e) { setLaeuft(false); }
  };
  const weg = () => { loeschen(b.id); schliesse(); };

  return html`<div class="buchung-detail">
    <div class="detail-kopf">
      <span class=${'detail-icon f-' + (PRIO_KLASSE[typ] || 'neutral')}><${Icon} name=${b.betrag > 0 ? 'in' : eigen ? (b.status === 'bar' ? 'cash' : 'pen') : 'card'} size=${22} /></span>
      <p class=${'detail-betrag' + (b.betrag > 0 ? ' pos' : '')}>${eur(b.betrag)}</p>
      <p class="detail-titel">${titel}</p>
      <p class="leise-text">${datumLang(b.datum)} ${b.datum.slice(0, 4)}</p>
    </div>
    <dl class="details">
      <div><dt>Kategorie</dt><dd><span class=${'punkt f-' + (PRIO_KLASSE[typ] || 'neutral')}></span>${b.kategorie || 'ohne'}${typ ? html` <small>· ${PRIO_NAME[typ] || typ}</small>` : null}</dd></div>
      <div><dt>Budgetmonat</dt><dd>${b.bm ? html`${bmName(b.bm)} <small>(${bmZeitraum(b.bm)})</small>` : '—'}</dd></div>
      ${!eigen && b.zweck ? html`<div><dt>Verwendungszweck</dt><dd class="umbruch">${b.zweck}</dd></div>` : null}
      ${eigen && b.zweck ? html`<div><dt>Notiz</dt><dd>${b.zweck}</dd></div>` : null}
      <div><dt>Herkunft</dt><dd>${STATUS_LANG[b.status] || (eigen ? 'Selbst eingetragen.' : 'Vom Kontoauszug.')}</dd></div>
    </dl>

    ${aenderbar && !aendern ? html`<button class="btn breit" onClick=${() => setAendern(true)}><${Icon} name="pen" size=${18} />Kategorie ändern</button>` : null}
    ${aendern ? html`<div class="kategorie-wahl">
      <p class="abschnitt-titel">Neue Kategorie</p>
      ${sw.length >= 3 ? html`<label class="schalter-zeile"><input type="checkbox" checked=${merken} onChange=${(e) => setMerken(e.target.checked)} />
        <span>Für ähnliche Buchungen merken („${sw}“)</span></label>` : null}
      <${KategorieAuswahl} m=${m} betrag=${b.betrag} aktuell=${b.kategorie} gesperrt=${laeuft} waehle=${neueKategorie} />
    </div>` : null}

    ${loeschbar ? (frage
      ? html`<div class="frage-zeile" role="alert"><span>Eintrag wirklich löschen?</span>
          <button class="btn gefahr" onClick=${weg}><${Icon} name="trash" size=${18} />Löschen</button>
          <button class="btn leise" onClick=${() => setFrage(false)}>Nein</button></div>`
      : html`<button class="btn leise breit gefahr-text" onClick=${() => setFrage(true)}><${Icon} name="trash" size=${18} />Eintrag löschen</button>`) : null}
  </div>`;
}

/** Alle passenden Kategorien als Chips, nach Typ gruppiert. */
export function KategorieAuswahl({ m, betrag, aktuell, gesperrt, waehle }) {
  const gruppen = zielKategorien(m, betrag);
  return html`<div class="kategorie-gruppen">${gruppen.map((g) => html`<div class="kategorie-gruppe">
    <p class="gruppe-name"><span class=${'punkt f-' + (PRIO_KLASSE[g.typ] || 'neutral')}></span>${g.name}</p>
    <div class="kat-chips klein">${g.namen.map((n) => html`<button class=${'kat-chip' + (n === aktuell ? ' an' : '')} disabled=${gesperrt}
      aria-pressed=${n === aktuell} onClick=${() => waehle(n)}><span class="kat-chip-name">${n}</span></button>`)}</div>
  </div>`)}
    <div class="kat-chips klein"><${NeueKategorie} m=${m} nur=${betrag > 0 ? 'Einnahme' : 'Ausgabe'} waehle=${waehle} gesperrt=${gesperrt} /></div>
  </div>`;
}

// ------------------------------------------------------------------ Kategorie ansehen

export function KategorieBlatt({ m, name }) {
  const k = m.kategorien.find((x) => x.kategorie === name);
  const diesen = m.buchungen.filter((b) => b.kategorie === name && b.bm === m.monatStart);
  const verlauf = useMemo(() => kategorieVerlauf(m, name), [m, name]);
  const aendern = katAenderbar(m, name) ? html`<button class="btn leise breit" onClick=${() => oeffne({ art: 'katAendern', name })}>
    <${Icon} name="pen" size=${18} />Budget und Einstellungen ändern</button>` : null;
  if (!k) return html`<${Leer} icon="grid" titel=${name} text="Für diese Kategorie gibt es diesen Monat keine Zahlen.">${aendern}</${Leer}>`;
  const topf = k.topf === 'Ja';
  const t = topf ? m.toepfe.find((x) => x.topf === name) : null;
  const maxV = Math.max(1, ...verlauf.map((v) => v.summe), k.plan_budget);
  return html`<div class="kategorie-detail">
    <div class="detail-kopf links">
      <span class=${'pill ton-neutral klein'}><span class=${'punkt f-' + PRIO_KLASSE[k.typ]}></span>${PRIO_NAME[k.typ]}${topf ? ' · Topf' : ''}</span>
      <p class="detail-betrag">${eur(k.ist)} <small>von ${eur0(k.plan_budget)}</small></p>
      <${Balken} anteil=${k.anteil} ton=${topf ? 'neutral' : k.ton === 'neutral' ? 'brand' : k.ton} hoehe=${12} />
      <p class="leise-text">${topf ? (t ? `Im Topf: ${eur(t.stand || 0)}. Jeden Monat kommen ${eur0(t.monatlich || 0)} dazu.` : 'Rücklage für unregelmäßige Kosten.')
        : k.plan_budget <= 0 ? 'Für diese Kategorie ist nichts eingeplant.'
          : k.rest >= 0 ? `Noch ${eur(k.rest)} bis ${datumKurz(m.monatEnde)}${m.tageRest > 0 && k.typ !== 'Muss' ? `, das sind ${eur0(k.rest / m.tageRest)} pro Tag` : ''}.`
            : `${eur(-k.rest)} über dem Budget.`}</p>
    </div>
    ${verlauf.length > 1 ? html`<section class="mini-verlauf" aria-label="Diese Kategorie in den letzten Monaten">
      <p class="abschnitt-titel">Letzte Monate</p>
      <ul>${verlauf.map((v) => html`<li class=${v.bm === m.monatStart ? 'jetzt' : ''}>
        <span>${v.bm === m.monatStart ? 'jetzt' : bmName(v.bm).split(' ')[0].slice(0, 3)}</span>
        <div class="mini-balken"><i style=${`width:${Math.min(100, (v.summe / maxV) * 100).toFixed(1)}%`}></i>${k.plan_budget > 0 ? html`<b style=${`left:${Math.min(100, (k.plan_budget / maxV) * 100).toFixed(1)}%`}></b>` : null}</div>
        <span class="mini-zahl">${eur0(v.summe)}</span>
      </li>`)}</ul>
      ${k.plan_budget > 0 ? html`<p class="leise-text">Strich: heutiges Budget von ${eur0(k.plan_budget)}.</p>` : null}
    </section>` : null}
    <p class="abschnitt-titel">Buchungen in diesem Monat</p>
    ${diesen.length ? html`<${BuchungsListe} liste=${diesen} m=${m} />` : html`<p class="leise-text">Noch keine.</p>`}
    ${aendern}
  </div>`;
}

/** Summe einer Kategorie je Budgetmonat, nur für Monate, die die geladenen Buchungen ganz abdecken. */
function kategorieVerlauf(m, name) {
  const liste = m.buchungen.filter((b) => b.quelle === 'Bank' || b.zaehlt === 'Ja');
  if (!liste.length) return [];
  const aeltestes = liste[liste.length - 1].datum;
  const summen = new Map();
  for (const b of liste) {
    if (b.kategorie !== name || b.zaehlt === 'Nein' || !b.bm) continue;
    summen.set(b.bm, (summen.get(b.bm) || 0) + (-b.betrag));
  }
  const monate = [...new Set(m.verlauf.map((v) => v.monat))].filter((bm) => bm > aeltestes || bm === m.monatStart).sort().slice(-5);
  return monate.map((bm) => ({ bm, summe: Math.max(0, Math.round((summen.get(bm) || 0) * 100) / 100) }));
}

// ------------------------------------------------------------------ Zuordnen (eine Buchung nach der anderen)

export function ZuordnenBlatt({ m }) {
  const [ueberspringen, setUeberspringen] = useState([]);
  const [merkenWahl, setMerken] = useState(null);
  const [laeuft, setLaeuft] = useState(false);
  const [geschafft, setGeschafft] = useState(0);
  const offen = m.unbekanntListe.filter((b) => !ueberspringen.includes(b.id));
  const b = offen[0];
  if (!b) {
    return html`<${Leer} icon=${geschafft ? 'sparkles' : 'check'} titel=${geschafft ? `${geschafft} zugeordnet. Stark!` : 'Alles zugeordnet'}
      text=${ueberspringen.length ? `${ueberspringen.length} übersprungen. Die kommen beim nächsten Mal wieder.` : 'Jede Buchung hat eine Kategorie.'}>
      <button class="btn primaer" onClick=${schliesse}>Fertig</button></${Leer}>`;
  }
  const regel = regelVorschlag(b, m.buchungen);
  const sw = regel.begriff;
  const merken = merkenWahl === null ? regel.an : merkenWahl;
  const waehle = async (kat) => {
    setLaeuft(true);
    try {
      await zuordnen(b.id, kat, merken && sw.length >= 3 ? sw : '');
      setMerken(null);
      setGeschafft((n) => n + 1);
      vibriere(10);
    } catch (e) { /* Hinweis kommt als Toast */ } finally { setLaeuft(false); }
  };
  return html`<div class="zuordnen">
    <p class="fortschritt-text">Noch ${offen.length} ${offen.length === 1 ? 'Buchung' : 'Buchungen'} · je +5 Punkte</p>
    <div class="zuordnen-karte" key=${b.id}>
      <p class=${'detail-betrag' + (b.betrag > 0 ? ' pos' : '')}>${eur(b.betrag)}</p>
      <p class="detail-titel">${b.wer}</p>
      ${b.zweck ? html`<p class="leise-text umbruch">${b.zweck}</p>` : null}
      <p class="leise-text">${datum(b.datum)}</p>
    </div>
    ${sw.length >= 3 ? html`<label class="schalter-zeile"><input type="checkbox" checked=${merken} onChange=${(e) => setMerken(e.target.checked)} />
      <span>Für „${sw}“ merken, damit es nächstes Mal automatisch geht</span></label>` : null}
    <${KategorieAuswahl} m=${m} betrag=${b.betrag} aktuell=${null} gesperrt=${laeuft} waehle=${waehle} />
    <button class="btn leise breit" disabled=${laeuft} onClick=${() => { setUeberspringen([...ueberspringen, b.id]); setMerken(null); }}>Überspringen</button>
  </div>`;
}

// ------------------------------------------------------------------ Urlaubsziel

export function ZielBlatt({ m }) {
  const [text, setText] = useState(m.istUrlaub && !m.urlaub.ziel ? '' : String(Math.round(m.urlaub.ziel || 1500)));
  const [laeuft, setLaeuft] = useState(false);
  const wert = betragAusEingabe(text);
  const ok = wert !== null && wert >= 50;
  const speichern = async () => {
    if (!ok) return;
    setLaeuft(true);
    try { await zielSetzen(Math.round(wert)); schliesse(); } catch (e) { setLaeuft(false); }
  };
  return html`<div class="ziel-blatt">
    <p class="leise-text">Wie viel soll in der Urlaubskasse sein? Das Ziel steuert die Anzeige und die Prognose.${m.istUrlaub ? ' Es gilt für euch beide.' : ''}</p>
    <label class="betrag-feld klein">
      <span class="sr-only">Urlaubsziel in Euro</span>
      <input class="betrag-eingabe" inputmode="decimal" value=${text} data-autofokus
        onInput=${(e) => setText(nurBetrag(e.target.value))} onKeyDown=${(e) => { if (e.key === 'Enter') speichern(); }} />
      <span class="betrag-euro" aria-hidden="true">€</span>
    </label>
    <div class="datum-chips">${[1000, 1500, 2000, 3000].map((v) => html`<button class=${'chip-wahl' + (wert === v ? ' an' : '')} onClick=${() => setText(String(v))}>${eur0(v)}</button>`)}</div>
    <div class="blatt-fuss"><button class="btn primaer gross breit" disabled=${!ok || laeuft} onClick=${speichern}>${laeuft ? 'Wird gespeichert …' : 'Ziel speichern'}</button></div>
  </div>`;
}

// ------------------------------------------------------------------ Kauf-Check

export function KaufCheckBlatt({ m }) {
  const [text, setText] = useState('');
  const [kategorie, setKategorie] = useState(null);
  const preis = betragAusEingabe(text);
  const liste = useMemo(() => eingabeKategorien(m, 'Karte'), [m]);
  const w = kategorie && preis !== null ? wirkung(m, kategorie, preis) : null;
  const k = kategorie ? m.kategorien.find((x) => x.kategorie === kategorie) : null;
  const rate = (m.urlaub.plan.find((r) => r.monat === m.monatStart) || {}).fest || m.urlaub.grund || 0;
  let urteil = null;
  if (w && m.planAktiv) {
    if (w.art === 'budget' && w.nach >= 0) urteil = { ton: 'good', titel: 'Passt ins Budget', text: `Danach noch ${eur(w.nach)} für ${kategorie}.` };
    else if (w.art === 'topf' && w.nach >= 0) urteil = { ton: 'good', titel: 'Passt, aus dem Topf', text: `Danach noch ${eur(w.nach)} im Topf.` };
    else if (w.puffer >= 0) urteil = { ton: 'warn', titel: 'Geht nur über den Puffer', text: `Danach bleiben ${eur0(w.puffer)} Puffer bis ${datumKurz(m.monatEnde)}.` };
    else urteil = { ton: 'bad', titel: 'Passt diesen Monat nicht', text: `Es fehlen ${eur0(-w.puffer)}. Warte bis nach dem ${datumKurz(plusTage(m.monatEnde, 1))} oder spar darauf.` };
  }
  return html`<div class="kaufcheck">
    <p class="leise-text">Vor dem Kauf kurz prüfen: Passt das gerade, und was kostet es dich wirklich?</p>
    <label class="betrag-feld klein">
      <span class="sr-only">Preis in Euro</span>
      <input class="betrag-eingabe" inputmode="decimal" placeholder="Preis" value=${text} data-autofokus onInput=${(e) => setText(nurBetrag(e.target.value))} />
      <span class="betrag-euro" aria-hidden="true">€</span>
    </label>
    <div class="kat-chips" role="radiogroup" aria-label="Kategorie">
      ${liste.map((x) => html`<button role="radio" aria-checked=${kategorie === x.name} class=${'kat-chip' + (kategorie === x.name ? ' an' : '')} onClick=${() => setKategorie(x.name)}>
        <span class=${'kat-chip-punkt f-' + (PRIO_KLASSE[x.typ] || 'neutral')} aria-hidden="true"></span><span class="kat-chip-name">${x.name}</span></button>`)}
    </div>
    ${!m.planAktiv && preis !== null && kategorie ? html`<p class="wirkung ton-info"><${Icon} name="info" size=${18} /><span>Der Plan mit Budgets startet erst. Bis dahin gibt es kein Urteil.</span></p>` : null}
    ${urteil ? html`<section class=${'urteil ton-' + urteil.ton} role="status">
      <div class="urteil-ampel" aria-hidden="true"><i class="rot"></i><i class="gelb"></i><i class="gruen"></i></div>
      <div><b>${urteil.titel}</b><p>${urteil.text}</p></div>
    </section>
    <ul class="fakten">
      ${m.alltag.proTag > 0 && w && w.proTagNach !== null ? html`<li><${Icon} name="calendar" size=${18} />Entspricht <b>${(preis / m.alltag.proTag).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tagen</b> deines Alltagsbudgets.</li>` : null}
      ${rate > 0 ? html`<li><${Icon} name="suitcase" size=${18} />So viel wie <b>${(preis / rate).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Monate</b> Urlaubssparen (${eur0(rate)} pro Monat).</li>` : null}
      ${k && k.typ === 'Wunsch' && preis >= 50 ? html`<li><${Icon} name="sparkles" size=${18} /><span><b>14-Tage-Regel:</b> Wenn du es in zwei Wochen immer noch willst, kauf es. Oft ist der Wunsch dann weg.</span></li>` : null}
    </ul>
    <button class="btn breit" onClick=${() => oeffne({ art: 'eintragen', vorgabe: { betrag: preis, kategorie } })}><${Icon} name="plus" size=${18} />Gekauft? Gleich eintragen</button>` : null}
  </div>`;
}

export { datum };
