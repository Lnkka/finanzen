// Diagramme als schlankes SVG, ohne Fremdbibliothek.
import { html, useState } from './lib.js';
import { useBreite } from './ui.js';
import { eur, eur0, monatKurz, vorzeichen, zahl, plusTage, bmKurz, bmName } from './logic.js';

function schoeneSchritte(max, anzahl = 4) {
  if (!(max > 0)) return { schritt: 1, oben: 1 };
  const roh = max / anzahl;
  const p = Math.pow(10, Math.floor(Math.log10(roh)));
  const f = roh / p;
  const schritt = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  return { schritt, oben: Math.ceil(max / schritt) * schritt };
}

/** Säulen: Ausgaben je Monat nach Priorität, Strich = Einnahmen, Zahl = Ergebnis. */
export function VerlaufChart({ verlauf }) {
  const [ref, breite] = useBreite(640);
  const daten = verlauf.slice(-12);
  const [wahl, setWahl] = useState(null);
  if (!daten.length) return html`<div ref=${ref}></div>`;
  const H = 230, oben = 26, unten = 26, links = 44, rechts = 6;
  const max = Math.max(...daten.map((v) => Math.max(v.einnahmen || 0, v.ausgaben || 0)), 100) * 1.06;
  const { schritt, oben: yMax } = schoeneSchritte(max);
  const y = (v) => oben + (H - oben - unten) * (1 - v / yMax);
  const band = (breite - links - rechts) / daten.length;
  const bw = Math.max(6, Math.min(42, band * 0.62));
  const ticks = [];
  for (let v = 0; v <= yMax + 0.1; v += schritt) ticks.push(v);
  const zeigeErgebnis = band >= 34;
  const jedes = band < 30 ? 2 : 1;
  const aktiv = wahl !== null && daten[wahl] ? wahl : daten.length - 1 - (daten[daten.length - 1].status === 'laufend' && daten.length > 1 ? 1 : 0);
  const a = daten[aktiv];
  return html`<div class="chart" ref=${ref}>
    <svg width=${breite} height=${H} viewBox=${`0 0 ${breite} ${H}`} role="group"
      aria-label=${`Säulendiagramm der letzten ${daten.length} Monate: Ausgaben nach Muss, Wichtig und Wunsch, Strich für die Einnahmen.`}>
      ${ticks.map((v) => html`<g>
        <line x1=${links} x2=${breite - rechts} y1=${y(v)} y2=${y(v)} class="gitter" />
        <text x=${links - 8} y=${y(v) + 4} text-anchor="end" class="achse">${zahl(v)}</text></g>`)}
      ${daten.map((v, i) => {
        const x = links + band * i + (band - bw) / 2;
        let basis = 0;
        const teile = [['muss', v.muss], ['wichtig', v.wichtig], ['wunsch', v.wunsch]].map(([typ, wert]) => {
          const h = Math.max(0, (wert || 0));
          const r = html`<rect x=${x} width=${bw} y=${y(basis + h)} height=${Math.max(0, y(basis) - y(basis + h))} class=${'f-' + typ} />`;
          basis += h;
          return r;
        });
        const top = y(Math.max(v.einnahmen || 0, v.ausgaben || 0));
        return html`<g class=${'saeule' + (v.status === 'laufend' ? ' laufend' : '') + (i === aktiv ? ' aktiv' : '')}
          onClick=${() => setWahl(i)} onMouseEnter=${() => setWahl(i)} tabindex="0" role="button"
          aria-label=${`${bmName(v.monat)}: Ergebnis ${eur0(v.ergebnis)}`}
          onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setWahl(i); } }}>
          <rect x=${links + band * i} y=${oben - 20} width=${band} height=${H - oben - unten + 20} class="treffer" />
          ${teile}
          <line x1=${x - 3} x2=${x + bw + 3} y1=${y(v.einnahmen || 0)} y2=${y(v.einnahmen || 0)} class="einnahme-strich" />
          ${zeigeErgebnis ? html`<text x=${x + bw / 2} y=${top - 6} text-anchor="middle" class=${'ergebnis ' + ((v.ergebnis || 0) < 0 ? 'neg' : 'pos')}>${vorzeichen(v.ergebnis || 0)}</text>` : null}
          ${i % jedes === 0 || i === daten.length - 1 ? html`<text x=${x + bw / 2} y=${H - 8} text-anchor="middle" class="achse">${v.status === 'laufend' ? 'jetzt' : bmKurz(v.monat).replace(/\.?\s\d\d$/, '')}</text>` : null}
        </g>`;
      })}
    </svg>
    ${a ? html`<div class="chart-detail">
      <b>${bmName(a.monat)}${a.status === 'laufend' ? ' (läuft)' : ''}</b>
      <span>Einnahmen <b>${eur0(a.einnahmen)}</b></span>
      <span>Ausgaben <b>${eur0(a.ausgaben)}</b></span>
      <span>Ergebnis <b class=${(a.ergebnis || 0) < 0 ? 'neg' : 'pos'}>${eur0(a.ergebnis)}</b></span>
    </div>` : null}
  </div>`;
}

/** Urlaubskasse nach Plan, ab heutigem Stand. */
export function PlanChart({ plan, ziel, stand, monatStart, urlaubIst = 0 }) {
  const [ref, breite] = useBreite(640);
  const reihen = [];
  let summe = stand;
  for (const r of plan) {
    if (r.monat < monatStart) continue;
    summe += r.monat === monatStart ? Math.max(0, (r.fest || 0) - urlaubIst) : (r.fest || 0);
    reihen.push({ monat: r.monat, wert: summe, fest: r.fest || 0 });
    if (reihen.length >= 18) break;
  }
  if (reihen.length < 2) return html`<div ref=${ref}></div>`;
  const H = 200, oben = 20, unten = 24, links = 48, rechts = 12;
  const max = Math.max(ziel || 0, ...reihen.map((r) => r.wert)) * 1.08;
  const { schritt, oben: yMax } = schoeneSchritte(max);
  const x = (i) => links + (breite - links - rechts) * (i / (reihen.length - 1));
  const y = (v) => oben + (H - oben - unten) * (1 - v / yMax);
  const linie = reihen.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.wert).toFixed(1)}`).join('');
  const flaeche = `${linie}L${x(reihen.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
  const stufen = reihen.map((r, i) => ({ ...r, i })).filter((r) => r.i > 0 && r.fest > reihen[r.i - 1].fest);
  const ticks = [];
  for (let v = 0; v <= yMax + 0.1; v += schritt) ticks.push(v);
  const labelJedes = Math.ceil(reihen.length / Math.max(2, Math.floor((breite - links) / 70)));
  const zielX = ziel > 0 ? reihen.findIndex((r) => r.wert >= ziel) : -1;
  return html`<div class="chart" ref=${ref}>
    <svg width=${breite} height=${H} viewBox=${`0 0 ${breite} ${H}`} role="img" aria-label="Linie: so wächst die Urlaubskasse nach Plan, gestrichelt das Urlaubsziel.">
      <defs><linearGradient id="planVerlauf" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stop-color="var(--sun)" stop-opacity="0.35" /><stop offset="100%" stop-color="var(--sun)" stop-opacity="0.02" />
      </linearGradient></defs>
      ${ticks.map((v) => html`<g><line x1=${links} x2=${breite - rechts} y1=${y(v)} y2=${y(v)} class="gitter" />
        <text x=${links - 8} y=${y(v) + 4} text-anchor="end" class="achse">${zahl(v)}</text></g>`)}
      <path d=${flaeche} fill="url(#planVerlauf)" />
      <path d=${linie} class="plan-linie" />
      ${ziel > 0 && ziel <= yMax ? html`<g>
        <line x1=${links} x2=${breite - rechts} y1=${y(ziel)} y2=${y(ziel)} class="ziel-linie" />
        <text x=${breite - rechts - 2} y=${y(ziel) - 6} text-anchor="end" class="achse stark">Ziel ${eur0(ziel)}</text></g>` : null}
      ${stufen.map((r, k) => {
        // Liegen zwei Stufen dicht beieinander, weicht die erste nach links oben aus und die zweite nach rechts unten
        const eng = (a, b) => a && b && Math.abs(x(a.i) - x(b.i)) < 56;
        const nachEng = eng(r, stufen[k + 1]), vorEng = eng(r, stufen[k - 1]);
        const tx = x(r.i) + (vorEng ? 9 : nachEng ? -7 : 0), ty = y(r.wert) + (vorEng ? 17 : -10);
        return html`<g><circle cx=${x(r.i)} cy=${y(r.wert)} r="4.5" class="plan-punkt" />
        <text x=${tx} y=${ty} text-anchor=${vorEng ? 'start' : nachEng ? 'end' : 'middle'} class="achse stark">+${eur0(r.fest - reihen[r.i - 1].fest)}</text></g>`;
      })}
      ${zielX >= 0 ? html`<circle cx=${x(zielX)} cy=${y(reihen[zielX].wert)} r="6" class="ziel-punkt" />` : null}
      ${reihen.map((r, i) => (i % labelJedes === 0 ? html`<text x=${x(i)} y=${H - 6} text-anchor=${i === 0 ? 'start' : 'middle'} class="achse">${monatKurz(r.monat)}</text>` : null))}
    </svg>
  </div>`;
}

/** Wochenkalender der Pflege-Tage (wie eine Stempelkarte). */
export function Stempelkarte({ kalender }) {
  const namen = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  return html`<div class="stempel" role="img" aria-label="Kalender der letzten Wochen: gefüllte Felder sind Tage, an denen du deine Finanzen gepflegt hast.">
    <div class="stempel-namen">${namen.map((n) => html`<span>${n}</span>`)}</div>
    <div class="stempel-raster">
      ${kalender.map((woche) => html`<div class="stempel-woche">
        ${woche.map((t) => html`<span class=${'stempel-tag' + (t.aktiv ? ' an' : '') + (t.zukunft ? ' zukunft' : '') + (t.heute ? ' heute' : '')} title=${t.iso}></span>`)}
      </div>`)}
    </div>
  </div>`;
}

/** Zahnrad-Abzeichen für den Rang. */
export function Zahnrad({ stufe, groesse = 88 }) {
  const zaehne = 10, ra = 46, ri = 39;
  const pkt = [];
  for (let i = 0; i < zaehne; i++) {
    const a0 = (i / zaehne) * Math.PI * 2;
    const s = Math.PI * 2 / zaehne;
    const w = [a0 - s * 0.28, a0 - s * 0.16, a0 + s * 0.16, a0 + s * 0.28];
    pkt.push([Math.cos(w[0]) * ri, Math.sin(w[0]) * ri], [Math.cos(w[1]) * ra, Math.sin(w[1]) * ra], [Math.cos(w[2]) * ra, Math.sin(w[2]) * ra], [Math.cos(w[3]) * ri, Math.sin(w[3]) * ri]);
  }
  const d = pkt.map((p, i) => `${i ? 'L' : 'M'}${(50 + p[0]).toFixed(2)},${(50 + p[1]).toFixed(2)}`).join('') + 'Z';
  return html`<svg class="zahnrad" width=${groesse} height=${groesse} viewBox="0 0 100 100" role="img" aria-label=${`Rang ${stufe}`}>
    <defs><linearGradient id="zahnradGold" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--sun-2)" /><stop offset="100%" stop-color="var(--sun)" /></linearGradient></defs>
    <path d=${d} fill="url(#zahnradGold)" class="zahnrad-rand" />
    <circle cx="50" cy="50" r="27" class="zahnrad-mitte" />
    <text x="50" y="58" text-anchor="middle" class="zahnrad-zahl">${stufe}</text>
  </svg>`;
}

/** Waagrechter Stapelbalken (Anteile am Einkommen). */
export function Stapel({ teile }) {
  const sichtbar = teile.filter((t) => t.anteil > 0 && t.typ !== 'Übrig');
  const summe = sichtbar.reduce((s, t) => s + t.anteil, 0);
  const faktor = summe > 1 ? 1 / summe : 1;
  return html`<div class="stapel" role="img" aria-label=${teile.map((t) => `${t.typ} ${Math.round(t.anteil * 100)} Prozent`).join(', ')}>
    ${sichtbar.map((t) => html`<span class=${'f-' + t.typ.toLowerCase()} style=${`width:${(t.anteil * faktor * 100).toFixed(2)}%`}></span>`)}
  </div>`;
}

export { schoeneSchritte, eur, plusTage };
