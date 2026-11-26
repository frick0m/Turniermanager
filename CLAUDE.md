# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projektstand

Offline-Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Es gibt keine Mannschaften, Ergebnisse, Tabellen und keine Cloud.

- **Maßgebliche Quelle ist `Turniermanager_Spezifikation_v1.5.md`.** Bei Fragen zum fachlichen Verhalten zuerst dort nachlesen. Die Abschnittsnummern (z. B. 4.7, 5.5, 11.5) eignen sich als Referenz in Code-Kommentaren und Tests.
- **Phase 0 und Phase 1 (Spieltimer und Blocksteuerung) sind umgesetzt**, als Nächstes folgt Phase 2 (Zeitplan, Turnierablauf, Planeditor). Den Phasenstand führt `Doc/Doku.md`.
- Bewusste Lücken bis zu späteren Phasen (nicht als Fehler „reparieren“, sondern in der jeweiligen Phase umsetzen):
  - Einstiegsblock ist immer der erste Block; Datumsprüfung fehlt (Phase 2).
  - Uhrzeitblöcke zeigen keinen Countdown, nur `--:--` (Phase 2).
  - Keine Signale und keine Buzzer-Marken; an der Stelle `reachedZero` in `machine.js`/`passTime` setzt Phase 3 an.
  - Keine Speicherung: Pläne und Laufzeitdaten liegen in Electron vorerst nur im Arbeitsspeicher (Phase 4).
- **Reihenfolge der Plattformen: strikt Windows → Linux → Android.** Die Android-Erkundung findet erst zu Beginn von Phase 6 statt (11.5 Nr. 12). Bis dahin darf `web/` keinen Electron-spezifischen Code enthalten und nur Standard-Web-APIs nutzen, die auch eine Android-WebView bietet. Alles Plattformspezifische gehört nach `electron/` bzw. in den Electron-Adapter.
- Eine frühere Umsetzung nach Spezifikation v1.3 (`main/`, `src/`, `state.json`) ist nicht Teil dieses Repositorys und wird nicht übernommen (11.5 Nr. 15).
- `AGENTS.md` ist die Anleitung für andere KI-Werkzeuge mit demselben Inhalt (englisch). Wenn sich Architektur, Befehle oder Stand ändern, `CLAUDE.md`, `AGENTS.md` und `Doc/Doku.md` gemeinsam pflegen.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm install` | Abhängigkeiten installieren (nur Electron und electron-builder) |
| `npm start` | App in Electron starten |
| `npm run dev:web` | Oberfläche im Browser mit der Speicher-Implementierung, http://localhost:5173 |
| `npm test` | Alle Node-Tests (`test/**/*.test.js`, `node:test`, ohne Electron) |
| `node --test test/core/machine.test.js` | Eine einzelne Testdatei |
| `node --test --test-name-pattern="Takt" "test/**/*.test.js"` | Tests nach Namen filtern |
| `npm run test:smoke` | Electron-Smoke-Test: startet die echte App, prüft Sicherheitsvorgaben, `app://`, Preload-Brücke und `node:sqlite` und bedient die Oberfläche (Plan laden, Leertaste, Pfeiltasten, Dialoge, Rückgängig). Exit-Code 0 = bestanden |
| `npm run dist` | Portable Windows-EXE mit electron-builder |

Es gibt keinen Linter und keinen Build-Schritt. Lokal läuft Node 22; Electron 45.5.0 bringt Node 24 mit. Die Kerntests brauchen nur Node 22. Code, der `node:sqlite` nutzt, läuft im Electron-Hauptprozess und wird über den Smoke-Test geprüft.

## Architektur (Spezifikation, Abschnitt 11)

**Technik:** Vanilla JavaScript, HTML und CSS als gemeinsamer Web-Kern. Electron für Windows und Linux, Capacitor für Android. **ES-Module ohne Bundler** (`"type": "module"`) mit relativen Importen und Endung `.js`. In `web/` gibt es keine Importe über Paketnamen. Nur der Preload bleibt CommonJS (`electron/preload.cjs`), weil er in der Sandbox läuft.

**Ordnerstruktur (11.5 Nr. 14):**
- `web/` ist zugleich `webDir` für Capacitor und über `app://local/` die Quelle für Electron.
  - `core/`: reiner Kern, unter Node testbar.
    - `machine.js`: Zustandsautomat, ordnet Ereignisse den Operationen zu, Rückgängig.
    - `tournament.js`: Turnierkopie, Durchläufe, Blockwechsel, Sprünge, Übersprungen, Laufzeitvorgabe.
    - `gameTimer.js`: Spieluhr mit Anker (Start, Pause, Weiter, Korrektur, Sync, 00:00).
    - `blockKinds.js`: Strategie-Objekte je Blockart; `kindOf(block)` statt Abfragen auf den Typ.
    - `plan.js` (Validierung nach §8), `schedule.js` (geplante Zeiten), `time.js` (Einheiten, Grenzen, Aufrundung, Zeitfeld-Eingabe), `ticks.js` (Takt-Lücken), `events.js`, `state.js` (inkl. `RUNTIME_SCHEMA_VERSION`).
    - `queries.js`: die einzige Lesestelle für Oberfläche und Effekte, z. B. `gameClock`, `spaceAction`, `primaryButton`, `nextBlockRequirement`, `jumpRequirement`, `blockList`, `undoRemainingMs`.
  - `runtime/`: verbindet Kern, Zeit und Effekte. Enthält `store.js` (stempelt Ereignisse, ruft `reduce`, benachrichtigt, startet Effekte), `effects.js` (Effekt-Schicht), `clock.js` (`systemClock`, `createManualClock` für Tests), `ticker.js` (Takt alle 50 ms) und `samplePlans.js` (Beispielplan beim ersten Start anlegen).
  - `platform/`: `contract.js` (Vertrag als Kommentar und `PLATFORM_CONTRACT`), `memory.js` (mit `simulate` für Tests) und `electron.js`.
  - `ui/`: Oberfläche, nur Anzeige und Eingabe.
    - `app.js` (Rahmen, Banner, optische Hinweise, Render-Schleife per `requestAnimationFrame`), `actions.js` (Eingabe → Rückfrage → Ereignis), `mainView.js`, `blockListView.js`, `planPicker.js`.
    - `keyboard.js` (feste Tasten), `dialog.js` (`<dialog>`, Fokus auf „Abbrechen“), `dom.js` (inkl. `timeField`), `format.js`.
    - Elemente tragen `data-testid` für den Smoke-Test.
  - `assets/plans/beispiel.json`: mitgelieferter Beispielplan (8.1).
  - `main.js`: Einstiegspunkt. Die **einzige** Stelle, die die Plattform-Implementierung wählt und alles verdrahtet.
- `electron/`: `main.js` (Fenster, Einzelinstanz, Protokoll `app://`), `app-protocol.js` (Pfadauflösung ohne Electron-Import, deshalb testbar), `ipc.js` (IPC-Handler) und `preload.cjs` (stellt `window.tmBridge` bereit).
- `scripts/serve-web.js`: Entwicklungsserver, nicht im Build.
- `test/`: gleiche Gliederung wie `web/`. `test/platform/contract.js` ist der gemeinsame Vertragstest. Jede Implementierung ruft `defineContractTests(name, () => ({ platform, controls }))` auf.
- `android/` kommt mit Phase 6. Capacitor-Plugins werden nur im Capacitor-Adapter über `window.Capacitor.Plugins` angesprochen.

**Kern als reiner Zustandsautomat:** `reduce(state, event) → { state, effects }`.
- Jedes Ereignis trägt `at: { mono, wall }`. Auch der Takt ist ein Ereignis (`tick`).
- Der Kern fragt nie selbst die Zeit ab und verändert den übergebenen Zustand nie.
- Unbekannte Ereignisse und Ereignisse ohne Zeitstempel werfen einen Fehler. Nicht ausführbare Aktionen (z. B. Start bei laufendem Timer) ändern nichts. Die Oberfläche fragt die Verfügbarkeit vorher über `queries.js` ab und zeigt sonst einen optischen Hinweis.
- Neue Ereignisse: Typ in `events.js`, Handler in `machine.js`, Logik in `tournament.js` bzw. `gameTimer.js`.
- Vor jedem Ereignis schreibt `passTime` die Zeit fort: Takt-Lücken (Stillstand pausiert rückdatiert), Erreichen von 00:00 und Ablauf der Rückgängig-Frist.
- Die Restzeit wird aus **Ankerwert und Ankerzeit** abgeleitet (`remainingAt(timer, mono)`) und nie aufsummiert. Ein Countdown per `setInterval` ist verboten.
- **Rückgängig:** `state.undo` hält den Turnierstand vor dem Blockwechsel. Weil der Stand die Anker der Spieluhr enthält, läuft ein damals laufender Timer nach dem Rückgängig automatisch korrekt weiter. Jede Änderung am Turnier außer Takt und Rückgängig beendet die Frist. Ein abgelehnter Blockwechsel setzt keine neue Frist.
- **Durchläufe:** Ein nie gestarteter Spieldurchlauf (`everStarted: false`) wird beim Verlassen verworfen, das gilt auch für einen „Weitermachen“-Durchlauf ohne „Weiter“. Der Status in der Blockliste wird immer aus dem letzten Durchlauf abgeleitet.
- Das Verhalten je Blockart steckt in den Strategie-Objekten von `blockKinds.js`. Keine `if (block.type === …)` außerhalb davon.
- Die Oberfläche liest den Zustand nur über `queries.js` (Gesetz von Demeter).

**Effekte (11.5 Nr. 5), `web/runtime/effects.js`:**
- *Ereignis-Effekte* kommen aus `reduce` als `{ type, key, payload }` und laufen pro `key` genau einmal.
- *Zustands-Effekte* liefert `levelTargets(state)` in `queries.js`. Sie werden laufend zwischen Soll und Ist abgeglichen; nach einem Fehler wird es erneut versucht, gemeldet wird der Fehler nur einmal.
- Effekte laufen isoliert und erst nach der Zustandsänderung. Ein Fehler wird an `onError` gemeldet (Banner und Fehlerprotokoll) und hält den Timer **nie** an.

**Plattformschnittstelle:**
- Fünf Themen: `plans`, `runtime`, `settings`, `media`, `system`.
- Alle Methoden liefern Promises mit Kopien der Daten. Fehler sind `PlatformError` mit `code`. Ein abgebrochener Dialog ist kein Fehler, sondern `{ status: 'cancelled' }`.
- Wird eine Methode ergänzt, kommen in derselben Änderung dazu: Vertrag (`contract.js`), alle Implementierungen und der Vertragstest.
- **Stand Electron-Adapter:** Nur `system` geht über die Brücke an den Hauptprozess. `plans`, `runtime`, `settings` und `media` nutzen vorerst eine interne Speicher-Implementierung. Die echte Anbindung folgt in Phase 4 (SQLite, Plan-Dateien) und Phase 5 (Medien).

**Signale:** Die Standardtöne erzeugt die App per Web Audio (Klangsynthese), es gibt keine Tondateien. Das jeweils nächste Signal wird im Web-Audio-System **vorausgeplant** und nach jeder Zustandsänderung neu geplant oder abgebrochen. Grenze: höchstens 100 ms Latenz.

**Persistenz (ab Phase 4):** SQLite dient als Dokumentspeicher.
- Desktop: eingebautes `node:sqlite` im Electron-Hauptprozess, Zugriff per IPC. Android: Capacitor-SQLite-Plugin.
- Schema: eine Zeile `runtime_state` mit dem gesamten Zustand als JSON und eine Schlüssel/Wert-Tabelle für Geräteeinstellungen. Dazu `journal_mode=WAL` und `synchronous=NORMAL`.
- Die Schemaversion steht in `PRAGMA user_version` und im gespeicherten Zustand. Trifft eine ältere App-Version auf neuere Daten, schreibt sie nicht.
- Gespeichert wird bei jeder relevanten Änderung und bei laufendem Timer mindestens einmal pro Sekunde. Es läuft höchstens ein Schreibvorgang gleichzeitig, der neueste Stand gewinnt.
- Pläne liegen als JSON mit eigener `formatVersion` im App-Datenverzeichnis (`userData`).

**Electron-Vorgaben (11.2), alle im Smoke-Test geprüft:**
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `backgroundThrottling: false`, `autoplayPolicy: 'no-user-gesture-required'`.
- Inhalte kommen über `app://local/…`. `resolveAppPath` lässt keine Pfade außerhalb von `web/` zu, die CSP steht in `web/index.html`.
- Es läuft nur eine Instanz. Navigation und neue Fenster sind gesperrt.
- Die Preload-Brücke gibt nur einzelne benannte Funktionen frei, nie `ipcRenderer` selbst.
- Electron ist exakt auf 45.5.0 festgelegt (Node 24.22, `node:sqlite` vorhanden). Anheben höchstens einmal pro Saison, danach den Smoke-Test laufen lassen.

## Fachliche Kernregeln, die leicht falsch umgesetzt werden

- Es gibt **drei getrennte Zeitgrößen**: reale Uhrzeit, Zeitplan (Fixzeiten) und Spieluhr (monoton). Zeitplan und Countdowns in Uhrzeitblöcken richten sich nach der realen Uhrzeit, die Spieluhr nach `performance.now()`.
- **Nichts passiert automatisch**: kein Blockwechsel (auch nicht bei 00:00), kein Start des Spieltimers, kein Start der Musik. Einzige Ausnahme ist die Wahl des Einstiegsblocks beim Laden (4.2).
- Die Restzeit wird **aufgerundet** angezeigt, wie auf der Stadiontafel (5.1).
- Buzzer-Marken sind feste Werte der Restzeit: `Spieldauer − n × Reihenzeit`. Eine Marke ist *offen*, *ertönt* oder *still übersprungen*. Dazu gehört die Nachhol-Regel mit der 5-Sekunden-Grenze (5.4, 5.5).
- Wann ein Endsignal ertönt und wann nicht, regelt 5.7. Die Liste der Ausnahmen ist lang, darunter Wiederherstellung, Rückgängig, Uhrzeitsprung und manuelle Korrektur auf 00:00.
- Jede Blockaktivierung erzeugt einen **Durchlauf**. Er wird beim Verlassen festgeschrieben und ist danach unveränderlich. Ein nie gestarteter Spieldurchlauf wird verworfen. Rückgängig ist nur einstufig, gilt 10 Sekunden und wird nicht gespeichert (4.1, 4.7).
- Takt-Lücken (`web/core/ticks.js`, 11.5 Nr. 8) zählen nie als normaler Zeitablauf: `stall` bedeutet mehr als 2 s monotone Zeit zwischen zwei Takten (Standby oder Hintergrund), `wallJump` bedeutet, dass reale und monotone Zeit um mehr als 2 s auseinanderlaufen (Systemuhr verstellt).
- Jede fachliche Regel des Kerns braucht automatisierte Tests mit simulierter Zeit (`createManualClock` oder direkt erzeugte Ereignisse) (11.4). Die Liste der zu testenden Regeln steht dort.
- Feste Tasten (`ui/keyboard.js`): Leertaste, `S`, `↑`/`↓`, `Shift`+`↑`/`↓`.
  - Sie lösen immer ihre feste Funktion aus, auch wenn ein Zeitfeld (`data-timefield`) oder eine Auswahlliste den Fokus hat.
  - Inaktiv sind sie nur in Freitextfeldern.
  - In offenen Dialogen werden sie verschluckt. Die Leertaste löst dort auch keine Dialog-Schaltfläche aus, weil der Zeitnehmer sie aus Gewohnheit beim Pfiff drückt.
  - Schaltflächen geben den Fokus nach dem Klick ab (`button()` in `dom.js`).
- Unaufgeforderte Meldungen erscheinen nie modal, sondern als Banner (`showBanner`). Bei nicht verfügbaren Funktionen gibt es einen optischen Hinweis (`showHint`, 10.1).
- Auslegungen der Spezifikation in Phase 1, die in den Tests festgehalten sind:
  - Die Spieldauer ist sekundengenau einstellbar (MM:SS, 1:00–180:00), der Stepper ändert in Schritten von ±1 min.
  - Zeitfelder lesen `MM:SS`. Bei reinen Ziffern gelten bis zu zwei als Minuten („20“ = 20:00), bei mehr Ziffern die letzten zwei als Sekunden („1730“ = 17:30).
  - Relative Korrekturen sind nach oben bei 180:00 begrenzt.
  - Nur „für alle folgenden“ anzuhaken ohne geänderten Wert setzt eine korrigierte Restzeit nicht zurück.

## Konventionen

- Texte für Benutzer (Oberfläche, Meldungen, Fehlercodes), Kommentare und Testnamen sind auf Deutsch.
- Electron und electron-builder sind nur `devDependencies` und **exakt** festgelegt (kein `^`, `npm install --save-exact`). Laufzeit-Abhängigkeiten gibt es nicht. Capacitor kommt mit Phase 6.
- Die `files`-Liste von electron-builder (`package.json` → `build`) umfasst nur `web/**`, `electron/**` und `package.json`, **nie** `ASSETS/`.
- `npm audit` meldet mittlere Schwachstellen in `minimatch` unter electron-builder. Das ist ein reines Build-Werkzeug und landet nicht in der App. Der vorgeschlagene „Fix“ wäre ein Downgrade, deshalb bewusst nicht angewendet.
- Später geplante Tests: Oberfläche per Browser-E2E gegen den `memory`-Adapter (z. B. Playwright als devDependency), eine manuelle Android-Checkliste und ein Modus zur Latenzmessung der Signale.
- Git: Ein-Personen-Projekt. Commits gehen direkt auf `master`, es gibt keine Feature-Branches. Git-Identität für dieses Repository ist `frick0m` mit der GitHub-`noreply`-Adresse (lokal konfiguriert).

## Open Source und Assets

- MIT-Lizenz und **vereinsneutral**: keine Vereinsnamen, -logos oder -farben in Code, Beispielplänen oder Spezifikation.
- `ASSETS/` enthält nur lokales Entwicklungsmaterial, darunter urheberrechtlich geschützte Musik, ein Vereinslogo und Fremd-Sounds. Der Ordner steht in `.gitignore`, gehört **nie ins Repository und nie in einen Build** und wird von Code nie referenziert.
- Die Regel in `.gitignore` lautet bewusst `/ASSETS/` (nur Hauptverzeichnis). Git ignoriert unter Windows Groß- und Kleinschreibung; ein `ASSETS/` ohne Schrägstrich würde auch `web/assets/` (Beispielplan, App-Symbol) ausschließen.
- Versionierung nach SemVer (aktuell `0.1.0` in `package.json`), mit einem Eintrag in `CHANGELOG.md` je Ausgabe.
