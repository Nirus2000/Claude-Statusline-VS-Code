Claude Code Statusline
======================

Voraussetzung: Node.js (https://nodejs.org) und Claude Code.

Automatische Installation (Windows):
  1. ZIP entpacken
  2. Im entpackten Ordner PowerShell oeffnen und ausfuehren:
       powershell -ExecutionPolicy Bypass -File .\install.ps1
  3. Claude Code neu starten

Das Skript kopiert statusline.js nach %USERPROFILE%\.claude\ und traegt
den statusLine-Eintrag in settings.json ein. Bestehende Einstellungen
bleiben erhalten, eine Sicherung liegt als settings.json.bak daneben.

Manuelle Installation:
  statusline.js nach %USERPROFILE%\.claude\ kopieren und in
  %USERPROFILE%\.claude\settings.json ergaenzen (Benutzername anpassen):

  "statusLine": {
    "type": "command",
    "command": "node C:/Users/<BENUTZER>/.claude/statusline.js",
    "refreshInterval": 30
  }
