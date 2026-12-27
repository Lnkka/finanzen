// Kategorien anlegen und ändern: Formular (auch eingebettet beim Eintragen und Zuordnen) und Übersicht aller Kategorien.
import { html, useState } from '../lib.js';
import { kategorieSpeichern, oeffne, schliesse } from '../store.js';
import { Icon } from '../ui.js';
import { eur, eur0, zahlAusEingabe, katNameOk, PRIO_NAME } from '../logic.js';
import { PRIO_KLASSE } from './teile.js';

export const KAT_TYPEN = [
  { id: 'Muss', text: 'Muss', info: 'Feste, nötige Kosten wie Miete, Lebensmittel, Raten' },
  { id: 'Wichtig', text: 'Wichtig', info: 'Braucht man, lässt sich aber steuern' },
  { id: 'Wunsch', text: 'Wunsch', info: 'Schön, aber verzichtbar. Hier spart man zuerst' },
  { id: 'Einnahme', text: 'Einnahme', info: 'Geld, das aufs Konto kommt' }
];
const AENDERBAR = KAT_TYPEN.map((t) => t.id);

/** Angaben zu einer Kategorie. Ältere Server-Skripte liefern keine katListe, dann aus den übrigen Daten. */
export function katInfo(m, name) {
  const k = (m.katListe || []).find((x) => x.name === name);
  if (k) return k;
  const typ = (m.typen || {})[name];
  if (!typ) return null;
  const b = m.kategorien.find((x) => x.kategorie === name);
  return { name, typ, budget: b ? b.plan_budget : 0, formular: m.eingabe.some((e) => e.kategorie === name), fest: false, hinweis: '', topf: b ? b.topf === 'Ja' : false };
}
export const katAenderbar = (m, name) => { const k = katInfo(m, name); return !!k && AENDERBAR.includes(k.typ); };

/**
 * Formular für eine neue (alt = null) oder bestehende Kategorie.
 * nur: 'Einnahme' oder 'Ausgabe' schränkt die Typen ein (beim Eintragen und Zuordnen).
 */
export function KategorieFormular({ m, alt = null, nur = null, eingebettet = false, fertig, abbrechen }) {
  const k = alt ? katInfo(m, alt) : null;
  // Urlaubskonto: kein Monatsbudget, deshalb nur Einzahlung oder Ausgabe
  const kasse = m.istUrlaub;
  const erlaubt = kasse ? (k ? [k.typ] : nur === 'Einnahme' ? ['Einnahme'] : nur === 'Ausgabe' ? ['Wunsch'] : ['Wunsch', 'Einnahme']) : k ? (k.typ === 'Einnahme' ? ['Einnahme'] : ['Muss', 'Wichtig', 'Wunsch'])
    : nur === 'Einnahme' ? ['Einnahme'] : nur === 'Ausgabe' ? ['Muss', 'Wichtig', 'Wunsch'] : AENDERBAR;
  const [name, setName] = useState('');
  const [typ, setTyp] = useState(k ? k.typ : erlaubt.length === 1 ? erlaubt[0] : null);
  const [text, setText] = useState(k && k.budget ? String(k.budget).replace('.', ',') : '');
  const [formular, setFormular] = useState(k ? k.formular : true);
  const [hinweis, setHinweis] = useState(k ? k.hinweis : '');
  const [versucht, setVersucht] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [rausFrage, setRausFrage] = useState(false);

  const budgetRoh = text.trim() === '' ? 0 : zahlAusEingabe(text);
  const budget = budgetRoh !== null && budgetRoh >= 0 && budgetRoh <= 100000 ? budgetRoh : null;
  const nameT = name.trim().replace(/\s+/g, ' ');
  const gibtEs = !k && Object.keys(m.typen || {}).some((n) => n.toLowerCase() === nameT.toLowerCase());
  const nameFehler = k ? '' : !nameT ? 'Bitte einen Namen eingeben.' : gibtEs ? `„${nameT}“ gibt es schon.`
    : !katNameOk(nameT) ? 'Bitte 2 bis 40 Zeichen: Buchstaben, Ziffern, Leerzeichen und & / . , ( ) + \' -' : '';
  const typFehler = typ ? '' : 'Bitte wählen, wie wichtig die Kategorie ist.';
  const budgetFehler = budget === null ? 'Bitte einen Betrag eingeben, z. B. 25 oder 0.' : '';
  const fehler = nameFehler || typFehler || budgetFehler;

  // Wirkung auf den Puffer im Plan: mehr Budget für Ausgaben heißt weniger Puffer, bei Einnahmen umgekehrt
  const vorher = k ? k.budget : 0;
  const diff = budget === null ? 0 : (typ === 'Einnahme' ? 1 : -1) * (budget - vorher);
  const pufferNach = Math.round((m.frei + diff) * 100) / 100;
  const zeigWirkung = m.planAktiv && typ && budget !== null && Math.abs(diff) >= 0.005 && !(k && k.fest);

  const speichern = async () => {
    setVersucht(true);
    if (fehler || laeuft) return;
    setLaeuft(true);
    try {
      const info = await kategorieSpeichern({ alt: alt || '', name: k ? '' : nameT, typ, budget: k && k.fest ? k.budget : budget, formular, hinweis: hinweis.trim() });
      if (fertig) fertig(info.name || alt || nameT);
    } catch (e) { setLaeuft(false); }
  };
  const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); speichern(); } };
  // Aus dem Plan nehmen: Budget 0, nicht mehr im Formular. Die Kategorie bleibt für alte Buchungen bestehen.
  const imPlan = k && (k.budget > 0 || k.formular);
  const rausnehmen = async () => {
    if (laeuft) return;
    setLaeuft(true);
    try {
      await kategorieSpeichern({ alt, name: '', typ: k.typ, budget: 0, formular: false, hinweis: (k.hinweis || '').trim() });
      if (fertig) fertig(alt);
    } catch (e) { setLaeuft(false); }
  };

  return html`<div class=${'kat-formular' + (eingebettet ? ' eingebettet' : '')}>
    ${eingebettet ? html`<p class="kat-formular-titel"><${Icon} name="plus-circle" size=${18} />Neue Kategorie</p>` : null}
    ${k ? null : html`<label class="feld">
      <span>Name</span>
      <input class="eingabe" maxlength="40" placeholder=${nur === 'Einnahme' ? 'z. B. Flohmarkt' : 'z. B. Kino & Konzerte'} value=${name}
        data-autofokus=${eingebettet ? undefined : true} aria-invalid=${versucht && !!nameFehler}
        onInput=${(e) => setName(e.target.value)} onKeyDown=${enter} />
      ${versucht && nameFehler ? html`<p class="feld-fehler" role="alert">${nameFehler}</p>` : null}
    </label>`}

    ${erlaubt.length > 1 ? html`<div class="feld">
      <span>${kasse ? 'Was ist es?' : 'Wie wichtig?'}</span>
      <div class="typ-wahl" role="radiogroup" aria-label=${kasse ? 'Was ist es?' : 'Wie wichtig?'}>
        ${KAT_TYPEN.filter((t) => erlaubt.includes(t.id)).map((t) => html`<button type="button" role="radio" aria-checked=${typ === t.id}
          class=${'typ-knopf' + (typ === t.id ? ' an' : '')} onClick=${() => setTyp(t.id)}>
          <span class=${'punkt f-' + PRIO_KLASSE[t.id]} aria-hidden="true"></span>
          <span class="typ-text"><b>${kasse ? (t.id === 'Einnahme' ? 'Einzahlung' : 'Ausgabe') : t.text}</b><small>${kasse ? (t.id === 'Einnahme' ? 'Geld, das in die Kasse kommt' : 'Wofür ihr das Geld ausgebt') : t.info}</small></span>
        </button>`)}
      </div>
      ${versucht && typFehler ? html`<p class="feld-fehler" role="alert">${typFehler}</p>` : null}
    </div>` : null}

    ${kasse ? null : html`<label class="feld">
      <span>${typ === 'Einnahme' ? 'Erwartet pro Monat' : 'Budget pro Monat'} <small>(0 = nicht eingeplant)</small></span>
      <div class="eingabe-euro">
        <input class="eingabe" inputmode="decimal" placeholder="0" value=${k && k.fest ? String(k.budget).replace('.', ',') : text}
          disabled=${k && k.fest} aria-invalid=${versucht && !!budgetFehler}
          onInput=${(e) => setText(e.target.value.replace(/[^\d,.]/g, '').slice(0, 10))} onKeyDown=${enter} />
        <span aria-hidden="true">€</span>
      </div>
      ${k && k.fest ? html`<small class="leise-text">Kommt aus einer Formel in der Tabelle, z. B. aus dem Blatt Raten. Dort ändern.</small>` : null}
      ${versucht && budgetFehler ? html`<p class="feld-fehler" role="alert">${budgetFehler}</p>` : null}
    </label>`}

    ${k && k.topf && budget !== null && Math.abs(budget - k.budget) >= 0.005 ? html`<p class="hinweis-klein"><${Icon} name="info" size=${16} /><span>Das ist ein Topf. Sein Stand wird mit dem neuen Betrag für alle bisherigen Monate neu gerechnet.</span></p>` : null}

    ${zeigWirkung ? html`<p class=${'wirkung ' + (pufferNach >= 0 ? 'ton-info' : 'ton-bad')}><${Icon} name=${pufferNach >= 0 ? 'info' : 'alert'} size=${18} />
      <span>Puffer im Plan danach: <b>${eur(pufferNach)}</b><small>jetzt ${eur(m.frei)}${pufferNach < 0 ? ' · dann ist mehr verplant, als reinkommt' : ''}</small></span></p>` : null}

    <label class="schalter-zeile"><input type="checkbox" checked=${formular} onChange=${(e) => setFormular(e.target.checked)} />
      <span>Beim Eintragen am Handy anbieten</span></label>

    ${eingebettet ? null : html`<label class="feld">
      <span>Hinweis <small>(optional)</small></span>
      <input class="eingabe" maxlength="80" placeholder="z. B. wofür genau" value=${hinweis} onInput=${(e) => setHinweis(e.target.value)} onKeyDown=${enter} />
    </label>`}

    ${k && !k.fest && !eingebettet ? html`<div class="kat-raus">
      ${!imPlan ? html`<p class="leise-text"><b>${kasse ? 'Wird nicht angeboten.' : 'Nicht im Plan.'}</b> ${kasse ? 'Zum Wiederaufnehmen oben „Beim Eintragen anbieten“ anhaken und speichern.' : 'Zum Wiederaufnehmen oben ein Budget eintragen und speichern.'}</p>`
        : rausFrage ? html`<div class="frage-zeile" role="alert">
            <span>${kasse ? `„${alt}“ beim Eintragen nicht mehr anbieten?` : `„${alt}“ aus dem Plan nehmen? Das Budget wird 0 € und die Kategorie wird beim Eintragen nicht mehr angeboten.`}
              ${k.typ !== 'Einnahme' && k.budget > 0 && m.planAktiv ? ` Der Puffer steigt um ${eur(k.budget)}.` : ''} Alte Buchungen behalten ihre Kategorie.</span>
            <button type="button" class="btn gefahr" disabled=${laeuft} onClick=${rausnehmen}>${laeuft ? 'Wird gespeichert …' : 'Rausnehmen'}</button>
            <button type="button" class="btn leise" disabled=${laeuft} onClick=${() => setRausFrage(false)}>Nein</button></div>`
        : html`<button type="button" class="btn leise breit gefahr-text" onClick=${() => { setRausFrage(true); requestAnimationFrame(() => { const f = document.querySelector('.kat-raus .frage-zeile'); if (f) f.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); }}>
            <${Icon} name="trash" size=${18} />${kasse ? 'Nicht mehr anbieten' : 'Aus dem Plan nehmen'}</button>`}
    </div>` : null}
    ${k && k.fest && !eingebettet ? html`<p class="leise-text kat-raus">Das Budget kommt aus dem Blatt Raten. Wenn die letzte Rate bezahlt ist, fällt es von selbst weg.</p>` : null}

    <div class=${eingebettet ? 'kat-formular-knoepfe' : 'blatt-fuss'}>
      ${abbrechen ? html`<button type="button" class="btn leise" disabled=${laeuft} onClick=${abbrechen}>Abbrechen</button>` : null}
      <button type="button" class=${'btn primaer' + (eingebettet ? '' : ' gross breit')} disabled=${laeuft} onClick=${speichern}>
        ${laeuft ? 'Wird gespeichert …' : k ? 'Speichern' : eingebettet ? 'Anlegen und wählen' : 'Kategorie anlegen'}</button>
    </div>
  </div>`;
}

/** Knopf „Neue Kategorie“ mit eingebettetem Formular, z. B. unter den Kategorie-Chips. */
export function NeueKategorie({ m, nur, waehle, gesperrt }) {
  const [offen, setOffen] = useState(false);
  if (!offen) {
    const auf = () => {
      setOffen(true);
      requestAnimationFrame(() => {
        const f = document.querySelector('.kat-formular.eingebettet');
        if (!f) return;
        f.scrollIntoView({ block: 'start', behavior: 'smooth' });
        const i = f.querySelector('input');
        if (i) i.focus({ preventScroll: true });
      });
    };
    return html`<button type="button" class="kat-chip neu" disabled=${gesperrt} onClick=${auf}>
      <${Icon} name="plus" size=${16} /><span class="kat-chip-name">Neue Kategorie</span></button>`;
  }
  return html`<${KategorieFormular} m=${m} nur=${nur} eingebettet=${true} abbrechen=${() => setOffen(false)}
    fertig=${(n) => { setOffen(false); waehle(n); }} />`;
}

/** Übersicht aller Kategorien zum Ändern, mit Knopf für eine neue. */
export function KategorienBlatt({ m }) {
  const liste = (m.katListe || Object.keys(m.typen || {}).map((n) => katInfo(m, n))).filter(Boolean);
  const gruppen = KAT_TYPEN.map((t) => ({ ...t, liste: liste.filter((k) => k.typ === t.id) })).filter((g) => g.liste.length);
  return html`<div class="kategorien-blatt">
    <button class="btn primaer breit" onClick=${() => oeffne({ art: 'katNeu', zurueck: 'kategorien' })}><${Icon} name="plus" size=${18} />Neue Kategorie</button>
    <p class="leise-text">Antippen, um ${m.istUrlaub ? '' : 'Budget, Wichtigkeit oder '}das Angebot beim Eintragen zu ändern. Namen bleiben fest, damit alte Buchungen ihre Kategorie behalten.</p>
    ${gruppen.map((g) => html`<section class="kat-gruppe-liste">
      <p class="gruppe-name"><span class=${'punkt f-' + PRIO_KLASSE[g.id]}></span>${m.istUrlaub ? (g.id === 'Einnahme' ? 'Einzahlungen' : 'Ausgaben') : g.id === 'Einnahme' ? 'Einnahmen' : PRIO_NAME[g.id] || g.text}</p>
      <ul>${g.liste.map((k) => html`<li><button class="kat-zeile-knopf" onClick=${() => oeffne({ art: 'katAendern', name: k.name, zurueck: 'kategorien' })}>
        <span class="kat-zeile-name">${k.name}${k.topf ? html` <small>Topf</small>` : null}${k.hinweis ? html`<small class="kat-zeile-hinweis">${k.hinweis}</small>` : null}</span>
        <span class="kat-zeile-betrag">${m.istUrlaub ? (k.formular ? '' : html`<small>nicht im Formular</small>`) : html`${k.budget ? eur0(k.budget) : '–'}${!k.budget && !k.formular && k.typ !== 'Einnahme' ? html`<small>nicht im Plan</small>` : k.formular ? null : html`<small>nicht im Formular</small>`}`}</span>
        <${Icon} name="chevron" size=${18} />
      </button></li>`)}</ul>
    </section>`)}
  </div>`;
}

// Aus der Liste geöffnet: nach dem Speichern zurück zur Liste, damit man gleich die nächste ändern kann
const danach = (zurueck) => () => (zurueck ? oeffne(zurueck) : schliesse());
export function KatNeuBlatt({ m, zurueck }) {
  return html`<${KategorieFormular} m=${m} fertig=${danach(zurueck)} />`;
}
export function KatAendernBlatt({ m, name, zurueck }) {
  if (!katAenderbar(m, name)) return html`<p class="leise-text">„${name}“ gehört zu den festen Kategorien und lässt sich in der App nicht ändern.</p>`;
  return html`<${KategorieFormular} m=${m} alt=${name} fertig=${danach(zurueck)} />`;
}
