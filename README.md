# Rezepte – private Rezept-App fürs iPhone

Eine Web-App, die über Safari auf den Homescreen kommt, offline läuft und alles nur auf deinem Gerät speichert.
Backups sind ZIP-Dateien mit lesbaren Markdown-Dateien und den Fotos.

## 1. Einmalig online stellen (kostenlos)

Die App braucht eine HTTPS-Adresse, damit Safari sie installieren und offline speichern kann.
**Deine Rezepte landen dabei nicht im Internet.** Online liegt nur der leere App-Code.

**Netlify Drop (am einfachsten):**
1. Am PC <https://app.netlify.com/drop> öffnen und kostenlos registrieren.
2. Diesen ganzen Ordner auf die Seite ziehen.
3. Du bekommst eine Adresse wie `https://irgendwas.netlify.app`.

**Alternative: GitHub Pages.** Ordner in ein GitHub-Repository hochladen, dann unter *Settings → Pages* den Branch `main` auswählen.

## 2. Aufs iPhone holen

1. Die Adresse in **Safari** öffnen.
2. **Teilen → „Zum Home-Bildschirm“**.
3. Ab jetzt die App immer über das Icon öffnen. Sie funktioniert auch ohne Internet.

## 3. Backup

- Oben rechts auf das Kisten-Symbol tippen, dann **Backup speichern → „In Dateien sichern“** und z. B. `iCloud Drive/Rezepte` wählen.
- Wenn länger als 7 Tage nichts gesichert wurde, erinnert dich die App.
- **Wiederherstellen:** Kisten-Symbol, dann **Backup laden** und `rezepte-backup.zip` auswählen.
  Rezepte mit gleicher ID werden ersetzt, neue kommen dazu.
  Einzelne `.md`-Dateien kann die App auch laden.

⚠️ Wenn du das App-Icon löschst, löscht iOS auch die Rezepte. Vorher also ein Backup machen.

## Aufbau einer Backup-Datei

```
Rezepte/
  tomatensuppe-b251/
    rezept.md
    bild-1.jpg
```

```markdown
---
id: "b2510681-…"
name: "Tomatensuppe"
tags: ["Suppe","Vegetarisch"]
anlass: ["Mittags"]
portionen: 2
geraete: ["Ofen","Mixer","Topf"]
bilder: ["bild-1.jpg"]
reihenfolge: 0
erstellt: "2026-12-04T00:35:53.118Z"
geaendert: "2026-12-04T00:35:53.118Z"
---

# Tomatensuppe

## Zutaten

- 800 g Tomaten (reif)
- 1 Zehe Knoblauch

## Zubereitung

1. Tomaten im Ofen rösten. _(25 min · Ofen)_
2. Pürieren. _(5 min · Mixer · Topf)_
```

## App ändern / aktualisieren

Nach jeder Änderung an den Dateien in `sw.js` die Zeile `const CACHE = 'rezepte-v1'` hochzählen (v2, v3 …)
und den Ordner neu hochladen. Das iPhone holt sich die neue Version beim nächsten Öffnen mit Internet.
Deine Rezepte bleiben dabei erhalten.

Tests für das Markdown- und ZIP-Format: `node tests/test.mjs`

## Lizenzen

Die App nutzt keine Fremdbibliotheken, Schriften oder Bilder. Alles ist selbst geschrieben,
die Icons sind generiert und es gibt keine Drittlizenzen zu beachten.
