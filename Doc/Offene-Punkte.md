# Offene Punkte

Stand: 27.11.2026, nach Phase 3 (Signale) und dem Abgleich mit Spezifikation 1.5.

Alle Fehler und Kleinigkeiten aus dem Abgleich sind behoben (Commits nach `98dac14`, Tests in `test/core/specReview.test.js` und im Smoke-Test). Nächster Schritt: Phase 4.

## Entscheidungen des Nutzers

- **A) Korrektur nach oben genau auf eine übersprungene Marke:** umgesetzt – die Marke ist wieder offen und ertönt sofort bzw. bei „Weiter“ (Spezifikation 5.5 ergänzt).
- **B) Kurzeingabe in Zeitfeldern:** „45“ bedeutet weiterhin 45:00 (`parseClockInput` in `web/core/time.js`). Bei der Restzeit kurz vor Schluss könnte 0:45 gemeint sein. **Vorerst so lassen**, bei Bedarf später eine Rückfrage bei zwei Ziffern ergänzen.
- **C) „Gesperrt“ in der Plankorrektur:** Weiterhin sind alle Blöcke mit irgendeinem Durchlauf gesperrt, auch bereits gelaufene Pausenblöcke (`lockedBlockIds` in `web/core/correction.js`). **Vorerst so lassen.** Alternative für später: nur Spielblöcke mit gestartetem Durchlauf und den aktiven Spielblock sperren.

## Behoben (Überblick)

- Absturz nach Startzeit-Korrektur mit Mitverschieben fester Uhrzeiten aus dem Turniertag – jetzt abgelehnt; Render-Schleife fängt Fehler ab.
- „Turnier zurücksetzen – mit den Korrekturen von heute“ scheiterte stumm – Kopie wird wie im laufenden Turnier geprüft, Fehler werden gemeldet.
- Häkchen „für alle folgenden Spiele“ – gilt nur für Änderungen, solange es angehakt ist, zeigt den Wert, ist je Spiel zunächst aus.
- Fokus der Speicher-Rückfrage auf „Abbrechen“.
- Sync-Hinweis je Status („erst Start“, „erst Weiter“, „abgelaufen“).
- Import speichert unverändert (Fehler werden gekennzeichnet statt still entfernt).
- Ankerblock einer Laufzeitvorgabe in der Plankorrektur nicht löschbar.
- Rückgängig mit Restfrist auch in der festen Steuerleiste (Editor, Einstellungen).
- Gleicher Ton auch bei zweimal gewählter derselben Datei erkannt.
- Namenskonflikt-Rückfrage auch bei „Neuer Plan“ und „Speichern unter“.
- Warnung zum Ausgabegerät nur bei Änderungen der Audio-Ausgänge (inkl. Standard-Ausgang).
- Pausen-Endsignal wird auch nach verlängernder Plankorrektur wieder scharf.
- „Pause anpassen“ meldet neu entstandene Überschneidungen.
- Mitternachtsprüfung für jeden Block.
- „Übersprungen“ entfällt dauerhaft nach einem Besuch.
- Sync auf 00:00: nur Endsignal.
- Steuerleiste auch in den Einstellungen (Testton während des Turniers).
- Banner schweben über der Ansicht und verschieben die große Taste nicht.
- Hauptzeit ≥ 20 % der Fensterhöhe (im Smoke-Test gemessen).
- Codequalität (11.4): `tournament.js` aufgeteilt (`clockBlocks.js`, `correction.js`, `blockTypes.js`); typabhängige Prüfung, Normalisierung und Editor-Standardwerte in `blockKinds.js`; Fachentscheidungen aus `ui/actions.js` in den Kern (`resetSource`, `correctionNeedsShiftQuestion`).
- Spezifikation: Protokoll in §13 als vorgezogen markiert; Klarstellungen 4.4/4.12/5.5/8 in der Änderungstabelle.
