# Turniermanager

Lokal laufende, **offline-fähige** Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Keine Mannschaften, Ergebnisse, Tabellen oder Cloud-Synchronisierung.

**Spezifikation:** `Turniermanager_Spezifikation_v1.5.md` (maßgeblich)
**Technologien:** Vanilla JavaScript, HTML, CSS als gemeinsamer Web-Kern; Electron für Windows/Linux, Capacitor für Android
**Lizenz:** MIT – siehe `LICENSE`

---

## Status

Phase 0 (Grundlagen) ist abgeschlossen. Nächster Schritt: **Phase 1 – Spieltimer und Blocksteuerung** (Spezifikation 13).

Die App startet, zeigt aber noch keine Turnierfunktionen, sondern nur Kopfzeile, Uhrzeit und den Status des Takts.

---

## Entwicklungsphasen

| Phase | Inhalt | Stand |
|-------|--------|-------|
| 0 – Grundlagen | Electron exakt festgelegt, Ordnerstruktur, ES-Module, `app://`, Sandbox, Einzelinstanz; Plattformschnittstelle mit Speicher-Implementierung und Vertragstest; Kern-Gerüst (Zustandsautomat, Effekte), Teststruktur mit `node:test` | erledigt |
| 1 – Spieltimer und Blocksteuerung | Plan laden, Spielblöcke, Start/Pause/Weiter, Korrektur, Sync, Nächster Block, Durchläufe, Springen, Block neu starten, Rückgängig | offen |
| 2 – Zeitplan, Turnierablauf, Planeditor | Planeditor, geplante Zeiten, Einstiegsblock, Uhrzeitblöcke, Turnierkopie und Plankorrektur, Zeitplanabweichung | offen |
| 3 – Signale | Reihenwechsel-Buzzer, Nachhol-Regel, Endsignal, optisches Doppel, Testton | offen |
| 4 – Persistenz und Robustheit | SQLite, Fehlerprotokoll, Wiederherstellung, Standby, Wachhalten | offen |
| 5 – Musik, Oberfläche, Windows-Build | Musik/Playlist, Logo, Touch-Oberfläche, Portable EXE, Latenzmessung, Checkliste, Abnahmetest mit Stadionuhr | offen |
| 6 – Linux- und Android-Build | AppImage/`.deb`, Android-Erkundung, Capacitor-Hülle, signierte APK | offen |

---

## Umgebung

| Baustein | Version |
|----------|---------|
| Betriebssystem | Windows 11 |
| Node.js (lokal, für Tests) | 22.22 |
| Electron (exakt festgelegt) | 45.5.0 – enthält Node 24.22 und `node:sqlite` (SQLite 3.54) |
| electron-builder (exakt festgelegt) | 26.18.0 |

Es gibt keine Laufzeit-Abhängigkeiten; beide Pakete sind reine Entwicklungswerkzeuge.

---

## Befehle

```bash
npm install          # einmalig: Abhängigkeiten installieren
npm start            # App starten (Electron)
npm run dev:web      # Oberfläche im Browser: http://localhost:5173 (Daten nur im Arbeitsspeicher)
npm test             # alle Node-Tests
npm run test:smoke   # Smoke-Test der echten Electron-App
npm run dist         # portable Windows-EXE (ab Phase 5 relevant)
```

Stand Phase 0: `npm test` → 80 Tests bestanden; `npm run test:smoke` → 13 Prüfungen bestanden.

---

## Projekt-Struktur

```
├─ web/                  # gemeinsamer Web-Kern (zugleich Web-Verzeichnis für Capacitor)
│  ├─ core/              # Fachlogik als reiner Zustandsautomat, unter Node testbar
│  ├─ runtime/           # Store, Effekt-Schicht, Zeitquelle, Prüftakt
│  ├─ platform/          # Plattformschnittstelle: Vertrag, memory, electron
│  ├─ ui/                # Oberfläche (HTML/CSS/JS, ohne Fachlogik)
│  ├─ index.html
│  └─ main.js            # Einstiegspunkt, wählt die Plattform-Implementierung
├─ electron/             # Hauptprozess, app://-Protokoll, IPC, preload.cjs
├─ scripts/              # Entwicklungsserver (nicht im Build)
├─ test/                 # Tests (Kern, Laufzeit, Vertrag, app://, Smoke-Test)
├─ Doc/                  # Dokumentation
└─ ASSETS/               # lokales Entwicklungsmaterial – nicht im Repository, nicht im Build
```

---

## Hinweise

- `ASSETS/` enthält urheberrechtlich geschütztes Material (Musik, Logos, Fremd-Sounds) und ist per `.gitignore` ausgeschlossen. Es darf weder ins Repository noch in einen Build.
- Das Projekt ist vereinsneutral: keine Vereinsnamen, -logos oder -farben in Code, Doku oder Beispielplänen.
- Die Electron-Anbindung von Plänen, Laufzeitdaten und Einstellungen folgt in Phase 4, die von Musik, Logo und eigenen Signaltönen in Phase 5. Bis dahin liegen diese Daten nur im Arbeitsspeicher und gehen beim Beenden verloren.
