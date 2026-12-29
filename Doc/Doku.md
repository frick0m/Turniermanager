# Turniermanager

Lokal laufende, **offline-fähige** Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** (Nachwuchs, Reihenwechsel auf Signal). Keine Mannschaften, Ergebnisse, Tabellen oder Cloud-Synchronisierung.

**Spezifikation:** `Turniermanager_Spezifikation_v1.5.md` (maßgeblich)
**Technologien:** Vanilla JavaScript, HTML, CSS als gemeinsamer Web-Kern; Electron für Windows/Linux, Capacitor für Android
**Lizenz:** MIT – siehe `LICENSE`

---

## Status

Phasen 0 bis 4 sind abgeschlossen (Grundlagen; Spieltimer und Blocksteuerung; Zeitplan, Turnierablauf und Planeditor; Signale; Persistenz und Robustheit). Von **Phase 5** sind Teil 1–4 umgesetzt (Musik; Logo, App-Symbol und „Über“; Touch-Oberfläche und Statusanzeigen; Einsatz-Checkliste und Kurzanleitung). Teil 5 – Windows-EXE, Signal-Vorlauf mit Latenztest und Abnahmetest mit Stadionuhr (Spezifikation 13) – ist in `Doc/Teil5.md` definiert. Umgesetzt: Berechtigungen der Oberfläche gesperrt, Startdiagnose im technischen Protokoll, Knopf „Protokollordner öffnen“; Windows-Build (ZIP und portable EXE, Startzeit auf dem Entwicklungsgerät: ZIP 3–4 s, siehe „Windows-Build“); Signal-Vorlauf und Latenztest (Paket 5). Vorgezogen und mit 0.3.0 ausgegeben: Linux-Build (Flatpak, `.deb`, AppImage, `.tar.gz`; `Doc/Linux.md`, siehe „Linux-Build“). Von **Phase 6** läuft die signierte Android-App 0.4.2 auf dem Tablet, das in der Halle eingesetzt werden soll (`Doc/Android.md`, siehe „Android-Build“). Aktuelle Ausgabe ist 0.4.2 für alle drei Plattformen. Offen: Vorabprüfung zu Hause und Abnahmetest in der Halle (`Doc/Abnahmetest.md`).

Mit der App lassen sich Turnierpläne im Editor erstellen, speichern, importieren und exportieren und ein Turnier vollständig durchführen: Einstieg nach Uhrzeit mit Datumsprüfung, Countdown in Pausen (eine Pause vor einem fest angesetzten Block reicht immer bis zu dessen Beginn), Pause verlängern/verkürzen, Zeitplanabweichung, Spiele starten/pausieren/korrigieren/synchronisieren, Blockwechsel, Sprünge, Rückgängig, Plankorrektur im laufenden Turnier, Turnier zurücksetzen und beenden mit Speicher-Rückfrage, Reihenwechsel-Buzzer und Endsignal (je Spiel- und Pausenblock abschaltbar) mit optischem Doppel, wählbaren Tönen und Testton. Der Turnierstand wird laufend gespeichert und nach einem Absturz oder Neustart wiederhergestellt (ein laufendes Spiel kommt pausiert zurück, die Unterbrechungsdauer wird angezeigt); bei Standby pausiert das Spiel. Lautstärke und Tonwahl bleiben erhalten. Dazu kommen Pausenmusik aus einem wählbaren Musikordner mit Playlist (Export als JSON, Import auch aus M3U), Zufall, Wiederholen, Ausblenden und Ducking, ein optionales eigenes Logo, eine nicht modale Einsatz-Checkliste und eine druckbare Kurzanleitung (`Doc/Kurzanleitung.md`). Im Querformat passt die Turnieransicht ohne Scrollen ins Fenster (große Taste neben der Hauptzeit, Ablauf scrollt für sich).

Noch nicht enthalten:
- Rest der Android-Prüfliste (`Doc/Abnahmetest.md`, Teil A)
- Startzeit auf dem Windows-Reservegerät und Abnahmetest mit Stadionuhr (Phase 5, Teil 5), Protokoll zum Ausdrucken in `Doc/Abnahmetest.md`

---

## Entwicklungsphasen

| Phase | Inhalt | Stand |
|-------|--------|-------|
| 0 – Grundlagen | Electron exakt festgelegt, Ordnerstruktur, ES-Module, `app://`, Sandbox, Einzelinstanz; Plattformschnittstelle mit Speicher-Implementierung und Vertragstest; Kern-Gerüst (Zustandsautomat, Effekte), Teststruktur mit `node:test` | erledigt |
| 1 – Spieltimer und Blocksteuerung | Plan laden, Spielblöcke, Start/Pause/Weiter, Korrektur, Sync, Nächster Block, Durchläufe, Springen, Block neu starten, Rückgängig | erledigt |
| 2 – Zeitplan, Turnierablauf, Planeditor | Planeditor, geplante Zeiten, Einstiegsblock, Uhrzeitblöcke, Turnierkopie und Plankorrektur, Zeitplanabweichung | erledigt (Plandateien bereits dauerhaft gespeichert) |
| 3 – Signale | Reihenwechsel-Buzzer, Nachhol-Regel, Endsignal, optisches Doppel, Testton | erledigt (eigene Tondateien bereits dauerhaft gespeichert) |
| 4 – Persistenz und Robustheit | SQLite, Fehlerprotokoll, Wiederherstellung, Standby, Wachhalten | erledigt |
| 5 – Musik, Oberfläche, Windows- und Linux-Build | Musik/Playlist, Logo, Touch-Oberfläche, Windows-Build, Linux-Build (vorgezogen), Signal-Vorlauf mit Latenztest, Checkliste, Abnahmetest mit Stadionuhr | Teil 1–4 erledigt, aus Teil 5 Windows-Build und Signal-Vorlauf, Linux-Build (0.3.0); offen: Startzeit auf dem Windows-Reservegerät, Abnahmetest |
| 6 – Android-Build | Android-Erkundung, Capacitor-Hülle, signierte APK | in Arbeit, vor den Abnahmetest gezogen, weil das Tablet in der Halle laufen soll (`Doc/Android.md`, Entscheidung 10); Android-Projekt, Bauskript, dauerhaftes Speichern, Pause im Hintergrund, Wachhalten, Musikordner, Dateidialoge, Hinweis bei alter WebView und Bau der signierten App vorhanden; signierte App läuft auf dem Tablet, der Rest der Prüfliste fehlt |

---

## Umgebung

| Baustein | Version |
|----------|---------|
| Betriebssystem | Windows 11 |
| Node.js (lokal, für Tests) | 22.22 |
| Electron (exakt festgelegt) | 45.5.0 – enthält Node 24.22 und `node:sqlite` (SQLite 3.54) |
| electron-builder (exakt festgelegt) | 26.18.0 |
| Capacitor (exakt festgelegt, nur Android) | 9.2.1 – braucht Node 24, nur auf dem Bau-Rechner für Android |

Am Desktop gibt es keine Laufzeit-Abhängigkeiten; alle Pakete stehen unter `devDependencies`. In die Android-App baut Gradle Capacitor und die Plugins für SQLite, App-Zustand und Wachhalten ein.

---

## Befehle

```bash
npm ci               # einmalig: Abhängigkeiten installieren (nicht „npm install“: ändert mit npm 10 die package-lock.json)
npm start            # App starten (Electron)
npm run dev:web      # Oberfläche im Browser: http://localhost:5173 (Daten nur im Arbeitsspeicher)
npm test             # alle Node-Tests
npm run test:smoke   # Smoke-Test der echten Electron-App
npm run dist         # Windows-ZIP und portable EXE (siehe „Windows-Build“)
Build.cmd            # Auslieferung: Stand prüfen, testen, bauen, nach ..\Turniermanager-Builds ablegen
npm run dist:linux   # Linux-Pakete, nur unter Linux (siehe „Linux-Build“)
./build-linux.sh     # Linux-Auslieferung: Voraussetzungen prüfen, dann wie Build.cmd
./build-android.sh   # Android-App, nur unter Linux (siehe „Android-Build“)
node scripts/make-icon.js  # App-Symbol neu erzeugen (web/assets/icon.svg und icon.png, Android-Symbol)
```

Stand 0.4.2: `npm test` → 554 Tests bestanden; `npm run test:smoke` → 144 Prüfungen bestanden (inkl. Signal-Vorlauf und Latenztest, Hauptzeit ohne Überschneidung auch mit breiter Schrift, Fenster ohne Menü und Rahmen, Sync ▼/▲, gesperrter Berechtigungen, Startdiagnose im Protokoll, Bedienung der echten Oberfläche, hörbarer Signaltöne, Musik aus einem Testordner, Mindestgrößen der Bedienelemente auch im Hochformat, 16:9 ohne Scrollen bei 1280 × 720 und 1920 × 1080 und Wiederherstellung nach dem Neuladen).

---

## Windows-Build

Spezifikation 11.3. Gebaut wird unter Windows 10/11 (x64).

**Voraussetzungen:** Node 22 und einmal `npm ci`. Beim ersten Build lädt electron-builder seine Werkzeuge (NSIS, 7-Zip, Symbole) aus dem Internet nach `%LOCALAPPDATA%\electron-builder\Cache`. Danach geht es ohne Internet.

**Tag je Ausgabe:** Sind alle Pakete aus demselben Commit gebaut, bekommt genau dieser Commit einen annotierten Tag `v<Version>` (`git tag -a v0.4.2 <Commit>`), auch wenn danach schon reine Doku-Commits folgten. Ein veröffentlichter Tag wird nie verschoben; für eine Korrektur gibt es eine neue Version. Tags gibt es ab 0.4.2.

**Auslieferung bauen:** `Build.cmd` im Hauptordner doppelklicken (oder `node scripts/build-release.js`, mit `--smoke` zusätzlich der Smoke-Test). Das Skript
1. bricht ab, wenn es nicht committete Änderungen gibt (jede Auslieferung stammt aus einem Commit),
2. führt bei fehlendem `node_modules` `npm ci` aus,
3. führt `npm test` aus und baut nur, wenn alle Tests bestehen,
4. ruft `npm run dist` auf,
5. kopiert ZIP und portable EXE nach `..\Turniermanager-Builds\<Version> (<Commit>)\`, also neben das Repository. Schon vorhandene Pakete werden nicht überschrieben.

Alle Pfade sind relativ zum Repository. `dist/` und die Ablage kommen nie in Git (Größe, GitHub-Grenze 100 MB je Datei).

**Befehl ohne Skript:** `npm run dist`. Er ergibt im Ordner `dist/` (nicht im Repository):

| Ausgabe | Größe (0.2.0) | Zweck |
|---|---|---|
| `Turniermanager-<Version>-win.zip` | ca. 135 MB | Entpackte Anwendung als ZIP, das ist die empfohlene Auslieferung. Einmal entpacken (nicht nach `%TEMP%`), Start über `Turniermanager.exe`. Die portable EXE brauchte auf einem Firmen-Laptop mit Defender for Endpoint über 2 min (`Doc/Teil5.md`, Entscheidung 2). |
| `Turniermanager <Version>.exe` | ca. 98 MB | Portable EXE. Sie entpackt sich bei jedem Start in einen temporären Ordner und ist deshalb langsamer. |
| `win-unpacked/` | ca. 310 MB, 20 Dateien | Inhalt des ZIP. |

Mitgeliefert werden nur die Chromium-Sprachdateien für Deutsch und Englisch (`electronLanguages`); das spart ca. 47 MB und 53 Dateien, die der Virenschutz beim Start prüft.

**Prüfen ohne Start:**
- Paketinhalt: `node node_modules/@electron/asar/bin/asar.js list dist/win-unpacked/resources/app.asar`. Erlaubt sind nur `web/`, `electron/` und `package.json`, nie `ASSETS/`, Tests oder Skripte.
- Dateieigenschaften der EXE (Explorer → Eigenschaften → Details): Produktname „Turniermanager“, Version, Hersteller `frick0m`.

**Hinweise:**
- Die EXE ist nicht signiert (`Doc/Teil5.md`, Entscheidung 7). Beim ersten Start meldet Windows SmartScreen „Unbekannter Herausgeber“; weiter geht es über „Weitere Informationen“ → „Trotzdem ausführen“.
- Daten liegen unabhängig vom Speicherort der EXE unter `%APPDATA%\Turniermanager`: Pläne, eigene Dateien, Musikordner, Datenbank und Protokoll. Eine neue EXE (Update) übernimmt sie. Auch `npm start` nutzt denselben Ordner.
- Weitergegeben wird das ZIP (oder die EXE). `dist/` ist von Git ausgeschlossen.

---

## Linux-Build

Arbeitsdokument `Doc/Linux.md`. Gebaut wird **unter Linux** (x64), z. B. auf Fedora oder Ubuntu/Kubuntu. Unter Windows entsteht nur das `.tar.gz`; AppImage, `.deb` und Flatpak brauchen Linux-Werkzeuge (`Doc/Linux.md`, L1).

**Auslieferung bauen:** `./build-linux.sh` im Hauptordner (mit `--smoke` zusätzlich der Smoke-Test, dafür braucht es eine grafische Sitzung). Das Skript
1. prüft Git, Node (ab 22), npm, `flatpak`, `flatpak-builder`, `ar` (binutils) und `libcrypt.so.1` (für das `.deb`-Werkzeug fpm; Fedora: `libxcrypt-compat`). Fehlt etwas, nennt es den passenden `dnf`- bzw. `apt`-Befehl und installiert erst nach Rückfrage (Administrator-Passwort),
2. richtet nach Rückfrage die Flatpak-Quelle Flathub und die Laufzeit (`org.freedesktop.Platform`, `Sdk` und `org.electronjs.Electron2.BaseApp`, Version 25.08) für den eigenen Benutzer ein (einmalig, einige hundert MB),
3. ruft `node scripts/build-release.js --linux` auf: gleiche Schritte wie unter Windows (sauberer Stand, Tests, `npm run dist:linux`) und Ablage in `../Turniermanager-Builds/<Version> (<Commit>)/`. Windows- und Linux-Pakete desselben Commits landen im selben Ordner; vorhandene Dateien werden nicht überschrieben.

**Pakete** (`Turniermanager-<Version>-linux.<Endung>`):

| Paket | Für | Start |
|---|---|---|
| `.flatpak` | Fedora, Ubuntu/Kubuntu (empfohlen) | `flatpak install --user ./Turniermanager-<Version>-linux.flatpak`; braucht beim ersten Mal Internet für die Laufzeit, danach offline. Ubuntu/Kubuntu brauchen vorher `sudo apt install flatpak`. |
| `.deb` | Ubuntu/Kubuntu | `sudo apt install ./Turniermanager-<Version>-linux.deb`; richtet unter Ubuntu ab 24.04 das AppArmor-Profil für die Sandbox selbst ein. |
| `.AppImage` | andere Distributionen | ausführbar machen und starten; braucht FUSE 2 (Ubuntu: `libfuse2t64`). Unter Ubuntu ab 23.10 ohne eigenes AppArmor-Profil nicht startfähig, dort Flatpak oder `.deb` verwenden. |
| `.tar.gz` | alle | entpacken, `turniermanager` starten. Für die Sandbox muss `chrome-sandbox` Root gehören und das SUID-Bit tragen (`sudo chown root chrome-sandbox && sudo chmod 4755 chrome-sandbox`). Das sollte auch unter Ubuntu ab 23.10 genügen, weil Chromium dann ohne User-Namespaces auskommt (in L3 zu prüfen). |

`--no-sandbox` ist nie vorgesehen (Spezifikation 11.2).

**Flatpak-Rechte** (`package.json` → `build.flatpak.finishArgs`): Wayland (X11 nur als Rückfall), Grafik, Audio, IPC, nur lesend der Musikordner `~/Musik` (`xdg-music:ro`) und die Standby-Meldungen von systemd-logind. Kein Netz, kein Zugriff auf das übrige Home-Verzeichnis.

**Daten:** `~/.config/Turniermanager/` (Flatpak: `~/.var/app/io.github.frick0m.turniermanager/config/Turniermanager/`), Protokoll im Unterordner `logs/`.

**Stand (0.3.0):** Gebaut auf Fedora 43. Erprobt als Flatpak unter Fedora 43 und als `.deb` unter Kubuntu 26.04 auf einem Dell Inspiron 7520 von 2012: Start unter 1,2 s bis zur bereiten Oberfläche, Signale ohne hörbaren Versatz zum Aufblinken, etwa 7,5 % eines Kerns bei laufendem Spiel, Standby und Wiederherstellung wie vorgesehen (`Doc/Linux.md`, L3). Noch nicht erprobt: AppImage, `.tar.gz` mit SUID-Schritt, Flatpak-Musikordner außerhalb von `~/Musik`. Smoke-Test auf der Fedora-VM am 29.12.2026 mit einer bekannten Abweichung: Ziffernhöhe der Hauptzeit 18,9 % statt 20 % bei 1280 × 800 (mit 0.3.1 behoben).

---

## Android-Build

Arbeitsdokument `Doc/Android.md`. Gebaut wird **unter Linux** (x64) ohne Android Studio, erprobt auf Fedora 43. Unter Windows lässt sich die App nicht bauen.

| Befehl | Ergebnis |
|---|---|
| `./build-android.sh [--install]` | Testversion „Turniermanager Test“ mit eigener App-ID und eigenen Daten; steht neben der richtigen App |
| `./build-android.sh --create-key` | einmalig: Signaturschlüssel in `~/Turniermanager-Schluessel/turniermanager.p12` (anderer Ort über `TURNIERMANAGER_KEY`); überschreibt nie einen vorhandenen |
| `./build-android.sh --release [--install]` | richtige App, signiert, nur aus einem committeten Stand; Ablage als `Turniermanager-<Version>-android.apk` in `../Turniermanager-Builds/<Version> (<Commit>)/` |

`--install` spielt das Ergebnis auf ein per USB verbundenes Gerät (USB-Debugging eingeschaltet, Rechner am Gerät bestätigt).

**Ablauf:** Das Skript prüft JDK 21, Node 24 und Android-SDK 37 und richtet Fehlendes nach Rückfrage ein. Dann folgen `npm test`, `npx cap sync android`, der Gradle-Bau und die Prüfung, dass die App keine Berechtigungen verlangt.

**Signaturschlüssel:** Android nimmt Updates nur mit demselben Schlüssel an. Geht er verloren, muss die App deinstalliert werden, und ihre Daten sind weg.
- Schlüssel und Passwort kommen nie ins Repository. Das Passwort fragen die Android-Werkzeuge selbst ab, es wird nirgends gespeichert.
- Die Schlüsseldatei an zwei Orten sichern (Passwortmanager, USB-Stick) und die Sicherung mit `sha256sum` mit dem Original vergleichen.
- **Wiederherstellen:** Auf einem neuen Rechner zuerst einmal `./build-android.sh` starten (richtet das JDK mit `keytool` ein) und den Ordner mit `mkdir -p -m 700 ~/Turniermanager-Schluessel` anlegen. Dann die Sicherung nach `~/Turniermanager-Schluessel/turniermanager.p12` kopieren, `chmod 600` darauf anwenden und mit `keytool -list -keystore <Datei>` prüfen: Es müssen `turniermanager` und `PrivateKeyEntry` erscheinen. Keinen neuen Schlüssel erzeugen.

**Version:** Sie kommt aus `package.json`; der interne Zähler `versionCode` ist Haupt × 10000 + Neben × 100 + Fehler (0.4.1 → 401). Eine niedrigere Version lässt sich nicht über eine höhere installieren.

**Voraussetzungen am Gerät:** Android 8.0, Chrome bzw. WebView ab Version 120. Ist sie älter, erscheint `web/webview-hinweis.html` statt der Oberfläche.

**Lizenzen:** Kommt ein Android-Baustein dazu oder fällt weg, `web/lizenzen.txt` anpassen. Liste der Bausteine: `cd android && bash gradlew :app:dependencies --configuration releaseRuntimeClasspath`.

**Daten:** privater Speicher der App, beim Deinstallieren gelöscht, keine Google-Sicherung.

**Stand (0.4.2):** erprobt auf dem Samsung Galaxy Tab A (Android 8.1, Chrome 138): Start rund 1,5 s, Musik, Dateidialoge, eigene Töne, Warnung beim Wechsel des Audio-Ausgangs, Wiederherstellung und Update ohne Datenverlust. Sofort ausgelöste Töne (Testton, Nachhol-Buzzer) kommen dort rund 170 ms später; vorausgeplante Signale sind nicht betroffen.

---

## Projekt-Struktur

```
├─ web/                  # gemeinsamer Web-Kern (zugleich Web-Verzeichnis für Capacitor)
│  ├─ core/              # Fachlogik als reiner Zustandsautomat, unter Node testbar
│  ├─ runtime/           # Store, Effekt-Schicht, Zeitquelle, Prüftakt, Speichern, Musik, Logo, Checkliste
│  ├─ platform/          # Plattformschnittstelle: Vertrag, memory, electron, capacitor
│  ├─ audio/             # Signaltöne und Musikwiedergabe (Web Audio)
│  ├─ ui/                # Oberfläche (HTML/CSS/JS, ohne Fachlogik)
│  ├─ assets/            # App-Symbol und mitgelieferter Beispielplan (plans/)
│  ├─ index.html
│  └─ main.js            # Einstiegspunkt, wählt die Plattform-Implementierung
├─ electron/             # Hauptprozess, app://-Protokoll, IPC, preload.cjs
├─ android/              # Capacitor-Projekt mit eigenen Java-Plugins
├─ scripts/              # Entwicklungsserver, Auslieferung, Erzeugung des App-Symbols (nicht im Build)
├─ test/                 # Tests (Kern, Laufzeit, Vertrag, app://, Smoke-Test)
├─ Doc/                  # Dokumentation
├─ Build.cmd, build-linux.sh, build-android.sh  # Auslieferung je Plattform
└─ ASSETS/               # lokales Entwicklungsmaterial – nicht im Repository, nicht im Build
```

---

## Bedienung (Stand Phase 1)

| Taste | Funktion |
|---|---|
| Leertaste | Start / Pause / Weiter |
| `S` | Sync ▼: auf den 10-Sekunden-Wert darunter, App geht nach (nur bei laufendem Spiel, 1 s Reaktionstoleranz) |
| `Shift` + `S` | Sync ▲: auf den 10-Sekunden-Wert darüber, App geht vor |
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
- die Kenndaten des Audio-Kontexts: Abtastrate, Basis- und Ausgabelatenz sowie der Signal-Vorlauf. Sie werden nach jedem Wechsel des Ausgabegeräts erneut eingetragen.

Jede Änderung des Signal-Vorlaufs („Signal-Vorlauf 0 → 60 ms“) und Start und Ende des Latenztests stehen unter der Quelle `signal`; jede Einplanung nennt den verwendeten Vorlauf (`vorlauf=…ms`).

Abgelehnte Berechtigungsanfragen stehen unter der Quelle `security`. Der Ordner lässt sich unter **Einstellungen → Über → Protokollordner öffnen** im Explorer öffnen. Unter Android steht dort **Protokoll exportieren …** (Speichern-Dialog des Systems).

## Hinweise

- `ASSETS/` enthält urheberrechtlich geschütztes Material (Musik, Logos, Fremd-Sounds) und ist per `.gitignore` ausgeschlossen. Es darf weder ins Repository noch in einen Build.
- Das Projekt ist vereinsneutral: keine Vereinsnamen, -logos oder -farben in Code, Doku oder Beispielplänen.
- Daten im App-Datenverzeichnis (unter Windows `%APPDATA%\Turniermanager`): Pläne in `turnierplaene\`, eigene Dateien (Signaltöne, Logo) in `dateien\`, Turnierstand und Geräteeinstellungen (Signale, Musik mit Playlist, Logo, Checkliste) in `turniermanager.sqlite`, der gewählte Musikordner in `musikordner.json`. Musikdateien werden nie kopiert.
