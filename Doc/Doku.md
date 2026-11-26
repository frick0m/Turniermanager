# Turniermanager

Lokal laufende, **offline-fähige** Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Keine Mannschaften, Ergebnisse, Tabellen oder Cloud-Synchronisierung.

**Spezifikation:** `Turniermanager_Spezifikation_v1.5.md` (maßgeblich)
**Technologien:** Vanilla JavaScript, HTML, CSS als gemeinsamer Web-Kern; Electron für Windows/Linux, Capacitor für Android
**Lizenz:** MIT – siehe `LICENSE`

---

## Status

Phasen 0 bis 3 sind abgeschlossen (Grundlagen; Spieltimer und Blocksteuerung; Zeitplan, Turnierablauf und Planeditor; Signale). Nächster Schritt: **Phase 4 – Persistenz, Plattformschicht und Robustheit** (Spezifikation 13).

Mit der App lassen sich Turnierpläne im Editor erstellen, speichern, importieren und exportieren und ein Turnier vollständig durchführen: Einstieg nach Uhrzeit mit Datumsprüfung, Countdown in Pausen, Pause verlängern/verkürzen, Zeitplanabweichung, Spiele starten/pausieren/korrigieren/synchronisieren, Blockwechsel, Sprünge, Rückgängig, Plankorrektur im laufenden Turnier, Turnier zurücksetzen und beenden mit Speicher-Rückfrage, Reihenwechsel-Buzzer und Endsignal mit optischem Doppel, wählbaren Tönen und Testton.

Noch nicht enthalten:
- Latenzmessung der Signale und Musik (Phase 5)
- Speichern des Turnierstands und der Geräteeinstellungen: Nach dem Schließen sind das laufende Turnier sowie Signal-Lautstärke und Tonwahl weg (Phase 4). **Turnierpläne** werden dagegen bereits dauerhaft gespeichert (Ordner `turnierplaene` im App-Datenverzeichnis, unter Windows `%APPDATA%Turniermanager	urnierplaene`).

---

## Entwicklungsphasen

| Phase | Inhalt | Stand |
|-------|--------|-------|
| 0 – Grundlagen | Electron exakt festgelegt, Ordnerstruktur, ES-Module, `app://`, Sandbox, Einzelinstanz; Plattformschnittstelle mit Speicher-Implementierung und Vertragstest; Kern-Gerüst (Zustandsautomat, Effekte), Teststruktur mit `node:test` | erledigt |
| 1 – Spieltimer und Blocksteuerung | Plan laden, Spielblöcke, Start/Pause/Weiter, Korrektur, Sync, Nächster Block, Durchläufe, Springen, Block neu starten, Rückgängig | erledigt |
| 2 – Zeitplan, Turnierablauf, Planeditor | Planeditor, geplante Zeiten, Einstiegsblock, Uhrzeitblöcke, Turnierkopie und Plankorrektur, Zeitplanabweichung | erledigt (Plandateien bereits dauerhaft gespeichert) |
| 3 – Signale | Reihenwechsel-Buzzer, Nachhol-Regel, Endsignal, optisches Doppel, Testton | erledigt (eigene Tondateien bereits dauerhaft gespeichert) |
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

Stand Phase 3: `npm test` → 332 Tests bestanden; `npm run test:smoke` → 69 Prüfungen bestanden (inkl. Bedienung der echten Oberfläche und hörbarer Signaltöne).

---

## Projekt-Struktur

```
├─ web/                  # gemeinsamer Web-Kern (zugleich Web-Verzeichnis für Capacitor)
│  ├─ core/              # Fachlogik als reiner Zustandsautomat, unter Node testbar
│  ├─ runtime/           # Store, Effekt-Schicht, Zeitquelle, Prüftakt
│  ├─ platform/          # Plattformschnittstelle: Vertrag, memory, electron
│  ├─ ui/                # Oberfläche (HTML/CSS/JS, ohne Fachlogik)
│  ├─ assets/plans/      # mitgelieferter Beispielplan
│  ├─ index.html
│  └─ main.js            # Einstiegspunkt, wählt die Plattform-Implementierung
├─ electron/             # Hauptprozess, app://-Protokoll, IPC, preload.cjs
├─ scripts/              # Entwicklungsserver (nicht im Build)
├─ test/                 # Tests (Kern, Laufzeit, Vertrag, app://, Smoke-Test)
├─ Doc/                  # Dokumentation
└─ ASSETS/               # lokales Entwicklungsmaterial – nicht im Repository, nicht im Build
```

---

## Bedienung (Stand Phase 1)

| Taste | Funktion |
|---|---|
| Leertaste | Start / Pause / Weiter |
| `S` | Sync auf den nächsten 10-Sekunden-Wert (nur bei laufendem Spiel) |
| ↑ / ↓ | Restzeit +1 s / −1 s |
| Shift + ↑ / ↓ | Restzeit +10 s / −10 s |

Die Tasten wirken immer, auch wenn ein Zeitfeld ausgewählt ist. In Dialogen sind sie gesperrt; Dialoge werden mit Enter (gewählte Schaltfläche), Escape (Abbrechen) oder per Tippen bedient.

## Technisches Protokoll

Die App schreibt ein technisches Protokoll nach `%APPDATA%\Turniermanager\logs\turniermanager.log` (höchstens 2 × 512 KB): Fehler, jede Entscheidung der Signalausgabe (eingeplant, gespielt, verworfen, Aufblinken) und jede Bedienaktion mit Status und Restzeit. Turnier- und Planinhalte stehen nicht darin. Bei Problemen mit Signalen ist diese Datei die erste Anlaufstelle.

## Hinweise

- `ASSETS/` enthält urheberrechtlich geschütztes Material (Musik, Logos, Fremd-Sounds) und ist per `.gitignore` ausgeschlossen. Es darf weder ins Repository noch in einen Build.
- Das Projekt ist vereinsneutral: keine Vereinsnamen, -logos oder -farben in Code, Doku oder Beispielplänen.
- Die Electron-Anbindung von Plänen, Laufzeitdaten und Einstellungen folgt in Phase 4, die von Musik, Logo und eigenen Signaltönen in Phase 5. Bis dahin liegen diese Daten nur im Arbeitsspeicher und gehen beim Beenden verloren.
