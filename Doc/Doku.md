# Turniermanager

Lokal laufende, **offline-fähige** Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Keine Mannschaften, Ergebnisse, Tabellen oder Cloud-Synchronisierung.

**Spezifikation:** `Turniermanager_Spezifikation_v1.5.md` (maßgeblich)
**Technologien:** Vanilla JavaScript, HTML, CSS als gemeinsamer Web-Kern; Electron für Windows/Linux, Capacitor für Android
**Lizenz:** MIT – siehe `LICENSE`

---

## Status

Phasen 0 bis 4 sind abgeschlossen (Grundlagen; Spieltimer und Blocksteuerung; Zeitplan, Turnierablauf und Planeditor; Signale; Persistenz und Robustheit). Von **Phase 5** sind Teil 1–4 umgesetzt (Musik; Logo, App-Symbol und „Über“; Touch-Oberfläche und Statusanzeigen; Einsatz-Checkliste und Kurzanleitung). Teil 5 – Windows-EXE, Latenzmessung und Abnahmetest mit Stadionuhr (Spezifikation 13) – ist in `Doc/Teil5.md` definiert. Schritt 1 ist umgesetzt: Berechtigungen der Oberfläche gesperrt, Startdiagnose im technischen Protokoll, Knopf „Protokollordner öffnen“. Nächster Schritt: Build der EXE.

Mit der App lassen sich Turnierpläne im Editor erstellen, speichern, importieren und exportieren und ein Turnier vollständig durchführen: Einstieg nach Uhrzeit mit Datumsprüfung, Countdown in Pausen (eine Pause vor einem fest angesetzten Block reicht immer bis zu dessen Beginn), Pause verlängern/verkürzen, Zeitplanabweichung, Spiele starten/pausieren/korrigieren/synchronisieren, Blockwechsel, Sprünge, Rückgängig, Plankorrektur im laufenden Turnier, Turnier zurücksetzen und beenden mit Speicher-Rückfrage, Reihenwechsel-Buzzer und Endsignal (je Spiel- und Pausenblock abschaltbar) mit optischem Doppel, wählbaren Tönen und Testton. Der Turnierstand wird laufend gespeichert und nach einem Absturz oder Neustart wiederhergestellt (ein laufendes Spiel kommt pausiert zurück, die Unterbrechungsdauer wird angezeigt); bei Standby pausiert das Spiel. Lautstärke und Tonwahl bleiben erhalten. Dazu kommen Pausenmusik aus einem wählbaren Musikordner mit Playlist (Export als JSON, Import auch aus M3U), Zufall, Wiederholen, Ausblenden und Ducking, ein optionales eigenes Logo, eine nicht modale Einsatz-Checkliste und eine druckbare Kurzanleitung (`Doc/Kurzanleitung.md`). Im Querformat passt die Turnieransicht ohne Scrollen ins Fenster (große Taste neben der Hauptzeit, Ablauf scrollt für sich).

Noch nicht enthalten:
- Latenzmessung der Signale, geprüfte Windows-EXE und Abnahmetest mit Stadionuhr (Phase 5, Teil 5)

---

## Entwicklungsphasen

| Phase | Inhalt | Stand |
|-------|--------|-------|
| 0 – Grundlagen | Electron exakt festgelegt, Ordnerstruktur, ES-Module, `app://`, Sandbox, Einzelinstanz; Plattformschnittstelle mit Speicher-Implementierung und Vertragstest; Kern-Gerüst (Zustandsautomat, Effekte), Teststruktur mit `node:test` | erledigt |
| 1 – Spieltimer und Blocksteuerung | Plan laden, Spielblöcke, Start/Pause/Weiter, Korrektur, Sync, Nächster Block, Durchläufe, Springen, Block neu starten, Rückgängig | erledigt |
| 2 – Zeitplan, Turnierablauf, Planeditor | Planeditor, geplante Zeiten, Einstiegsblock, Uhrzeitblöcke, Turnierkopie und Plankorrektur, Zeitplanabweichung | erledigt (Plandateien bereits dauerhaft gespeichert) |
| 3 – Signale | Reihenwechsel-Buzzer, Nachhol-Regel, Endsignal, optisches Doppel, Testton | erledigt (eigene Tondateien bereits dauerhaft gespeichert) |
| 4 – Persistenz und Robustheit | SQLite, Fehlerprotokoll, Wiederherstellung, Standby, Wachhalten | erledigt |
| 5 – Musik, Oberfläche, Windows-Build | Musik/Playlist, Logo, Touch-Oberfläche, Portable EXE, Latenzmessung, Checkliste, Abnahmetest mit Stadionuhr | Teil 1–4 erledigt; offen: EXE, Latenzmessung, Abnahmetest |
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
node scripts/make-icon.js  # App-Symbol neu erzeugen (web/assets/icon.svg und icon.png)
```

Stand Phase 5 Teil 5, Schritt 1: `npm test` → 467 Tests bestanden; `npm run test:smoke` → 118 Prüfungen bestanden (inkl. gesperrter Berechtigungen, Startdiagnose im Protokoll, Bedienung der echten Oberfläche, hörbarer Signaltöne, Musik aus einem Testordner, Mindestgrößen der Bedienelemente auch im Hochformat, 16:9 ohne Scrollen bei 1280 × 720 und 1920 × 1080 und Wiederherstellung nach dem Neuladen).

---

## Projekt-Struktur

```
├─ web/                  # gemeinsamer Web-Kern (zugleich Web-Verzeichnis für Capacitor)
│  ├─ core/              # Fachlogik als reiner Zustandsautomat, unter Node testbar
│  ├─ runtime/           # Store, Effekt-Schicht, Zeitquelle, Prüftakt, Speichern, Musik, Logo, Checkliste
│  ├─ platform/          # Plattformschnittstelle: Vertrag, memory, electron
│  ├─ audio/             # Signaltöne und Musikwiedergabe (Web Audio)
│  ├─ ui/                # Oberfläche (HTML/CSS/JS, ohne Fachlogik)
│  ├─ assets/            # App-Symbol und mitgelieferter Beispielplan (plans/)
│  ├─ index.html
│  └─ main.js            # Einstiegspunkt, wählt die Plattform-Implementierung
├─ electron/             # Hauptprozess, app://-Protokoll, IPC, preload.cjs
├─ scripts/              # Entwicklungsserver, Erzeugung des App-Symbols (nicht im Build)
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

Die einseitige Kurzanleitung für Zeitnehmer zum Ausdrucken steht in `Doc/Kurzanleitung.md`.

## Technisches Protokoll

Die App schreibt ein technisches Protokoll nach `%APPDATA%\Turniermanager\logs\turniermanager.log` (höchstens 2 × 512 KB): Fehler, jede Entscheidung der Signalausgabe (eingeplant, gespielt, verworfen, Aufblinken) und jede Bedienaktion mit Status und Restzeit. Turnier- und Planinhalte stehen nicht darin. Bei Problemen mit Signalen ist diese Datei die erste Anlaufstelle.

Bei jedem Start stehen darin:
- Versionen und die Art des Builds (Entwicklung, entpackt oder portable EXE),
- Betriebssystem und Startzeiten ab Prozessstart, ohne die Entpackzeit der portablen EXE,
- die Dauer bis zur fertigen Oberfläche,
- die Kenndaten des Audio-Kontexts: Abtastrate, Basis- und Ausgabelatenz. Sie werden nach jedem Wechsel des Ausgabegeräts erneut eingetragen.

Abgelehnte Berechtigungsanfragen stehen unter der Quelle `security`. Der Ordner lässt sich unter **Einstellungen → Über → Protokollordner öffnen** im Explorer öffnen.

## Hinweise

- `ASSETS/` enthält urheberrechtlich geschütztes Material (Musik, Logos, Fremd-Sounds) und ist per `.gitignore` ausgeschlossen. Es darf weder ins Repository noch in einen Build.
- Das Projekt ist vereinsneutral: keine Vereinsnamen, -logos oder -farben in Code, Doku oder Beispielplänen.
- Daten im App-Datenverzeichnis (unter Windows `%APPDATA%\Turniermanager`): Pläne in `turnierplaene\`, eigene Dateien (Signaltöne, Logo) in `dateien\`, Turnierstand und Geräteeinstellungen (Signale, Musik mit Playlist, Logo, Checkliste) in `turniermanager.sqlite`, der gewählte Musikordner in `musikordner.json`. Musikdateien werden nie kopiert.
