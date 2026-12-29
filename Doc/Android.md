# Android-Build

Arbeitsdokument, Stand 29.12.2026. **Status: Definition fertig (Entscheidungen 1–10), A1 bis A8 umgesetzt, von A7 fehlt noch der Rest der Prüfliste (siehe „Umsetzung“).** Das Tablet ist als Einsatzgerät in der Halle vorgesehen. Android wird deshalb vor dem Abnahmetest umgesetzt und als Testversion `0.4.0` ausgegeben (Entscheidung 10, abweichend von Spezifikation 13). Aktuelle Ausgabe ist `0.4.2`; der Rest der Prüfliste steht als Teil A in `Doc/Abnahmetest.md`.

## Ist-Zustand (zu Beginn, 17.12.2026)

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

**Ergebnisse A1, erster Teil (29.12.2026):** Probe-App (Debug-Build) mit Capacitor 8.7.2 und `web/` aus `4d64909`, gebaut auf der Fedora-VM in `~/Dokumente/Turniermanager-Probe`, gemessen per `adb` auf dem Galaxy Tab A (SM-T580, Android 8.1, 2 GB RAM, WebView = Chrome 138.0.7204.179).
- **Oberfläche:** lädt unter `https://localhost/` ohne Fehler oder Warnungen in der Konsole, CSP und ES-Module (59 Dateien) unverändert. Im simulierten Querformat (1280 × 776) scrollt nichts, Ziffernhöhe 20,9 %.
- **Startzeit:** drei Kaltstarts 1,8–2,3 s bis zum Fenster, erster Start nach einer Installation 4,6 s; Seite danach in rund 0,6 s geladen.
- **Audio:** 48000 Hz, Ausgabelatenz laut WebView 168 ms (Basislatenz 80 ms). `getOutputTimestamp()` liefert nach dem Anlaufen stabile Werte (Schwankung unter 1 ms in drei Stichproben); der allererste Zeitstempel ist 0, das fängt `signalPlayer.js` schon ab. Ton läuft ohne vorherige Berührung.
- **Buzzer:** 1 s vorher eingeplant, zweimal gemessen: Aufblinken 10 bzw. 13 ms nach dem rechnerischen Ton. Ob der Ton wirklich dann zu hören ist, muss der Latenztest am Gerät zeigen.
- **Last bei laufendem Spiel:** rund 45 % eines Kerns (Einzelmessung mit `top`), 539 Bilder in 9 s, keines länger als 17 ms.
- **SQLite:** Schema aus `dbSchema.js` läuft, WAL aktiv, Schreiben von 20.000 Zeichen im Median 38 ms (höchstens 60 ms). `PRAGMA journal_mode = WAL` scheitert über `execute`, weil es einen Wert zurückgibt; das Plugin schaltet WAL selbst ein. Der Adapter muss diese Anweisung per `query` ausführen oder weglassen.
- **Hintergrund:** Home-Taste meldet `pause` und `appStateChange` (nicht aktiv), die Rückkehr `appStateChange` (aktiv) und `resume`. JavaScript lief während 8 s im Hintergrund ungebremst weiter; die App muss also selbst pausieren.
- **Berechtigungen:** läuft ohne `INTERNET`. Das SQLite-Plugin trägt außerdem `USE_BIOMETRIC` und `USE_FINGERPRINT` ein; auch diese lassen sich im Manifest entfernen.
- **Capacitor:** Aktuell ist Version 9.2.1. Sie verlangt Node 24, Plattform 37 und mindestens Android 8.0 (API 26). Für die Probe wurde 8.7.2 gewählt, weil es mit Node 22 läuft (wichtig für A-O4).
- **Wachhalten:** funktioniert. Ohne Turnier darf der Bildschirm ausgehen, mit geladenem Turnier hält ihn die App wach. Bei Messungen beachten: Eine Entwicklerverbindung zur WebView hält den Bildschirm ebenfalls wach.
- **Musik (eigenes Plugin in Java, etwa 200 Zeilen, an die vorhandene Musiksteuerung angeschlossen):**
  - Ordnerwahl per SAF, Auflistung mit Unterordner und ohne Fremddateien, die Freigabe übersteht einen Neustart der App.
  - Auslieferung unter `https://localhost/_music/<Pfad>`. MP3, OGG und WAV spielen, Spulen dauert höchstens 31 ms. Unbekannte Titel liefern 404.
  - Ducking laut Nutzer hörbar: Die Musik wird beim Testton leiser.
  - Home-Taste: Musik stoppt 9 ms nach dem `pause`-Ereignis und bleibt nach der Rückkehr aus.
  - Für A5 zu beachten: Bei Range-Anfragen überspringt die WebView den Anfang des Streams selbst, das Plugin muss ihn ab Dateianfang liefern. Eine Anfrage mit festem Ende (`bytes=1000-1999`) liefert trotzdem alles bis zum Dateiende; fürs Abspielen und Spulen unerheblich, im endgültigen Plugin den Stream am Ende begrenzen.
- **Mehrere Benutzerkonten auf dem Tablet:** `adb` klappt nur im Eigentümerkonto (Benutzer 0). Dateien und Ordnerfreigaben gelten je Konto.
- **Latenztest (Nutzer, 29.12.2026):** Ton und Blinken fallen am Tablet zusammen; die gemeldete Ausgabelatenz ist also brauchbar.
- **Ein-/Aus-Taste (Nutzer, 29.12.2026):** Ein laufendes Spiel ist nach dem Aus- und Einschalten des Bildschirms pausiert.

**A1 abgeschlossen (29.12.2026):** Das Galaxy Tab A eignet sich, und kein Ergebnis spricht gegen Capacitor.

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

- **A-O1 – Reihenfolge (entschieden, siehe Entscheidung 1):** Android nach Spezifikation erst nach dem Abnahmetest (Phase 6). Vorschlag: zuerst den Abnahmetest mit Windows bzw. Linux abschließen (1.0.0), dann Android. Alternative: nur A1 (Erkundung) vorziehen, weil sie klein ist und früh zeigt, ob das Tablet taugt.
- **A-O2 – Bau-Umgebung (entschieden, siehe Entscheidung 2):** Vorschlag: Fedora-VM mit JDK und den Android-Kommandozeilenwerkzeugen, ohne Android Studio (Linux-Build läuft dort schon, Windows bleibt unberührt). Alternative: Android Studio unter Windows (etwa 10 GB, wahrscheinlich Administratorrechte). Zum Debuggen der WebView (`chrome://inspect`) unter Windows zusätzlich die kleinen „platform-tools“ (`adb`) als ZIP ohne Installation.
- **A-O3 – Mindestversion (entschieden, siehe Entscheidung 3):** Vorschlag: Android 8.0 (API 26) als `minSdkVersion` und eine WebView ab Version 120. Ist sie älter, zeigt die App beim Start einen Hinweis („Chrome bzw. Android System WebView aktualisieren oder aktivieren“) und protokolliert die Version. Alternative: nur Capacitor-Standard (API 24) ohne eigene Prüfung.
- **A-O4 – Capacitor-Version (entschieden, siehe Entscheidung 4):** Vorschlag: die bei Beginn aktuelle Hauptversion, exakt festgelegt, Anheben höchstens einmal pro Saison (wie Electron).
- **A-O5 – Protokoll unter Android (entschieden, siehe Entscheidung 5):** Vorschlag: Knopf „Protokoll exportieren“ unter „Über“ statt „Protokollordner öffnen“ (Speichern-Dialog des Systems). `openLogFolder` meldet unter Android `unavailable` wie die Speicher-Implementierung.
- **A-O6 – Musik (entschieden, siehe Entscheidung 6):** Vorschlag: Ordner per SAF und Auslieferung über das Plugin (A5). Alternative, falls A1 das als zu aufwendig zeigt: Titel einmal in den App-Speicher kopieren (einfacher, braucht aber doppelten Speicherplatz).
- **A-O7 – Bildschirmausrichtung (entschieden, siehe Entscheidung 7):** Vorschlag: Querformat festlegen, damit sich die Anzeige im Spiel nicht beim Anfassen des Tablets dreht. Alternative: beide Ausrichtungen wie am Desktop (Hochformat ist in Spezifikation 10 berücksichtigt).
- **A-O8 – Signaturschlüssel (entschieden, siehe Entscheidung 8):** Wo liegt der Schlüssel, wo die Sicherung (z. B. Passwortmanager plus USB-Stick)? Der Schlüssel liegt nie im Repository und nie in der VM-Sicherung allein.
- **A-O9 – Testgerät für neuere Android-Versionen (entschieden, siehe Entscheidung 9):** Nur das Galaxy Tab A (8.1) oder zusätzlich ein Gerät mit aktuellem Android (z. B. ein Handy), um Unterschiede früh zu sehen?

## Entscheidungen

1. **(A-O1) Reihenfolge (29.12.2026, ersetzt durch Entscheidung 10):** Nur die Erkundung A1 wird vorgezogen (Probe-App außerhalb des Repositorys, Galaxy Tab A). A2 bis A8 folgen erst nach dem Abnahmetest und Version 1.0.0. Grund: Der Abnahmetest hat noch keinen Termin, und A1 zeigt mit wenig Aufwand früh, ob das Tablet bei Ton, Musik und Leistung taugt.
2. **(A-O2) Bau-Umgebung (29.12.2026):** Gebaut wird auf der Fedora-VM mit JDK und den Android-Kommandozeilenwerkzeugen, ohne Android Studio. Das Galaxy Tab A ist laut Nutzer per USB mit der VM verbunden, USB-Debugging ist aktiviert. Installation der APK und Fehlersuche laufen deshalb mit `adb` von der VM aus; `adb` unter Windows ist nicht nötig. JDK und SDK werden erst vor A1 und nach gesonderter Freigabe installiert.
3. **(A-O3) Mindestversion (29.12.2026):** Android 8.0 (API 26) und WebView ab Version 120. Ist die WebView älter, zeigt die App beim Start statt der Oberfläche einen Hinweis („Chrome bzw. Android System WebView aktualisieren oder aktivieren“) und protokolliert die Version. Umsetzung über Capacitors Einstellung `android.minWebViewVersion` mit eigener Hinweisseite; ob das auf dem Galaxy Tab A bei deaktiviertem Chrome (WebView 69) greift, wird bei der Umsetzung geprüft.
4. **(A-O4) Capacitor-Version (29.12.2026):** Die bei Beginn der Umsetzung aktuelle Hauptversion (derzeit 9), exakt festgelegt, Anheben höchstens einmal pro Saison (wie Electron). Capacitor 9 braucht auf der Fedora-VM Node 24 und die Android-Plattform 37; Node 24 wird nur für den Android-Bau eingerichtet, der Linux-Build bleibt unverändert. Musik-Plugin und SQLite aus der Probe (Capacitor 8.7.2) werden damit kurz nachgeprüft.
5. **(A-O5) Protokoll (29.12.2026):** Unter Android steht unter „Über“ der Knopf „Protokoll exportieren“ statt „Protokollordner öffnen“. Er speichert die Protokolldatei über den Speichern-Dialog des Systems an einen Ort, den der Nutzer wählt. `openLogFolder` meldet unter Android `unavailable`. Der Export ist eine neue Methode der Plattformschnittstelle und kommt deshalb in derselben Änderung in den Vertrag, alle Implementierungen und den Vertragstest.
6. **(A-O6) Musik (29.12.2026):** Der Nutzer wählt den Musikordner einmal per SAF, die App spielt die Titel direkt daraus ab (Auslieferung über das eigene Plugin, A5). Nur lesender Zugriff auf genau diesen Ordner, kein Kopieren in den App-Speicher. Vorlage ist das in A1 erprobte Plugin; der Stream wird bei Range-Anfragen mit festem Ende noch begrenzt.
7. **(A-O7) Bildschirmausrichtung (29.12.2026):** Unter Android fest Querformat, in beide Richtungen drehbar (`sensorLandscape`). Die Hochformat-Darstellung der Oberfläche bleibt erhalten. Zu beachten: Ab Android 16 ignoriert das System solche Vorgaben auf großen Bildschirmen, wenn die App für API 36 oder neuer gebaut ist; auf solchen Tablets kann sich die Anzeige also trotzdem drehen. Mit den vorhandenen Geräten nicht prüfbar (Entscheidung 9).
8. **(A-O8) Signaturschlüssel (29.12.2026):**
   - Schlüsseldatei auf der Fedora-VM im Benutzerordner, außerhalb des Repositorys, nur für den eigenen Benutzer lesbar.
   - Passwort im Passwortmanager des Nutzers. Der Nutzer gibt es beim Erzeugen und beim Bau selbst ein; es wird nirgends gespeichert. Der Passwortmanager muss dafür nicht auf der VM installiert sein.
   - Zwei Sicherungen der Schlüsseldatei: im Passwortmanager und auf einem USB-Stick, der nicht am PC steckt.
   - Erzeugt wird der Schlüssel erst bei der Umsetzung (A2). Vor der ersten Auslieferung wird geprüft, dass sich eine Sicherung wirklich öffnen lässt.
9. **(A-O9) Testgerät (29.12.2026):** Testgerät ist nur das Galaxy Tab A, dort läuft die vollständige Prüfliste. Der Nutzer probiert die fertige APK zusätzlich selbst auf seinem Handy (Galaxy A54) aus. Das prüft Installation und Funktion unter neuerem Android, nicht die Darstellung: Für Handy-Bildschirme ist die Oberfläche nicht ausgelegt (Spezifikation 10: ab 1280 × 720; siehe Entscheidung 11). Tablets mit neuerem Android gelten als nicht erprobt.
10. **Android vor dem Abnahmetest (29.12.2026, ersetzt Entscheidung 1):** Der Nutzer möchte das Galaxy Tab A in der Halle einsetzen. Getestet werden soll das Gerät, das später läuft. Neue Reihenfolge: A2 bis A8 umsetzen und als `0.4.0` ausgeben, dann Abnahmetest mit dem Tablet (Windows-Laptop als Reserve), dann `1.0.0`. Vor dem Abnahmetest zu klären:
    - Sofort ausgelöste Töne (Testton, Nachhol-Buzzer) kommen auf dem Tablet rund 170 ms später (A1), die Spezifikation erlaubt 100 ms. Vorausgeplante Signale sind nicht betroffen. Abweichung in der Halle beurteilen.
    - Laden und Ton per Kabel gleichzeitig, über die Dauer eines ganzen Turniers erproben.
11. **Verkleinerte Darstellung auf Smartphones (29.12.2026):** Ist die kürzere Bildschirmseite kleiner als 720 logische Pixel, bekommt die Seite eine logische Breite für 720 Pixel Bildschirmhöhe (Galaxy A54: rechnerisch etwa 1560 × 720), und die WebView verkleinert alles gleichmäßig (`web/platform/capacitorViewport.js`, WebView-Einstellungen in `MainActivity.java`). Tasten sind dann nur etwa halb so groß wie auf dem Tablet, deshalb nur als Notbehelf. Tablets ab 720 Pixeln bleiben unverändert. Mit einer Testversion erprobt (29.12.2026): Darstellung auf dem A54 laut Nutzer gut; auf dem Galaxy Tab A greift die Umstellung nicht (gemessen 1280 × 776 logische Pixel, Maßstab 1).

**Definition am 29.12.2026 vom Nutzer für fertig erklärt, Entscheidung 10 am selben Tag ergänzt.**

## Umsetzung

**Schritt 1 – Grundgerüst (A2 und A3 teilweise, 29.12.2026):**
- **Bau-Umgebung auf der Fedora-VM:** Node 24.24.0 in `~/Android/node-24` (Prüfsumme von nodejs.org geprüft, das System-Node 22 bleibt für den Linux-Build), `platforms;android-37.0` und `build-tools;37.0.0`.
- **Projekt:** Capacitor 9.2.1 mit der App-ID `io.github.frick0m.turniermanager`, Version aus `package.json`, Querformat, dunkles Startbild, App-Symbol aus `scripts/make-icon.js`.
- **Gegenüber der Vorlage entfernt:** Internet-Berechtigung, Google-Sicherung (`allowBackup`), Google-Dienste, `FileProvider`, Beispieltests, Capacitor-Logos. Der Gradle-Download ist mit Prüfsumme festgelegt.
- **Einrichtung auf einem anderen Linux-Rechner (x64):** Repository holen und `./build-android.sh` starten. Das Skript fragt vor jedem Schritt und richtet Fehlendes ein:
  - `curl`, `unzip`, `xz`, JDK 21 und (nur für `--install`) `adb` über `dnf` bzw. `apt`, mit Administrator-Passwort
  - Node 24 nach `~/Android/node-24`, wenn das Node des Systems älter ist
  - Android-Werkzeuge, Plattform 37 und Build-Tools nach `~/Android/Sdk` (anderer Ort über `ANDROID_HOME`). Die Google-Lizenz bestätigt man dabei im Skript, weil `sdkmanager` sie sonst ungefragt annimmt.
  - Node und Android-Werkzeuge haben eine feste Version mit Prüfsumme im Skript; eine falsche Datei wird verworfen.
  - Die npm-Pakete installiert es neu, wenn sie nicht mehr zu `package.json` passen.
  - Erprobt auf der Fedora-VM mit leerem Benutzerordner. Nicht erprobt: die Installation der Systempakete selbst und Ubuntu/Kubuntu.
- **`build-android.sh`:** baut die Testversion und bricht ab, wenn die APK eine unerwartete Berechtigung verlangt. Die Testversion hat eine eigene App-ID (`.debug`) und eigene Daten; sie steht neben der signierten App.
- **Gemessen auf dem Galaxy Tab A:** Kaltstart 1,5 und 1,6 s (erster Start nach der Installation 2,5–2,6 s). Fenster 1280 × 776, Ziffernhöhe 20,9 %, große Taste 27,7 % breit, kein Scrollen der Seite, keine Fehler in der Konsole.

**Schritt 2 – Speichern, Hintergrund, Wachhalten (A4 und A6 teilweise, 29.12.2026):**
- **Adapter:** `web/platform/capacitor.js`, Datenbank in `capacitorDatabase.js`. Gleiches Schema und gleiche Schutzregeln wie am Desktop (neuere Daten werden nicht angefasst, Datenbankfehler wird gemeldet). Plugins: `@capacitor-community/sqlite` 9.0.0, `@capacitor/app` 9.0.3, `@capacitor-community/keep-awake` 9.0.0.
- **Eigenes Plugin `LocalFiles`** (Java statt Kotlin, wie in der Probe): Pläne als JSON-Dateien und technisches Protokoll (2 × 512 KB) im privaten App-Speicher. Die Oberfläche nennt nur Plan-IDs, nie Pfade.
- **SQLite-Plugin eingeschränkt:** Verschlüsselung in `capacitor.config.json` abgeschaltet (sonst legt es ungefragt einen Hauptschlüssel an), Biometrie-Berechtigungen im Manifest entfernt. Die Test-APK wächst dadurch von 4,5 auf 14 MB.
- **Geprüft auf dem Galaxy Tab A:**
  - Home-Taste: Spiel pausiert, nach der Rückkehr Hinweis und „Weiter“ (AT3, ohne Musik und Anruf).
  - App hart beendet und neu gestartet: Spiel pausiert, 1 s weniger als zuletzt abgelesen; Einstellungen erhalten (AT5, Abschuss per `adb` statt Wegwischen).
  - Bildschirm bleibt nur mit geladenem Turnier an, geprüft ohne Entwicklerverbindung (AT4).
  - Zurück-Taste verlässt die App nicht.
  - Speichern dauert im Median 39 ms, höchstens 83 ms; WAL und `synchronous=NORMAL` aktiv. Plan-IDs mit Pfadangaben werden abgewiesen.

**Schritt 3 – Musik, Dateien, Audio-Ausgang (A5, 29.12.2026):**
- **Eigene Plugins (Java):** `LocalMedia` (Musikordner, eigene Töne, Logo), `TextDocuments` (Pläne, Playlists und Protokoll über die Systemdialoge), `AudioOutput` (Wechsel des Ausgabegeräts). Weiterhin keine Berechtigung nötig; Zugriff nur auf das, was der Nutzer im Systemdialog wählt.
- **Auslieferung:** `LocalContentClient` liefert Musik unter `/_music/…` und eigene Dateien unter `/_user-files/…` aus, nur für bekannte IDs. Teilbereiche mit festem Ende werden begrenzt (Punkt aus A1).
- **Grenzen:** Musikordner wie am Desktop (6 Ebenen, 5000 Titel). Pläne und Playlists höchstens 2 MB, Töne und Logo höchstens 20 MB. Der Musikordner wird in einem eigenen Thread gelesen, damit das Speichern des Turnierstands nicht wartet.
- **Protokoll:** unter „Über“ steht unter Android „Protokoll exportieren …“ (Entscheidung 5), neue Vertragsmethode `system.exportLog()`.
- **Eingabe ohne Trennzeichen:** Die Zifferntastatur hat weder Punkt noch Doppelpunkt. Das Datum nimmt deshalb auch `29122026` und `291226` an; die Zeitfelder konnten das schon, ihre Hinweise nennen es jetzt.
- **Auswahldialog im laufenden Spiel:** Er verdeckt die App und pausiert das Spiel wie die Home-Taste.
- **Geprüft auf dem Galaxy Tab A:** Auslieferung und Teilbereiche bytegenau, Spulen, Dekodieren, Pfadangaben außerhalb der Ordner liefern 404, alle vier Dialoge öffnen sich und lassen sich abbrechen, Datums- und Zeiteingabe.
- **Vom Nutzer am Galaxy Tab A geprüft, alles in Ordnung (29.12.2026):** Musikordner, Playlist und Ducking, nach hartem Beenden per `adb` und Neustart alles erhalten (AT6); Plan exportieren und importieren (AT7, ohne Playlist-Import); Warnung beim Ein- und Ausstecken des Kopfhörers (AT8); eigener Signalton, Logo als SVG, Protokoll exportieren.

**Schritt 4 – Signierte App 0.4.0 (A2, A7, A8, 29.12.2026):**
- **Hinweis bei alter WebView (Entscheidung 3):** Unter Version 120 zeigt Capacitor `web/webview-hinweis.html` statt der Oberfläche. Die Version steht bei jedem Start im Protokoll.
- **Signaturschlüssel:** einmalig `./build-android.sh --create-key`, Ablage in `~/Turniermanager-Schluessel/turniermanager.p12` (anderer Ort über `TURNIERMANAGER_KEY`), Inhaber „frick0m“. Ein vorhandener Schlüssel wird nie überschrieben.
- **Signierte App:** `./build-android.sh --release [--install]`, nur aus einem committeten Stand, Ablage neben den anderen Paketen. Das Passwort fragt das Android-Werkzeug selbst ab; das Skript sieht es nicht.
- **Code nicht verkleinert** (R8 aus): Ausgeliefert wird derselbe Code wie in der Testversion.
- **Musiktasten:** gezeichnete Symbole statt Schriftzeichen, weil Android sie als farbige Emojis darstellt.
- **Geprüft mit einem Wegwerf-Schlüssel (danach gelöscht, App wieder entfernt):** fehlender Schlüssel, abgebrochene Eingabe, kein Überschreiben, nicht committeter Stand, falsches Passwort mit zweitem Versuch, kein doppeltes Ablegen; signierte App (12 MB) installiert und startet auf dem Galaxy Tab A. Der WebView-Hinweis ist dort mit künstlich erhöhter Mindestversion geprüft.
- **Schlüssel des Nutzers:** erzeugt und zweifach gesichert, beide Sicherungen per Prüfsumme mit dem Original verglichen. SHA-256 des Zertifikats (öffentlich, zum Vergleichen): `ca31f41b8af8f31a43f6ca6cbb59b728cecac97467e9d63e242d30adfe7b3699`.
- **Signierte App 0.4.0 (`ca6e7e6`) auf dem Galaxy Tab A:** vom Nutzer gebaut, installiert und eingerichtet. Dieselbe App als Update darüber installiert: Turnier, Spiel mit Restzeit (19:55, pausiert) und Logo erhalten (AT11). Ein Update auf eine höhere Version steht noch aus.
- **Noch offen am Tablet:** Playlist nach dem Update, Anruf (AT3), Wegwischen aus der Übersicht (AT5), Playlist-Import (AT7), Flugmodus (AT10); steht in `Doc/Abnahmetest.md`, Teil A.

**Schritt 5 – Korrekturen 0.4.1 nach Gesamtprüfung (29.12.2026):**
- **Speichern-Dialog:** Der Text liegt während des Dialogs in einer Zwischendatei im App-Cache. Vorher sicherte Capacitor ihn im Zustand der App; ab rund 1 MB beendet Android die App. Auf dem Galaxy Tab A nachgestellt (Protokoll mit 833.360 Zeichen): 0.4.0 stürzt ab, 0.4.1 nicht; die Zwischendatei ist nach dem Dialog gelöscht.
- **Hintergrund:** Läuft eine Pause dort ab, bleibt das Endsignal stumm (9.2); ein laufender Latenztest endet. Beides auf dem Galaxy Tab A geprüft.
- **Eigene Töne und Logo ohne Dateiendung** (Auswahl über „Audio“ bzw. „Bilder“): Der gemeldete Dateityp bestimmt die Endung.
- **Lizenzen:** Texte der fremden Bausteine in `web/lizenzen.txt`, angezeigt unter „Über“.
- **Bekannte Grenze:** Beendet Android die App, während ein Auswahldialog offen ist, geht die Auswahl ohne Meldung verloren. Dann die Auswahl wiederholen.
- **Vom Nutzer am Galaxy Tab A geprüft:** großes Protokoll gespeichert, eigener Ton über „Audio“ gewählt.
- **Signierte 0.4.1 (`290d1d5`) als Update über 0.4.0 installiert** (AT11, `versionCode` 400 → 401). Noch zu bestätigen: Turnier, Playlist, eigener Ton und Logo sind danach vorhanden.

**Schritt 6 – 0.4.2 (29.12.2026):**
- **Smartphones:** verkleinerte Darstellung (Entscheidung 11).
- **Playlist:** Dauer und Status unter dem Titel, breitere Spalte. Auf dem Galaxy Tab A mit der Testversion gemessen: 222 statt etwa 16 Pixel für den Titel.
- **ID3-Tags:** Die WebView liefert Teilbereiche (206) auch über `fetch`. Mit erzeugten Dateien im App-Speicher geprüft (Tag hinter einem 200-KB-Bild 62 ms, Tag am Dateiende 30 ms); mit echter Musik aus dem Musikordner vom Nutzer bestätigt.
- **Signierte 0.4.2 (`b34becd`) als Update über 0.4.1 installiert** (AT11, `versionCode` 401 → 402). Turnier, Playlist, eigener Ton und Logo sind laut Nutzer erhalten.

## Testpunkte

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
