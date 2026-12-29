# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projektstand

Offline-Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Es gibt keine Mannschaften, Ergebnisse, Tabellen und keine Cloud.

- **Maßgebliche Quelle ist `Turniermanager_Spezifikation_v1.5.md`.** Bei Fragen zum fachlichen Verhalten zuerst dort nachlesen. Die Abschnittsnummern (z. B. 4.7, 5.5, 11.5) eignen sich als Referenz in Code-Kommentaren und Tests.
- **Phasen 0 bis 4 sind umgesetzt** (Grundlagen; Spieltimer und Blocksteuerung; Zeitplan, Turnierablauf und Planeditor; Signale; Persistenz und Robustheit), **von Phase 5 Teil 1–4** (Musik; Logo, App-Symbol und „Über“; Touch-Oberfläche und Statusanzeigen; Einsatz-Checkliste und Kurzanleitung). Teil 5 (Windows-EXE, Signal-Vorlauf mit Latenztest statt Latenzmessung, Abnahmetest mit Stadionuhr – braucht den Nutzer vor Ort) ist im Arbeitsdokument `Doc/Teil5.md` definiert und entschieden. Umgesetzt: Berechtigungen sperren, Startdiagnose, „Protokollordner öffnen“; Windows-Build (ZIP und portable EXE; auf dem Entwicklungsgerät brauchte die portable EXE über 2 min wegen des Virenschutzes, das ZIP 3–4 s); Signal-Vorlauf und Latenztest (Paket 5). Vorgezogen und mit 0.3.0 ausgegeben: Linux-Build (`Doc/Linux.md`; Flatpak unter Fedora 43 und `.deb` unter Kubuntu 26.04 erprobt, AppImage und `.tar.gz` mit SUID noch nicht; Smoke-Test auf der Fedora-VM mit einer bekannten Abweichung: Ziffernhöhe 18,9 % statt 20 % bei 1280 × 800 (mit 0.3.1 behoben)). Aktuelle Ausgabe ist 0.4.2 für alle drei Plattformen. Offen: Vorabprüfung zu Hause (Teil A in `Doc/Abnahmetest.md`, enthält den Rest der Android-Prüfliste und die Startzeit auf dem Windows-Reservegerät), danach Abnahmetest in der Halle mit dem Tablet (Paket 6) und Abschluss mit 1.0.0 (Paket 7). Den Phasenstand führt `Doc/Doku.md`.
- Bewusste Lücken bis zu späteren Phasen (nicht als Fehler „reparieren“, sondern in der jeweiligen Phase umsetzen):
  - Dauerhaft gespeichert werden **Plandateien** (`electron/planStore.js`), **eigene Dateien** wie Signaltöne und Logo (`electron/userFiles.js`), der **Musikordner** (`electron/musicFolder.js`, nur im Hauptprozess) sowie **Laufzeitstand und Geräteeinstellungen** in SQLite (`electron/database.js`).
- **`Doc/Offene-Punkte.md`** hält die Entscheidungen des Nutzers fest: B (Kurzeingabe „45“ = 45:00) und C (gesperrt = Blöcke mit irgendeinem Durchlauf) sind bewusst so belassen und notiert. Alle Befunde aus dem Spezifikationsabgleich sind behoben (Tests in `test/core/specReview.test.js`). Dazu stehen dort die Entscheidungen aus Phase 5 (1–18, vom Nutzer bestätigt; 20 % Hauptzeit gelten im Querformat, Ducking wird beim Abnahmetest geprüft) sowie D (Endsignal je Spielblock) und E (Uhrzeitblock bis zur festen Uhrzeit).
- **Reihenfolge der Plattformen: Windows → Linux → Android.** Android läuft seit dem 29.12.2026 und kommt vor dem Abnahmetest, weil das Tablet (Galaxy Tab A, Android 8.1) in der Halle eingesetzt werden soll (Entscheidung 10 in `Doc/Android.md`): erst Android als `0.4.x`, dann Abnahmetest, dann `1.0.0`. Stand und Arbeitspakete A2–A8 in `Doc/Android.md`; bisher Android-Projekt, Bauskript und Adapter mit dauerhaftem Speichern, Pause im Hintergrund, Wachhalten, Musikordner, Dateidialogen und Meldung bei Audio-Gerätewechsel; Hinweis bei alter WebView und Bau der signierten App (`--release`) sind vorhanden; die signierte App 0.4.2 läuft auf dem Tablet, es fehlt der Rest der Prüfliste (`Doc/Abnahmetest.md`, Teil A). `web/` darf keinen Electron-spezifischen Code enthalten und nur Standard-Web-APIs nutzen, die auch eine Android-WebView bietet. Alles Plattformspezifische gehört nach `electron/`, `android/` bzw. in die Adapter unter `web/platform/`.
- Eine frühere Umsetzung nach Spezifikation v1.3 (`main/`, `src/`, `state.json`) ist nicht Teil dieses Repositorys und wird nicht übernommen (11.5 Nr. 15).
- `AGENTS.md` ist die Anleitung für andere KI-Werkzeuge mit demselben Inhalt (englisch). Wenn sich Architektur, Befehle oder Stand ändern, `CLAUDE.md`, `AGENTS.md` und `Doc/Doku.md` gemeinsam pflegen.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm ci` | Abhängigkeiten installieren (Electron, electron-builder, Capacitor). Nicht `npm install`: npm 10 ändert dabei `package-lock.json`, danach brechen die Auslieferungsskripte ab |
| `npm start` | App in Electron starten |
| `npm run dev:web` | Oberfläche im Browser mit der Speicher-Implementierung, http://localhost:5173 |
| `npm test` | Alle Node-Tests (`test/**/*.test.js`, `node:test`, ohne Electron) |
| `node --test test/core/machine.test.js` | Eine einzelne Testdatei |
| `node --test --test-name-pattern="Takt" "test/**/*.test.js"` | Tests nach Namen filtern |
| `npm run test:smoke` | Electron-Smoke-Test: startet die echte App mit eigenem temporärem `userData`, einem vorab abgelegten Plan für morgen, einem Musikordner mit erzeugter WAV-Datei und einer Logo-Datei. Prüft Sicherheitsvorgaben, Berechtigungen (Mikrofon gesperrt, Audio-Ausgänge sichtbar), `app://`, Preload-Brücke, `node:sqlite` und die Startdiagnose im Protokoll und bedient die Oberfläche: Musik (Playlist, Wiedergabe, Sperre im Spiel), Checkliste, Datumsprüfung, Countdown, Pause anpassen, Leertaste, Pfeiltasten, Dialoge, Rückgängig, Mindestgrößen der Bedienelemente (auch Tablet hochkant per Geräte-Emulation), 16:9 ohne Scrollen (1280 × 720 und 1920 × 1080 per Geräte-Emulation), eingeklappte Musik im Spielblock, „Über“, Logo, Wiederherstellung nach Neuladen, gespeicherte Einstellungen, Plankorrektur, Speicher-Rückfrage, Editor. Schaltet die Verdeckungserkennung von Chromium ab (sonst rendert ein verdecktes Fenster nicht) und räumt zu Beginn alte `tm-smoke-*`-Ordner auf. Exit-Code 0 = bestanden |
| `npm run dist` | Windows-ZIP (empfohlene Auslieferung, startet schneller) und portable EXE mit electron-builder nach `dist/` (dazu `dist/win-unpacked/`), nur Sprachdateien `de` und `en-US`; Voraussetzungen und Prüfung des Paketinhalts in `Doc/Doku.md` → „Windows-Build“. Die gebaute EXE startet der Nutzer, nicht Claude |
| `Build.cmd` (bzw. `node scripts/build-release.js [--smoke]`) | Auslieferung: bricht bei nicht committeten Änderungen ab, `npm ci` falls nötig, `npm test`, `npm run dist`, kopiert ZIP und EXE nach `..\Turniermanager-Builds\<Version> (<Commit>)\` (nie überschreiben, nur relative Pfade). `dist/` und Builds werden nie committet |
| `./build-linux.sh` (bzw. `node scripts/build-release.js --linux [--smoke]`), nur unter Linux | Linux-Auslieferung (`Doc/Linux.md`): prüft Git, Node ≥ 22, npm, `flatpak`, `flatpak-builder`, `ar` und die Flatpak-Laufzeit 25.08, installiert nur nach Rückfrage; dann `npm run dist:linux` (AppImage, `.tar.gz`, `.deb`, Flatpak als `Turniermanager-<Version>-linux.<Endung>`) und Ablage im selben Ordner wie die Windows-Pakete. Unter Windows entsteht nur das `.tar.gz`, deshalb dort nicht bauen |
| `./build-android.sh [--release] [--install]`, nur unter Linux | Android-Testversion (Debug, eigene App-ID mit `.debug`): prüft Node ≥ 24 (`~/Android/node-24`), JDK 21 und Android-SDK 37 und richtet Fehlendes nach Rückfrage ein, dann `npm test`, `npx cap sync android`, Gradle-Bau und Prüfung, dass die APK keine Berechtigungen verlangt; `--install` spielt sie per `adb` auf. `--release` baut die signierte App aus einem committeten Stand nach `../Turniermanager-Builds/`; das Schlüsselpasswort gibt der Nutzer selbst ein. `--create-key` erzeugt einmalig den Schlüssel außerhalb des Repositorys |
| `node scripts/make-icon.js` | App-Symbol neu erzeugen (`web/assets/icon.svg` und `icon.png`, 512 × 512, dazu das Android-Symbol) |

Es gibt keinen Linter und keinen Build-Schritt. Lokal läuft Node 22; Electron 45.5.0 bringt Node 24 mit. Die Kerntests brauchen nur Node 22. Code, der `node:sqlite` nutzt, läuft im Electron-Hauptprozess und wird über den Smoke-Test geprüft.

## Architektur (Spezifikation, Abschnitt 11)

**Technik:** Vanilla JavaScript, HTML und CSS als gemeinsamer Web-Kern. Electron für Windows und Linux, Capacitor für Android. **ES-Module ohne Bundler** (`"type": "module"`) mit relativen Importen und Endung `.js`. In `web/` gibt es keine Importe über Paketnamen. Nur der Preload bleibt CommonJS (`electron/preload.cjs`), weil er in der Sandbox läuft.

**Ordnerstruktur (11.5 Nr. 14):**
- `web/` ist zugleich `webDir` für Capacitor und über `app://local/` die Quelle für Electron.
  - `core/`: reiner Kern, unter Node testbar.
    - `machine.js`: Zustandsautomat, ordnet Ereignisse den Operationen zu, Rückgängig.
    - `tournament.js`: Turnierkopie, Vergleich mit der Plandatei (`reference`, `hasUnsavedCorrections`, `planForSaving`, `resetSource`), Durchläufe, Blockwechsel, Sprünge, Übersprungen, Einstiegsblock, Spieluhr-Operationen mit Buzzer-Marken, Laufzeitvorgabe. Gemeinsame Helfer (`activeRun`, `replaceRun`, `defaultCovers` …) exportiert sie für die beiden folgenden Module.
    - `clockBlocks.js`: Uhrzeitblöcke – Countdown-Ziel (`nextBlockTarget`), „Pause anpassen“ (`moveClockBlockEnd`, liefert neue Konflikte als `warnings`), Pausen-Endsignal (`checkClockBlockEnd`, `disarmIfOverdue`, `rearmIfPositive`).
    - `correction.js`: Plankorrektur – `lockedBlockIds`, `validateCorrection` (Mitverschieben aus dem Tag heraus und Löschen des Vorgabe-Ankerblocks sind Fehler), `applyCorrection`, `needsShiftQuestion`.
    - `planEditing.js`: reine Bearbeitungsschritte des Planeditors (Blöcke anlegen, verschieben, Typwechsel mit Standardwerten, Plan-ID aus Namen, `editorFieldsOf`).
    - `marks.js`: Buzzer-Marken (`markValues`, `crossMarks` mit den Modi `elapse`, `catchUp` und `silent`, `nextOpenMark`). Ein Spieldurchlauf trägt `game.marks = { sounded, skipped }` und `game.endCount`, ein Uhrzeitblock-Durchlauf `run.clock = { endArmed, endCount }`.
    - `gameTimer.js`: Spieluhr mit Anker (Start, Pause, Weiter, Korrektur, Sync, 00:00).
    - `blockKinds.js`: Strategie-Objekte je Blockart; `kindOf(block)`/`kindOfType(type)` statt Abfragen auf den Typ. Enthält auch Planprüfung (`validateFields`), Normalisierung (`normalizeFields`) und Editor-Standardwerte (`defaultFields`, `defaultDuration`, `defaultName`, `editorFields`). `blockTypes.js` hält Typen, Grenzen und Plan-Standardwerte ohne weitere Abhängigkeiten.
    - `playlist.js`: Playlist-Logik der Musik (7) als reine Funktionen auf der Geräteeinstellung `music` = `{ tracks: [{ name, durationMs? }], shuffle, repeat, volume, fadeMs, round: { current, played, upcoming } }`: Weiterschalten mit Zufall (jeder Titel einmal, nächster Titel vorab gezogen) und Wiederholen, Fortsetzen, Überspringen fehlender Titel, Export/Import (`format: 'turniermanager-playlist'`). `parsePlaylistImport(content, availableNames)` erkennt am Inhalt JSON oder M3U.
    - `id3.js`: Interpret und Titel aus ID3v2.2–2.4 und ID3v1 (nur Bytes, ohne Dateizugriff). Gelesen wird über `runtime/trackTags.js` per Range-Anfrage im Hintergrund, gemerkt als `tags` am Playlist-Eintrag (fehlt = ungelesen, leer = kein Tag); nur MP3, nur für die Anzeige.
    - `m3u.js`: M3U anderer Programme – `m3uEntries` (ohne `#`-Zeilen und Web-Adressen) und `createTrackMatcher` (Zuordnung über das Pfadende, sonst über einen eindeutigen Dateinamen, ohne Groß-/Kleinschreibung). Pfade aus der Datei werden nie geöffnet.
    - `plan.js` (Validierung nach §8), `schedule.js` (geplante Zeiten), `time.js` (Einheiten, Grenzen, Aufrundung, Zeitfeld-Eingabe), `ticks.js` (Takt-Lücken), `events.js`, `state.js` (inkl. `RUNTIME_SCHEMA_VERSION`, `InterruptionKind`).
    - `persistence.js`: Abbild des Laufzeitstands (`createSnapshot` stellt einen laufenden Timer zum Speicherzeitpunkt auf pausiert, `checkSnapshot` erkennt neuere Schemaversion und unlesbare Abbilder, `tournamentFromSnapshot`).
    - `queries.js`: die einzige Lesestelle für Oberfläche und Effekte, z. B. `gameClock`, `clockCountdown`, `nextBlockTiming`, `scheduleDeviation`, `spaceAction`, `primaryButton`, `nextBlockRequirement`, `jumpRequirement`, `blockList`, `undoRemainingMs`, `correctionContext`, `checkCorrection`. Zeitabhängige Abfragen erhalten `mono` (Spieluhr) bzw. `wall` (Zeitplan) oder `now = { mono, wall }`.
  - `runtime/`: verbindet Kern, Zeit und Effekte. Enthält `store.js` (stempelt Ereignisse, ruft `reduce`, benachrichtigt, startet Effekte), `effects.js` (Effekt-Schicht), `clock.js` (`systemClock`, `createManualClock` für Tests), `ticker.js` (Takt alle 50 ms), `samplePlans.js` (Beispielplan beim ersten Start anlegen) und `persistence.js` (speichert bei jeder Turnieränderung und bei laufendem Spiel jede Sekunde; ein Schreibvorgang zur Zeit, der neueste Stand gewinnt; Fehler einmal melden und wiederholen; `NEWER_VERSION`/`UNAVAILABLE` sperren das Schreiben; `saveNow` vor dem Standby).
  - `platform/`: `contract.js` (Vertrag als Kommentar und `PLATFORM_CONTRACT`), `memory.js` (mit `simulate` für Tests), `electron.js` und `dbSchema.js` (Schema, Pragmas, Migrationen und SQL für alle Plattformen). Android: `capacitor.js` (eigene Plugins `LocalFiles`, `LocalMedia`, `TextDocuments`, `AudioOutput`; dazu `CapacitorSQLite`, `App`, `KeepAwake`) und `capacitorDatabase.js` (Verhalten wie `electron/database.js`; Eigenheiten des SQLite-Plugins stehen im Kopfkommentar), `capacitorViewport.js` (verkleinerte Darstellung auf Smartphones, `Doc/Android.md` Entscheidung 11).
  - `audio/`: plattformneutrale Signalausgabe per Web Audio.
    - `sounds.js`: eingebaute Klänge als Rezepte, per `OfflineAudioContext` vorab gerendert.
    - `signalPlayer.js`: `schedule(target)` plant das nächste Signal über `getOutputTimestamp` auf die monotone Zeit; `play(kind, key)` mit Schlüssel-Dedupe gegen Doppel; `test(kind)`.
      - Ob ein geplanter Ton begonnen hat, entscheidet die Audio-Zeit (`currentTime ≥ when`), nicht die Uhr: Wegen der Ausgabelatenz rendert das Audiosystem früher. Begonnene Töne werden nie gestoppt, sonst klingen sie abgehackt.
      - `play` für ein nur vorgemerktes Signal spielt sofort und verwirft die Vormerkung (Nachhol-Buzzer kurz vor der Marke).
      - Verschiebungen unter 20 ms planen nicht neu.
      - Eingeplant wird erst `lookaheadMs` (1 s) vorher mit frischem Uhrenabgleich. Weit vorausgeplante Töne (Endsignal 24 min) liefen sonst gegenüber Systemuhr und optischem Doppel auseinander.
      - **Signal-Vorlauf** (`setLead`, Geräteeinstellung `signals.leadMs`, 0–500 ms, `Doc/Teil5.md` E8–E17): wirkt nur bei der Umrechnung auf die Audio-Zeit (`audioTimeFor(atMono − leadMs)`); die Vormerkung behält die Marke (Toleranz, optisches Doppel). Die Wartezeit bis zum Einplanen zieht den Vorlauf ab, die Vorausplanung bleibt 1 s. Eine Änderung plant ein noch nicht begonnenes Signal neu ein. Marke näher als der Vorlauf → sofort. Nachhol-Buzzer und Testton ohne Vorlauf. `schedule` meldet ein verworfenes, aber schon begonnenes Signal zurück (Pause kurz vor der Marke).
      - `testAt(kind, atMono)`: Ton des Latenztests mit Vorlauf, ohne Schlüssel und ohne die Vormerkung zu berühren.
    - `signalOutput.js`: Ton und optisches Doppel gemeinsam. Vorausgeplante Signale blinken per Timer genau auf ihrer Marke (der Ton startet um den Vorlauf früher); das Ereignis vom Kern blinkt dank Schlüssel nicht erneut. Meldet der Player einen verworfenen, schon begonnenen Ton, blinkt es sofort.
    - `latencyTest.js`: Takt des Latenztests – kurzer Ton alle 2 s bzw. Reihenwechsel-Ton alle 3 s, eingeplant `PREPARE_MS` (> größter Vorlauf) vor dem Schlag, `onBeat` genau zum Schlag (hartes Aufblinken in `settingsView.js`).
    - `signalController.js`: Einstellungen laden, Klänge rendern bzw. eigene Dateien dekodieren, Rückfall auf den Standardton; Vorlauf anwenden und Änderungen protokollieren, `previewLead`/`revertLead` und Latenztest starten/beenden.
    - `musicPlayer.js`: Musik über den Audio-Kontext der Signale (`<audio>` → Lautstärke/Ausblenden → Ducking → Ausgang). Der Signal-Player meldet jeden eingeplanten Ton mit `onSound({ id, when, duration })` bzw. `onSoundCancelled(id)`; die Musik wird genau für diese Audio-Zeit auf `DUCK_LEVEL` abgesenkt.
  - `runtime/signalSettings.js`: Geräteeinstellung `signals` (Lautstärke, Ton je Signal, Erkennung „gleicher Ton“, `leadMs` mit `normalizeLeadMs`, `LEAD_MAX_MS`).
  - `runtime/musicController.js`: Musiksteuerung – Wiedergabe nur auf Knopfdruck, `setAllowed` (Zustands-Effekt `musicAllowed`) blendet aus und stoppt, `stopImmediately` bei Standby/Hintergrund, Playlist bearbeiten, Import/Export, Titeldauer im Hintergrund ermitteln. Die Oberfläche liest nur `view()` (eingefroren, je Version zwischengespeichert) und `progress()`.
  - `runtime/logo.js` (Geräteeinstellung `logo` = `{ fileId, name }`, 10.2) und `runtime/checklist.js` (Einsatz-Checkliste, Geräteeinstellung `checklist` = `{ tournamentId, checked, autoShow }`; `tournamentChanged(id)` beginnt bei neuer Turnier-Kennung leer, 10.3).
  - `ui/`: Oberfläche, nur Anzeige und Eingabe.
    - `app.js`: Rahmen, Kopfzeile mit Logo (im Standardfenster einzeilig: Knopftexte zweizeilig, Turniername wird gekürzt; nur mit sehr breitem Logo zweizeilig), Banner, optische Hinweise, Ansichten „main“/„editor“/„settings“/„music“, Render-Schleife per `requestAnimationFrame`. Checkliste und Musiksteuerung sind je ein Bedienfeld, das `place(panel, slot)` je Ansicht umhängt (rechte Spalte im Turnier, unter der Planauswahl ohne Turnier, Musiksteuerung auch in der Ansicht „Musik“). Klasse `fixed-frame` (Turnieransicht ohne Planauswahl): Im Querformat ist die App genau fensterhoch, die Seite scrollt nie; der Ablauf scrollt für sich (`blockListView.js` rückt beim Blockwechsel vorherigen und aktiven Block nach oben), die Hauptspalte nur im Notfall.
    - `actions.js`: Turnierablauf, also Eingabe → Rückfrage → Ereignis, inkl. Datumsprüfung, Zurücksetzen, Speicher-Rückfrage, Korrektur übernehmen.
    - `planFiles.js`: Speichern, Speichern unter, Löschen, Import mit Namenskonflikt, Export.
    - Ansichten: `mainView.js`, `blockListView.js`, `planPicker.js`, `editorView.js` (Planeditor und Plankorrektur), `controlBar.js` (feste Steuerleiste im Editor, 8.3), `settingsView.js` (Signale, Musikordner und Ausblenddauer, Logo, „Über“), `musicPanel.js` (Musiksteuerung; im Spielblock in der rechten Spalte eingeklappt, aufklappbar), `musicView.js` (Ansicht „Musik“: Ordner mit Suche und Vorhören, Playlist bearbeiten), `checklistPanel.js` (einklappbare Checkliste), `flash.js` (optisches Doppel).
    - Hauptzeit: Im Querformat steht die große Taste rechts daneben (`.hero`), Schriftgröße `min(30vh, (190cqi − 47.5vw − 0.95rem) / Zeichenzahl)`; im Hochformat untereinander mit `min(30vh, 190cqi / Zeichenzahl)` (`--chars` aus `mainView.js`). So ist „MM:SS“ im Querformat ab 1280 × 720 ≥ 20 % hoch und läuft im Hochformat nicht über. Die Formel nimmt Ziffern wie in Segoe UI an; die Hauptzeit hat deshalb eine eigene Schriftfolge (Segoe UI, Roboto, Noto Sans, dann die Systemschrift). Bei breiterer Schrift (z. B. Adwaita Sans unter GNOME, wenn Noto Sans fehlt) misst `mainView.js` die Textbreite einmal je Zeichenzahl bzw. nach einer Fenstergrößenänderung und verkleinert nur den Breitenanteil über `--fit` (Smoke-Test prüft mit Verdana, dass sich Zeit und große Taste nie überschneiden). Zustände haben je eine Farbe (Zustandsleiste `--state-color`, Status-Schild).
    - `keyboard.js` (feste Tasten), `dialog.js` (`<dialog>`, Fokus auf „Abbrechen“ oder `focusValue`; `promptDialog` für Freitext), `dom.js` (`timeField`, `textField`, `selectField`, `checkboxField`), `format.js`.
    - Editor: Einfache Feldänderungen aktualisieren nur Zeiten und Hinweise (`update`); strukturelle Änderungen bauen die Blockliste neu auf (`structural`). So geht beim Wechsel zwischen Feldern kein Fokus verloren.
    - Elemente tragen `data-testid` für den Smoke-Test.
  - `assets/plans/beispiel.json`: mitgelieferter Beispielplan (8.1). `assets/icon.svg` und `icon.png`: neutrales App-Symbol (Fenster, Windows-Build), erzeugt von `scripts/make-icon.js`.
  - `main.js`: Einstiegspunkt. Die **einzige** Stelle, die die Plattform-Implementierung wählt und alles verdrahtet.
- `electron/`:
  - `main.js`: Fenster, Einzelinstanz, Protokoll `app://` (mit `stream: true` für Musik).
  - `app-protocol.js`: Pfadauflösung ohne Electron-Import, deshalb testbar. Routen `/user-files/<id>` und `/music/<relativer Pfad>`.
  - `musicFolder.js`: gewählter Musikordner (Pfad nur in `userData/musikordner.json`), Titelliste (bis 6 Ebenen, höchstens 5000 Titel, ohne Verknüpfungen), Auslieferung mit Range-Anfragen (206) und `realpath`-Prüfung, dass nichts außerhalb des Ordners gelesen wird; Playlist-Export (JSON) und -Import (JSON, `.m3u`, `.m3u8`; Text als UTF-8, sonst Windows-1252, `decodePlaylistText`) per Dialog. Ohne Electron-Import testbar.
  - `planStore.js`: Plandateien in `userData/turnierplaene/`, atomares Schreiben, Dialoge werden übergeben, deshalb testbar.
  - `database.js`: `openDatabase(file)` mit `node:sqlite` (`userData/turniermanager.sqlite`), ohne Electron-Import testbar. Status `ok`, `unavailable` (jeder Zugriff wirft `UNAVAILABLE`) oder `newerVersion` (jeder Zugriff wirft `NEWER_VERSION`). Migrationen in Transaktionen. `ipc.js` schließt die Datenbank synchron bei `will-quit` und beim Prozessende.
  - `logFile.js`: technisches Protokoll `userData/logs/turniermanager.log`, rotiert auf `.1` ab 512 KB (11.5 Nr. 16). `system.logError({ source, message, level })` schreibt hinein; `level: 'info'` steht für Diagnosen. `web/main.js` protokolliert jede Signal-Entscheidung des Players bzw. der Signalausgabe und jede Bedienaktion mit Status und Restzeit (Quelle `signal`), ohne Plan- und Turnierinhalte.
    - **Bei gemeldeten Signal-Problemen zuerst diese Datei lesen** (unter Windows `%APPDATA%\Turniermanager\logs\turniermanager.log`).
    - Startdiagnose: `startDiagnostics.js` (ohne Electron-Import) formuliert Versionen, Art des Builds (Entwicklung, entpackt, portable EXE an `PORTABLE_EXECUTABLE_DIR`), System und Startzeiten ab Prozessstart (Quelle `app`). `web/main.js` ergänzt „Oberfläche bereit nach n ms“ und die Kenndaten des Audio-Kontexts (`player.describeAudio()`, Quelle `audio`), auch 1 s nach jedem Wechsel des Ausgabegeräts.
    - `system.openLogFolder()` öffnet nur diesen festen Ordner (`logFile.openFolder` mit `shell.openPath`), Knopf unter „Über“; die Speicher-Implementierung meldet `{ status: 'unavailable' }`. Unter Android ersetzt ihn `system.exportLog()` (Knopf „Protokoll exportieren …“).
  - `permissions.js`: Berechtigungen der Oberfläche (ohne Electron-Import testbar), siehe Electron-Vorgaben.
  - `userFiles.js`: eigene Dateien (Signaltöne, Logo) werden nach `userData/dateien/` kopiert. Das Protokoll liefert sie unter `app://local/user-files/<id>` aus (`resolveUserFilePath`, nur direkt im Ordner).
  - `ipc.js`: IPC-Handler. Jede Antwort ist ein **Umschlag** `{ ok, value } | { ok: false, code, message }`, weil Fehlerklassen IPC nicht überstehen; `web/platform/electron.js` macht daraus wieder `PlatformError`.
  - `preload.cjs`: stellt `window.tmBridge` mit `system`, `plans`, `runtime`, `settings` und `media` bereit.
- `scripts/serve-web.js`: Entwicklungsserver; `scripts/make-icon.js`: App-Symbol ohne Fremdpakete; `scripts/build-release.js` (aufgerufen von `Build.cmd`): Auslieferung bauen und ablegen. Alle nicht im Build.
- `test/`: gleiche Gliederung wie `web/`.
  - `test/platform/contract.js` ist der gemeinsame Vertragstest. Jede Implementierung ruft `defineContractTests(name, () => ({ platform, controls }))` auf. Er läuft gegen `memory`, gegen `electron` mit nachgebildeter Brücke (`bridgeFake.js`), gegen `capacitor` mit nachgebildeten Plugins (`capacitorFake.js`) und gegen die echte Plandatei-Ablage in einem temporären Ordner.
  - `test/helpers.js`: `samplePlan()`, `BLOCK`-Indizes und `createDriver({ wall })`. Der Treiber bietet `advance(ms)` (Takte im 50-ms-Raster), `jump(ms)` (Standby) und `shiftWall(ms)` (Systemuhr verstellt). Der Einstiegsblock hängt von `wall` ab; Standard ist 09:00 am Turniertag, also vor dem Start.
- `android/`: Capacitor-Projekt (`capacitor.config.json` im Hauptverzeichnis). Eigene Java-Plugins (Basis `FilePlugin`): `LocalFiles` (Pläne, technisches Protokoll), `LocalMedia` (Musikordner per SAF, eigene Töne und Logo), `TextDocuments` (Systemdialoge), `AudioOutput`. `LocalContentClient` liefert `/_music/…` und `/_user-files/…` unter dem Ursprung der App aus. Die Oberfläche nennt nur IDs, nie Pfade. Version aus `package.json` (`versionCode` = Haupt × 10000 + Neben × 100 + Fehler), Querformat, keine Berechtigungen, keine Google-Sicherung. `assets/public`, `capacitor.config.json` und `config.xml` darin erzeugt `npx cap sync`, sie werden nicht eingecheckt. Capacitor-Plugins werden nur im Capacitor-Adapter über `window.Capacitor.Plugins` angesprochen.

**Kern als reiner Zustandsautomat:** `reduce(state, event) → { state, effects }`.
- Jedes Ereignis trägt `at: { mono, wall }`. Auch der Takt ist ein Ereignis (`tick`).
- Der Kern fragt nie selbst die Zeit ab und verändert den übergebenen Zustand nie.
- Unbekannte Ereignisse und Ereignisse ohne Zeitstempel werfen einen Fehler. Nicht ausführbare Aktionen (z. B. Start bei laufendem Timer) ändern nichts. Die Oberfläche fragt die Verfügbarkeit vorher über `queries.js` ab und zeigt sonst einen optischen Hinweis.
- Neue Ereignisse: Typ in `events.js`, Handler in `machine.js`, Logik in `tournament.js`, `clockBlocks.js`, `correction.js` bzw. `gameTimer.js`.
- Vor jedem Ereignis schreibt `passTime` die Zeit fort: Takt-Lücken (Stillstand pausiert rückdatiert), Erreichen von 00:00 und Ablauf der Rückgängig-Frist.
- Die Restzeit wird aus **Ankerwert und Ankerzeit** abgeleitet (`remainingAt(timer, mono)`) und nie aufsummiert. Ein Countdown per `setInterval` ist verboten.
- **Rückgängig:** `state.undo` hält den Turnierstand vor dem Blockwechsel. Weil der Stand die Anker der Spieluhr enthält, läuft ein damals laufender Timer nach dem Rückgängig automatisch korrekt weiter. Jede Änderung am Turnier außer Takt und Rückgängig beendet die Frist. Ein abgelehnter Blockwechsel setzt keine neue Frist.
- **Durchläufe:** Ein nie gestarteter Spieldurchlauf (`everStarted: false`) wird beim Verlassen verworfen, das gilt auch für einen „Weitermachen“-Durchlauf ohne „Weiter“. Der Status in der Blockliste wird immer aus dem letzten Durchlauf abgeleitet.
- **Turnierkopie und Plandatei (8.3):**
  - `tournament.reference` ist der Inhalt der Plandatei beim Laden, `null` wenn sie fehlte.
  - Eine Datumsanpassung aus der Ladeprüfung gilt nicht als Korrektur. Verglichen und gespeichert wird mit dem Datum der Datei, außer `dateCorrected` ist gesetzt.
  - „Pause anpassen“ und „Korrektur übernehmen“ ändern nur die Kopie. Die Plandatei wird während des Turniers nie geschrieben, nur in der Speicher-Rückfrage beim Beenden.
- **Gesperrt in der Plankorrektur** sind Blöcke mit irgendeinem Durchlauf und der aktive Spielblock (Entscheidung C: bewusst so). Beim aktiven Uhrzeitblock ist nur die Dauer änderbar. Der Ankerblock einer Laufzeitvorgabe ist nicht löschbar. Eine Korrektur, die den Countdown des aktiven Pausenblocks wieder positiv macht, schaltet das Endsignal wieder scharf. Bis einschließlich des aktiven Blocks bleibt die Reihenfolge fest. Fehler in gesperrten Blöcken blockieren die Übernahme nicht. Im laufenden Turnier ist eine feste Uhrzeit vor dem Start nur eine Warnung (`validatePlan(plan, { running: true })`).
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
- **Stand Electron-Adapter:** Alle fünf Themen einschließlich aller `media`-Methoden gehen über die Brücke an den Hauptprozess. Der Vertragstest läuft gegen den echten Musikordner-Speicher in einem temporären Ordner (`test/electron/planStore.test.js`).

**Signale:** Die Standardtöne erzeugt die App per Web Audio (Klangsynthese), es gibt keine Tondateien. Das jeweils nächste Signal wird im Web-Audio-System **vorausgeplant** und nach jeder Zustandsänderung neu geplant oder abgebrochen. Grenze: höchstens 100 ms Latenz.

**Persistenz (Phase 4):** SQLite dient als Dokumentspeicher.
- Desktop: eingebautes `node:sqlite` im Electron-Hauptprozess, Zugriff per IPC. Android: Capacitor-SQLite-Plugin.
- Schema: eine Zeile `runtime_state` mit dem gesamten Zustand als JSON und eine Schlüssel/Wert-Tabelle für Geräteeinstellungen. Dazu `journal_mode=WAL` und `synchronous=NORMAL`.
- Die Schemaversion steht in `PRAGMA user_version` und im gespeicherten Zustand. Trifft eine ältere App-Version auf neuere Daten, schreibt sie nicht.
- Gespeichert wird bei jeder relevanten Änderung und bei laufendem Timer mindestens einmal pro Sekunde. Es läuft höchstens ein Schreibvorgang gleichzeitig, der neueste Stand gewinnt. Ohne Turnier wird der Stand gelöscht.
- **Wiederherstellung (9.1):** `web/main.js` lädt beim Start den Stand, prüft ihn und schickt `RUNTIME_RESTORE`. Ein laufender Timer kommt pausiert zurück, die Rückgängig-Frist ist verfallen, ein überfälliges Pausen-Endsignal ist entschärft. `state.interruption` hält Art (`restart`/`standby`), Dauer und ob ein Spiel lief; die Hauptansicht zeigt das als schließbaren Hinweis. Start, Weiter, Blockwechsel, Laden und Beenden heben ihn auf.
- **Stand von einem anderen Tag (4.2):** `actions.askAfterRestore` fragt „Neu beginnen“ (Fokus) oder „Fortsetzen“ (Abbrechen-Knopf, Escape). „Neu beginnen“ = Speicher-Rückfrage, dann `actions.startOver(false)` (derselbe Weg wie „Turnier zurücksetzen“); „Fortsetzen“ = Datumsprüfung, „Datum auf heute“ schickt `TOURNAMENT_SET_DATE` (zählt nicht als Korrektur).
- **Standby (9.2):** `onLifecycle` → `SYSTEM_SUSPEND` (laufendes Spiel pausieren, Hinweis) und sofort speichern; im Hintergrund (Android) dazu `state.inBackground`, dann bleibt ein ablaufender Pausen-Countdown stumm; `SYSTEM_RESUME` trägt die Dauer ein. Eine Takt-Lücke ohne Ereignis wirkt genauso.
- Pläne liegen als JSON mit eigener `formatVersion` im App-Datenverzeichnis (`userData`).

**Electron-Vorgaben (11.2), alle im Smoke-Test geprüft:**
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `backgroundThrottling: false`, `autoplayPolicy: 'no-user-gesture-required'`.
- Inhalte kommen über `app://local/…`. `resolveAppPath` lässt keine Pfade außerhalb von `web/` zu, die CSP steht in `web/index.html`.
- Es läuft nur eine Instanz. Navigation und neue Fenster sind gesperrt.
- Kein Anwendungsmenü (`Menu.setApplicationMenu(null)`, damit auch kein Strg+R und keine Entwicklerwerkzeuge) und kein Fensterrahmen (`titleBarStyle: 'hidden'` mit `titleBarOverlay`): Die Kopfzeile der App ist die Titelleiste (`app-region: drag`, ihre Knöpfe `no-drag`, rechter Abstand über die Standard-Variablen `env(titlebar-area-*)`), Windows zeichnet nur −, □ und ×.
- Berechtigungen (`electron/permissions.js`, vor dem ersten Fenster installiert): Jede Anfrage der Seite (z. B. Mikrofon, Kamera) wird abgelehnt und unter der Quelle `security` protokolliert. Als Prüfung ist nur `speaker-selection` erlaubt; ohne sie liefert `enumerateDevices` nur leere Einträge, und die Warnung zum Ausgabegerät (5.8) bliebe stumm. Geräte (USB, HID, seriell) nie. Der Audioeingang bleibt gesperrt (Latenzmessung per Mikrofon verworfen, Entscheidung 8 in `Doc/Teil5.md`).
- Die Preload-Brücke gibt nur einzelne benannte Funktionen frei, nie `ipcRenderer` selbst.
- Electron ist exakt auf 45.5.0 festgelegt (Node 24.22, `node:sqlite` vorhanden). Anheben höchstens einmal pro Saison, danach den Smoke-Test laufen lassen.

## Fachliche Kernregeln, die leicht falsch umgesetzt werden

- Es gibt **drei getrennte Zeitgrößen**: reale Uhrzeit, Zeitplan (Fixzeiten) und Spieluhr (monoton). Zeitplan und Countdowns in Uhrzeitblöcken richten sich nach der realen Uhrzeit, die Spieluhr nach `performance.now()`.
- **Uhrzeitblock vor fester Uhrzeit (3.2):** Ein Pausen- oder Penaltyblock direkt vor einem Block mit fester Uhrzeit endet mit dieser, frühestens mit seinem Beginn. Seine eingetragene Dauer zählt nicht und wird nicht geprüft (`endsAtFixedStart(plan, index)` in `schedule.js`, Strategie-Eigenschaft `endsAtNextFixedStart`, Zeitplan-Eintrag `untilFixedStart`). Dauern für Anzeigen liefert `scheduledMinutes(entry)`. Der Editor zeigt „bis HH:MM (n min)“ statt des Dauerfelds; `startAfterPrevious` übernimmt beim Zurückstellen auf „im Anschluss“ die abgeleitete Dauer (nicht bei gesperrtem Block). Entwürfe rechnet `computeScheduleIfPossible`.
- **Nichts passiert automatisch**: kein Blockwechsel (auch nicht bei 00:00), kein Start des Spieltimers, kein Start der Musik. Einzige Ausnahme ist die Wahl des Einstiegsblocks beim Laden (4.2).
- Die Restzeit wird **aufgerundet** angezeigt, wie auf der Stadiontafel (5.1).
- Buzzer-Marken sind feste Werte der Restzeit: `Spieldauer − n × Reihenzeit`. Eine Marke ist *offen*, *ertönt* oder *still übersprungen*. Dazu gehört die Nachhol-Regel mit der 5-Sekunden-Grenze (5.4, 5.5).
- Wann ein Endsignal ertönt und wann nicht, regelt 5.7. Die Liste der Ausnahmen ist lang, darunter Wiederherstellung, Rückgängig, Uhrzeitsprung und manuelle Korrektur auf 00:00.
  - Das Endsignal ist je Spiel- und Pausenblock abschaltbar (`endSignal`, Standard an; für neue Spielblöcke gilt `defaultGameEndSignal` des Plans, gedacht für Hallen mit automatischer Stadionsirene). Abfrage nur über `kindOf(block).endSignalEnabled(block)` bzw. `activeEndSignalEnabled(tournament)`. Abgeschaltet im Spielblock: kein Ton, kein Aufblinken, keine Vorausplanung, auch kein Nachhol-Buzzer bei Sync auf 00:00; der Timer wechselt trotzdem in `finished`.
- Jede Blockaktivierung erzeugt einen **Durchlauf**. Er wird beim Verlassen festgeschrieben und ist danach unveränderlich. Ein nie gestarteter Spieldurchlauf wird verworfen. Rückgängig ist nur einstufig, gilt 10 Sekunden und wird nicht gespeichert (4.1, 4.7).
- **Signale (Phase 3):**
  - Der Kern liefert Signale als Ereignis-Effekt `{ type: 'signal', key, payload: { kind, key } }`. Schlüssel sind `buzzer:<runId>:<markeMs>` und `end:<runId>:<Zähler>`.
  - **Schlüssel müssen über die ganze Laufzeit der App eindeutig sein.** Effekt-Schicht, Player und optisches Doppel merken sich gespielte Schlüssel. Deshalb enthält die Durchlauf-ID die Turnier-ID (`<tournament.id>-r<n>`, neu bei jedem Laden bzw. Zurücksetzen). Früher begann sie bei jedem Turnier mit `run-1`, und Buzzer blieben nach erneutem Laden stumm.
  - Zusätzlich liefert `levelTargets(state).signal` das nächste vorauszuplanende Signal als Text `Art|Schlüssel|atMono` (`parseSignalTarget`). Der Player plant es im Audiosystem voraus.
  - Löst später der Kern dasselbe Signal per Takt aus, verhindert der Schlüssel ein Doppel; ein Nachhol-Buzzer ohne Vorausplanung spielt sofort.
  - Das optische Doppel kommt aus dem Ereignis-Effekt.
  - `advanceTime(t, fromMono, toMono)` lässt Marken ertönen. Korrekturen und Sync laufen über `correctActiveGame` mit Nachhol-Regel bzw. still übersprungen. Rückgängig nutzt `advanceTime(..., { replay: true })`: Nachhol-Regel, kein Endsignal.
  - Pausen-Endsignal: `checkClockBlockEnd` feuert nur bei kontinuierlichem Überschreiten (keine Takt-Lücke). Scharf geschaltet wird es beim Aktivieren (wenn noch nicht überfällig) und durch „Pause anpassen“ (`moveClockBlockEnd(..., wall)`).
  - Spezifikation 1.5 korrigiert das Beispiel in 5.4: Bei 20:00 und 90 s ist die letzte Marke 00:30.
  - Eine **genau getroffene Marke** zählt bei Zeitablauf und Nachhol-Regel als erreicht. Bei einer Korrektur in stopped, paused oder finished ist sie dagegen nicht überschritten: Sie bleibt offen und ertönt beim Start bzw. bei „Weiter“ (Klarstellung in 5.5). `nextOpenMark` schließt deshalb die Marke auf der Restzeit ein.
- **Musik (Phase 5, 7):**
  - Wiedergabe nur auf Knopfdruck und nur, solange `levelTargets(state).musicAllowed` gilt (Pausenblock oder kein Turnier). Wird sie unzulässig, blendet der Controller aus und stoppt; der nächste Start setzt mit dem nächsten Titel fort.
  - Musik ist nie Teil des Turnierzustands (kein Rückgängig, nicht im Laufzeitstand), sondern Geräteeinstellung `music`.
  - Fehler der Musik melden nur Banner und berühren Timer und Signale nie; nicht abspielbare Titel werden übersprungen und gekennzeichnet.
  - Der Musikordner-Pfad bleibt im Hauptprozess; die Oberfläche kennt nur Titel-IDs (relativer Pfad) und `app://local/music/…`-URLs.
- Takt-Lücken (`web/core/ticks.js`, 11.5 Nr. 8) zählen nie als normaler Zeitablauf: `stall` bedeutet mehr als 2 s monotone Zeit zwischen zwei Takten (Standby oder Hintergrund), `wallJump` bedeutet, dass reale und monotone Zeit um mehr als 2 s auseinanderlaufen (Systemuhr verstellt).
- Jede fachliche Regel des Kerns braucht automatisierte Tests mit simulierter Zeit (`createManualClock` oder direkt erzeugte Ereignisse) (11.4). Die Liste der zu testenden Regeln steht dort.
- Feste Tasten (`ui/keyboard.js`): Leertaste, `S` (Sync ▼), `Shift`+`S` (Sync ▲), `↑`/`↓`, `Shift`+`↑`/`↓`.
- **Sync (5.3):** zwei Richtungen mit 1 s Reaktionstoleranz (`syncValue`, `SYNC_REACTION_TOLERANCE_MS` in `time.js`): ▼ rundet ab (App bis knapp 9 s hinter, bis 1 s vor der Tafel; Normalfall, weil die App nach dem Pfiff gestartet wird), ▲ rundet auf. `E.SYNC` ohne bzw. mit unbekannter `direction` gilt als ▼.
  - Sie lösen immer ihre feste Funktion aus, auch wenn ein Zeitfeld (`data-timefield`) oder eine Auswahlliste den Fokus hat.
  - Inaktiv sind sie nur in Freitextfeldern.
  - In offenen Dialogen werden sie verschluckt. Die Leertaste löst dort auch keine Dialog-Schaltfläche aus, weil der Zeitnehmer sie aus Gewohnheit beim Pfiff drückt.
  - Schaltflächen geben den Fokus nach dem Klick ab (`button()` in `dom.js`).
  - Symboltasten (Musik) nur über `iconButton()`: gezeichnet per CSS (`data-icon`), nie als Schriftzeichen wie ▶ oder ⏸, sonst zeigt Android farbige Emojis.
- Unaufgeforderte Meldungen erscheinen nie modal, sondern als Banner (`showBanner`). Bei nicht verfügbaren Funktionen gibt es einen optischen Hinweis (`showHint`, 10.1).
- Auslegungen der Spezifikation in Phase 1, die in den Tests festgehalten sind:
  - Die Spieldauer ist sekundengenau einstellbar (MM:SS, 1:00–180:00), der Stepper ändert in Schritten von ±1 min.
  - Zeitfelder lesen `MM:SS`. Bei reinen Ziffern gelten bis zu zwei als Minuten („20“ = 20:00), bei mehr Ziffern die letzten zwei als Sekunden („1730“ = 17:30).
  - Relative Korrekturen sind nach oben bei 180:00 begrenzt.
  - Nur „für alle folgenden“ anzuhaken ohne geänderten Wert setzt eine korrigierte Restzeit nicht zurück.
- Auslegungen nach dem Spezifikationsabgleich:
  - „für alle folgenden Spiele übernehmen“ ist je Spiel zunächst aus, gilt nur für Änderungen, solange es angehakt ist, und zeigt den Wert. Abhaken hebt eine Vorgabe nicht auf (dafür „Vorgabe aufheben“).
  - Korrektur nach oben genau auf eine still übersprungene Marke öffnet sie wieder (Entscheidung A, Spezifikation 5.5).
  - Sync auf 00:00 löst nur das Endsignal aus, keinen zusätzlichen Nachhol-Buzzer.
  - Kein Block darf nach Mitternacht enden (gemeldet wird der erste betroffene Block).
  - Import speichert den Plan unverändert; Editor-Speichern normalisiert. Namenskonflikt-Rückfrage bei Import, „Neuer Plan“ und „Speichern unter“.
  - Banner schweben oben rechts über der Ansicht; die Render-Schleife fängt Fehler ab (einmaliger Banner, Protokoll).
- Auslegungen in Phase 2:
  - Plan-IDs sind Dateinamen, die aus dem Turniernamen gebildet werden (`suggestPlanId`, ohne Rücksicht auf Groß- und Kleinschreibung eindeutig).
  - Ein Namenskonflikt beim Import richtet sich nach dem Turniernamen. „Umbenennen“ hängt „(2)“ an und ist der vorausgewählte Knopf.
  - Gespeichert wird in normalisierter Form (`normalizePlan`); unbekannte Felder entfallen.
  - Beim Umstellen auf „feste Uhrzeit“ schlägt der Editor die bisher geplante Startzeit vor.
  - Zeit- und Datumsfelder im Editor sind Zeitfelder (`data-timefield`), damit die festen Tasten auch während der Plankorrektur wirken. Namen sind Freitextfelder.

## Konventionen

- Texte für Benutzer (Oberfläche, Meldungen, Fehlercodes), Kommentare und Testnamen sind auf Deutsch.
- Electron und electron-builder sind nur `devDependencies` und **exakt** festgelegt (kein `^`, `npm install --save-exact`). Laufzeit-Abhängigkeiten gibt es nicht. Capacitor (9.2.1) ist ebenso festgelegt; es verlangt Node 24, unter Node 22 warnt `npm install` nur (Windows- und Linux-Build bleiben bei Node 22).
- Die `files`-Liste von electron-builder (`package.json` → `build`) umfasst nur `web/**`, `electron/**` und `package.json`, **nie** `ASSETS/`.
- `npm audit` (29.12.2026): 9 Schwachstellen, davon `cross-spawn` kritisch und `tar` hoch, `minimatch` und `semver` mittel. Alle stecken in Bau-Werkzeugen und landen nicht in der App. Für `cross-spawn` und `tar` genügt laut npm `npm audit fix`; das Anheben ist noch zu entscheiden. Für den Rest wäre der vorgeschlagene „Fix“ ein Downgrade, deshalb bewusst nicht angewendet.
- Fremde Bausteine der Android-App stehen mit Lizenztext in `web/lizenzen.txt` (angezeigt unter „Über“); bei neuen Abhängigkeiten ergänzen.
- Später geplante Tests: Oberfläche per Browser-E2E gegen den `memory`-Adapter (z. B. Playwright als devDependency). Für Android gilt die manuelle Prüfliste AT1–AT12 in `Doc/Android.md`. Eine Latenzmessung per Mikrofon ist verworfen (Entscheidung 8 in `Doc/Teil5.md`, stattdessen Signal-Vorlauf mit Latenztest).
- Git: Ein-Personen-Projekt. Commits gehen direkt auf `master`, es gibt keine Feature-Branches. Git-Identität für dieses Repository ist `frick0m` mit der GitHub-`noreply`-Adresse (lokal konfiguriert).

## Open Source und Assets

- MIT-Lizenz und **vereinsneutral**: keine Vereinsnamen, -logos oder -farben in Code, Beispielplänen oder Spezifikation.
- `ASSETS/` enthält nur lokales Entwicklungsmaterial, darunter urheberrechtlich geschützte Musik, ein Vereinslogo und Fremd-Sounds. Der Ordner steht in `.gitignore`, gehört **nie ins Repository und nie in einen Build** und wird von Code nie referenziert.
- Die Regel in `.gitignore` lautet bewusst `/ASSETS/` (nur Hauptverzeichnis). Git ignoriert unter Windows Groß- und Kleinschreibung; ein `ASSETS/` ohne Schrägstrich würde auch `web/assets/` (Beispielplan, App-Symbol) ausschließen.
- Versionierung nach SemVer (aktuell `0.4.2` in `package.json`; Testbuilds `0.x`, `1.0.0` erst nach bestandenem Abnahmetest), mit einem Eintrag in `CHANGELOG.md` je Ausgabe. Ab 0.4.2 bekommt der Commit, aus dem die Pakete gebaut sind, einen annotierten Tag `v<Version>`; ein veröffentlichter Tag wird nie verschoben.
