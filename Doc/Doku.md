# Turniermanager

Lokal laufende, **offline-fähige** Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Keine Mannschaften, Ergebnisse, Tabellen oder Cloud-Synchronisierung.

**Spezifikation:** `Turniermanager_Spezifikation_v1.5.md` (maßgeblich)
**Technologien:** Vanilla JavaScript, HTML, CSS als gemeinsamer Web-Kern; Electron für Windows/Linux, Capacitor für Android
**Lizenz:** MIT – siehe `LICENSE`

---

## Status

Neustart nach Spezifikation 1.4 (aktuell 1.5). Es gibt noch **keinen Code**. Eine frühere Umsetzung nach Spezifikation 1.3 wird nicht übernommen (Spezifikation 11.5 Nr. 15).

Nächster Schritt: **Phase 0 – Grundlagen** (Spezifikation 13).

---

## Entwicklungsphasen

| Phase | Inhalt | Stand |
|-------|--------|-------|
| 0 – Grundlagen | Electron exakt festgelegt, Ordnerstruktur, ES-Module, `app://`, Sandbox, Einzelinstanz; Plattformschnittstelle mit Speicher-Implementierung und Vertragstest; Kern-Gerüst (Zustandsautomat, Effekte), Teststruktur mit `node:test` | offen |
| 1 – Spieltimer und Blocksteuerung | Plan laden, Spielblöcke, Start/Pause/Weiter, Korrektur, Sync, Nächster Block, Durchläufe, Springen, Block neu starten, Rückgängig | offen |
| 2 – Zeitplan, Turnierablauf, Planeditor | Planeditor, geplante Zeiten, Einstiegsblock, Uhrzeitblöcke, Turnierkopie und Plankorrektur, Zeitplanabweichung | offen |
| 3 – Signale | Reihenwechsel-Buzzer, Nachhol-Regel, Endsignal, optisches Doppel, Testton | offen |
| 4 – Persistenz und Robustheit | SQLite, Fehlerprotokoll, Wiederherstellung, Standby, Wachhalten | offen |
| 5 – Musik, Oberfläche, Windows-Build | Musik/Playlist, Logo, Touch-Oberfläche, Portable EXE, Latenzmessung, Checkliste, Abnahmetest mit Stadionuhr | offen |
| 6 – Linux- und Android-Build | AppImage/`.deb`, Android-Erkundung, Capacitor-Hülle, signierte APK | offen |

---

## Geplante Projekt-Struktur (Spezifikation 11.5 Nr. 14)

```
├─ web/            # Kern, Oberfläche, Plattform-Implementierungen, App-Symbol, Beispielplan
│                  # (zugleich Web-Verzeichnis für Capacitor)
├─ electron/       # Hauptprozess, preload.cjs, SQLite, IPC
├─ android/        # Capacitor-Projekt
├─ test/           # Kern-, Vertrags-, E2E- und Smoke-Tests
├─ Doc/            # Dokumentation (diese Datei, später Kurzanleitung)
└─ ASSETS/         # Lokales Entwicklungsmaterial – nicht im Repository, nicht im Build
```

Befehle für Installation, Start, Tests und Build werden hier ergänzt, sobald Phase 0 das Projekt aufgesetzt hat.

---

## Hinweise

- `ASSETS/` enthält urheberrechtlich geschütztes Material (Musik, Logos, Fremd-Sounds) und ist per `.gitignore` ausgeschlossen. Es darf weder ins Repository noch in einen Build.
- Das Projekt ist vereinsneutral: keine Vereinsnamen, -logos oder -farben in Code, Doku oder Beispielplänen.
