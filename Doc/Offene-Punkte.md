# Offene Punkte

Stand: 26.11.2026, nach Phase 3 (Signale). Ergebnis eines Abgleichs von Code und Spezifikation 1.5 durch zwei unabhängige Prüfungen; die Fehler 1–4 sind zusätzlich nachgestellt bzw. im Code bestätigt.

Bei Phase 0–3 fehlt kein Punkt aus §13. Nächste Schritte: zuerst die Fehler unten beheben (je mit Test), dann die Fragen A–C klären, danach Phase 4.

## Fehler (bestätigt)

1. **Absturz nach Plankorrektur mit „feste Uhrzeiten mitverschieben“** (3.2, 8.3, 12). Wird die Startzeit stark verschoben, setzt `shiftFixedStarts` (`web/core/tournament.js`) eine aus dem Tag fallende feste Uhrzeit auf `'ungültig'`. Die Prüfung erkennt das nicht, weil `validateCorrection` Fehler gesperrter Blöcke ausfiltert und `validatePlan` nach Strukturfehlern vor der Mitternachtsprüfung abbricht. Danach wirft `computeSchedule` bei jedem Aufruf, und die Render-Schleife (`web/ui/app.js`) stirbt.
   - Nachgestellt: Laden um 12:35, Spiel 3 starten, „Nächster Block“, Startzeit auf 22:00 mit Mitverschieben.
   - Lösung: Mitverschieben aus dem Tag heraus als Fehler ablehnen, unabhängig von gesperrten Blöcken. Außerdem die Render-Schleife robust machen (`requestAnimationFrame` zuerst anmelden bzw. `try/finally`).
2. **„Turnier zurücksetzen – mit den Korrekturen von heute“ scheitert stumm** (4.10, 8.3). Im laufenden Turnier ist eine feste Uhrzeit vor dem Start nur eine Warnung. `TOURNAMENT_LOAD` prüft aber streng und wirft; `resetTournament` (`web/ui/actions.js`) fängt das nicht ab.
   - Lösung: Beim Zurücksetzen mit der Turnierkopie mit `running: true` prüfen bzw. laden. Mindestens eine verständliche Meldung zeigen.
3. **Häkchen „für alle folgenden Spiele“** (4.4, 4.12, `web/ui/mainView.js`). Das Häkchen wird bei jedem Bild auf „Vorgabe aktiv“ gesetzt, und jede Änderung läuft dann mit `applyToFollowing = true`. Ein einzelnes Spiel lässt sich bei aktiver Vorgabe nicht abweichend einstellen; Abhaken hebt die Vorgabe ganz auf.
   - Lösung: Das Häkchen gilt nur für die aktuelle Änderung (Standard: aus). Die aktive Vorgabe wird getrennt angezeigt und über „Vorgabe aufheben“ entfernt. Den Wert am Häkchen anzeigen („Ab jetzt alle Spiele: 20:00“).
4. **Fokus in der Speicher-Rückfrage auf „Korrekturen speichern“** (10.1, `web/ui/actions.js`, `focusValue: 'save'`). Er gehört auf die sichere Option (Abbrechen).
5. **Kleinere Fehler**
   - Sync-Hinweis sagt „erst ‚Weiter‘“, auch in `stopped` (dort „Start“) und `finished` (`web/core/queries.js`, `HINTS.syncNotRunning`).
   - Import entfernt über `normalizePlan` manche Validierungsfehler stillschweigend (z. B. `endSignal` an Spielblöcken), statt den Plan als fehlerhaft zu kennzeichnen (8.1). Lösung: Import speichert den Inhalt unverändert.
   - Laufzeitvorgabe wird wirkungslos, wenn ihr Ankerblock per Plankorrektur gelöscht wird (möglich, wenn dessen Durchlauf verworfen wurde), bleibt aber angezeigt (4.12). Lösung: Ankerblock mit Vorgabe in der Korrektur nicht löschbar machen oder die Vorgabe sauber umhängen bzw. aufheben.
   - Steuerleiste im Editor (`web/ui/controlBar.js`) erlaubt „Weiter zu …“, bietet aber kein Rückgängig mit Restfrist (4.7).

## Fragen an den Nutzer (noch offen)

- **A) Korrektur nach oben genau auf eine übersprungene Marke** (5.5). Beispiel: Tippfehler 7:00 statt 17:00, danach genau 17:00. Bisher bleibt die Marke 17:00 stumm (`crossMarks` öffnet nur Marken strikt unter der neuen Restzeit). Vorschlag: wieder offen, ertönt sofort bzw. bei „Weiter“, wie bei „genau getroffen“.
- **B) Kurzeingabe in Zeitfeldern.** „45“ bedeutet 45:00 (`parseClockInput`); bei der Restzeit kurz vor Schluss könnte 0:45 gemeint sein. Vorschlag: so lassen.
- **C) „Gesperrt“ in der Plankorrektur** (8.3). Bisher sind alle Blöcke mit irgendeinem Durchlauf gesperrt, auch bereits gelaufene Pausenblöcke. Vorschlag: nur Spielblöcke mit gestartetem Durchlauf und den aktiven Spielblock sperren.

## Kleinigkeiten (bei Gelegenheit)

- Dieselbe eigene Tondatei für beide Signale gewählt: keine Warnung „gleicher Ton“, weil Datei-IDs verglichen werden.
- „Speichern unter“ bzw. neuer Plan mit vorhandenem Namen legt still einen zweiten Plan gleichen Namens an (Namenskonflikt-Dialog nur beim Import).
- Warnung zum Ausgabegerät über `devicechange` meldet womöglich auch Eingabegeräte; reiner Wechsel des Standard-Ausgabegeräts evtl. nicht.
- Endsignal im Pausenblock wird nur über „Pause anpassen“ wieder scharf, nicht wenn die Dauer per Plankorrektur verlängert wird (5.7 wörtlich so; 8.3 behandelt beide Wege gleich).
- „Pause anpassen“ verschiebt auch die feste Uhrzeit eines gesperrten Folgeblocks; dabei entstehende Überschneidungen werden nicht als Warnung gezeigt.
- Mitternachtsprüfung nur für das Ende des letzten Blocks; ein Block mittendrin kann über eine feste Uhrzeit nach Mitternacht liegen.
- „Übersprungen“ erscheint nach einem verworfenen, nie gestarteten Besuch wieder (`skippedBlockIds` wird nicht bereinigt).
- Sync auf 00:00 mit Marke ≤ 5 s darüber: Nachhol-Buzzer und Endsignal gleichzeitig.
- Testton nur in den Einstellungen, dort ohne Steuerleiste.
- Banner verschieben das Layout (große Taste rutscht während des Spiels).
- Hauptzeit `24vh` ergibt evtl. nur ca. 17 % Ziffernhöhe statt 20 % (prüfen in Phase 5).
- Codequalität (11.4): `web/core/tournament.js` zu groß (Plankorrektur, Pause anpassen, Endsignal-Prüfung auslagern); Blocktyp-Abfragen außerhalb von `blockKinds.js` (`plan.js`, `planEditing.js`, `editorView.js`); einzelne Fachentscheidungen in `ui/actions.js` (Frage zum Mitverschieben, `dateCorrected` beim Zurücksetzen).
- Spezifikation: Das technische Protokoll steht in §13 noch unter Phase 4, ist aber vorgezogen (Änderungstabelle 1.5).
