# Android-Build

Arbeitsdokument, Stand 17.12.2026. **Status: Entwurf. Die Definition ist offen (siehe „Offene Punkte“).** Umgesetzt wird erst, wenn der Nutzer die Definition für fertig erklärt. Nach Spezifikation 13 ist Android Phase 6 und folgt eigentlich erst nach dem Abnahmetest (Teil 5, Paket 6). Ob Android vorgezogen wird, ist offen (A-O1).

## Ist-Zustand

- **Web-Kern:** `web/` enthält keinen Electron-spezifischen Code. Nur `web/main.js` wählt die Plattform (`window.tmBridge` → Electron, sonst `memory`) und `web/platform/electron.js` spricht die Brücke an. Importe über Paketnamen gibt es in `web/` nicht.
- **Plattformschnittstelle** (`web/platform/contract.js`), die eine Android-Implementierung vollständig erfüllen muss:
  - `plans`: `list`, `read`, `write`, `remove`, `importFile`, `exportFile`
  - `runtime`: `load`, `save`, `clear`
  - `settings`: `get`, `set`, `getAll`
  - `media`: `chooseMusicFolder`, `getMusicFolder`, `listTracks`, `getTrackUrl`, `importUserFile`, `getUserFileUrl`, `exportPlaylist`, `importPlaylist`
  - `system`: `getInfo`, `logError`, `openLogFolder`, `setKeepAwake`, `onLifecycle`, `onAudioOutputChange`
  - Die Lebenszyklus-Ereignisse `background` und `foreground` sind im Vertrag schon vorgesehen; der Kern behandelt sie wie Standby (`SYSTEM_SUSPEND`/`SYSTEM_RESUME`, Musik sofort aus).
- **Datenbank:** Schema, Pragmas und Migrationen stehen plattformneutral in `web/platform/dbSchema.js` und sind für Capacitor-SQLite gedacht. Auf dem Desktop läuft `node:sqlite` im Hauptprozess.
- **Oberfläche:** Die Größe der Hauptzeit nutzt CSS-Containereinheiten (`cqi`, ab Chromium 105). Signale nutzen `AudioContext.getOutputTimestamp()` und `outputLatency`. CSP in `web/index.html`: nur `'self'`, `data:`/`blob:` für Bilder und Medien.
- **Tests:** Der gemeinsame Vertragstest (`test/platform/contract.js`) lässt sich für einen weiteren Adapter mit nachgebildeter Brücke verwenden, wie beim Electron-Adapter (`bridgeFake.js`). Einen Smoke-Test für Android gibt es nicht; die Spezifikation sieht eine manuelle Android-Checkliste vor.
- **Werkzeuge:** Auf dem Entwicklungsgerät und der Fedora-VM gibt es noch kein JDK und kein Android-SDK (nicht geprüft).

## Anforderungen (Spezifikation v1.5)

- **11.3:** Signierte APK zur direkten Installation, ohne App-Store, kein Auto-Update. Eigener Signaturschlüssel, sicher aufzubewahren (ohne ihn keine Updates einer installierten APK). Die Android-Mindestversion wird in Phase 6 festgelegt. Bei jeder Ausgabe steigt zusätzlich `versionCode`.
- **11.5 Nr. 12:** Zu Beginn eine halbtägige **Android-Erkundung** mit einer Probe-App: ES-Module, CSP, Plugins, SQLite und Audio in der Capacitor-WebView.
- **11.5 Nr. 13:** Musikordner, Plan-Import/-Export und Erkennung des Audio-Ausgabegeräts über ein **eigenes kleines Capacitor-Plugin** (Storage Access Framework, `AudioDeviceCallback`).
- **11.5 Nr. 14:** Capacitor-Projekt unter `android/`, `web/` ist das `webDir`.
- **9.2 / 12:** App im Hintergrund → laufender Spieltimer pausiert, Musik stoppt sofort, Stand wird sofort gespeichert; nach der Rückkehr bleibt das Spiel pausiert.
- **9.2:** Wachhalten über Keep-Awake, solange ein Turnier läuft.
- **9:** Daten im privaten App-Speicher; Pläne als JSON-Dateien, Laufzeitstand und Einstellungen in SQLite (Capacitor-SQLite-Plugin), gleiches Schema wie auf dem Desktop.
- **10.3:** Kurzanleitung: „Nicht stören“ bzw. Flugmodus, weil ein Anruf die App in den Hintergrund schickt.
- **11:** Capacitor-Plugins nur im Capacitor-Adapter über `window.Capacitor.Plugins`; die Electron- und die Capacitor-Implementierung sind für die Oberfläche austauschbar (Liskov).
- **15:** „eine lauffähige, signierte Android-APK“; „unter Android der Wechsel in den Hintergrund pausiert den Spieltimer und stoppt die Musik“.
- **Projektregeln:** Abhängigkeiten nur als exakt festgelegte `devDependencies`; secure by default (nur die nötigen Berechtigungen); keine Schlüssel oder Passwörter im Repository.

## Testgerät

- **Samsung Galaxy Tab A mit Android 8.1** (API 27), Baujahr etwa 2017/2018. Vom Nutzer am 17.12.2026 genannt.
- **WebView:** „Android System WebView“ 69.0.3497 ist deaktiviert. Unter Android 7–9 dient dann Chrome als WebView, dort Chrome **138.0.7204.179**. Chrome 138 ist die letzte Version für Android 8 und 9; es kommen keine Updates mehr.
- Folgen:
  - Chrome 138 erfüllt alles, was die App braucht (ES-Module, `cqi`, `getOutputTimestamp`).
  - Wird Chrome deaktiviert oder deinstalliert, fällt Android auf die WebView 69 zurück; die Oberfläche wäre dann unbrauchbar (`cqi` erst ab 105). Das gehört als Einsatzhinweis in die Doku, und die App sollte die WebView-Version beim Start protokollieren (A-O3).
  - Die eingefrorene WebView bekommt keine Sicherheitsupdates. Für eine Offline-App ohne Netzzugriff vertretbar, aber zu nennen.
  - Schwächstes zu erwartendes Gerät: Startzeit, Last und Audiolatenz dort sind der ungünstigste Fall.
- Zu prüfen am Gerät: Entwickleroptionen → „WebView-Implementierung“ zeigt Chrome.

## Bekannte Stolpersteine

- **Capacitor-Version:** Capacitor 8 verlangt mindestens Android 7.0 (minSdk 24) und zielt auf API 36. Android 8.1 liegt darüber. Welche Capacitor-Version zu Beginn aktuell ist, klärt A1.
- **Ursprung `https://localhost`:** Capacitor liefert `web/` über einen eingebauten lokalen Server unter `https://localhost` aus, nicht über `app://`. CSP (`'self'`), ES-Module (MIME-Typen) und relative Pfade müssen dort funktionieren.
- **Musik aus `content://`:** Android gibt für einen gewählten Ordner keinen Dateipfad, sondern eine `content://`-Adresse (Storage Access Framework). Das `<audio>`-Element der Oberfläche kann sie nicht direkt nutzen, sonst bliebe die Musik stumm oder das Ducking ginge nicht (Medien aus fremdem Ursprung sind für Web Audio gesperrt). Das eigene Plugin muss die Titel unter einer Adresse des eigenen Ursprungs ausliefern, mit Range-Anfragen fürs Spulen – wie heute `app://local/music/…` auf dem Desktop. Die Berechtigung für den Ordner muss dauerhaft gespeichert werden (`takePersistableUriPermission`).
- **Audio:** Ausgabelatenz unter Android höher und geräteabhängig (alt: oft 50–150 ms). Ob `outputLatency` und `getOutputTimestamp()` in der WebView brauchbare Werte liefern, klärt A1; sonst bleibt der Signal-Vorlauf (Latenztest). Ton erst nach einer Berührung (Autoplay-Regel der WebView); `web/main.js` setzt den Audio-Kontext bei jeder Berührung fort.
- **Hintergrund:** Android drosselt Apps im Hintergrund; Timer und Signale wären dort unzuverlässig. Deshalb pausiert die App (Spezifikation 9.2). Auch die Ein-/Aus-Taste schickt die App in den Hintergrund.
- **Netz:** Capacitor trägt standardmäßig die Berechtigung `INTERNET` ein. Die App braucht kein Netz; ob sie ohne diese Berechtigung läuft, klärt A1 (secure by default).
- **Protokoll:** „Protokollordner öffnen“ gibt es unter Android nicht (privater Speicher). Ersatz offen (A-O5).
- **Feste Tasten:** Ohne Tastatur gibt es nur Touch; die Tasten wirken mit Bluetooth- oder USB-Tastatur wie am Desktop.
- **Signaturschlüssel:** Geht er verloren, lässt sich die installierte App nur noch deinstallieren und neu installieren (Daten weg). Sicherung außerhalb des Repositorys nötig.
- **Installation:** Eine APK außerhalb des Play Store braucht die Freigabe „Installation aus unbekannten Quellen“; Play Protect kann warnen.

## Arbeitspakete (Vorschlag)

### A1. Android-Erkundung (11.5 Nr. 12, etwa ein halber Tag)
- Probe-App mit Capacitor außerhalb des Repositorys, die den vorhandenen `web/`-Ordner mit dem `memory`-Adapter lädt.
- Klären und hier festhalten:
  - ES-Module und CSP unter `https://localhost` ohne Fehler; Oberfläche wie am Desktop.
  - Web Audio: Testton, vorausgeplanter Buzzer, Werte von `outputLatency` und `getOutputTimestamp()`.
  - Capacitor-SQLite: Schema aus `dbSchema.js` anlegen, schreiben, lesen, WAL.
  - Musik: Ordner per SAF wählen, einen Titel über eine eigene Adresse abspielen, Ducking.
  - Hintergrund-/Vordergrund-Ereignisse, Keep-Awake.
  - Lauffähigkeit ohne `INTERNET`-Berechtigung.
  - Startzeit und Last auf dem Galaxy Tab A.
- Ergebnisse vor A3 einarbeiten (Spezifikation 13).

### A2. Bau-Umgebung
- Skript `build-android.sh` neben `build-linux.sh` (Vorschlag: Fedora-VM, A-O2): prüft JDK und Android-SDK, nennt fehlende Pakete und installiert nur nach Rückfrage; dann `npm test`, `npx cap sync android`, Gradle-Build der signierten APK und Ablage in `Turniermanager-Builds/<Version> (<Commit>)/` wie die anderen Pakete.
- Signaturschlüssel einmal erzeugen; Passwort wird beim Bau abgefragt bzw. aus einer Umgebungsvariable gelesen, nie gespeichert.

### A3. Capacitor-Projekt
- `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` und die Plugins als exakt festgelegte `devDependencies`.
- `capacitor.config.json`: `webDir: "web"`, App-ID `io.github.frick0m.turniermanager` (wie Flatpak), App-Name, keine Fernadressen.
- `android/` ins Repository (ohne Build-Ausgaben, ohne Schlüssel); App-Symbol aus `web/assets/icon.png`.
- `minSdkVersion` nach A-O3; nur die nötigen Berechtigungen.

### A4. Capacitor-Adapter
- `web/platform/capacitor.js` erfüllt den Vertrag vollständig, Plugins nur über `window.Capacitor.Plugins`.
- `web/main.js` wählt ihn, wenn `window.Capacitor` vorhanden ist.
- Vertragstest gegen den Adapter mit nachgebildeten Plugins (wie `bridgeFake.js`).
- Pläne und eigene Dateien im privaten App-Speicher, Laufzeitstand und Einstellungen in Capacitor-SQLite.

### A5. Eigenes Plugin (Kotlin)
- Musikordner wählen (SAF, dauerhafte Berechtigung), Titel auflisten (gleiche Grenzen wie `electron/musicFolder.js`: 6 Ebenen, 5000 Titel), Titel unter eigener Adresse ausliefern (Range-Anfragen, nur innerhalb des gewählten Ordners).
- Datei-Import und -Export für Pläne und Playlists (Systemdialoge).
- Wechsel des Ausgabegeräts melden (`AudioDeviceCallback`, Warnung nach 5.8).
- Ggf. Protokoll exportieren (A-O5).

### A6. Android-Verhalten
- Hintergrund/Vordergrund → `background`/`foreground`, sofort speichern.
- Keep-Awake, solange ein Turnier läuft.
- Bildschirmausrichtung nach A-O7.
- Startdiagnose: Android-Version, Gerät, WebView-Version ins Protokoll.

### A7. Signierte APK und Test
- Erste signierte APK 0.x, Installation auf dem Galaxy Tab A per Datei (USB oder Speicherkarte).
- Manuelle Android-Checkliste (Testpunkte unten).
- Update mit einer neuen APK behält Pläne und Einstellungen.

### A8. Doku
- Spezifikation 11.3 (Mindestversion, Bau-Umgebung), `Doc/Doku.md` (Abschnitt „Android-Build“), README (Installation), Kurzanleitung (Android: Chrome nicht deaktivieren, „Nicht stören“/Flugmodus, Ein-/Aus-Taste pausiert), `CHANGELOG.md`, `CLAUDE.md`, `AGENTS.md`.

## Offene Punkte

- **A-O1 – Reihenfolge:** Android nach Spezifikation erst nach dem Abnahmetest (Phase 6). Vorschlag: zuerst den Abnahmetest mit Windows bzw. Linux abschließen (1.0.0), dann Android. Alternative: nur A1 (Erkundung) vorziehen, weil sie klein ist und früh zeigt, ob das Tablet taugt.
- **A-O2 – Bau-Umgebung:** Vorschlag: Fedora-VM mit JDK und den Android-Kommandozeilenwerkzeugen, ohne Android Studio (Linux-Build läuft dort schon, Windows bleibt unberührt). Alternative: Android Studio unter Windows (etwa 10 GB, wahrscheinlich Administratorrechte). Zum Debuggen der WebView (`chrome://inspect`) unter Windows zusätzlich die kleinen „platform-tools“ (`adb`) als ZIP ohne Installation.
- **A-O3 – Mindestversion:** Vorschlag: Android 8.0 (API 26) als `minSdkVersion` und eine WebView ab Version 120. Ist sie älter, zeigt die App beim Start einen Hinweis („Chrome bzw. Android System WebView aktualisieren oder aktivieren“) und protokolliert die Version. Alternative: nur Capacitor-Standard (API 24) ohne eigene Prüfung.
- **A-O4 – Capacitor-Version:** Vorschlag: die bei Beginn aktuelle Hauptversion, exakt festgelegt, Anheben höchstens einmal pro Saison (wie Electron).
- **A-O5 – Protokoll unter Android:** Vorschlag: Knopf „Protokoll exportieren“ unter „Über“ statt „Protokollordner öffnen“ (Speichern-Dialog des Systems). `openLogFolder` meldet unter Android `unavailable` wie die Speicher-Implementierung.
- **A-O6 – Musik:** Vorschlag: Ordner per SAF und Auslieferung über das Plugin (A5). Alternative, falls A1 das als zu aufwendig zeigt: Titel einmal in den App-Speicher kopieren (einfacher, braucht aber doppelten Speicherplatz).
- **A-O7 – Bildschirmausrichtung:** Vorschlag: Querformat festlegen, damit sich die Anzeige im Spiel nicht beim Anfassen des Tablets dreht. Alternative: beide Ausrichtungen wie am Desktop (Hochformat ist in Spezifikation 10 berücksichtigt).
- **A-O8 – Signaturschlüssel:** Wo liegt der Schlüssel, wo die Sicherung (z. B. Passwortmanager plus USB-Stick)? Der Schlüssel liegt nie im Repository und nie in der VM-Sicherung allein.
- **A-O9 – Testgerät für neuere Android-Versionen:** Nur das Galaxy Tab A (8.1) oder zusätzlich ein Gerät mit aktuellem Android (z. B. ein Handy), um Unterschiede früh zu sehen?

## Entscheidungen

Noch keine.

## Testpunkte (Entwurf)

- AT1 (A1): Oberfläche lädt unter `https://localhost` ohne CSP- oder Modulfehler.
- AT2: Testton, Buzzer und Endsignal pünktlich; Aufblinken im Protokoll „0ms nach Soll“; Latenztest stellt den Vorlauf ein.
- AT3 (15): App in den Hintergrund (Home-Taste, Ein-/Aus-Taste, Anruf) → laufendes Spiel pausiert, Musik stoppt sofort; nach der Rückkehr pausiert mit Hinweis.
- AT4: Bildschirm bleibt an, solange ein Turnier läuft.
- AT5 (9.1): App aus der Übersicht wegwischen und neu starten → Spiel pausiert mit derselben Restzeit.
- AT6: Musikordner wählen, Titel abspielen, Ducking beim Signal; Ordner nach Neustart weiter verfügbar.
- AT7: Plan importieren und exportieren, Playlist importieren (JSON und `.m3u`).
- AT8: Wechsel des Ausgabegeräts (Kopfhörer ein/aus) zeigt die Warnung (5.8).
- AT9: Startzeit und Last auf dem Galaxy Tab A; Hauptzeit und Blinken ruckelfrei.
- AT10: Läuft im Flugmodus; keine Berechtigung außer den nötigen.
- AT11 (11.3): Neue APK über die alte installieren → Pläne und Einstellungen bleiben.
- AT12: `npm test` inklusive Vertragstest des Capacitor-Adapters besteht.
