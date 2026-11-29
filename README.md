# BurgerShot-Discord-Bot

Der Preisrechner für PLZ 8092 als Discord-Bot mit den 14 Artikeln und Preisen aus der HTML-Vorlage.

- `/burgershot preise` zeigt die Speisekarte.
- `/burgershot rechnen burger-shot:2 shot-fries:1` ergibt **850 $**. Wähle die Namen der gewünschten Produkte im Discord-Menü und gib ihre Mengen ein. Ausgelassene Produkte zählen als 0.
- Die Rechnung enthält Einzelposten, den Gesamtpreis, den kopierbaren Betrag und den Rechnungstext mit Datum in der Zeitzone Europe/Berlin.
- Die Antworten sind nur für die Person sichtbar, die den Befehl ausführt. Jede Berechnung beginnt ohne vorherige Mengen.

## Einrichtung

1. Installiere Node.js ab 24.17.0.
2. Erstelle im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung. Erzeuge unter **Bot** einen Bot-Token.
3. Aktiviere unter **Installation** den Kontext **Guild Install**. Wähle für diesen Kontext die Scopes `bot` und `applications.commands`. Verwende den Installationslink der Anwendung, um den Bot deinem Server hinzuzufügen. Administratorrechte musst du dem Bot nicht geben.
4. Aktiviere in Discord unter **Einstellungen → Erweitert** den Entwicklermodus. Klicke den Server mit der rechten Maustaste an und kopiere seine Server-ID.
5. Öffne PowerShell im entpackten Ordner und führe aus:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   Trage den Bot-Token bei `DISCORD_TOKEN=` und die Server-ID bei `DISCORD_GUILD_ID=` ein. Behalte die Datei mit dem Token für dich.
6. Installiere die Abhängigkeiten und starte den Bot:

   ```powershell
   npm.cmd install
   npm.cmd start
   ```

Beim Start registriert der Bot den Befehl auf diesem Server. Lass den Prozess laufen, damit Discord-Anfragen beantwortet werden. Preise und Produktnamen stehen in `rechner.js`.

