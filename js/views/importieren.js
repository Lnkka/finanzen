// Kontoauszug (CSV von Commerzbank, comdirect oder ING) importieren: Datei wählen, Vorschau prüfen, speichern.
import { html, useState, useMemo, useRef, useEffect } from '../lib.js';
import { importBasis, importieren, navigiere, oeffne, useZustand, setze, bankMerken, kontostandAbgleichen } from '../store.js';
import { Icon, Leer, konfetti } from '../ui.js';
import { eur, eur0, datum, zahlAusEingabe, tageZwischen, zielKategorien } from '../logic.js';
import { plan, gruppen as gruppenVon, fertig, dateiText, BANK_NAME } from '../import.js';
import { Seitenkopf, PRIO_KLASSE, kontoName } from './teile.js';

/** Nur den Kontostand abgleichen, ohne neue Buchungen. vorgabe: aus der Datei (comdirect, ING). */
function KontostandFeld({ m, vorgabe = null }) {
  const [text, setText] = useState(typeof vorgabe === 'number' ? vorgabe.toFixed(2).replace('.', ',') : '');
  const [laeuft, setLaeuft] = useState(false);
  const wert = text.trim() ? zahlAusEingabe(text) : null;
  const falsch = text.trim() !== '' && wert === null;
  // Konto nur auf diesem Gerät: Eine Differenz lässt sich übernehmen, wenn man die fehlende Buchung nicht findet
  const vonHand = m.konto.uebernimmt && !m.letzteBank; // der genannte Stand wird übernommen, nicht verglichen
  const abweichend = m.konto.lokal && !!m.abgleichText && !m.abgleichText.startsWith('stimmt');
  const speichern = async (e, uebernehmen = false) => {
    e.preventDefault();
    if (wert === null || laeuft) return;
    setLaeuft(true);
    try { await kontostandAbgleichen(wert, uebernehmen); setText(''); } catch (x) { /* Hinweis kommt als Toast */ } finally { setLaeuft(false); }
  };
  return html`<section class="karte kontostand-karte">
    <h2 class="karten-titel">${vonHand ? 'Nur den Kontostand übernehmen' : 'Nur den Kontostand abgleichen'}</h2>
    <p class="leise-text">Ohne neue Datei: Trag ein, was die Bank-App gerade anzeigt. ${vonHand ? 'Die App übernimmt diesen Stand.' : m.abgleichText ? `Zuletzt: ${m.abgleichText}.` : ''}</p>
    <form class="kontostand-zeile" onSubmit=${speichern}>
      <input class="eingabe" inputmode="decimal" placeholder="z. B. 412,35" value=${text} onInput=${(e) => setText(e.target.value)} aria-label="Kontostand laut Bank-App" aria-invalid=${falsch} />
      <button class="btn" type="submit" disabled=${wert === null || laeuft}>${laeuft ? 'Prüfe …' : vonHand ? 'Übernehmen' : 'Abgleichen'}</button>
    </form>
    ${abweichend ? html`<button class="text-knopf" disabled=${wert === null || laeuft} onClick=${(e) => speichern(e, true)}>Fehlende Buchung nicht zu finden? Diesen Stand übernehmen<${Icon} name="chevron" size=${16} /></button>` : null}
    ${falsch ? html`<p class="feld-fehler" role="alert">Bitte eine Zahl eingeben, z. B. 412,35 oder -20,00.</p>` : null}
  </section>`;
}

export function Import({ m }) {
  const [schritt, setSchritt] = useState('start'); // start | lesen | vorschau | senden | fertig
  const [p, setP] = useState(null);
  const [wahl, setWahl] = useState({});
  const [konto, setKonto] = useState('');
  const [fehler, setFehler] = useState('');
  const [nochmal, setNochmal] = useState(null); // Datei, die wegen einer Störung noch nicht gelesen ist
  const [ergebnis, setErgebnis] = useState(null);
  const [ziehen, setZiehen] = useState(false);
  const [alleZeigen, setAlleZeigen] = useState(false);
  const eingabe = useRef(null);
  const z = useZustand();
  const meinKonto = useRef(z.konto).current; // zu diesem Konto gehört diese Seite, auch wenn gerade gewechselt wird
  const letzteBank = m.buchungen.find((b) => b.quelle === 'Bank');
  const kontoIndex = z.konten.findIndex((k) => k.id === z.konto);
  const zielName = z.konten.length > 1 ? kontoName(z.konten[kontoIndex], kontoIndex) : '';

  const datei = async (file) => {
    if (!file) return;
    setFehler('');
    setNochmal(null);
    if (file.size > 5 * 1024 * 1024) { setFehler('Die Datei ist zu groß für einen Kontoauszug (über 5 MB).'); return; }
    setSchritt('lesen');
    try {
      const [text, basis] = await Promise.all([dateiText(file), importBasis()]);
      const ergebnisPlan = plan({ text, basis });
      if (ergebnisPlan.fehler) {
        setFehler(ergebnisPlan.fehler === 'nurvorgemerkt'
          ? 'In der Datei stehen nur vorgemerkte Umsätze. Die App übernimmt Buchungen erst, wenn die Bank sie gebucht hat.'
          : 'Das ist kein CSV-Export von Commerzbank, comdirect oder ING. Im Online-Banking unter „Umsätze“ den Zeitraum wählen und als CSV exportieren.');
        setSchritt('start');
        return;
      }
      const startWahl = {};
      for (const g of gruppenVon(ergebnisPlan)) startWahl[g.stichwort] = { kat: '', merken: g.stichwort.length >= 3 };
      setP(ergebnisPlan);
      setWahl(startWahl);
      // comdirect und ING nennen den Kontostand in der Datei: gleich übernehmen
      if (typeof ergebnisPlan.kontostand === 'number') setKonto(ergebnisPlan.kontostand.toFixed(2).replace('.', ','));
      setSchritt('vorschau');
    } catch (e) {
      setFehler(e && e.message ? e.message : 'Die Datei ließ sich nicht lesen.');
      setNochmal(file);
      setSchritt('start');
    }
  };

  // Über „Teilen“ geschickte Datei gleich einlesen
  useEffect(() => {
    if (!z.geteilt || z.geteilt.konto !== meinKonto || schritt === 'lesen' || schritt === 'senden') return;
    const f = z.geteilt.datei;
    setze({ geteilt: null });
    setP(null); setErgebnis(null); setAlleZeigen(false);
    datei(f);
  }, [z.geteilt]);

  const gruppen = useMemo(() => (p ? gruppenVon(p) : []), [p]);
  const kontoWert = konto.trim() ? zahlAusEingabe(konto) : null;
  const kontoFalsch = konto.trim() !== '' && kontoWert === null;

  const speichern = async () => {
    if (kontoFalsch) return;
    const f = fertig(p, wahl);
    setSchritt('senden');
    try {
      const info = await importieren({ zeilen: f.zeilen, zusammen: p.zusammen, regeln: f.regeln, kontostand: kontoWert, zugeordnet: f.zugeordnet });
      bankMerken(p.bank);
      setErgebnis({ ...info, offenGeblieben: f.zeilen.filter((x) => x.kategorie === 'Unbekannt').length });
      setSchritt('fertig');
      if (info.neu) konfetti(0.8);
    } catch (e) {
      setFehler('Der Import wurde nicht gespeichert. Wähl die Datei noch einmal aus: Was schon gespeichert ist, wird übersprungen.');
      setSchritt('vorschau');
    }
  };
  const neuStart = () => { setP(null); setWahl({}); setKonto(''); setErgebnis(null); setFehler(''); setAlleZeigen(false); setSchritt('start'); };

  return html`<div class="seite import">
    <${Seitenkopf} titel="Kontoauszug importieren" unter="CSV-Datei aus dem Online-Banking" zurueck="mehr" />

    ${schritt === 'start' || schritt === 'lesen' ? html`
      <section class="karte">
        <label class=${'ablage' + (ziehen ? ' ziehen' : '') + (schritt === 'lesen' ? ' laeuft' : '')}
          onDragOver=${(e) => { e.preventDefault(); setZiehen(true); }} onDragLeave=${() => setZiehen(false)}
          onDrop=${(e) => { e.preventDefault(); setZiehen(false); datei(e.dataTransfer.files && e.dataTransfer.files[0]); }}>
          <input ref=${eingabe} type="file" accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel" class="sr-only"
            disabled=${schritt === 'lesen'} onChange=${(e) => { datei(e.target.files[0]); e.target.value = ''; }} />
          <span class="ablage-icon">${schritt === 'lesen' ? html`<span class="lader gross" aria-hidden="true"></span>` : html`<${Icon} name="upload" size=${30} />`}</span>
          <b>${schritt === 'lesen' ? 'Lese den Kontoauszug …' : 'CSV-Datei auswählen'}</b>
          <span class="leise-text">${schritt === 'lesen' ? 'Vergleiche mit den vorhandenen Buchungen.' : 'oder hierher ziehen'}</span>
        </label>
        ${fehler ? html`<p class="feld-fehler" role="alert">${fehler}</p>` : null}
        ${nochmal && schritt === 'start' ? html`<button class="btn primaer breit import-nochmal" onClick=${() => datei(nochmal)}><${Icon} name="refresh" size=${18} />Nochmal versuchen mit „${nochmal.name}“</button>` : null}
      </section>
      <section class="karte">
        <h2 class="karten-titel">So bekommst du die Datei</h2>
        <ol class="schritte">
          <li>Im Online-Banking (am PC) das Konto öffnen, dann <b>Umsätze</b>.</li>
          <li>Zeitraum wählen: am besten ${letzteBank ? html`ab dem <b>${datum(letzteBank.datum)}</b> (deine letzte Bankbuchung)` : 'die letzten Wochen'}. Überschneidungen sind kein Problem, doppelte Buchungen werden erkannt.</li>
          <li><b>Exportieren → CSV</b> und die Datei hier auswählen. Das klappt mit Commerzbank, comdirect und ING. Am Handy geht auch: Datei <b>teilen → Finanzen</b>.</li>
        </ol>
        ${letzteBank && tageZwischen(letzteBank.datum, m.heute) > 0 ? html`<p class="hinweis-klein"><${Icon} name="info" size=${16} />Seit der letzten Bankbuchung sind ${tageZwischen(letzteBank.datum, m.heute)} Tage vergangen.</p>` : null}
      </section>
      ${schritt === 'start' ? html`<${KontostandFeld} m=${m} />` : null}` : null}

    ${schritt === 'vorschau' || schritt === 'senden' ? html`
      ${zielName ? html`<p class="import-ziel"><${Icon} name="info" size=${16} /><span>${BANK_NAME[p.bank]}-Auszug · wird in <b>${zielName}</b> importiert</span></p>` : null}
      <div class="kennzahlen">
        <div class="kennzahl"><span>Neu</span><b>${p.neu.length}</b><small>Buchungen</small></div>
        <div class="kennzahl"><span>Schon da</span><b>${p.doppelt}</b><small>werden übersprungen</small></div>
        <div class="kennzahl"><span>Verbunden</span><b>${p.zusammen.length}</b><small>mit deinen Einträgen</small></div>
      </div>
      ${!p.neu.length ? html`<section class="karte"><${Leer} icon="check" titel="Nichts Neues" text=${`Alle ${p.doppelt} Buchungen aus der Datei sind schon da.`}>
          <button class="btn" onClick=${neuStart}>Andere Datei</button></${Leer}></section>
        <${KontostandFeld} m=${m} vorgabe=${p.kontostand} />` : html`
        ${gruppen.length ? html`<section class="karte">
          <h2 class="karten-titel">Unbekannte Empfänger</h2>
          <p class="leise-text">Ordne sie zu. Mit „merken“ erkennt die App sie beim nächsten Mal selbst. Jede Zuordnung bringt 5 Punkte.</p>
          <ul class="unbekannt-liste">${gruppen.map((g) => html`<li class="unbekannt">
            <div class="unbekannt-kopf"><b>${g.name}</b><span>${g.anzahl}× · ${eur(g.summe)}</span></div>
            <div class="unbekannt-wahl">
              <select class="eingabe" value=${(wahl[g.stichwort] || {}).kat || ''} aria-label=${`Kategorie für ${g.name}`}
                onChange=${(e) => setWahl({ ...wahl, [g.stichwort]: { ...(wahl[g.stichwort] || {}), kat: e.target.value } })}>
                <option value="">Später zuordnen</option>
                ${zielKategorien(m, g.summe).map((gr) => html`<optgroup label=${gr.name}>${gr.namen.map((n) => html`<option value=${n}>${n}</option>`)}</optgroup>`)}
              </select>
              ${g.stichwort.length >= 3 ? html`<label class="schalter-zeile klein"><input type="checkbox" checked=${(wahl[g.stichwort] || {}).merken}
                onChange=${(e) => setWahl({ ...wahl, [g.stichwort]: { ...(wahl[g.stichwort] || {}), merken: e.target.checked } })} /><span>merken</span></label>` : null}
            </div>
          </li>`)}</ul>
        </section>` : null}

        <section class="karte">
          <h2 class="karten-titel">Neue Buchungen</h2>
          <ul class="liste kompakt">${(alleZeigen ? p.neu : p.neu.slice(0, 12)).map((n) => {
            const w = n.unbekannt ? wahl[n.stichwort] : null;
            const kat = w && w.kat ? w.kat : n.kategorie;
            const typ = (m.typen || {})[kat] || '';
            return html`<li class="import-zeile">
              <span class=${'punkt f-' + (PRIO_KLASSE[typ] || 'neutral')}></span>
              <span class="import-text"><b>${n.wer}</b><small>${datum(n.datum)} · ${kat === 'Unbekannt' ? 'noch ohne Kategorie' : kat}${n.ausHandy ? ' · dein Eintrag' : ''}</small></span>
              <span class=${'buchung-betrag' + (n.betrag > 0 ? ' pos' : '')}>${eur(n.betrag)}</span>
            </li>`;
          })}</ul>
          ${p.neu.length > 12 && !alleZeigen ? html`<button class="text-knopf" onClick=${() => setAlleZeigen(true)}>Alle ${p.neu.length} zeigen<${Icon} name="chevron" size=${16} /></button>` : null}
        </section>

        <section class="karte">
          <label class="feld">
            <span>Kontostand laut Bank-App heute <small>(optional)</small></span>
            <input class="eingabe" inputmode="decimal" placeholder="z. B. 412,35" value=${konto} onInput=${(e) => setKonto(e.target.value)} aria-invalid=${kontoFalsch} />
          </label>
          ${kontoFalsch ? html`<p class="feld-fehler" role="alert">Bitte eine Zahl eingeben, z. B. 412,35 oder -20,00.</p>`
            : html`<p class="leise-text">${typeof p.kontostand === 'number' ? 'Aus der Datei übernommen. ' : ''}Damit prüft die App, ob eine Buchung fehlt.</p>`}
          ${p.vorgemerkt ? html`<p class="hinweis-klein"><${Icon} name="info" size=${16} />${p.vorgemerkt === 1 ? 'Ein vorgemerkter Umsatz wurde' : p.vorgemerkt + ' vorgemerkte Umsätze wurden'} ausgelassen. Sie kommen beim nächsten Import, wenn die Bank sie gebucht hat. Der Kontostand kann bis dahin leicht abweichen.</p>` : null}
        </section>
        ${fehler ? html`<p class="feld-fehler" role="alert">${fehler}</p>` : null}
        <div class="knopf-reihe">
          <button class="btn primaer gross" disabled=${schritt === 'senden' || kontoFalsch} onClick=${speichern}>
            ${schritt === 'senden' ? html`<span class="lader" aria-hidden="true"></span>Wird gespeichert …` : html`<${Icon} name="check" size=${20} />${p.neu.length} Buchungen importieren<span class="punkte-marke">+50</span>`}
          </button>
          <button class="btn leise" disabled=${schritt === 'senden'} onClick=${neuStart}>Abbrechen</button>
        </div>`}` : null}

    ${schritt === 'fertig' && ergebnis ? html`<section class="karte import-fertig">
      <div class="fertig-icon"><${Icon} name="check" size=${34} /></div>
      <h2>${ergebnis.neu ? `${ergebnis.neu} Buchungen importiert` : 'Nichts Neues gespeichert'}</h2>
      <ul class="fakten">
        ${ergebnis.zusammen ? html`<li><${Icon} name="link" size=${18} />${ergebnis.zusammen} deiner Einträge mit der Bank verbunden</li>` : null}
        ${ergebnis.regeln ? html`<li><${Icon} name="sparkles" size=${18} />${ergebnis.regeln} neue Regeln gemerkt</li>` : null}
        ${ergebnis.doppelt ? html`<li><${Icon} name="copy" size=${18} />${ergebnis.doppelt} schon vorhanden, übersprungen</li>` : null}
        ${ergebnis.punkte ? html`<li class="punkte-zeile"><${Icon} name="trophy" size=${18} /><b>+${ergebnis.punkte} Punkte</b></li>` : null}
      </ul>
      <div class="knopf-reihe">
        ${ergebnis.offenGeblieben ? html`<button class="btn primaer" onClick=${() => oeffne('zuordnen')}>${ergebnis.offenGeblieben} jetzt zuordnen</button>` : null}
        <button class=${'btn' + (ergebnis.offenGeblieben ? '' : ' primaer')} onClick=${() => navigiere('start')}>Zur Übersicht</button>
      </div>
      ${m.abgleichText && !m.abgleichText.startsWith('stimmt') && kontoWert !== null ? html`<p class="wirkung ton-warn"><${Icon} name="alert" size=${18} />
        <span>Der Kontostand passt noch nicht: ${m.abgleichText}. Oft fehlt eine Buchung vor dem gewählten Zeitraum.</span></p>` : null}
    </section>` : null}
  </div>`;
}

export { eur0 };
