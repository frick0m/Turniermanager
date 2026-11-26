# Änderungsliste

Alle nennenswerten Änderungen je Ausgabe. Versionierung nach [Semantic Versioning](https://semver.org/lang/de/).

## [Unveröffentlicht]

### Hinzugefügt
- Grundgerüst nach Spezifikation 1.5, Phase 0: Electron 45.5.0 (exakt festgelegt), ES-Module ohne Bundler, eigenes Protokoll `app://`, Sandbox, Einzelinstanz.
- Plattformschnittstelle mit Vertrag, Speicher-Implementierung und erster Electron-Implementierung (Systemfunktionen, Wachhalten, Standby-Ereignisse); gemeinsamer Vertragstest.
- Kern als Zustandsautomat mit Zeitstempeln, Erkennung von Takt-Lücken, Effekt-Schicht und Prüftakt.
- Tests mit `node:test` und Electron-Smoke-Test.
