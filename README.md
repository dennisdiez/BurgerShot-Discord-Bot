# BurgerShot-Discord-Bot mit Dashboard

Preisrechner für PLZ 8092 mit 14 Artikeln, Teamverwaltung und Discord-Statusmeldungen.

- `/burgershot preise` zeigt die offizielle Speisekarte öffentlich im Discord-Kanal.
- `/burgershot rechnen burger-shot:2 shot-fries:1` ergibt mit den Startpreisen **850 $**. Wähle die gewünschten Optionen in Discord und gib die Mengen ein. Die Antwort enthält Positionen, Gesamtpreis und Rechnungstext und ist nur für dich sichtbar.
- Das Dashboard speichert Preise in SQLite. Beide Discord-Befehle lesen die aktuellen Preise bei jeder Anfrage.
- `logo.png` ist das Logo im Dashboard. Lade dieselbe Datei im Discord Developer Portal unter **Bot → Icon/Avatar** hoch, um sie als Profilbild zu verwenden.

## Installation unter Windows

1. Installiere Node.js ab 24.17.0. Entpacke das ZIP und öffne PowerShell im Ordner mit der `package.json`.
2. Erstelle im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung und erzeuge unter **Bot** einen Bot-Token.
3. Aktiviere **Guild Install** und die Scopes `bot` und `applications.commands`. Verwende den Installationslink, um den Bot auf deinen Server einzuladen.
4. Aktiviere in Discord unter **Einstellungen → Erweitert** den Entwicklermodus. Kopiere per Rechtsklick die ID deines Servers.
5. Lege die lokale Konfiguration an:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   Trage `DISCORD_TOKEN` und `DISCORD_GUILD_ID` ein. Vergib außerdem ein eigenes `DASHBOARD_ADMIN_PASSWORD` mit 12 bis 128 Zeichen. `DASHBOARD_ADMIN_USER` ist standardmäßig `admin`. Beim ersten Dashboard-Start wird dieses Konto in SQLite angelegt. Danach kannst du das Startpasswort aus der `.env` entfernen und das Kontopasswort über das Dashboard ändern.
6. Installiere die Abhängigkeiten und starte den Bot:

   ```powershell
   npm.cmd install
   npm.cmd start
   ```

7. Öffne für das Dashboard ein zweites PowerShell-Fenster im selben Ordner und starte:

   ```powershell
   npm.cmd run dashboard
   ```

   Rufe auf dem Host `http://127.0.0.1:3000` auf und melde dich an. Lass beide Prozesse laufen. Bot und Dashboard verwenden den Ordner `data/` im Projektordner. Sichere diesen Ordner beim Umzug oder Update, damit Preise und Konten erhalten bleiben.

## Teamzugänge

| Rolle | Preise ansehen | Preise ändern | Teamkonten verwalten |
| --- | --- | --- | --- |
| Admin | Ja | Ja | Ja |
| Preise bearbeiten | Ja | Ja | |
| Nur lesen | Ja | | |

Admins können unter **Teamzugänge** Konten hinzufügen, Rollen ändern und Konten entfernen. Teile Startpasswörter privat. Jedes Teammitglied kann nach dem Login sein Passwort ändern.

Standardmäßig ist das Dashboard nur auf dem Rechner erreichbar, auf dem es läuft. Soll das Team von anderen Geräten zugreifen, betreibe beide Prozesse auf demselben Host und setze einen HTTPS-Reverse-Proxy vor das Dashboard. Trage dessen öffentliche Adresse ohne Pfad als `DASHBOARD_URL=https://deine-domain.de` ein. Der Proxy leitet an `http://127.0.0.1:3000` weiter und reicht den ursprünglichen `Host`- und `Origin`-Header durch. Schicke deinem Team die HTTPS-Adresse.

## Statusmeldungen in Discord

1. Kopiere per Rechtsklick die ID des gewünschten Discord-Textkanals und trage sie als `DISCORD_STATUS_CHANNEL_ID` in `.env` ein.
2. Erlaube dem Bot in diesem Kanal **Kanal ansehen** und **Nachrichten senden**.
3. Starte den Bot. Der erste gemeldete Start schreibt **gestartet**, weitere Starts für dieselbe Bot- und Kanal-ID schreiben **neu gestartet**.
4. Beende den Bot im Terminal per **Strg+C**. Bei regulärem Beenden über ein unterstütztes Signal sendet er vor dem Abschalten **gestoppt**, sofern die Discord-Verbindung noch funktioniert. Unter Windows ist **Strg+C** der einfachste Weg. Nach einem Absturz, Stromausfall oder erzwungenen Abbruch kann der Bot selbst keine Stoppmeldung senden.

Veröffentliche beim Teilen des Bots die ZIP oder den Quellcode mit der leeren `.env.example`. Halte die echte `.env` und den Ordner `data/` privat.


## Offizielle Preisliste im Discord-Kanal

1. Kopiere die ID deines Discord-Textkanals, zum Beispiel von `#preise`.
2. Ergänze `DISCORD_PRICE_CHANNEL_ID=DEINE_KANAL_ID` in deiner bestehenden `.env`. Erlaube dem Bot dort **Kanal ansehen**, **Nachrichten senden** und **Nachrichtenverlauf lesen**.
3. Starte den Bot neu. Er postet die Preisliste beim ersten Start und bearbeitet dieselbe Nachricht, wenn ein Preis im Dashboard gespeichert wird. Der Bot prüft die Daten alle zehn Sekunden. Falls die Nachricht gelöscht wird, legt er sie bei der nächsten Prüfung der Discord-Nachricht erneut an.
4. Du kannst die Nachricht in Discord anheften. Der Bot merkt sich ihre ID in `data/`. Bewahre diesen Ordner beim Update auf.

## Gemeinsamer Start bei HafenBotHosting

1. Lade den entpackten Projektordner hoch. Lege die Startdatei auf `bot.js` bzw. den Startbefehl auf `npm start` fest. Verwende die mitgelieferte `package.json` und Node.js ab 24.17.0.
2. Setze im Hosting-Panel die privaten Umgebungsvariablen `DISCORD_TOKEN`, `DISCORD_GUILD_ID`, `DASHBOARD_ADMIN_USER` und beim ersten Start `DASHBOARD_ADMIN_PASSWORD`. Falls gewünscht, ergänze die IDs für Preis- und Statuskanal.
3. Aktiviere im Hosting-Panel unter **Einstellungen → Web-Dashboard** die Funktion, wähle deine Subdomain und gib Port `3000` ein. Laut Hosting-Anleitung setzt der Anbieter `PORT` und `PUBLIC_URL` automatisch.
4. Starte den Bot. Sobald `PUBLIC_URL` gesetzt ist, startet `bot.js` auch das Dashboard im selben Prozess. Es lauscht auf `0.0.0.0:$PORT`. Rufe deine HTTPS-Adresse auf und melde dich an.
5. Bewahre den Ordner `data/` bei Updates auf einem persistenten Dateisystem auf. Dort liegen Preise, Teamkonten und die ID der Discord-Preisliste.

Lokal gelten weiterhin die beiden Startbefehle aus der Windows-Anleitung. Setze `PUBLIC_URL` nur für den gemeinsamen Start hinter einem HTTPS-Proxy.

## Admin-Zugang wiederherstellen

1. Setze im privaten Hosting-Panel `DASHBOARD_ADMIN_PASSWORD` auf ein neues, einzigartiges Passwort mit 12 bis 128 Zeichen.
2. Setze `DASHBOARD_ADMIN_RESET_ID` auf eine neue Kennung wie `recovery-1`. Bei späteren Wiederherstellungen verwende eine andere Kennung.
3. Starte den Bot mit dem Dashboard neu. Im Startprotokoll steht `Admin-Passwort einmalig zurückgesetzt. Benutzername: …`. Verwende für die Anmeldung genau diesen Benutzernamen. Wenn es nur ein Admin-Konto gibt, greift die Wiederherstellung auf dieses Konto zurück, falls `DASHBOARD_ADMIN_USER` davon abweicht. Bei mehreren Admin-Konten muss `DASHBOARD_ADMIN_USER` zu einem vorhandenen Admin passen.
4. Entferne anschließend `DASHBOARD_ADMIN_RESET_ID` und `DASHBOARD_ADMIN_PASSWORD` aus dem privaten Panel. Eine verbrauchte Kennung wird bei einem weiteren Start übersprungen. Beim Zurücksetzen werden bestehende Sitzungen des betroffenen Admins abgemeldet. Preise und Teamkonten bleiben im Ordner `data/` erhalten.

## Bestehende HafenBotHosting-Installation aktualisieren

Entpacke die ZIP direkt in den Projektordner, sodass `package.json` und `bot.js` nebeneinander liegen.
Nutze `npm start` im Hosting-Panel. Falls das Panel eine Startdatei verlangt, funktionieren `bot.js`
und `start.js`. Behalte deinen vorhandenen Ordner `data/` und die privaten Umgebungsvariablen.
Lasse die Abhängigkeiten mit `npm install` neu installieren, wenn dort noch eine alte `package-lock.json` liegt.
Bei korrekter Konfiguration zeigt das Startprotokoll `BurgerShot-Dashboard: https://…`.
Falls `PUBLIC_URL` im Panel nicht automatisch auftaucht, setze sie auf deine genaue HTTPS-Adresse ohne Pfad.
Der eingestellte Panel-Port muss dem Wert von `PORT` entsprechen. Standard ist 3000.
Wenn der Start scheitert, zeigt die Konsole `Dashboard-Start fehlgeschlagen` mit dem konkreten Grund.

## Produkte hinzufügen

Melde dich als Admin an und wähle im Dashboard **Produkt hinzufügen**. Gib Name und Preis ein und
wähle Essen, Desserts oder Getränke. Die Speisekarte und die Optionen unter `/burgershot rechnen`
aktualisieren sich automatisch, sobald der Bot die Änderung erkennt. Die Speisekarte fasst insgesamt
25 Artikel, da Discord höchstens 25 Optionen pro Unterbefehl unterstützt. Vorhandene Preise und
Teamkonten bleiben im Ordner `data/` erhalten.

## Produkte löschen

Als Admin wählst du unter einem Produkt **Löschen → Endgültig löschen**. Das funktioniert auch bei
den ursprünglichen Artikeln. Die Preisangabe entfällt, die Discord-Preisliste und der Bestellbefehl
aktualisieren sich automatisch und der Platz kann für ein anderes Produkt genutzt werden.

Die öffentliche Preisliste erscheint als Discord-Embed. Erlaube dem Bot im Preiskanal zusätzlich
**Links einbetten**. Eine bestehende Preisnachricht wird beim Neustart im selben Beitrag umgestellt.

## Anzeigename, PLZ und Discord-Server ändern

Öffne als Admin im Dashboard **Bot-Einstellungen**. Der Anzeigename erscheint im Dashboard, in
Rechnungen und in der Discord-Preisliste. Die PLZ erscheint im Dashboard und in der Preisliste.
Die Einstellungen werden in `data/` gespeichert und überschreiben die ursprüngliche `DISCORD_GUILD_ID`.
Bei einem Serverwechsel muss der Bot auf dem neuen Discord-Server installiert sein. Wenn du dort
automatische Preis- oder Statusmeldungen willst, ändere die jeweiligen Kanal-IDs im Hosting-Panel
und starte neu. Der Anzeigename ändert den Namen in den Ausgaben und im Dashboard.
