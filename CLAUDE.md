# CLAUDE.md

Mehrzeilige, zweispaltige Statusline für Claude Code (Windows-Fokus, läuft auch unter Linux).

## Dateien

- `statusline.js` – die Statusline. Liest das JSON von Claude Code über stdin und schreibt fünf Zeilen mit ANSI-Farben nach stdout. Keine npm-Abhängigkeiten, nur Node-Bordmittel (`fs`, `os`, `path`, `child_process`).
- `install.ps1` – kopiert `statusline.js` nach `%USERPROFILE%\.claude\` und setzt den Eintrag `statusLine` in `settings.json` (`node <pfad>`, `refreshInterval: 30`). Vorher wird eine Sicherung als `settings.json.bak` angelegt.
- `README.txt` – Anleitung für Endnutzer (automatische und manuelle Installation).

## Aufbau von statusline.js

- Linke Spalte `L` (5 Zeilen): Benutzer/Pfad/Git-Branch, Modell/Aufwand/Thinking/Sitzung, Prompts/bearbeitete Dateien/Version, Kontext/Kosten/Zeilen, 5h- und 7d-Limit mit Tempo.
- Rechte Spalte `R`: RAM, Festplatte, Power (Akku), Laufzeit/Uhrzeit. Sie wird rechtsbündig als Block gesetzt und **ausgeblendet**, wenn das Terminal zu schmal ist (`gap < 2`). Der Rand von 4 Zeichen verhindert, dass Claude Code die Zeile abschneidet.
- `transcriptStats()` wertet die Transkript-JSONL aus: zählt Prompts (ohne Sidechain, Meta und tool_result) und merkt sich Dateien aus `Edit`/`Write`/`NotebookEdit`/`MultiEdit`.
- `battery()` fragt unter Windows `Win32_Battery` per PowerShell ab und **cacht das Ergebnis 60 s** in `%TEMP%\claude-statusline-battery.json`, weil der Aufruf langsam ist.
- Fehlende Eingabefelder führen nie zum Absturz: überall gibt es Fallbacks (`?`, `–`, 0 %). Das soll so bleiben.

## Testen

```powershell
'{}' | node .\statusline.js
```

Mit echten Feldern testen, z. B. `context_window`, `rate_limits`, `cost`, `model`, `transcript_path`:

```powershell
'{"model":{"display_name":"Opus"},"context_window":{"used_percentage":42},"rate_limits":{"five_hour":{"used_percentage":30}}}' | node .\statusline.js
```

Installation testen: `.\install.ps1` und danach Claude Code neu starten.

## Konventionen

- Texte, die der Nutzer sieht, und Kommentare sind auf Deutsch. In `statusline.js` werden echte Umlaute verwendet, in `install.ps1` und `README.txt` ASCII-Umschreibungen (ae/oe/ue), damit es keine Encoding-Probleme mit Windows PowerShell 5.1 gibt.
- Die Statusline wird alle 30 s und bei Ereignissen ausgeführt und muss deshalb schnell bleiben: externe Prozesse nur mit `timeout` aufrufen und langsame Abfragen cachen.
- Die sichtbare Breite wird mit `vlen()` berechnet (ANSI-Codes entfernt, Unicode-sicher). Für Ausrichtung nie `.length` verwenden.
