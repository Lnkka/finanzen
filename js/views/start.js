// Startbildschirm: das Wichtigste für heute.
import { UrlaubHeld, Einzahlungen } from './urlaub.js';
import { html, useState } from '../lib.js';
import { oeffne, navigiere, abhaken, abschliessen, zustand } from '../store.js';
import { Icon, Balken, Zahl } from '../ui.js';
import { eur, eur0, datumLang, gruss, datumKurz, datum, wannText, zahlAusEingabe, monatName, tageZwischen, plusTage, bmEnde, bmName, bmKurz, vorzeichen } from '../logic.js';
import { BuchungZeile } from './teile.js';

export function Start({ m }) {
  const sp = m.spiel;
  return html`<div class="seite start">
    <header class="seitenkopf start-kopf">
      <div class="seitenkopf-text">
        <p class="ueberzeile">${gruss()}</p>
        <h1>${datumLang(m.heute)}</h1>
      </div>
      <div class="kopf-chips">
        ${m.istUrlaub ? null : html`<button class=${'chip chip-serie' + (sp.serie.heuteDabei ? ' an' : '')} onClick=${() => navigiere('ziele')} aria-label=${`Pflege-Serie: ${sp.serie.tage} Tage`}>
          <${Icon} name="flame" size=${17} /><b>${sp.serie.tage}</b>
        </button>`}
        <button class="chip chip-rang" onClick=${() => navigiere('ziele')} aria-label=${`Rang ${sp.rang.name} mit ${sp.xp} Punkten`}>
          <${Icon} name="gear" size=${17} /><b>${sp.rang.name}</b>
        </button>
      </div>
    </header>
    ${m.istUrlaub ? html`<div class="start-raster">
      <div class="start-haupt"><${UrlaubHeld} m=${m} /><${Einzahlungen} m=${m} /></div>
      <div class="start-seite">${m.hinweise.length ? html`<${Hinweise} m=${m} />` : null}<${Zuletzt} m=${m} /></div>
    </div>` : html`<div class="start-raster">
      <div class="start-haupt">
        ${m.hatUrlaub && m.planAktiv ? html`<${HeldBudget} m=${m} />` : html`<${Held} m=${m} />`}
        <${Mission} m=${m} />
        ${m.hatUrlaub && m.planAktiv ? html`<${UntermStrich} m=${m} />` : null}
        ${m.abschluss ? html`<${AbschlussKarte} m=${m} key=${m.abschluss.monat} />` : null}
        <${Hinweise} m=${m} />
      </div>
      <div class="start-seite">
        ${m.hatUrlaub ? html`<${UrlaubMini} m=${m} />` : html`<${Eingaenge} m=${m} />`}
        <${Termine} m=${m} />
        <${Zuletzt} m=${m} />
      </div>
    </div>`}
  </div>`;
}

// Eigenes Konto: Was ist unterm Strich jetzt noch da, und wie viel ist es im ganzen Monat?
function HeldBudget({ m }) {
  const b = m.budget;
  const vorbei = m.alltag.monatVorbei;
  const minus = b.jetzt < 0;
  return html`<section class="held" aria-labelledby="held-titel">
    <div class="held-glanz" aria-hidden="true"></div>
    <p class="held-label" id="held-titel">Unterm Strich jetzt noch da</p>
    <p class=${'held-zahl' + (minus ? ' neg' : '')}><${Zahl} wert=${b.jetzt} format=${eur0} /></p>
    <p class="held-sub">von <b class="held-monat">${eur0(b.monat)}</b> im Monat · ${m.tageRest === 1 ? 'letzter Tag' : `noch ${m.tageRest} Tage`} bis ${datumKurz(m.monatEnde)}${minus ? html`<br />Das Budget ist überzogen, jetzt nur noch das Nötigste.` : null}</p>
    <${BankAlt} m=${m} />
    <div class="held-tempo">
      <div class="tempo-zeile"><span>Monat vorbei</span><${Balken} anteil=${vorbei} ton="hell" /><b>${Math.round(vorbei * 100)} %</b></div>
      <div class="tempo-zeile"><span>Budget verbraucht</span><${Balken} anteil=${b.anteil} ton=${b.anteil > vorbei + 0.08 ? 'warn-hell' : 'hell'} /><b>${Math.round(b.anteil * 100)} %</b></div>
    </div>
    <button class="held-hinweis held-rechnung" onClick=${() => navigiere('budget')}>So wird gerechnet<${Icon} name="chevron" size=${15} /></button>
    <div class="held-fuss">
      <div><span>Kontostand</span><b><${Zahl} wert=${m.kontostand} format=${eur} /></b></div>
      <div><span>Heute drin fürs Alltägliche</span><b><${Zahl} wert=${Math.max(0, m.alltag.proTag)} format=${eur0} /></b></div>
    </div>
  </section>`;
}

function BankAlt({ m }) {
  if (!m.letzteBank || tageZwischen(m.letzteBank, m.heute) <= 10) return null;
  return html`<button class="held-hinweis" onClick=${() => navigiere('import')}>
    <${Icon} name="info" size=${15} />Bankdaten nur bis ${datumKurz(m.letzteBank)} · Kontoauszug importieren</button>`;
}

function Held({ m }) {
  const a = m.alltag;
  const ueber = a.rest < 0;
  const vorEinplan = !m.planAktiv;
  const zuSchnell = a.verbraucht > a.monatVorbei + 0.08;
  return html`<section class="held" aria-labelledby="held-titel">
    <div class="held-glanz" aria-hidden="true"></div>
    <p class="held-label" id="held-titel">${vorEinplan ? 'Pro Tag bis zum Geldeingang' : 'Heute drin'}</p>
    <p class="held-zahl"><${Zahl} wert=${Math.max(0, a.proTag)} format=${eur0} /></p>
    <p class="held-sub">${ueber
      ? html`Alltagsbudget um <b>${eur0(-a.rest)}</b> überzogen. Bis ${datumKurz(m.monatEnde)} nur noch das Nötigste.`
      : vorEinplan ? html`Noch ${m.tageRest} Tage bis ${datumKurz(m.monatEnde)}`
        : html`Fürs Alltägliche noch <b>${eur0(a.rest)}</b> bis ${datumKurz(m.monatEnde)} · ${m.tageRest} ${m.tageRest === 1 ? 'Tag' : 'Tage'}`}</p>
    <${BankAlt} m=${m} />
    ${vorEinplan ? null : html`<div class="held-tempo">
      <div class="tempo-zeile"><span>Monat vorbei</span><${Balken} anteil=${a.monatVorbei} ton="hell" /><b>${Math.round(a.monatVorbei * 100)} %</b></div>
      <div class="tempo-zeile"><span>Budget verbraucht</span><${Balken} anteil=${a.verbraucht} ton=${zuSchnell ? 'warn-hell' : 'hell'} /><b>${Math.round(a.verbraucht * 100)} %</b></div>
    </div>`}
    <div class="held-fuss">
      <div><span>Kontostand</span><b><${Zahl} wert=${m.kontostand} format=${eur} /></b></div>
      ${vorEinplan ? html`<div><span>Dein Plan startet am</span><b>${datumKurz(plusTage(m.monatEnde, 1))}</b></div>`
        : html`<div><span>Puffer im Plan</span><b class=${m.frei < 0 ? 'neg' : ''}><${Zahl} wert=${m.frei} format=${eur} /></b></div>`}
    </div>
  </section>`;
}

function Mission({ m }) {
  const s = m.spiel.serie;
  const tage = (n) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;
  if (s.heuteDabei) {
    return html`<section class="karte mission erledigt">
      <div class="mission-icon"><${Icon} name="flame" size=${26} /></div>
      <div class="mission-text">
        <h2>Serie gesichert: ${tage(s.tage)}</h2>
        <p>Heute ${m.spiel.heutePunkte} Punkte gesammelt. Jede weitere Ausgabe bringt 10 Punkte.</p>
      </div>
      <button class="btn leise" onClick=${() => oeffne('eintragen')}><${Icon} name="plus" size=${18} />Eintragen</button>
    </section>`;
  }
  return html`<section class="karte mission">
    <div class="mission-icon"><${Icon} name="flame" size=${26} /></div>
    <div class="mission-text">
      <h2>${s.tage ? `Halte deine Serie: ${tage(s.tage)}` : 'Starte deine Pflege-Serie'}</h2>
      <p>Trag ein, was du heute ausgegeben hast. War nichts, hake den Tag einfach ab.</p>
    </div>
    <div class="mission-knoepfe">
      <button class="btn primaer" onClick=${() => oeffne('eintragen')}><${Icon} name="plus" size=${18} />Ausgabe</button>
      <button class="btn" onClick=${() => abhaken().catch(() => {})}><${Icon} name="check" size=${18} />Tag abhaken</button>
    </div>
  </section>`;
}

function AbschlussKarte({ m }) {
  const a = m.abschluss;
  // Sind die Bankdaten alt, stimmt der errechnete Kontostand nicht mehr: dann nichts vorschlagen
  const veraltet = !!m.letzteBank && tageZwischen(m.letzteBank, m.heute) > 10;
  // Solange nichts getippt ist, folgt das Feld dem errechneten Stand (auch wenn die Zahlen erst nachladen)
  const [eingabe, setText] = useState(null);
  const text = eingabe !== null ? eingabe : veraltet ? '' : String(Math.round((a.vorschlag || 0) * 100) / 100).replace('.', ',');
  const [laeuft, setLaeuft] = useState(false);
  const wert = zahlAusEingabe(text);
  const vorab = a.vorab || 0;
  const bereinigt = wert === null ? null : Math.round((wert - vorab) * 100) / 100;
  const extra = bereinigt === null ? 0 : Math.max(0, Math.round((bereinigt - a.sockel) * 100) / 100);
  const speichern = async () => {
    if (wert === null) return;
    setLaeuft(true);
    try { await abschliessen(a.monat, bereinigt); } catch (e) { /* Hinweis kommt als Toast */ } finally { setLaeuft(false); }
  };
  return html`<section class="karte abschluss-karte">
    <div class="karten-kopf"><${Icon} name="calendar" /><h2>Monatsabschluss ${monatName(a.bis)}</h2></div>
    <p class="leise-text">${a.frueh ? `Dein Geld ist am ${datumKurz(m.monatBeginn)} gekommen. Damit ist der alte Budgetmonat zu Ende und der neue hat begonnen. ` : a.spaet ? `Der Budgetmonat ist am ${datum(a.bis)} zu Ende gegangen. ` : `Der Budgetmonat endet ${wannText(a.bis, m.heute)} (${datum(a.bis)}). `}${m.hatUrlaub ? `Trag deinen Kontostand ein. Was über dem Sockel von ${eur0(a.sockel)} liegt, kommt zusätzlich in die Urlaubskasse.` : 'Trag den Kontostand ein. Damit ist der Monat festgehalten und im Verlauf vergleichbar.'}</p>
    ${veraltet ? html`<button class="hinweis ton-warn abschluss-erst" onClick=${() => navigiere('import')}>
      <${Icon} name="upload" size=${18} />
      <span class="hinweis-text"><b>Erst den Kontoauszug importieren.</b> Die Bankdaten reichen nur bis ${datumKurz(m.letzteBank)}, sonst fehlen im Abschluss Einnahmen und Ausgaben.</span>
      <${Icon} name="chevron" size=${16} />
    </button>` : null}
    <div class="abschluss-zeile">
      <label class="feld">
        <span>Kontostand laut Bank-App</span>
        <input class="eingabe" inputmode="decimal" id="abschluss-kontostand" placeholder="z. B. 312,40" value=${text} onInput=${(e) => setText(e.target.value)} />
      </label>
      ${m.hatUrlaub ? html`<div class="abschluss-extra"><span>Extra in die Urlaubskasse</span><b>${eur(extra)}</b></div>` : null}
    </div>
    ${vorab !== 0 && bereinigt !== null ? html`<p class="hinweis-klein abschluss-vorab"><${Icon} name="info" size=${16} />
      <span>Seit dem Geldeingang ${vorab > 0 ? 'sind unterm Strich' : 'sind schon'} <b>${eur(Math.abs(vorab))}</b> ${vorab > 0 ? 'dazugekommen, die schon zum neuen Monat gehören' : 'vom neuen Monat ausgegeben'}.
      Der alte Monat endete deshalb mit <b>${eur(bereinigt)}</b>. ${m.hatUrlaub && bereinigt < a.sockel ? `Das liegt unter dem Sockel von ${eur0(a.sockel)}: diesmal nichts extra überweisen.` : ''}</span></p>` : null}
    <button class="btn primaer breit" disabled=${wert === null || laeuft} onClick=${speichern}>
      <${Icon} name="check" size=${18} />${laeuft ? 'Wird gespeichert …' : 'Abschluss speichern · +100 Punkte'}
    </button>
  </section>`;
}

function Hinweise({ m }) {
  return html`<section class="karte">
    <h2 class="karten-titel">Darauf achten</h2>
    ${m.hinweise.length ? html`<ul class="hinweise">${m.hinweise.map((h) => h.art === 'ueber' ? html`<li key="ueber"><${Ueberzogen} h=${h} m=${m} /></li>` : html`<li>
      <button class=${'hinweis ton-' + h.ton} onClick=${() => (h.blatt ? oeffne(h.blatt) : h.buchung ? oeffne({ art: 'buchung', id: h.buchung }) : h.ziel === 'zuordnen' ? oeffne('zuordnen') : navigiere(h.ziel))}>
        <span class="hinweis-punkt" aria-hidden="true"></span>
        <span class="hinweis-text">${h.text}</span>
        <${Icon} name="chevron" size=${18} />
      </button></li>`)}</ul>`
      : m.letzteBank && tageZwischen(m.letzteBank, m.heute) > 10
        ? html`<p class="leise-text">Keine Warnungen. Die Bankdaten reichen aber nur bis ${datumKurz(m.letzteBank)}, nach dem nächsten Import siehst du den echten Stand.</p>`
        : html`<p class="alles-gut"><${Icon} name="check" size=${20} />Alles im grünen Bereich.</p>`}
  </section>`;
}

// Kategorien über Budget: eine Zeile je Kategorie, die größte Überschreitung zuerst
const UEBER_ZEIGEN = 3;
function Ueberzogen({ h, m }) {
  const [alle, setAlle] = useState(false);
  // Eine einzelne weitere Zeile lohnt keinen Knopf
  const kurz = h.liste.length > UEBER_ZEIGEN + 1 && !alle;
  const zeigen = kurz ? h.liste.slice(0, UEBER_ZEIGEN) : h.liste;
  const rest = h.liste.length - UEBER_ZEIGEN;
  return html`<div class="ueber">
    <div class="ueber-kopf">
      <h3>${h.liste.length === 1 ? 'Eine Kategorie' : `${h.liste.length} Kategorien`} über Budget</h3>
      ${h.liste.length > 1 ? html`<span>zusammen <b>${eur0(h.summe)}</b></span>` : null}
    </div>
    <ul class="ueber-liste">${zeigen.map((x) => html`<li key=${x.name}>
      <button class=${'ueber-zeile' + (x.klein ? ' klein' : '')} onClick=${() => oeffne({ art: 'kategorie', name: x.name })}
        aria-label=${`${x.name}: ${eur0(x.zuViel)} zu viel, ${eur0(x.ist)} ${x.budget > 0 ? `von ${eur0(x.budget)}` : 'ausgegeben, nichts eingeplant'}`}>
        <span class="ueber-name">${x.name}</span>
        <b class="ueber-betrag">+${eur0(x.zuViel)}</b>
        <span class="ueber-balken" aria-hidden="true">${x.budget > 0 ? html`<i style=${`width:${(x.budget / x.ist * 100).toFixed(1)}%`}></i>` : null}</span>
        <small class="ueber-info">${x.budget > 0 ? `${eur0(x.ist)} von ${eur0(x.budget)}` : 'nicht eingeplant'}</small>
      </button></li>`)}</ul>
    ${h.liste.length > UEBER_ZEIGEN + 1 ? html`<button class="text-knopf ueber-mehr" aria-expanded=${alle} onClick=${() => setAlle(!alle)}>
      ${alle ? 'Weniger zeigen' : `${rest} weitere zeigen`}<${Icon} name="chevron" size=${16} klasse=${alle ? 'hoch' : 'runter'} /></button>` : null}
    <p class=${'ueber-fazit ' + (h.frei < 0 ? 'ton-bad' : 'ton-good')}><${Icon} name=${h.frei < 0 ? 'alert' : 'check'} size=${17} />
      <span>${h.frei < 0 ? html`Dein Puffer reicht dafür nicht: <b>${eur0(-h.frei)}</b> über dem Plan. Bis ${datumKurz(m.monatEnde)} nur noch das Nötigste.`
        : html`Dein Puffer fängt das auf. Es bleiben noch <b>${eur0(h.frei)}</b>.`}</span></p>
  </div>`;
}

// Was am Monatsende zum Sparen übrig bleibt, wenn das Budget hält, und wie es die letzten Monate war
function UntermStrich({ m }) {
  const s = m.strich;
  const knapp = s.gesamt < s.urlaub;
  const max = Math.max(1, ...s.monate.map((x) => Math.abs(x.wert)));
  return html`<section class=${'karte unterm-strich' + (knapp ? ' knapp' : '')} aria-labelledby="strich-titel">
    <div class="karten-kopf zwischen">
      <h2 class="karten-titel" id="strich-titel">Am Monatsende</h2>
      <span class="leise-text">Monat bis ${datumKurz(m.monatEnde)}</span>
    </div>
    <p class="strich-zahl"><b>${eur0(Math.abs(s.gesamt))}</b> <span>${s.gesamt < 0 ? 'fehlen, auch wenn du ab jetzt im Budget bleibst' : 'bleiben zum Sparen, wenn du im Budget bleibst'}</span></p>
    <div class="strich-aufteilung">
      ${s.urlaub > 0 && s.gesamt > 0 ? html`<span class="strich-teil urlaub"><${Icon} name="sun" size=${15} />${eur0(Math.min(s.urlaub, Math.max(0, s.gesamt)))} Urlaubskasse</span>` : null}
      <span class=${'strich-teil' + (s.rest < 0 ? ' minus' : '')}>${s.rest < 0 ? `${eur0(-s.rest)} über dem Plan` : `${eur0(s.rest)} Puffer`}</span>
    </div>
    ${knapp ? html`<p class="hinweis-klein warn"><${Icon} name="info" size=${16} />So reicht es diesen Monat nicht für die volle Urlaubskasse. Spar bei den Wunsch-Ausgaben.</p>` : null}
    ${s.monate.length ? html`<div class="strich-verlauf">
      <p class="strich-verlauf-titel">Übrig in den letzten Monaten${s.schnitt !== null ? html` · Schnitt <b class=${s.schnitt < 0 ? 'neg' : 'pos'}>${eur0(s.schnitt)}</b>` : null}</p>
      <div class="strich-saeulen" role="list">${s.monate.map((x) => html`<div class="strich-saeule" role="listitem" aria-label=${`${bmName(x.monat)}: ${eur0(x.wert)} übrig`}>
        <span class="strich-wert">${vorzeichen(x.wert)}</span>
        <div class="strich-feld"><i class=${x.wert < 0 ? 'neg' : 'pos'} style=${`height:${Math.max(4, Math.round(Math.abs(x.wert) / max * 100))}%`}></i></div>
        <span class="strich-monat">${bmKurz(x.monat).replace(/\.?\s\d\d$/, '')}</span>
      </div>`)}</div>
    </div>` : null}
  </section>`;
}

// Haushaltskonto: Welches Geld ist diesen Monat schon da, welches fehlt noch?
function Eingaenge({ m }) {
  const e = m.eingaenge;
  if (!e || !e.geplant.length) return null;
  return html`<section class="karte eingaenge" aria-labelledby="eingaenge-titel">
    <div class="karten-kopf zwischen">
      <h2 class="karten-titel" id="eingaenge-titel">Haushaltsgeld im ${monatName(bmEnde(m.monatStart))}</h2>
      <span class=${'eingaenge-stand' + (e.offen ? '' : ' fertig')}>${e.offen ? `${e.offen} offen` : 'alles da'}</span>
    </div>
    <ul class="eingaenge-liste">${e.geplant.map((x) => html`<li class=${x.da ? 'da' : 'offen'}>
      <span class="eingang-zeichen" aria-hidden="true">${x.da ? html`<${Icon} name="check" size=${15} />` : null}</span>
      <span class="eingang-name">${x.name}</span>
      <span class="eingang-betrag">${x.da ? eur(x.ist) : x.ist > 0 ? html`${eur(x.ist)} <small>von ${eur(x.plan)}</small>` : html`<small>erwartet</small> ${eur(x.plan)}`}</span>
      <span class="sr-only">${x.da ? 'ist da' : 'fehlt noch'}</span>
    </li>`)}</ul>
    <div class="eingaenge-summe"><span>Zusammen</span><b>${eur(e.ist)} <small>von ${eur(e.plan)}</small></b></div>
    <${Balken} anteil=${e.plan > 0 ? Math.min(1, e.ist / e.plan) : 0} ton="good" />
    ${e.sonstige.length ? html`<p class="leise-text eingaenge-extra">Außerdem gekommen: ${e.sonstige.map((x) => `${x.name} ${eur(x.ist)}`).join(', ')}. Das zählt nicht zum festen Haushaltsgeld.</p>` : null}
  </section>`;
}

function UrlaubMini({ m }) {
  const u = m.urlaub;
  return html`<button class="karte urlaub-mini" onClick=${() => navigiere('ziele')} aria-label=${`Urlaubskasse ${eur(u.stand)} von ${eur(u.ziel)}`}>
    <div class="urlaub-mini-icon"><${Icon} name="suitcase" size=${24} /></div>
    <div class="urlaub-mini-text">
      <span class="ueberzeile">Urlaubskasse</span>
      <b>${eur0(u.stand)} <small>von ${eur0(u.ziel)}</small></b>
      <${Balken} anteil=${u.anteil} ton="sun" />
    </div>
    <${Icon} name="chevron" size=${18} />
  </button>`;
}

const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

function Termine({ m }) {
  const liste = m.termine.slice(0, 5);
  return html`<section class="karte">
    <h2 class="karten-titel">Als Nächstes</h2>
    ${liste.length ? html`<ul class="termine">${liste.map((t) => html`<li class="termin">
      <div class=${'termin-datum ton-' + t.ton}><b>${Number(t.datum.slice(8, 10))}</b><span>${MON[Number(t.datum.slice(5, 7)) - 1]}</span></div>
      <div class="termin-text"><b>${t.titel}</b><span>${t.text}</span></div>
      <span class="termin-wann">${wannText(t.datum, m.heute)}</span>
    </li>`)}</ul>` : html`<p class="leise-text">Keine anstehenden Termine.</p>`}
  </section>`;
}

function Zuletzt({ m }) {
  const liste = m.buchungen.slice(0, 5);
  return html`<section class="karte">
    <div class="karten-kopf zwischen"><h2 class="karten-titel">Zuletzt</h2>
      <button class="text-knopf" onClick=${() => navigiere('buchungen')}>Alle Buchungen<${Icon} name="chevron" size=${16} /></button></div>
    ${liste.length ? html`<ul class="liste">${liste.map((b) => html`<${BuchungZeile} b=${b} m=${m} kompakt />`)}</ul>`
      : html`<p class="leise-text">Noch keine Buchungen.</p>`}
    ${zustand.ausstehend.some((e) => e.zustand === 'wartet') ? html`<p class="hinweis-klein"><${Icon} name="cloudoff" size=${16} />Einträge warten auf Netz und werden automatisch übertragen.</p>` : null}
  </section>`;
}

