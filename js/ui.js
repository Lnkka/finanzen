// Gemeinsame Bausteine der Oberfläche.
import { html, useEffect, useRef, useState } from './lib.js';

const PFADE = {
  home: 'M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  wallet: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1 1 0 0 1 1 1v2|M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z|M16 13.5h.01',
  plus: 'M12 5v14|M5 12h14',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0z|M8 6H5v1a3 3 0 0 0 3 3|M16 6h3v1a3 3 0 0 1-3 3|M12 13v4|M9 20h6|M10 17h4',
  grid: 'M5 5h5v5H5z|M14 5h5v5h-5z|M5 14h5v5H5z|M14 14h5v5h-5z',
  flame: 'M12 3s5 4.5 5 9.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12|M18 6 6 18',
  chevron: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  upload: 'M12 15V4|M7.5 8.5 12 4l4.5 4.5|M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3',
  list: 'M9 6h11|M9 12h11|M9 18h11|M4.5 6h.01|M4.5 12h.01|M4.5 18h.01',
  chart: 'M5 20V11|M12 20V5|M19 20v-6|M3 20h18',
  settings: 'M4 7h9|M17 7h3|M4 17h3|M11 17h9|M15 5v4|M9 15v4',
  qr: 'M4 4h6v6H4z|M14 4h6v6h-6z|M4 14h6v6H4z|M14 14h2v2h-2z|M18 14h2|M14 18h2v2|M18 18h2v2h-2z',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6|M20 4v4h-4',
  cloudoff: 'M3 3l18 18|M8.5 8.5A5 5 0 0 0 6 17h11|M10.5 6.2A6 6 0 0 1 18.4 11a3.5 3.5 0 0 1 1.8 6',
  alert: 'M12 4 2.8 19.5h18.4z|M12 10v4|M12 17h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 11v5|M12 8h.01',
  calendar: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z|M4 10h16|M8 3v4|M16 3v4',
  undo: 'M9 8 5 12l4 4|M5 12h9a5 5 0 0 1 0 10h-2',
  trash: 'M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z|M20 20l-4-4',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M12 2v2|M12 20v2|M4.9 4.9l1.4 1.4|M17.7 17.7l1.4 1.4|M2 12h2|M20 12h2|M4.9 19.1l1.4-1.4|M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  auto: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 3v18',
  suitcase: 'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7|M4 8.5A1.5 1.5 0 0 1 5.5 7h13A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z|M9 7v12|M15 7v12',
  coin: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M14.5 9.3A3 3 0 0 0 9.8 12a3 3 0 0 0 4.7 2.7|M8.3 11h4.2|M8.3 13h4.2',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1|M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  pen: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z|M13.5 6.5l4 4',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M12 12h.01',
  scale: 'M12 4v16|M8 20h8|M5 7h14|M5 7l-2.5 6.5a3 3 0 0 0 5 0z|M19 7l-2.5 6.5a3 3 0 0 0 5 0z',
  unlock: 'M7.5 11V8a4.5 4.5 0 0 1 8.7-1.6|M5.5 11h13v9h-13z|M12 14.5v2',
  in: 'M12 4v11|M7.5 10.5 12 15l4.5-4.5|M5 20h14',
  table: 'M4 5h16v14H4z|M4 10h16|M4 15h16|M10 5v14',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6|M12 17h.01',
  'plus-circle': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 8v8|M8 12h8',
  copy: 'M9 9h10v11H9z|M5 15V4h10',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3|M10 16l4-4-4-4|M14 12H4',
  sparkles: 'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z|M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  install: 'M12 3v12|M7.5 10.5 12 15l4.5-4.5|M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  card: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z|M3 10h18|M7 15h3',
  cash: 'M3 7h18v10H3z|M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z|M6 10v.01|M18 14v.01',
  arrowin: 'M7 17 17 7|M8 7h9v9'
};

export function Icon({ name, size = 22, klasse = '', titel }) {
  const d = PFADE[name] || PFADE.info;
  return html`<svg class=${'ic ' + klasse} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden=${titel ? undefined : 'true'} role=${titel ? 'img' : undefined}>
    ${titel ? html`<title>${titel}</title>` : null}
    ${d.split('|').map((p) => html`<path d=${p} />`)}
  </svg>`;
}

export function Pill({ ton = 'neutral', children, klein }) {
  return html`<span class=${`pill ton-${ton}${klein ? ' klein' : ''}`}>${children}</span>`;
}

export function Balken({ anteil, ton = 'brand', markierung, hoehe }) {
  const p = Math.max(0, Math.min(1, anteil || 0)) * 100;
  return html`<div class="balken" style=${hoehe ? `height:${hoehe}px` : ''} role="presentation">
    <span class=${'fuell ton-' + ton} style=${`width:${p.toFixed(1)}%`}></span>
    ${markierung !== undefined ? html`<i class="marke" style=${`left:${(Math.max(0, Math.min(1, markierung)) * 100).toFixed(1)}%`}></i>` : null}
  </div>`;
}

export function Ring({ anteil, groesse = 120, dicke = 12, ton = 'sun', children, label }) {
  const r = (groesse - dicke) / 2;
  const u = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, anteil || 0));
  return html`<div class="ring" style=${`width:${groesse}px;height:${groesse}px`} role="img" aria-label=${label || `${Math.round(p * 100)} Prozent`}>
    <svg width=${groesse} height=${groesse} viewBox=${`0 0 ${groesse} ${groesse}`}>
      <circle cx=${groesse / 2} cy=${groesse / 2} r=${r} fill="none" class="ring-grund" stroke-width=${dicke} />
      ${p > 0 ? html`<circle cx=${groesse / 2} cy=${groesse / 2} r=${r} fill="none" class=${'ring-wert ton-' + ton} stroke-width=${dicke}
        stroke-linecap="round" stroke-dasharray=${`${(u * p).toFixed(2)} ${u.toFixed(2)}`} transform=${`rotate(-90 ${groesse / 2} ${groesse / 2})`} />` : null}
    </svg>
    <div class="ring-mitte">${children}</div>
  </div>`;
}

/** Zahl, die bei Änderung kurz hochzählt. */
export function Zahl({ wert, format, klasse = '' }) {
  const [anzeige, setAnzeige] = useState(wert);
  const vorher = useRef(wert);
  useEffect(() => {
    const von = vorher.current, bis = wert;
    vorher.current = wert;
    if (von === bis || typeof von !== 'number' || typeof bis !== 'number' || ruhigeBewegung()) { setAnzeige(bis); return; }
    const start = performance.now(), dauer = 450;
    let id;
    const schritt = (t) => {
      const x = Math.min(1, (t - start) / dauer);
      const e = 1 - Math.pow(1 - x, 3);
      setAnzeige(von + (bis - von) * e);
      if (x < 1) id = requestAnimationFrame(schritt);
    };
    id = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(id);
  }, [wert]);
  return html`<span class=${'zahl ' + klasse}>${format(anzeige)}</span>`;
}

export const ruhigeBewegung = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Unteres Blatt (Handy) bzw. Dialog (PC). */
export function Blatt({ titel, schliessen, children, breit, klasse = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const vorher = document.activeElement;
    const el = ref.current;
    const fokus = el && el.querySelector('[data-autofokus]');
    if (fokus) setTimeout(() => fokus.focus({ preventScroll: true }), 60);
    else if (el) el.focus({ preventScroll: true });
    const taste = (e) => { if (e.key === 'Escape') { e.stopPropagation(); schliessen(); } };
    document.addEventListener('keydown', taste);
    document.body.classList.add('gesperrt');
    return () => {
      document.removeEventListener('keydown', taste);
      document.body.classList.remove('gesperrt');
      if (vorher && vorher.focus) vorher.focus({ preventScroll: true });
    };
  }, []);
  return html`<div class="blatt-huelle" onClick=${(e) => { if (e.target === e.currentTarget) schliessen(); }}>
    <section class=${`blatt${breit ? ' breit' : ''} ${klasse}`} role="dialog" aria-modal="true" aria-label=${titel} tabindex="-1" ref=${ref}>
      <div class="blatt-griff" aria-hidden="true"></div>
      <header class="blatt-kopf">
        <h2>${titel}</h2>
        <button class="knopf-rund" onClick=${schliessen} aria-label="Schließen"><${Icon} name="x" /></button>
      </header>
      <div class="blatt-inhalt">${children}</div>
    </section>
  </div>`;
}

export function Leer({ icon = 'sparkles', titel, text, children }) {
  return html`<div class="leer"><div class="leer-icon"><${Icon} name=${icon} size=${28} /></div>
    <p class="leer-titel">${titel}</p>${text ? html`<p class="leer-text">${text}</p>` : null}${children}</div>`;
}

/** Kurzer Konfetti-Regen. Schont Menschen, die Bewegung reduziert haben. */
export function konfetti(stark = 1) {
  if (ruhigeBewegung() || typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  c.className = 'konfetti';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const farben = ['--sun', '--brand', '--wunsch', '--wichtig', '--muss', '--good'].map((v) => css.getPropertyValue(v).trim() || '#f59e0b');
  const teile = Array.from({ length: Math.round(110 * stark) }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.3, y: innerHeight * 0.38,
    vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 12 - 4, g: 0.32 + Math.random() * 0.12,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
    f: farben[Math.floor(Math.random() * farben.length)]
  }));
  const start = performance.now();
  const schritt = (t) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of teile) {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.f;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1); ctx.restore();
    }
    if (t - start < 2600) requestAnimationFrame(schritt); else c.remove();
  };
  requestAnimationFrame(schritt);
}

export function vibriere(ms = 12) {
  // Vor der ersten Berührung erlaubt der Browser kein Vibrieren
  try { if (navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { /* nicht unterstützt */ }
}

/** Misst die Breite eines Elements (für Diagramme). */
export function useBreite(standard = 600) {
  const ref = useRef(null);
  const [breite, setBreite] = useState(standard);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const messen = () => { const w = el.clientWidth; if (w > 0) setBreite(w); };
    messen();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(messen);
      ro.observe(el);
      return () => ro.disconnect();
    }
    addEventListener('resize', messen);
    return () => removeEventListener('resize', messen);
  }, []);
  return [ref, breite];
}
