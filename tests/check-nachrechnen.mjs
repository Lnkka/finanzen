import fs from 'node:fs';
import { Tabelle } from './gas-mock.mjs';
import { nachrechnen } from './nachrechnen.mjs';
const json = JSON.parse(fs.readFileSync(new URL('./fixtures/tabelle.json', import.meta.url)));
const orig = new Tabelle(JSON.parse(JSON.stringify(json)), 'x');
const neu = new Tabelle(JSON.parse(JSON.stringify(json)), 'x');
// Die Datei wurde am 19./20.12. erzeugt; Budgetmonat 23.11.–22.12.
const info = nachrechnen(neu, '2026-12-20');
console.log(info);
const a = orig.getSheetByName('Export').z, b = neu.getSheetByName('Export').z;
let diffs = 0;
for (let r = 0; r < 34; r++) for (let c = 0; c < 30; c++) {
  const x = a[r] ? a[r][c] : '', y = b[r] ? b[r][c] : '';
  const nx = typeof x === 'number' ? Math.round(x * 100) / 100 : x, ny = typeof y === 'number' ? Math.round(y * 100) / 100 : y;
  const sx = nx instanceof Date ? nx.toISOString() : JSON.stringify(nx ?? ''), sy = ny instanceof Date ? ny.toISOString() : JSON.stringify(ny ?? '');
  if (sx !== sy && !(['heute', 'tage_rest', 'pro_tag'].includes(a[r][0]) && c < 3)) { diffs++; if (diffs < 25) console.log('DIFF r', r, 'c', c, a[r][0] || '', sx, '→', sy); }
}
console.log('Abweichungen:', diffs);
