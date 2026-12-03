# Offene Punkte

Stand: 03.12.2026, nach Phase 5 Teil 1–4 (Musik, Logo und „Über“, Touch-Oberfläche, Checkliste und Kurzanleitung), 16:9-Layout und M3U-Import, Endsignal je Spielblock und Uhrzeitblock bis zur festen Uhrzeit.

Alle Fehler und Kleinigkeiten aus dem Abgleich sind behoben (Commits nach `98dac14`, Tests in `test/core/specReview.test.js` und im Smoke-Test). Nächster Schritt: Phase 5 Teil 5 (Windows-EXE, Latenzmessung, Abnahmetest mit Stadionuhr – braucht den Nutzer vor Ort).

## Phase 5 – Entscheidungen (vom Nutzer am 03.12.2026 bestätigt)

Teil 1–4 wurden ohne vorheriges Arbeitsdokument umgesetzt („mach gleich alles bis 4“). Diese Entscheidungen habe ich selbst getroffen; der Nutzer hat alle 18 so bestätigt („momentan alles ok“). Ergänzungen aus der Durchsicht stehen jeweils mit **Ergebnis:** dabei.

1. **Hauptzeit im Hochformat (Zielkonflikt in Spezifikation 10):** 20 % Ziffernhöhe passt im Hochformat nicht in die Breite – „24:00“ bräuchte bei 800 × 1280 ca. 930 px. Die Hauptzeit ist jetzt so groß, wie Höhe und Breite es erlauben: im Querformat ≥ 20 % (gemessen), im Hochformat ca. 15 %. **Ergebnis:** Spezifikation 10 auf „im Querformat“ präzisiert (samt Punkt 16).
2. **Musikordner-Pfad nur im Hauptprozess** (`userData/musikordner.json`), nicht in den Geräteeinstellungen – so kann die Oberfläche den Dateizugriff nicht auf andere Ordner umlenken.
3. **Einlesen des Musikordners:** bis 6 Unterordner tief, höchstens 5000 Titel, ohne Verknüpfungen und versteckte Dateien. Titel werden über ihren Pfad relativ zum Musikordner erkannt (auch beim Export/Import).
4. **Vorhören** nur, wenn Musik erlaubt ist (nicht im Spiel- oder Penaltyblock); es endet nach dem Titel und ändert die Position der Playlist nicht.
5. **Ende der Playlist ohne Wiederholen:** ein erneuter Druck auf ▶ beginnt eine neue Runde.
6. **„Vorheriger Titel“** startet den laufenden Titel neu, wenn schon mehr als 3 s gespielt sind (wie bei üblichen Abspielern).
7. **Ducking:** Musik während eines Signals auf 20 % (ca. −14 dB), 80 ms absenken, 0,4 s zurückführen. **Ergebnis:** so lassen, beim Abnahmetest in der Halle prüfen (Teil 5).
8. **Anordnung:** Musiksteuerung in der rechten Spalte über der Blockliste, ohne Turnier unter der Planauswahl. Ausblenddauer in den Einstellungen wählbar (sofort bis 5 s, Standard 1,5 s).
9. **Version nur unter „Über“** (Einstellungen) statt in der Kopfzeile – sonst bricht die Kopfzeile bei 1280 px in zwei Zeilen um.
10. **Checkliste:** eingeklappt als Knopf „Einsatz-Checkliste · n/7“ oben in der rechten Spalte statt eines Eintrags in der Kopfzeile (gleicher Grund). Der Haken-Stand gehört zur Turnier-Kennung: Laden und Zurücksetzen beginnen leer, eine Wiederherstellung behält ihn. Der Windows-Punkt erscheint auf allen Desktop-Plattformen; für Linux passe ich ihn in Phase 6 an.
11. **App-Symbol:** Stoppuhr mit grünem Restzeit-Sektor, erzeugt von `scripts/make-icon.js` (SVG und PNG 512 × 512 aus derselben Geometrie, ohne Fremdpakete).
12. **Logo-Wechsel:** das alte Bild bleibt im Ordner `dateien` liegen (wenige KB; kein Aufräumen).
13. **Entwicklungsserver** (`npm run dev:web`): Musik spielt dort nicht, weil die Speicher-Implementierung keine echten Dateien liefert.

Nach der Rückmeldung „16:9 ohne Scrollen, Ablauf für sich scrollbar“ und „M3U-Import“ (große Variante freigegeben):

14. **Querformat:** große Taste rechts neben der Hauptzeit (Sync darunter), darunter Zeitplanzeile, Einstellungen bzw. „Pause anpassen“, Zeitkorrektur und Blockwechsel. Das Hochformat bleibt untereinander und scrollt wie bisher als Seite.
15. **Was passt (gemessen):** Die Seite scrollt in der Turnieransicht nie. Bei 1920 × 1080, 1536 × 864 und 1366 × 768 passt alles in jedem Zustand ohne Scrollen. Bei 1280 × 720 scrollt nur vor dem Anpfiff die Hauptspalte ein Stück (ca. 50 px, „Nächster Block“ unten). **Ergebnis:** so lassen, das Einsatzgerät ist größer als 1280 × 720. Der Ablauf scrollt immer für sich und rückt beim Blockwechsel den vorherigen und den aktiven Block nach oben.
16. **Lange Anzeigen** (Countdown ab 1 Stunde, Spieldauer ab 100 min) werden neben der Taste kleiner als 20 % der Fensterhöhe – sonst würde die Ansicht beim Wechsel auf „MM:SS“ mitten im Block umspringen. „MM:SS“ erreicht ≥ 20 % ab 1280 × 720 (gemessen).
17. **Platz sparen:** Vor dem Anpfiff entfällt die Zeile „Spieldauer · Reihenzeit“ über der Zeit (die Einstellungen zeigen beide Werte). Der Hilfetext der absoluten Korrektur steht nur bei breiter Hauptspalte daneben, sonst als Tooltip. Der Ablauf ist zweizeilig (Name; Dauer, Typ und Status). Die Musiksteuerung ist im Spielblock neben dem Ablauf eingeklappt („Musik · gesperrt“, aufklappbar), „Playlist …“ steht in ihrer Kopfzeile.
18. **M3U-Import:** Zuordnung über das Pfadende (z. B. „D:\Musik\Pause\Titel 1.mp3“ → „Pause/Titel 1.mp3“, egal wo der Ordner liegt), sonst über einen im Musikordner eindeutigen Dateinamen; Groß- und Kleinschreibung zählt nicht. Web-Adressen und `#EXTINF` werden übergangen, nicht gefundene Einträge wie geschrieben aufgelistet. Dateien ohne gültiges UTF-8 werden als Windows-1252 gelesen. Export bleibt JSON.

## Entscheidungen des Nutzers

- **A) Korrektur nach oben genau auf eine übersprungene Marke:** umgesetzt – die Marke ist wieder offen und ertönt sofort bzw. bei „Weiter“ (Spezifikation 5.5 ergänzt).
- **B) Kurzeingabe in Zeitfeldern:** „45“ bedeutet weiterhin 45:00 (`parseClockInput` in `web/core/time.js`). Bei der Restzeit kurz vor Schluss könnte 0:45 gemeint sein. **Vorerst so lassen**, bei Bedarf später eine Rückfrage bei zwei Ziffern ergänzen.
- **C) „Gesperrt“ in der Plankorrektur:** Weiterhin sind alle Blöcke mit irgendeinem Durchlauf gesperrt, auch bereits gelaufene Pausenblöcke (`lockedBlockIds` in `web/core/correction.js`). **Vorerst so lassen.** Alternative für später: nur Spielblöcke mit gestartetem Durchlauf und den aktiven Spielblock sperren.
- **D) Endsignal im Spielblock:** je Block abschaltbar mit Standardwert in den Turnierangaben, weil die Stadionuhr bei 00:00 selbst eine Sirene auslösen kann – umgesetzt (Spezifikation 5.7).
- **E) Uhrzeitblock vor fester Uhrzeit:** reicht bis zu dieser, die Dauer ergibt sich (Variante A: kein Dauerfeld, gilt auch für Penalty und jeden Folgeblock, 0 min = Warnung, Zurückstellen auf „im Anschluss“ übernimmt die abgeleitete Dauer) – umgesetzt (Spezifikation 3.2).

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
