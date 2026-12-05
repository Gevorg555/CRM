# CRM – Lead-Management

Web-App für das Team, um Leads zu verwalten. Sie ist gebaut mit **Next.js**, **Prisma** und **PostgreSQL** (Supabase).

## Funktionen

- **Leads**: Kontaktdaten, Quelle (bei „Empfehlung“ mit *Empfohlen von*), Zuständig
- **Rahmeninformationen (ICP)**: Kerngeschäft, Anzahl Mitarbeiter, verwaltete Objekte, Einheiten, geschätztes Alter
- **Pipeline**: Neu → In Ansprache → Erstgespräch (QC) → Zweitgespräch (SC) → Abgeschlossen, dazu die Ausgänge *Verloren*, *Unqualifiziert* und *Blacklist*
  - Neu: noch nie kontaktiert · In Ansprache: Kontaktversuche laufen · Erst-/Zweitgespräch: Termin vereinbart bzw. geführt
  - Intern heißen die Werte noch `OPENING` / `SETTING` / `CLOSING` (wichtig für CSV-Import/-Export und Datenbank)
  - Unqualifiziert = passt nicht zu uns, Verloren = hätte gepasst, will aber nicht (wichtig für die ICP-Auswertung)
  - Status ändern: Phase in der Leiste oben auf der Lead-Seite anklicken. Sie wird erst **zusammen mit dem Eintrag gespeichert** (ein Klick auf „Speichern“). In der Lead-Liste wird der Status nur angezeigt.
  - Statuswechsel erscheinen unauffällig grau im Verlauf
  - Ungespeicherte Änderungen: Warnung beim Verlassen der Seite
- **Sperre** (oben beim Status; 1 Woche / 1 Monat / 6 Monate / 1 Jahr): Der Lead bleibt in seiner Phase, darf bis zum Datum nicht kontaktiert werden und erscheint danach automatisch als Wiedervorlage
- **Blacklist**: Anruf- und Mail-Links gesperrt, offene Wiedervorlagen werden gelöscht, kann weder neu angelegt noch importiert werden und ist von Exporten ausgeschlossen
- **Quelle mit Detail**: Empfehlung (von wem), Messe (welche), Recherche/Scraping (woher genau) …
- **Farbtyp** des Entscheiders (rot/gelb/grün/blau, geschätzt)
- **Eintrag** (ein Formular, keine Reiter): Ergebnis wählen oder nur Notiz schreiben. Datum und Bearbeiter werden automatisch gesetzt.
  - Zwei Zeilen, beide optional: **Erreicht?** (Nicht erreicht, Vorzimmer, Entscheider erreicht …) und **Ergebnis** (Rückruf, Kein Interesse, QC/SC vereinbart …). Ohne Auswahl = Notiz
  - Der erste Kontakt setzt einen neuen Lead automatisch auf **In Ansprache**
  - *Erstgespräch/Zweitgespräch vereinbart* setzt den Lead automatisch auf **Erstgespräch (QC)** bzw. **Zweitgespräch (SC)**
  - *Blacklist* setzt den Lead sofort auf die Blacklist
  - *Kein Interesse* bietet an, den Lead auf **Verloren** zu setzen
  - Wiedervorlage direkt im Eintrag: Morgen / 3 Tage / 1 Woche / 2 Wochen / 1 Monat / Datum, für wen. Bei *Rückruf* und *Termin* Pflicht
- **Zuständigkeit**: Importierte und neu angelegte Leads haben zunächst keinen Zuständigen. Zuständig wird man durch das Verteilen (oder manuell über „Bearbeiten“).
- **Leads verteilen** (nur Admin, Menü „Leads verteilen“): filtern (Status, *Status seit*, *letzter Kontakt*, Zuständig, Kerngeschäft, Quelle, Ort …), Liste benennen, Personen wählen → die Leads werden gleichmäßig als Aufgaben verteilt (optional wird die Person auch *Zuständig*). Blacklist, gesperrte Leads und Leads aus offenen Listen sind ausgeschlossen. Fortschritt je Liste und Person.
- **Aufgaben abarbeiten**: „▶ Abarbeiten“ öffnet den ersten fälligen Lead. Fällige Aufgaben werden beim Speichern des Eintrags mit erledigt („Speichern & Aufgabe erledigt“), danach geht es mit „Nächster Lead →“ weiter.
- **Termine (QC/SC)**: „QC/SC vereinbart“ legt einen Termin an. Ist er fällig, erscheint auf der Lead-Seite „Ergebnis eintragen“: geführt / No-Show / abgesagt, danach z. B. SC vereinbart, Follow-Up, Unqualifiziert, Closing. Status und Folgetermin werden automatisch gesetzt.
- **Auswertung** (Menü „Auswertung“): Kennzahlen wie im Tracking-Sheet (Cold Calling, Qualify, Closing) pro Tag, Summe, Ø pro Arbeitstag, Quoten und Sales Funnel – je Monat, für das Team oder pro Person. Anrufe zählen für den Anrufer, Termine (inkl. No-Show) für den, der sie gelegt hat.
- **Wiedervorlagen** mit Fälligkeitsdatum. Die Übersicht zeigt „Heute fällig / Überfällig“.
- **Klick-zum-Anrufen** (`tel:`) und **Klick-zum-Mailen** (`mailto:`)
- **Duplikat-Erkennung** über E-Mail, Telefon (normalisiert) und Firmenname, beim Anlegen und beim Import
- **CSV-Import** mit automatischer Spalten-Erkennung, Excel-Umlauten und einer Entscheidung pro Duplikat: überspringen, zusammenführen oder neu anlegen
- **CSV-Export** (Excel-kompatibel, berücksichtigt die aktiven Filter)
- **Team-Login**: Der Admin legt Teammitglieder an

## Lokal starten

Voraussetzungen: Node.js 20+ und eine PostgreSQL-Datenbank (lokal oder Supabase).

```bash
npm install
cp .env.example .env      # DATABASE_URL, DIRECT_URL und AUTH_SECRET eintragen
npx prisma migrate deploy # Tabellen anlegen
npm run dev
```

Danach <http://localhost:3000> öffnen. Beim ersten Aufruf erscheint die **Ersteinrichtung** für das Admin-Konto.

## Online stellen (Supabase + Vercel)

1. **Supabase**: Auf supabase.com ein Projekt anlegen. Empfohlen ist die Region **Frankfurt (eu-central-1)**.
   Das aktuelle Projekt liegt in **Tokio (ap-northeast-1)**. Deshalb laufen die Vercel-Funktionen per `vercel.json`
   ebenfalls in Tokio (`hnd1`), damit Datenbank und App nah beieinander sind. Bei einem Umzug nach Frankfurt dort `fra1` eintragen.
   Unter *Connect → ORMs → Prisma* stehen die beiden Verbindungs-URLs:
   - `DATABASE_URL`: Transaction Pooler (Port 6543, mit `?pgbouncer=true&connection_limit=1`)
   - `DIRECT_URL`: Session Pooler (Port 5432)
2. **Tabellen** werden beim Build automatisch angelegt bzw. aktualisiert (`prisma migrate deploy` ist Teil von `npm run build`).
3. **Vercel**: Das GitHub-Repo importieren und unter *Environment Variables* `DATABASE_URL`, `DIRECT_URL` und `AUTH_SECRET` setzen.
   Für `AUTH_SECRET` einen zufälligen String verwenden, z. B. aus `openssl rand -base64 32`.
   Das Datenbank-Passwort sollte nur Buchstaben und Zahlen enthalten, sonst muss es in der URL kodiert werden.
4. Die Vercel-URL öffnen, die Ersteinrichtung durchlaufen und unter **Team** die Kollegen anlegen.

## Projektstruktur

```
prisma/schema.prisma        Datenmodell
src/app/(app)/              Seiten (Übersicht, Leads, Wiedervorlagen, Import, Team, Konto)
src/app/actions/            Server-Logik (Leads, Aktivitäten, Aufgaben, Import, Team, Login)
src/app/api/export/         CSV-Export
src/lib/                    Datenbank, Login, Duplikat-Erkennung, Beschriftungen
src/components/             Formulare und UI-Bausteine
```

Auswahllisten wie Kontakt-Ergebnisse oder Kerngeschäft werden in `prisma/schema.prisma` (Enums) und `src/lib/labels.ts` (Beschriftungen) angepasst.

## Zugangsdaten wechseln (Datenbank-Passwort / AUTH_SECRET)

1. **Supabase** → Database → Settings → „Reset database password“ → „Generate a password“ (nur Buchstaben/Zahlen) → speichern
2. **AUTH_SECRET** neu erzeugen: `openssl rand -base64 32`
3. **Vercel** → Environment Variables → `DATABASE_URL`, `DIRECT_URL` (neues Passwort zwischen `:` und `@`) und `AUTH_SECRET` ersetzen, Environment „Production“
4. Neu deployen (Deployments → „⋯“ → Redeploy)

Typische Fehler (Build bricht mit `P1000` ab): Passwort nur in einer der beiden URLs geändert, `[ ]` aus der Supabase-Vorlage stehen gelassen, Benutzer `postgres` statt `postgres.<projekt-ref>`, Leerzeichen am Rand.

Zwischen Schritt 1 und 4 ist die App nicht erreichbar. Nach einem neuen `AUTH_SECRET` muss sich jeder einmal neu einloggen.
