# Fernweh – Reisehefte aus aller Welt

Eine Website, auf der Reisende **Reisehefte** (Blog-Beiträge über eine Stadt) schreiben, die besuchten **Orte auf einer Karte markieren** und Fotos hochladen. Andere Nutzer, die später selbst dort waren, können jeden Ort mit **1–5 Sternen bewerten**, kommentieren und eigene Fotos hinzufügen. Die gesamte Oberfläche ist auf Deutsch.

## Funktionen

- **Startseite** mit Weltkarte (Leaflet + OpenStreetMap), Suche, beliebten Zielen und neuen Reiseheften
- **Reiseheft schreiben**: Titel, Stadt, Land, Reisebericht, beliebig viele Orte (Kategorie, Adresse, Text, Fotos, Position per Klick auf die Karte oder Adresssuche), dazu Kultur / Geschichte / Küche
- **Sichtbarkeit**: öffentlich, nur für mich, bestimmte Personen
- **Prüfung durch Admins**: öffentliche und geteilte Reisehefte erscheinen erst nach Freigabe (Freigeben / Änderungen anfordern / Ablehnen mit Kommentar)
- **Ortsseite** (`/stadt/lissabon`): alle Orte einer Stadt nach Kategorie, sortiert nach Bewertung
- **Ortsdetail** (`/ort/:id`): Fotos, Karte, Sterne-Verteilung, Bewertungen (eine pro Person, änderbar, eigene Orte nicht bewertbar)
- Konten mit Registrierung, Anmeldung, Profil; Admin-Bereich für Prüfung, Bewertungen und Nutzerrollen

## Technik

Node.js (≥ 18), Express, EJS-Templates, SQLite (better-sqlite3), Multer für Uploads, Leaflet für Karten. Keine Build-Schritte nötig.

## Starten

```bash
npm install
npm run seed      # optional: Beispieldaten (Lissabon, Istanbul, Rom)
npm start         # http://localhost:3000
npm test          # Integrationstests
```

Beispiel-Logins nach `npm run seed` (Passwort jeweils `reisen123`):
`admin@fernweh.test` (Admin), `anna@fernweh.test`, `mehmet@fernweh.test`, `lena@fernweh.test`

## Konfiguration (Umgebungsvariablen)

| Variable | Bedeutung |
|---|---|
| `PORT` | Port (Standard 3000) |
| `SESSION_SECRET` | geheimer Schlüssel für Sitzungen – **in Produktion Pflicht** |
| `NODE_ENV=production` | Produktionsmodus |
| `TRUST_PROXY=1` | hinter einem HTTPS-Proxy (aktiviert sichere Cookies) |
| `ADMIN_EMAILS` | Komma-Liste: diese E-Mails werden bei der Registrierung Admin |
| `DB_DATEI`, `UPLOAD_DIR` | Speicherorte für Datenbank und Fotos (Standard `data/`, `uploads/`) |

Ein bestehendes Konto zum Admin machen: `npm run admin -- name@example.de`

## Projektstruktur

```
src/        Server: app.js, db.js (Schema), abfragen.js (Sichtbarkeitsregeln), routes/
views/      EJS-Seiten und partials/
public/     CSS, Browser-JS (karte.js, app.js), Logo
test/       Integrationstests (node:test)
```

## Vor der Veröffentlichung

- Impressum und Datenschutzerklärung (`views/seite.ejs`) mit echten Angaben füllen und prüfen lassen
- Bei mehr Verkehr: eigenen Kachel-Anbieter statt `tile.openstreetmap.org` verwenden (Nutzungsrichtlinien von OSM beachten)
- Regelmäßige Sicherung von `data/` und `uploads/`
