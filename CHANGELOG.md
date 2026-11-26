# Änderungsliste

Alle nennenswerten Änderungen je Ausgabe. Versionierung nach [Semantic Versioning](https://semver.org/lang/de/).

## [Unveröffentlicht]

### Hinzugefügt
- Grundgerüst nach Spezifikation 1.5, Phase 0: Electron 45.5.0 (exakt festgelegt), ES-Module ohne Bundler, eigenes Protokoll `app://`, Sandbox, Einzelinstanz.
- Plattformschnittstelle mit Vertrag, Speicher-Implementierung und erster Electron-Implementierung (Systemfunktionen, Wachhalten, Standby-Ereignisse); gemeinsamer Vertragstest.
- Kern als Zustandsautomat mit Zeitstempeln, Erkennung von Takt-Lücken, Effekt-Schicht und Prüftakt.
- Tests mit `node:test` und Electron-Smoke-Test.
- Phase 1 – Spieltimer und Blocksteuerung:
  - Plan laden mit Prüfung nach Spezifikation 8; Beispielplan wird beim ersten Start bereitgestellt.
  - Spielblöcke: Spieldauer und Reihenzeit vor dem Start einstellbar, optional für alle folgenden Spiele (Laufzeitvorgabe, aufhebbar); Start beim Pfiff, Pause, Weiter; Restzeit wie die Tafel aufgerundet.
  - Zeitkorrektur ±1/±10/±30 s und absolute Eingabe (gültig ab Bestätigung), Sync im 10-Sekunden-Raster, Verhalten bei 00:00.
  - Nächster Block mit Bestätigung bei laufendem Spiel, Springen mit „Neu starten / Weitermachen“, Übersprungen-Kennzeichnung, Block neu starten, Rückgängig mit 10-Sekunden-Frist.
  - Durchläufe werden beim Verlassen festgeschrieben, nie gestartete verworfen; Blockliste mit Status.
  - Feste Tastenbelegung (Leertaste, S, Pfeiltasten), nicht-modale Hinweise und Banner, Dialoge mit Fokus auf „Abbrechen“.
  - Standby-Lücken pausieren einen laufenden Spieltimer rückdatiert; System und Bildschirm bleiben wach, solange ein Turnier läuft.
