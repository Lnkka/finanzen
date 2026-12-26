# Finanzen-App

Persönliche Haushalts-App für PC und Android: Ausgaben in Sekunden eintragen, Budget im Blick, Urlaubskasse füllen.
Die App ist eine installierbare Web-App (PWA). Sie enthält **keine Daten**. Alle Zahlen liegen in der eigenen
Google-Tabelle und kommen über ein kleines Apps-Script (`apps-script/Code.gs`) in die App.

## Einrichtung

1. **Server-Skript:** In der Google-Tabelle *Erweiterungen → Apps Script*, den Inhalt von `Code.gs` durch
   `apps-script/Code.gs` ersetzen, speichern.
2. *Bereitstellen → Neue Bereitstellung → Web-App*. Ausführen als: **Ich**. Zugriff: **Jeder**.
   Berechtigungen erlauben („Erweitert“ → „Zu … wechseln“ → „Zulassen“). Die Web-App-URL (endet auf `/exec`) kopieren.
3. **App öffnen:** https://lnkka.github.io/finanzen/ – URL einfügen, verbinden.
4. **Installieren:** PC: Installieren-Symbol in der Adresszeile von Chrome oder Edge. Android: Chrome-Menü → *App installieren*.
5. **Weitere Geräte:** In der App *Mehr → Handy oder PC verbinden* und den QR-Code scannen.

Sicherheit: Nur das erste Gerät bekommt den Schlüssel. Weitere Geräte nur über den QR-Code
(oder im Skript-Editor `neuesGeraetErlauben` ausführen, dann 15 Minuten lang über die Adresse).

## Neue Version veröffentlichen

```bash
node werkzeuge/version.mjs
```

Trägt die Versionsnummer und die Liste der Offline-Dateien in `sw.js` ein. Danach committen und beide Zweige hochladen:

```bash
git push origin main main:gh-pages
```

GitHub Pages liefert den Zweig `gh-pages` aus.
Die App meldet sich auf den Geräten mit „Eine neue Version ist da“.

## Tests

```bash
node --test tests/logic.test.mjs tests/import.test.mjs
```

Die Server- und Browser-Tests (`tests/dev-server.mjs`, `tests/e2e.mjs`) brauchen eine Kopie der Tabelle als
`tests/fixtures/tabelle.json`. Die enthält echte Kontodaten und liegt deshalb nicht im Repository.

## Aufbau

- `index.html`, `app.css`, `js/` – die App (Preact + htm, ohne Build-Schritt)
- `sw.js`, `manifest.webmanifest`, `icons/` – Offline-Betrieb und Installation
- `apps-script/` – Server in der Google-Tabelle
- `vendor/` – Preact/htm und QR-Code-Erzeugung (Lizenzen in `vendor/LIZENZEN.txt`)

## Eigenes Konto ohne Google-Tabelle

In der App über das **+** neben den Reitern (oder Mehr → Eigenes Konto anlegen). Das Konto liegt nur im Browser-Speicher
dieses Geräts (`js/lokal.js` rechnet statt der Tabelle). Sichern und Umziehen geht als Datei unter Mehr → Sichern und umziehen.
