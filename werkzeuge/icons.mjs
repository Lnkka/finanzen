// Erzeugt die PNG-Symbole aus den SVG-Vorlagen (einmalig oder nach Änderung am Logo).
// Aufruf: node werkzeuge/icons.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const ordner = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'icons');
const auftraege = [
  ['logo.svg', 'icon-192.png', 192], ['logo.svg', 'icon-512.png', 512],
  ['maskable.svg', 'maskable-512.png', 512], ['maskable.svg', 'maskable-192.png', 192], ['maskable.svg', 'apple-touch-icon.png', 180],
  ['plus.svg', 'shortcut-plus.png', 96], ['budget.svg', 'shortcut-budget.png', 96]
];
const browser = await chromium.launch();
const seite = await browser.newPage();
for (const [quelle, ziel, groesse] of auftraege) {
  const svg = fs.readFileSync(path.join(ordner, quelle), 'utf8');
  await seite.setViewportSize({ width: groesse, height: groesse });
  await seite.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${groesse}" height="${groesse}" `)}</body></html>`);
  await seite.screenshot({ path: path.join(ordner, ziel), omitBackground: true, clip: { x: 0, y: 0, width: groesse, height: groesse } });
  console.log('erzeugt', ziel);
}
await browser.close();
