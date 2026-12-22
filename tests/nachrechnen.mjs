// Rechnet die Formeln der Tabelle (Blätter Berechnung, Verlauf, Töpfe, Export) für Tests nach.
// In der echten Tabelle macht das Google selbst. Hier sorgt es dafür, dass der Test-Server nach
// einem Eintrag dieselben Zahlen liefert, die die echte Tabelle liefern würde.
import { formatDate, mitternacht } from './gas-mock.mjs';

const TZ = 'Europe/Berlin';
const iso = (d) => (d instanceof Date ? formatDate(d, TZ, 'yyyy-MM-dd') : (d || ''));
const zahl = (v) => (typeof v === 'number' ? v : 0);
const r2 = (n) => Math.round(n * 100) / 100;
const PRIO = ['Muss', 'Wichtig', 'Wunsch', 'Sparen', 'Prüfen'];

function bmStart(heute, S) {
  const [y, m, d] = heute.split('-').map(Number);
  const t = d >= S ? new Date(Date.UTC(y, m - 1, S)) : new Date(Date.UTC(y, m - 2, S));
  return t.toISOString().slice(0, 10);
}
const plusMonat = (isoStr, n) => { const [y, m, d] = isoStr.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, d)).toISOString().slice(0, 10); };
const tageZw = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function nachrechnen(tab, heute) {
  const E = tab.getSheetByName('Einstellungen').z;
  const S = zahl(E[1][1]) || 23;
  const startDatum = iso(E[2][1]);
  const startKonto = zahl(E[3][1]);
  const sockel = zahl(E[4][1]);
  const bankKonto = zahl(E[7][1]);
  const planStart = iso(E[10][1]);
  const ziel = zahl(E[8][1]);
  // Wie Einstellungen!B7: Kam das Übergangsgeld für den nächsten Monat schon, hat er begonnen
  let bm = bmStart(heute, S);
  {
    const naechster = plusMonat(bm, 1);
    const B = tab.getSheetByName('Buchungen').z.slice(1);
    if (B.some((z) => z[4] === 'Übergangsgeld' && iso(z[7]) === naechster && iso(z[0]) <= heute && zahl(z[1]) > 0)) bm = naechster;
  }
  const bis = plusMonat(bm, 1);
  const ende = new Date(Date.parse(bis) - 86400000).toISOString().slice(0, 10);
  const plan = bm >= planStart;

  const kats = tab.getSheetByName('Kategorien').z.slice(1, 51)
    .map((z, i) => ({ name: String(z[0] || '').trim(), typ: String(z[1] || '').trim(), topf: String(z[2] || ''), budgetPlan: zahl(z[3]), reihenfolge: z[4], zeile: i + 2 }))
    .filter((k) => k.name);
  const buch = tab.getSheetByName('Buchungen').z.slice(1).filter((z) => z.some((v) => v !== '' && v != null))
    .map((z) => ({ datum: iso(z[0]), betrag: zahl(z[1]), kategorie: String(z[4] || ''), quelle: String(z[5] || ''), status: String(z[6] || ''), bm: iso(z[7]), zaehlt: String(z[8] || '') }));

  // Berechnung: Kategorien im Budgetmonat
  const zeilen = kats.map((k) => {
    const vz = k.typ === 'Einnahme' ? 1 : -1;
    const ist = r2(vz * buch.filter((b) => b.kategorie === k.name && b.bm === bm && b.zaehlt === 'Ja').reduce((s, b) => s + b.betrag, 0));
    const budget = plan ? k.budgetPlan : 0;
    const ign = k.typ === 'Einnahme' || k.typ === 'Ignorieren';
    const rest = ign || !plan ? '' : r2(budget - ist);
    let status = '';
    if (!ign) {
      if (k.typ === 'Prüfen') status = ist !== 0 ? 'zuordnen' : '';
      else if (!plan) status = '';
      else if (k.topf === 'Ja') status = 'Topf';
      else if (budget === 0 && Math.abs(ist) < 0.005) status = '';
      else if (budget === 0 && ist > 0.005) status = 'ungeplant';
      else if (ist > budget + 0.005) status = 'drüber';
      else if (budget > 0 && ist >= budget - 0.005) status = 'erreicht';
      else if (ist > 0.85 * budget) status = 'knapp';
      else status = 'im Rahmen';
    }
    const bar = r2(-buch.filter((b) => b.kategorie === k.name && b.bm === bm && b.status === 'bar').reduce((s, b) => s + b.betrag, 0));
    const verplant = ign ? 0 : (k.topf === 'Ja' && plan ? budget : Math.max(budget, ist));
    const restVar = (k.typ === 'Wichtig' || k.typ === 'Wunsch') && k.topf !== 'Ja' ? Math.max(0, budget - ist) : 0;
    const zeigen = ['Muss', 'Wichtig', 'Wunsch', 'Sparen'].includes(k.typ) || (k.typ === 'Prüfen' && ist !== 0);
    const sort = zeigen ? (PRIO.indexOf(k.typ) + 1) * 1000 + k.zeile : null;
    const fortschritt = sort === null ? 0 : (budget === 0 || !plan ? (ist > 0 ? 1 : 0) : Math.min(1, Math.max(0, ist / budget)));
    return { ...k, ist, budget, rest, status, bar, verplant, restVar, sort, fortschritt };
  });
  const summe = (f) => r2(zeilen.filter(f).reduce((s, z) => s + z.ist, 0));
  const einnahmen = summe((z) => z.typ === 'Einnahme');
  const einnahmenPlan = r2(zeilen.filter((z) => z.typ === 'Einnahme').reduce((s, z) => s + z.budget, 0));
  const prio = Object.fromEntries(['Muss', 'Wichtig', 'Wunsch', 'Sparen'].map((t) => [t, summe((z) => z.typ === t)]));
  const ausgaben = r2(prio.Muss + prio.Wichtig + prio.Wunsch + summe((z) => z.typ === 'Prüfen'));
  const ergebnis = r2(einnahmen - ausgaben - prio.Sparen);
  const einnahmenErw = zeilen.filter((z) => z.typ === 'Einnahme').reduce((s, z) => s + Math.max(z.ist, z.budget), 0);
  const frei = r2(einnahmenErw - zeilen.reduce((s, z) => s + z.verplant, 0));
  const variabelRest = r2(zeilen.reduce((s, z) => s + z.restVar, 0));
  const tageRest = Math.max(0, tageZw(heute, ende) + 1);
  const kontoBank = r2(startKonto + buch.filter((b) => b.quelle === 'Bank' && b.datum > startDatum).reduce((s, b) => s + b.betrag, 0));
  const kontostand = r2(kontoBank + buch.filter((b) => b.status === 'offen').reduce((s, b) => s + b.betrag, 0));
  const abgleichText = Math.abs(kontoBank - bankKonto) < 0.01 ? 'stimmt mit der Bank überein' : 'Differenz zur Bank: ' + (kontoBank - bankKonto).toFixed(2) + ' €';

  // Töpfe
  const toepfe = tab.getSheetByName('Töpfe').z;
  for (const r of [3, 4, 5]) {
    const name = toepfe[r] && toepfe[r][0];
    if (!name) continue;
    const kat = zeilen.find((z) => z.name === name);
    const monatlich = kat ? kat.budgetPlan : 0;
    const start = iso(toepfe[r][2]);
    const monate = Math.max(0, (Number(bm.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(bm.slice(5, 7)) - Number(start.slice(5, 7)) + 1);
    const eingezahlt = monatlich * monate;
    const ausgegeben = r2(-buch.filter((b) => b.kategorie === name && b.bm >= start && b.zaehlt === 'Ja').reduce((s, b) => s + b.betrag, 0));
    Object.assign(toepfe[r], { 1: monatlich, 4: monate, 5: eingezahlt, 6: ausgegeben, 7: r2(zahl(toepfe[r][3]) + eingezahlt - ausgegeben) });
  }
  const urlaubskasse = r2(buch.filter((b) => b.kategorie === 'Urlaubskasse').reduce((s, b) => s - b.betrag, 0));

  // Export: Kennzahlen (A:C)
  const ex = tab.getSheetByName('Export');
  const setzeKz = (key, wert, text) => {
    const r = ex.z.findIndex((z) => z[0] === key);
    if (r < 0) return;
    if (wert !== undefined) ex.z[r][1] = wert;
    if (text !== undefined) ex.z[r][2] = text;
  };
  setzeKz('monat_start', undefined, bm);
  setzeKz('monat_ende', undefined, ende);
  setzeKz('tage_rest', tageRest);
  setzeKz('plan_aktiv', undefined, plan ? 'ja' : 'nein');
  setzeKz('kontostand', kontostand);
  setzeKz('kontostand_bank', bankKonto, abgleichText);
  setzeKz('abgleich_datum', undefined, iso(E[7][2]));
  setzeKz('einnahmen', einnahmen);
  setzeKz('einnahmen_plan', einnahmenPlan);
  setzeKz('ausgaben', ausgaben);
  setzeKz('urlaub_ist', prio.Sparen);
  setzeKz('ergebnis', ergebnis);
  setzeKz('frei', frei);
  setzeKz('variabel_rest', variabelRest);
  setzeKz('pro_tag', tageRest <= 0 ? 0 : (plan ? variabelRest / tageRest : frei / tageRest));
  setzeKz('urlaubskasse', urlaubskasse);
  setzeKz('urlaub_ziel', ziel);
  setzeKz('sockel', sockel);
  setzeKz('offene_handy', buch.filter((b) => b.status === 'offen').length);
  setzeKz('unbekannt', buch.filter((b) => b.kategorie === 'Unbekannt').length);
  setzeKz('prio_muss', prio.Muss);
  setzeKz('prio_wichtig', prio.Wichtig);
  setzeKz('prio_wunsch', prio.Wunsch);
  setzeKz('prio_sparen', prio.Sparen);
  setzeKz('heute', undefined, heute);
  {
    const tage = tab.getSheetByName('Buchungen').z.slice(1).filter((z) => z[4] === 'Übergangsgeld' && iso(z[7]) === bm && zahl(z[1]) > 0).map((z) => iso(z[0])).sort();
    setzeKz('monat_beginn', undefined, tage.length && tage[0] < bm ? tage[0] : bm);
  }

  // Export: Kategorien (E:N)
  const gezeigt = zeilen.filter((z) => z.sort !== null).sort((a, b) => a.sort - b.sort);
  for (let r = 1; r < 60; r++) {
    while (ex.z.length <= r) ex.z.push([]);
    const z = gezeigt[r - 1];
    const werte = z ? [z.name, z.typ, z.topf, z.budget, z.ist, z.rest, z.status, z.bar, z.fortschritt, z.budgetPlan] : Array(10).fill('');
    werte.forEach((v, j) => { while (ex.z[r].length <= 4 + j) ex.z[r].push(''); ex.z[r][4 + j] = v; });
  }

  // Export: Verlauf (O:X) und Monatsabschluss
  const ma = tab.getSheetByName('Monatsabschluss').z;
  for (let r = 1; r <= 24; r++) {
    const monat = ex.z[r][14];
    if (!monat) continue;
    const proTyp = (typ) => r2(kats.filter((k) => k.typ === typ).reduce((s, k) => {
      const vz = typ === 'Einnahme' ? 1 : -1;
      return s + vz * buch.filter((b) => b.kategorie === k.name && b.bm === monat && b.zaehlt === 'Ja').reduce((t, b) => t + b.betrag, 0);
    }, 0));
    const ein = proTyp('Einnahme'), mu = proTyp('Muss'), wi = proTyp('Wichtig'), wu = proTyp('Wunsch'), sp = proTyp('Sparen'), pr = proTyp('Prüfen');
    const aus = r2(mu + wi + wu + pr);
    Object.assign(ex.z[r], { 15: ein, 16: aus, 17: mu, 18: wi, 19: wu, 20: sp, 21: r2(ein - aus) });
    ex.z[r][22] = monat < '2026-01-23' ? 'aus' : monat < bm ? 'fertig' : monat === bm ? 'laufend' : 'aus';
    const zeile = ma.find((x) => iso(x[0]) === monat);
    if (zeile) {
      Object.assign(zeile, { 2: ein, 3: aus, 4: r2(ein - aus), 5: sp });
      if (typeof zeile[6] === 'number') zeile[8] = Math.max(0, zeile[6] - zahl(zeile[7]));
    }
  }

  // Export: Kategorien fürs Formular (AT:AV), sortiert nach Reihenfolge
  const formular = kats.filter((k) => k.reihenfolge !== '' && k.reihenfolge !== null && k.reihenfolge !== undefined)
    .sort((a, b) => zahl(a.reihenfolge) - zahl(b.reihenfolge));
  for (let r = 1; r < 41; r++) {
    while (ex.z.length <= r) ex.z.push([]);
    const k = formular[r - 1];
    const werte = k ? [k.name, k.typ, zahl(k.reihenfolge)] : ['', '', ''];
    werte.forEach((v, j) => { while (ex.z[r].length <= 45 + j) ex.z[r].push(''); ex.z[r][45 + j] = v; });
  }

  // Export: Töpfe (Z30:AD33)
  for (let i = 0; i < 3; i++) {
    const t = toepfe[3 + i];
    if (!t || !t[0]) continue;
    const r = 30 + i;
    Object.assign(ex.z[r], { 25: t[0], 26: t[1], 27: t[5], 28: t[6], 29: t[7] });
  }
  return { bm, plan, frei, kontostand, einnahmen, ausgaben };
}

export { mitternacht };
