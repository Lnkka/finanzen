// Feier-Fenster für neue Abzeichen und Ränge.
import { html, useEffect, useRef } from '../lib.js';
import { feierWeiter } from '../store.js';
import { Icon } from '../ui.js';
import { Zahnrad } from '../charts.js';

export function Feier({ f, mehr }) {
  const knopf = useRef(null);
  useEffect(() => {
    const t = setTimeout(() => knopf.current && knopf.current.focus({ preventScroll: true }), 80);
    const taste = (e) => { if (e.key === 'Escape') feierWeiter(); };
    document.addEventListener('keydown', taste);
    return () => { clearTimeout(t); document.removeEventListener('keydown', taste); };
  }, [f]);
  const rang = f.art === 'rang';
  return html`<div class="feier-huelle" onClick=${(e) => { if (e.target === e.currentTarget) feierWeiter(); }}>
    <section class="feier" role="dialog" aria-modal="true" aria-labelledby="feier-titel" aria-describedby="feier-text" key=${f.art + (f.id || f.stufe)}>
      <div class="feier-strahlen" aria-hidden="true"></div>
      <div class="feier-bild">
        ${rang ? html`<${Zahnrad} stufe=${f.stufe} groesse=${124} />`
          : html`<div class="medaille gross erreicht"><${Icon} name=${f.icon || 'trophy'} size=${46} /></div>`}
      </div>
      <p class="ueberzeile">${rang ? 'Aufgestiegen' : 'Neues Abzeichen'}</p>
      <h2 id="feier-titel">${f.name}</h2>
      <p id="feier-text" class="feier-text">${rang ? `Du hast den Rang ${f.name} erreicht. Jede Pflege bringt dich weiter.` : f.text}</p>
      <button ref=${knopf} class="btn primaer gross" onClick=${feierWeiter}>${mehr ? 'Weiter' : 'Klasse!'}</button>
    </section>
  </div>`;
}
