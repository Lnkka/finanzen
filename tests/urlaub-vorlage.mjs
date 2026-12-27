// Macht aus der Testtabelle ein leeres Urlaubskonto. Erfundene Namen.
export function urlaubskonto(fix) {
  const e = fix.Einstellungen;
  while (e.length < 16) e.push([]);
  e[1][1] = 1; e[2][1] = { d: '2020-01-01' }; e[3][1] = 0; e[4][1] = 0; e[5][1] = 0;
  e[7] = ['Kontostand laut Bank (letzter Abgleich)', '', '']; e[8][1] = ''; e[10][1] = { d: '2099-01-01' };
  e[12] = ['Name des Kontos', 'Urlaub']; e[13] = ['Art des Kontos (privat, haushalt oder urlaub)', 'urlaub'];
  e[14] = ['Einnahme, mit der der Monat beginnt', '']; e[15] = ['Einnahme im Voraus', '', ''];
  const kat = [['Von Alex', 'Einnahme', 30], ['Von Kim', 'Einnahme', 31], ['Zinsen', 'Einnahme', 32], ['Unterkunft', 'Wunsch', 1], ['Anreise', 'Wunsch', 2], ['Essen & Trinken', 'Wunsch', 3]]
    .map(([n, t, r]) => [n, t, 'Nein', 0, r, '']);
  kat.push(['Unbekannt', 'Prüfen', 'Nein', 0, '', '']);
  fix.Kategorien = [fix.Kategorien[0], ...kat];
  while (fix.Kategorien.length < 54) fix.Kategorien.push(['', '', '', '', '', '']);
  fix.Buchungen = [fix.Buchungen[0]];
  fix.Regeln = [fix.Regeln[0], ['alex beispiel', 'Von Alex'], ['kim beispiel', 'Von Kim']];
  for (let r = 3; r < 9; r++) if (fix.Raten[r]) fix.Raten[r] = ['', '', '', '', '', ''];
  for (let r = 3; r < 6; r++) if (fix['Töpfe'][r]) fix['Töpfe'][r][0] = '';
  // Budgetmonate beginnen am 1.
  for (const v of fix.Verlauf[2]) if (v && v.d) v.d = v.d.slice(0, 8) + '01';
  for (const z of fix.Export) if (/^\d{4}-/.test(z[14])) z[14] = z[14].slice(0, 8) + '01';
  delete fix['Aktivität'];
}
