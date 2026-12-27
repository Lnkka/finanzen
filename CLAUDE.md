# Finanzen-App: Regeln für Claude

Web-App (PWA) für Haushalts- und Urlaubsgeld, Oberfläche und Antworten auf Deutsch. Preact + htm, kein Build-Schritt.
Aufbau und Einrichtung stehen in `README.md`.

## Mehrere Kopien, gemeinsame Daten

Von dieser App gibt es mehrere Kopien. Jede gehört einer Person und wird von ihrem eigenen Claude gepflegt.
Gemeinsam sind nur die Google-Tabellen und das Server-Skript darin.

**Frei änderbar (betrifft nur diese Kopie):** Aussehen, Texte, Seiten, Auswertungen, zusätzliche Berechnungen in `js/`,
`app.css`, `index.html`, `manifest.webmanifest`, Icons, das lokale Konto (`js/lokal.js`).

**Nur nach Absprache mit der anderen Person (betrifft alle Kopien):**
- `apps-script/Code.gs`: Aktionen, Felder und Bedeutung der Antworten. Nur ergänzen, nichts umbenennen oder entfernen.
- Aufbau, Formeln und Blattnamen der gemeinsamen Tabellen.
- Was die App in die Tabelle schreibt: Vorzeichen, Quelle, Status, IDs (`H-…` für eigene Einträge), Budgetmonat.
- Kategorien und Budgets gemeinsamer Konten: in der App änderbar, wirkt aber sofort bei allen.

Soll ein gemeinsames Konto anders gerechnet werden, zuerst fragen: nur Anzeige in dieser Kopie oder Regel für alle?
Weicht eine Zahl in dieser Kopie bewusst von der Tabelle ab, eindeutig beschriften.

## Datenschutz

Dieses Repository ist öffentlich. Niemals hinein: Kontoauszüge, Excel-Dateien, echte Beträge, Namen, IBAN,
Tabellen-IDs, Web-App-Adressen, Verbindungslinks, Schlüssel. Beispieldaten immer erfinden.
Private Dateien nur außerhalb des Repositorys ablegen. Vor jedem Commit den Diff darauf prüfen.

## Arbeiten

- Nur Vanilla-Module ändern, keine Abhängigkeiten dazunehmen.
- Ausprobieren: `node tests/dev-server.mjs`, dann http://localhost:8080/finanzen-app/ mit der Demo oder einem eigenen Konto.
- Tests: `node --test tests/*.test.mjs`. `tests/e2e.mjs` braucht private Testdaten und läuft in anderen Kopien nicht.
- Vor dem Commit als letzter Schritt immer `node werkzeuge/version.mjs`, sonst bekommen die Geräte die Änderung nicht.
- Veröffentlicht wird der Zweig, der unter Settings → Pages eingestellt ist. Änderungen auf einem Arbeitszweig sind noch nicht online.
- Wer die Kopie besitzt, programmiert meist nicht selbst: Fertige, getestete Änderungen nach Zustimmung direkt nach `main` bringen
  und keine Handgriffe übrig lassen. Geht das nicht, den einen nötigen Klick genau nennen.
- Änderungen aus der anderen Kopie nur auf Wunsch übernehmen und vorher zeigen, was sich dadurch ändert.
