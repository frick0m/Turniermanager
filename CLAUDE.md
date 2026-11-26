# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projektstand

Offline-Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Es gibt keine Mannschaften, Ergebnisse, Tabellen und keine Cloud.

- **Maßgebliche Quelle ist `Turniermanager_Spezifikation_v1.5.md`.** Bei Fragen zum fachlichen Verhalten zuerst dort nachlesen. Die Abschnittsnummern (z. B. 4.7, 5.5, 11.5) eignen sich als Referenz in Code-Kommentaren und Tests.
- Im Repository liegt **noch kein Code**: kein `package.json`, keine Tests, keine Build-Skripte. Die Entwicklung beginnt mit Phase 0 (Spezifikation, Abschnitt 13).
- **Reihenfolge der Plattformen: strikt Windows → Linux → Android.** Die Android-Erkundung findet erst zu Beginn von Phase 6 statt (11.5 Nr. 12). Bis dahin darf `web/` keinen Electron-spezifischen Code enthalten und nur Standard-Web-APIs nutzen, die auch eine Android-WebView bietet. Alles Plattformspezifische gehört nach `electron/` bzw. in den Electron-Adapter.
- Eine frühere Umsetzung nach Spezifikation v1.3 (`main/`, `src/`, `state.json`) ist nicht Teil dieses Repositorys und wird nicht übernommen (11.5 Nr. 15).
- `AGENTS.md` ist die Anleitung für andere KI-Werkzeuge mit demselben Inhalt (englisch). `Doc/Doku.md` führt den Phasenstand. Wenn sich Architektur, Befehle oder Stand ändern, alle drei Dateien mitpflegen.
- Erst nach Phase 0 lassen sich Befehle für Build, Start und Tests in diese Datei eintragen. Vorgesehen sind `node:test` für den Kern, Browser-E2E-Tests gegen den Speicher-Adapter, ein Electron-Smoke-Test und electron-builder.

## Zielarchitektur (Spezifikation, Abschnitt 11)

**Technik:** Vanilla JavaScript, HTML und CSS als gemeinsamer Web-Kern. Electron für Windows (Priorität 1) und Linux, Capacitor für Android. **ES-Module ohne Bundler** mit relativen Importen und Endung `.js`. Kern und Oberfläche importieren keine Pakete über ihren Namen. Nur der Preload bleibt CommonJS (`preload.cjs`).

**Ordnerstruktur (11.5 Nr. 14):**
- `web/`: zugleich `webDir` für Capacitor und über `app://` die Quelle für Electron. Vorgesehene Unterteilung: `core/`, `ui/`, `platform/{contract,memory,electron,capacitor}.js`, `main.js` (die einzige Stelle, die den Adapter wählt) und `assets/{icon,plans}`.
- `electron/`: Hauptprozess, `preload.cjs`, SQLite und IPC
- `android/`: Capacitor-Projekt, wird eingecheckt (Build-Ausgaben nicht)
- `test/`
- Capacitor-Plugins werden nur im Capacitor-Adapter über `window.Capacitor.Plugins` angesprochen.

**Drei Schichten:**
1. **Kern**: Er hängt nicht von DOM, Electron oder Capacitor ab und lässt sich unter Node testen. Er ist ein **reiner Zustandsautomat** `(Zustand, Ereignis) → (neuer Zustand, Effekte)`.
   - Jedes Ereignis trägt eine monotone und eine reale Zeit. Auch der Takt (ca. 50 ms) ist ein Ereignis.
   - Die Restzeit wird aus **Ankerwert und Ankerzeit** abgeleitet und nie aufsummiert. Ein Countdown per `setInterval` ist verboten.
   - Das Verhalten je Blockart (Spielblock bzw. Uhrzeitblock) steckt in Strategie-Objekten. Abfragen auf den Blocktyp sollen nicht im Code verstreut sein.
   - Zeitquelle, Speicher und Tonausgabe werden von außen übergeben (Dependency Injection). Dadurch lässt sich der Kern mit simulierter Zeit testen.
   - Die Oberfläche liest den Zustand nur über Abfragefunktionen (Gesetz von Demeter, z. B. „nächster Reihenwechsel“ statt `zustand.durchlauf.timer.marken[0]`).
2. **Oberfläche**: zeigt an und nimmt Eingaben entgegen, **ohne Fachlogik**. Sie ist auf allen Plattformen gleich.
3. **Plattformschicht**: eine Schnittstelle, nach Themen getrennt (Pläne, Laufzeitdaten, Geräteeinstellungen, Medien/Töne, System). Es gibt Implementierungen für `electron`, `capacitor` und `memory` (Browser und Tests). Ein gemeinsamer **Vertragstest** läuft gegen alle Implementierungen. Die Implementierung wird an **genau einer Stelle** gewählt, im Einstiegspunkt.

**Effekte (11.5 Nr. 5):**
- *Ereignis-Effekte* wie „Signal spielen“ laufen genau einmal. Ein Schlüssel schützt sie vor doppelter Ausführung.
- *Zustands-Effekte* (Musik erlaubt, Wachhalten, Speichern nötig) werden laufend zwischen Soll und Ist abgeglichen.
- Effekte laufen isoliert und erst nach der Zustandsänderung. Ein Fehler erscheint als Banner und hält den Timer **nie** an.

**Signale:** Die Standardtöne erzeugt die App per Web Audio (Klangsynthese), es gibt keine Tondateien. Das jeweils nächste Signal wird im Web-Audio-System **vorausgeplant** und nach jeder Zustandsänderung neu geplant oder abgebrochen. Grenze: höchstens 100 ms Latenz.

**Persistenz:** SQLite dient als Dokumentspeicher.
- Desktop: eingebautes `node:sqlite` im Electron-Hauptprozess, Zugriff per IPC. Android: Capacitor-SQLite-Plugin.
- Schema: eine Zeile `runtime_state` mit dem gesamten Zustand als JSON und eine Schlüssel/Wert-Tabelle für Geräteeinstellungen. Dazu `journal_mode=WAL` und `synchronous=NORMAL`.
- Die Schemaversion steht in `PRAGMA user_version` und im gespeicherten Zustand. Trifft eine ältere App-Version auf neuere Daten, schreibt sie nicht.
- Gespeichert wird bei jeder relevanten Änderung und bei laufendem Timer mindestens einmal pro Sekunde. Es läuft höchstens ein Schreibvorgang gleichzeitig, der neueste Stand gewinnt.
- Pläne liegen als JSON mit eigener `formatVersion` im App-Datenverzeichnis (`userData`), nicht im Programmverzeichnis.

**Electron-Vorgaben (11.2):**
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Zugriff auf das Betriebssystem nur über die Preload-API.
- Inhalte werden über das Protokoll `app://` geladen, nicht über `file://`. Musik ist nur über einen Zugriff erreichbar, der auf den gewählten Musikordner beschränkt ist.
- Es läuft nur eine Instanz. Die Hintergrund-Drosselung ist aus, Audio darf ohne Nutzergeste starten.
- Die Electron-Version wird exakt festgelegt (Node ≥ 24.15, ohne Versionsbereich). Beim Start prüft die App, ob `node:sqlite` verfügbar ist.

## Fachliche Kernregeln, die leicht falsch umgesetzt werden

- Es gibt **drei getrennte Zeitgrößen**: reale Uhrzeit, Zeitplan (Fixzeiten) und Spieluhr (monoton). Zeitplan und Countdowns in Uhrzeitblöcken richten sich nach der realen Uhrzeit, die Spieluhr nach `performance.now()`.
- **Nichts passiert automatisch**: kein Blockwechsel (auch nicht bei 00:00), kein Start des Spieltimers, kein Start der Musik. Einzige Ausnahme ist die Wahl des Einstiegsblocks beim Laden (4.2).
- Die Restzeit wird **aufgerundet** angezeigt, wie auf der Stadiontafel (5.1).
- Buzzer-Marken sind feste Werte der Restzeit: `Spieldauer − n × Reihenzeit`. Eine Marke ist *offen*, *ertönt* oder *still übersprungen*. Dazu gehört die Nachhol-Regel mit der 5-Sekunden-Grenze (5.4, 5.5).
- Wann ein Endsignal ertönt und wann nicht, regelt 5.7. Die Liste der Ausnahmen ist lang, darunter Wiederherstellung, Rückgängig, Uhrzeitsprung und manuelle Korrektur auf 00:00.
- Jede Blockaktivierung erzeugt einen **Durchlauf**. Er wird beim Verlassen festgeschrieben und ist danach unveränderlich. Ein nie gestarteter Spieldurchlauf wird verworfen. Rückgängig ist nur einstufig, gilt 10 Sekunden und wird nicht gespeichert (4.1, 4.7).
- Takt-Lücken über ca. 2 s zählen nie als normaler Zeitablauf (11.5 Nr. 8).
- Jede fachliche Regel des Kerns braucht automatisierte Tests (11.4). Die Liste der zu testenden Regeln steht dort.
- Feste Tasten: Leertaste, `S`, `↑`/`↓`, `Shift`+`↑`/`↓`. Sie lösen immer ihre feste Funktion aus, auch wenn ein Zeitfeld den Fokus hat. Unaufgeforderte Meldungen erscheinen nie modal, sondern als Banner (10.1).

## Konventionen

- Texte für Benutzer (Oberfläche, Meldungen, Fehlercodes) und Kommentare sind auf Deutsch.
- Electron und electron-builder sind nur `devDependencies` und **exakt** festgelegt (kein `^`). Auf dem Desktop gibt es keine Laufzeit-Abhängigkeiten, weil `node:sqlite` eingebaut ist. Capacitor kommt mit Phase 6.
- Die `files`-Liste von electron-builder umfasst nur `web/**` und `electron/**`, **nie** `ASSETS/`.
- Geplante Tests: Kerntests mit `node:test` und simulierter Zeit (ohne Framework), Oberfläche per Browser-E2E gegen den `memory`-Adapter (z. B. Playwright als devDependency), ein Vertragstest für alle Adapter, ein Electron-Smoke-Test einschließlich `node:sqlite`, eine manuelle Android-Checkliste und ein Modus zur Latenzmessung der Signale.
- Git: Ein-Personen-Projekt. Commits gehen direkt auf `master`, es gibt keine Feature-Branches.

## Open Source und Assets

- MIT-Lizenz und **vereinsneutral**: keine Vereinsnamen, -logos oder -farben in Code, Beispielplänen oder Spezifikation.
- `ASSETS/` enthält nur lokales Entwicklungsmaterial, darunter urheberrechtlich geschützte Musik, ein Vereinslogo und Fremd-Sounds. Der Ordner gehört **nie ins Repository und nie in einen Build** und muss in `.gitignore` stehen.
- Versionierung nach SemVer, mit einem Eintrag in `CHANGELOG.md` je Ausgabe.
