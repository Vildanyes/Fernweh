# Fernweh – Reisehefte aus aller Welt

Eine Website, auf der Reisende **Reisehefte** (Blog-Beiträge über eine Stadt) schreiben, die besuchten **Orte auf einer Karte markieren** und Fotos hochladen. Andere, die später selbst dort waren, können jeden Ort mit **1–5 Sternen bewerten**, kommentieren und eigene Fotos hinzufügen. Die gesamte Oberfläche ist auf Deutsch.

## Funktionen

- **Startseite** mit interaktiver Weltkarte (Leaflet + OpenStreetMap), Suche, beliebten Zielen und neuen Reiseheften
- **Reiseheft schreiben**: Titel, Stadt, Land, Reisebericht, beliebig viele Orte (Kategorie, Adresse, Text, Fotos, Position per Klick auf die Karte oder per Adresssuche), dazu Kultur / Geschichte / Küche
- **Sichtbarkeit**: öffentlich, nur für mich, bestimmte Personen (per E-Mail oder Name)
- **Prüfung durch Admins**: öffentliche und geteilte Reisehefte erscheinen erst nach Freigabe (Freigeben / Änderungen anfordern / Ablehnen, mit Kommentar). Wird ein freigegebenes Heft geändert, wird es erneut geprüft.
- **Stadtseite** (`#/stadt/lissabon`): alle Orte einer Stadt nach Kategorie, sortiert nach Bewertung
- **Ortsseite** (`#/ort/12`): Fotos, Karte, Sterne-Verteilung, Bewertungen (eine pro Person, änderbar; eigene Orte kann man nicht bewerten)
- Konten mit Registrierung, Anmeldung, Passwort vergessen, Profil; Admin-Bereich für Prüfung, Bewertungen und Nutzerrollen

## Technik

| Teil | Womit |
|---|---|
| Website | statisches HTML, CSS und JavaScript (ES-Module), kein Build-Schritt – läuft auf **GitHub Pages** |
| Datenbank | **Supabase** (PostgreSQL) mit Row Level Security: Die Regeln, wer was sehen und ändern darf, stehen in der Datenbank selbst |
| Anmeldung | Supabase Auth (E-Mail + Passwort) |
| Fotos | Supabase Storage (Bucket `fotos`); Fotos werden im Browser auf max. 1600 px verkleinert, Standortdaten (EXIF/GPS) fallen dabei weg |
| Karten | Leaflet mit OpenStreetMap-Kacheln, Adresssuche über Nominatim |

```
index.html          Einstiegsseite (die Seiten werden per #/pfad geladen)
css/style.css       Gestaltung
js/config.js        ← hier kommen Projekt-URL und Schlüssel von Supabase hinein
js/app.js           Router, Kopfzeile, Anmeldestatus
js/lib.js           Hilfsfunktionen (HTML, Sterne, Fotos, Fehlertexte)
js/karte.js         Karten mit Leaflet
js/seiten/*.js      die einzelnen Seiten
supabase/           SQL-Dateien für die Datenbank
vendor/             Leaflet und supabase-js (lokal, damit kein CDN nötig ist)
```

## Einrichten (ca. 15 Minuten)

### 1. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) anmelden → **New project** (Region z. B. Frankfurt).
2. Links **SQL Editor** öffnen → **New query**. Nacheinander den Inhalt dieser Dateien einfügen und mit **Run** ausführen:
   1. `supabase/01_schema.sql` – Tabellen, Regeln, Ansichten
   2. `supabase/02_storage.sql` – Speicher für Fotos
   
   Beide Dateien kann man gefahrlos mehrmals ausführen (z. B. nach einem Update).

Eine Excel-Tabelle braucht man nicht: Die Tabellen entstehen durch das SQL, und die Inhalte (Reisehefte, Orte, Bewertungen) gibt man über die Website ein. Unter **Table Editor** kann man alle Daten auch direkt ansehen und bearbeiten.

### 2. Website mit Supabase verbinden

In Supabase unter **Project Settings → API** (bzw. **Data API / API Keys**) stehen die **Project URL** und der **anon public**- bzw. **Publishable**-Schlüssel. Beides in `js/config.js` eintragen:

```js
export const SUPABASE_URL = 'https://abcdefgh.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOi…';
```

Dieser Schlüssel ist öffentlich und darf auf GitHub stehen – die Sicherheit kommt aus den Regeln in der Datenbank. Den **service_role**- bzw. **Secret**-Schlüssel dagegen **niemals** eintragen.

### 3. GitHub Pages einschalten

1. Im Repository **Settings → Pages** → Source: **Deploy from a branch**, Branch `main`, Ordner `/ (root)` → Save.
2. Nach 1–2 Minuten steht oben auf derselben Seite die Adresse, z. B. `https://<benutzername>.github.io/Fernweh/`.

Hinweis: GitHub Pages für **private** Repositories gibt es nur mit GitHub Pro (für Studierende kostenlos im GitHub Student Developer Pack). Sonst das Repository auf **public** stellen.

### 4. Anmelde-Links auf die Website zeigen lassen

In Supabase unter **Authentication → URL Configuration**:
- **Site URL**: die Adresse aus GitHub Pages, z. B. `https://<benutzername>.github.io/Fernweh/`
- **Redirect URLs**: dieselbe Adresse hinzufügen (und für lokale Tests z. B. `http://localhost:8000/`)

Sonst führen die Links in den Bestätigungs- und Passwort-E-Mails ins Leere. Für Tests kann man unter **Authentication → Sign In / Providers → Email** „Confirm email“ ausschalten, dann ist man nach der Registrierung sofort angemeldet.

### 5. Ersten Admin festlegen

Auf der Website registrieren, dann im SQL Editor:

```sql
update public.profile set rolle = 'admin'
where id = (select id from auth.users where email = 'deine@email.de');
```

Danach die Seite neu laden – im Menü erscheint **Admin**. Weitere Admins kann man dann direkt im Admin-Bereich unter „Nutzer“ ernennen.

### 6. (Optional) Beispieldaten

In `supabase/03_beispieldaten.sql` oben die eigene E-Mail eintragen und im SQL Editor ausführen. Dann gibt es zwei freigegebene Reisehefte (Lissabon und Istanbul) mit Orten auf der Karte, und das Konto wird Admin.

## Lokal ausprobieren

Wegen der ES-Module muss die Seite über einen kleinen Webserver laufen (nicht per Doppelklick):

```bash
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

Die Daten kommen dabei trotzdem aus dem Supabase-Projekt aus `js/config.js`.

## Wer darf was? (Regeln in der Datenbank)

| | Gäste | Angemeldete | Autor*in | Admin |
|---|---|---|---|---|
| freigegebene öffentliche Hefte lesen | ✓ | ✓ | ✓ | ✓ |
| geteilte Hefte lesen | – | nur Eingeladene | ✓ | ✓ |
| private Hefte lesen | – | – | ✓ | ✓ |
| Heft schreiben / ändern / löschen | – | eigene | eigene | löschen, Status setzen |
| Orte bewerten | – | ✓ (nicht die eigenen, eine Bewertung pro Ort) | – | Bewertungen löschen |
| Fotos hochladen | – | nur in den eigenen Ordner | ✓ | löschen |

Die Tests dazu liegen in `supabase/tests/` (laufen gegen eine lokale PostgreSQL-Datenbank).

## KI-Unterstützung

Bei der Entwicklung dieses Projekts wurde Claude (Anthropic) als KI-Assistent eingesetzt, unter anderem für Programmcode, Datenbankschema, Tests und diese Anleitung. Idee, Konzept und Mockups stammen von mir; die Ergebnisse habe ich geprüft und verantworte sie.

## Lizenzen

Leaflet (BSD-2-Clause) und supabase-js (MIT) liegen mit ihren Lizenzen in `vendor/`. Kartendaten © OpenStreetMap-Mitwirkende (ODbL).
