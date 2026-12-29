# Änderungsliste

Alle nennenswerten Änderungen je Ausgabe. Versionierung nach [Semantic Versioning](https://semver.org/lang/de/).

## [0.4.2] – 2026-12-29

Lesbare Playlist mit Interpret und Titel, verkleinerte Darstellung auf Smartphones. Noch nicht in der Halle abgenommen.

### Hinzugefügt
- Android: Auf Smartphones erscheint die Oberfläche gleichmäßig verkleinert, damit alles auf den Bildschirm passt. Gedacht als Notbehelf, die Tasten sind dort klein.
- Musik: Die Playlist zeigt bei MP3-Dateien „Interpret – Titel“ aus den ID3-Tags, ohne Tag wie bisher den Dateinamen. „Neu einlesen“ liest auch die Tags neu.

### Behoben
- Musik: In der Playlist blieb dem Titel bei 1280 Pixel Breite (z. B. auf dem Tablet) kaum Platz, er brach nach jedem Buchstaben um. Dauer und Status stehen jetzt unter dem Titel, und die Playlist ist breiter.
- Ablauf: Bei unterbrochenen und überfälligen Blöcken überdeckten sich Dauer, Typ und Status. Der Status steht dort jetzt in einer eigenen Zeile.
- Steuerleiste in Einstellungen, Musik und Editor: Lange Blocknamen drückten die große Taste zusammen.
- Hochformat: Die Turnieransicht ist wieder einspaltig mit großer Hauptzeit, die Steuerleiste passt in die Breite, und „WECHSEL“ wird nicht mehr abgeschnitten.

## [0.4.1] – 2026-12-29

Korrekturen nach einer Gesamtprüfung von 0.4.0. Noch nicht in der Halle abgenommen.

### Behoben
- Android: Der Export eines großen Protokolls (oder einer sehr großen Playlist) konnte die App beenden.
- Android: Läuft eine Pause ab, während die App im Hintergrund ist, ertönt kein Endsignal mehr.
- Android: Eigene Töne und Logos lassen sich auch über „Audio“ bzw. „Bilder“ im Auswahldialog wählen, wenn dort die Dateiendung fehlt.
- Android: Ein unerwarteter Fehler einer fremden Datei-App beendet den Turniermanager nicht mehr. Scheitert die Wahl des Musikordners, bleibt keine Freigabe zurück.
- Ein laufender Latenztest endet, wenn die App in den Hintergrund oder das Gerät in den Standby geht.
- Die Symbole der Musiktasten sind auch im Hochkontrastmodus von Windows zu sehen.
- Das Datum `29120026` wird abgelehnt und nicht mehr als 2026 gelesen.

### Hinzugefügt
- **Einstellungen → Über → Lizenzen anzeigen …** mit den Lizenztexten der fremden Bausteine.
- Der Hinweis bei zu alter WebView sagt auch, was zu tun ist, wenn Chrome schon aktuell ist.

## [0.4.0] – 2026-12-29

Erste Version für Android, erprobt auf einem Samsung Galaxy Tab A mit Android 8.1. Noch nicht in der Halle abgenommen.

### Hinzugefügt
- **Android-App** als signierte APK (ab Android 8.0, Querformat), ohne Internet und ohne Berechtigungen. Pläne, Einstellungen und Turnierstand bleiben auf dem Gerät gespeichert. Musikordner, eigene Töne, Logo, Import und Export laufen über die Auswahldialoge von Android.
- Geht die App unter Android in den Hintergrund (Home-Taste, Ein-/Aus-Taste, Auswahldialog), pausiert ein laufendes Spiel. Der Bildschirm bleibt an, solange ein Turnier geladen ist.
- Unter Android **Einstellungen → Über → Protokoll exportieren …** statt „Protokollordner öffnen“.
- Verständlicher Hinweis statt einer unbrauchbaren Oberfläche, wenn Chrome bzw. die WebView des Geräts zu alt ist.

### Geändert
- Das Datum im Planeditor lässt sich ohne Punkte eingeben (`29122026` oder `291226`). Die Hinweise bei falschen Zeiten und Daten nennen ein Beispiel ohne Trennzeichen.
- Die Symbole der Musiktasten sind gezeichnet und sehen auf allen Systemen gleich aus; Android zeigte sie als farbige Emojis.

## [0.3.1] – 2026-12-29

Testbuild für Windows und Linux mit Korrekturen an der Anzeige, noch nicht in der Halle abgenommen.

### Behoben
- Hauptzeit unter Linux mit GNOME im 16:10-Format etwas zu klein (18,9 % statt mindestens 20 % der Fensterhöhe bei 1280 × 800), weil die Systemschrift Adwaita Sans breite Ziffern hat. Die Hauptzeit nutzt jetzt bevorzugt Segoe UI, Roboto oder Noto Sans; unter Windows ändert sich nichts.
- Kopfzeile brach im Standardfenster (1280 px) in eine zweite Zeile um und kostete rund 75 px Höhe. Die Knöpfe zeigen ihren Text jetzt bei Bedarf zweizeilig, lange Turniernamen werden mit „…“ gekürzt.
- Rechte Spalte zeigte bei 1280 px Breite einen waagrechten Rollbalken, weil die Musiksteuerung etwas zu breit war.

## [0.3.0] – 2026-12-17

Testbuild für Windows und erstmals für Linux, noch nicht in der Halle abgenommen.

### Hinzugefügt
- **Linux-Pakete** (x64): Flatpak (empfohlen), `.deb` für Ubuntu/Kubuntu, AppImage und `.tar.gz`. Gebaut direkt unter Linux mit `./build-linux.sh`; das Skript nennt fehlende Werkzeuge mit dem passenden `dnf`- bzw. `apt`-Befehl und installiert erst nach Rückfrage. Die Sandbox bleibt in allen Formaten aktiv. Erprobt als Flatpak unter Fedora 43 und als `.deb` unter Kubuntu 26.04 auf einem Laptop von 2012 (Start, Signale, Standby, Wiederherstellung). Installation im README und in `Doc/Doku.md`, Prüfung in `Doc/Linux.md`.
- **Signal-Vorlauf** (Einstellungen, 0–500 ms, Standard 0): Vorausgeplante Signale starten um diesen Wert früher und gleichen so Verzögerungen der Anlage aus, die das System nicht meldet (Mischpult, Funkstrecke, HDMI, Bluetooth). Das Aufblinken bleibt auf der Marke; Nachhol-Buzzer und Testton spielen ohne Vorlauf. Die Warnung beim Wechsel des Ausgabegeräts erinnert daran, den Vorlauf zu prüfen.
- **Latenztest** in den Einstellungen: hartes Aufblinken im Takt mit einem kurzen Ton (alle 2 s) oder dem Reihenwechsel-Ton (alle 3 s); Vorlauf mit ±10/±50 ms verstellen, bis Ton und Blinken zusammenfallen, dann „Übernehmen“ oder „Abbrechen“. Nur ohne laufendes Spiel, die Musik wird dabei gestoppt. Ersetzt die geplante Latenzmessung per Mikrofon.

### Behoben
- Hauptzeit überlagerte unter Linux (Systemschrift mit breiteren Ziffern) die große Taste. Die Zeit wird jetzt an ihre gemessene Breite angepasst; unter Windows ändert sich nichts.

### Geändert
- Sync in zwei Richtungen mit 1 s Reaktionstoleranz: **Sync ▼** (`S`, Normalfall) rundet ab und gleicht eine App aus, die bis knapp 9 s hinter der Tafel liegt (bisher ±5 s um den nächstgelegenen Wert, was bei verspätetem Start oft auf den falschen Wert sprang). **Sync ▲** (`Shift`+`S`, neuer schmaler Knopf daneben) rundet auf, wenn die App vorgeht.

## [0.2.0] – 2026-12-10

Testbuild (Entscheidung 5 in `Doc/Teil5.md`: `0.x` bis zum bestandenen Abnahmetest, dann `1.0.0`). Erste Ausgabe; enthält alles seit Projektbeginn.

### Hinzugefügt
- Grundgerüst nach Spezifikation 1.5, Phase 0: Electron 45.5.0 (exakt festgelegt), ES-Module ohne Bundler, eigenes Protokoll `app://`, Sandbox, Einzelinstanz.
- Plattformschnittstelle mit Vertrag, Speicher-Implementierung und erster Electron-Implementierung (Systemfunktionen, Wachhalten, Standby-Ereignisse); gemeinsamer Vertragstest.
- Kern als Zustandsautomat mit Zeitstempeln, Erkennung von Takt-Lücken, Effekt-Schicht und Prüftakt.
- Tests mit `node:test` und Electron-Smoke-Test.
- Phase 1 – Spieltimer und Blocksteuerung:
  - Plan laden mit Prüfung nach Spezifikation 8; Beispielplan wird beim ersten Start bereitgestellt.
  - Spielblöcke: Spieldauer und Reihenzeit vor dem Start einstellbar, optional für alle folgenden Spiele (Laufzeitvorgabe, aufhebbar); Start beim Pfiff, Pause, Weiter; Restzeit wie die Tafel aufgerundet.
  - Zeitkorrektur ±1/±10/±30 s und absolute Eingabe (gültig ab Bestätigung), Sync im 10-Sekunden-Raster, Verhalten bei 00:00.
  - Nächster Block mit Bestätigung bei laufendem Spiel, Springen mit „Neu starten / Weitermachen“, Übersprungen-Kennzeichnung, Block neu starten, Rückgängig mit 10-Sekunden-Frist.
  - Durchläufe werden beim Verlassen festgeschrieben, nie gestartete verworfen; Blockliste mit Status.
  - Feste Tastenbelegung (Leertaste, S, Pfeiltasten), nicht-modale Hinweise und Banner, Dialoge mit Fokus auf „Abbrechen“.
  - Standby-Lücken pausieren einen laufenden Spieltimer rückdatiert; System und Bildschirm bleiben wach, solange ein Turnier läuft.
- Phase 2 – Zeitplan, Turnierablauf und Planeditor:
  - Planeditor: Plan anlegen, bearbeiten, speichern, unter neuem Namen speichern, löschen; Blöcke hinzufügen, duplizieren, verschieben, löschen; Standardwerte je Turnier und „auf alle Spielblöcke anwenden“; Endsignal je Pausenblock; Beginn im Anschluss oder zu fester Uhrzeit; Zeiten, Fehler und Hinweise direkt am Block.
  - Import mit Namenskonflikt (Umbenennen, Überschreiben, Abbrechen) und Export; Pläne werden unter Windows dauerhaft im App-Datenverzeichnis gespeichert.
  - Einstieg nach Uhrzeit beim Laden; Datumsprüfung („Datum auf heute setzen / unverändert laden“).
  - Countdown in Pausen- und Penaltyblöcken bis zum nächsten Block, „überfällig“; Pause anpassen (+5/−5 min, Ende auf HH:MM).
  - Zeit bis zum nächsten Block bzw. Turnierende, Zeitplanabweichung mit Prognose-Kennzeichnung, überfälliger nächster Block in der Blockliste.
  - Plankorrektur im laufenden Turnier über die Turnierkopie mit gesperrten Blöcken, fester Steuerleiste und Frage zum Mitverschieben fester Uhrzeiten.
  - Turnier zurücksetzen (Quelle nur bei Unterschied) und Turnier beenden mit geprüfter Speicher-Rückfrage.
- Phase 3 – Signale:
  - Reihenwechsel-Buzzer an festen Restzeit-Marken ab Spieldauer; Markenzustände offen/ertönt/still übersprungen; Nachhol-Regel (bis 5 s) bei Korrektur, Sync und Rückgängig; Korrektur nach oben öffnet übersprungene Marken wieder.
  - Endsignal bei 00:00 im Spielblock (auch per Sync, erneut nach hinzugefügter Zeit) und – je Block abschaltbar – im Pausenblock; keines bei manueller Korrektur, Uhrzeitsprung, Standby, Plankorrektur, Rückgängig oder bereits überfälligem Block.
  - Anzeige „Nächster Wechsel: MM:SS (in M:SS)“.
  - Signaltöne per Klangsynthese (keine Tondateien im Build), im Audiosystem vorausgeplant; vier eingebaute Klänge, eigene Tondatei wählbar (wird ins App-Datenverzeichnis kopiert), Rückfall auf den Standardton.
  - Optisches Doppel („WECHSEL“ gelb, „ENDE“ rot), eigene Signal-Lautstärke, Testton, Warnungen bei gleichem Ton für beide Signale, bei blockiertem Ton und bei Wechsel des Audio-Ausgabegeräts.
- Phase 4 – Persistenz und Robustheit:
  - Turnierstand (Turnierkopie, Durchläufe mit Markenzuständen, Laufzeitvorgabe, Übersprungen) wird in SQLite gespeichert: bei jeder Änderung und bei laufendem Spiel jede Sekunde; Geräteeinstellungen (Signal-Lautstärke, Tonwahl) ebenso.
  - Wiederherstellung nach Absturz oder Neustart: ein laufendes Spiel kommt pausiert zurück, die Unterbrechungsdauer wird mit Hinweis zum Abgleich angezeigt; Rückfrage „Neu beginnen / Fortsetzen“ bei einem Stand von einem anderen Tag.
  - Standby: laufendes Spiel wird pausiert und gespeichert, nach dem Aufwachen bleibt es pausiert.
  - Schutz der Daten: neuere Daten werden von einer älteren Programmversion nicht verändert; ohne `node:sqlite` erscheint eine Meldung beim Start; Speicherfehler werden gemeldet und wiederholt, der Timer läuft weiter.
- Phase 5 – Musik, Oberfläche (Teil 1–4):
  - Musik: Musikordner wählen (bleibt nach Neustart erhalten, Zugriff nur auf diesen Ordner), Titel suchen und vorhören, eine Playlist bearbeiten (hinzufügen, alle hinzufügen, entfernen, ziehen bzw. ↑/↓, leeren) mit Gesamtdauer und Kennzeichnung fehlender, gespielter und laufender Titel; Export und Import mit Liste fehlender Titel.
  - Wiedergabe nur auf Knopfdruck, nur in Pausenblöcken bzw. ohne Turnier; Zufall (jeder Titel einmal, nächster Titel wird angezeigt), Wiederholen, Fortsetzen nach Neustart, „Von vorn beginnen“; Ausblenden beim Wechsel ins Spiel und bei „Stopp“ (Dauer einstellbar), Ducking bei jedem Signal; nicht abspielbare Titel werden übersprungen.
  - Eigenes Logo (PNG, JPG, SVG) in der Kopfzeile; neutrales App-Symbol (Fenster, Windows-Build); Version, Plattform und Lizenz unter „Über“ in den Einstellungen.
  - Touch-Oberfläche: alle Bedienelemente mindestens 64 × 64 px, große Taste ≥ 25 % breit und ≥ 120 px hoch (im Smoke-Test gemessen, auch im Hochformat); Kopfzeile bricht auf schmalen Bildschirmen um; Hauptzeit passt sich Höhe und Breite an; Rückmeldung beim Antippen.
  - Zustände eindeutig: farbige Zustandsleiste an Hauptansicht und Steuerleiste, Status als farbiges Schild, abweichende Restzeit vor dem Anpfiff in Akzentfarbe.
  - Einsatz-Checkliste (nicht modal) beim Laden eines Plans, jederzeit aufklappbar, Punkte je Plattform; automatisches Anbieten je Gerät abschaltbar.
  - Druckbare Kurzanleitung für Zeitnehmer (`Doc/Kurzanleitung.md`).
  - 16:9 ohne Scrollen: Die Turnieransicht füllt genau das Fenster, im Querformat steht die große Taste neben der Hauptzeit; der Ablauf scrollt für sich und hält den aktiven Block im Blick; die Musiksteuerung ist im Spielblock eingeklappt. Bei 1366 × 768 und größer passt alles ohne Scrollen, bei 1280 × 720 scrollt nur vor dem Anpfiff die Hauptspalte ein Stück.
  - Playlist-Import auch aus M3U-Dateien anderer Programme (`.m3u`, `.m3u8`): Zuordnung über das Pfadende bzw. einen eindeutigen Dateinamen, auch für Playlists von einem anderen Gerät; ältere Dateien in Windows-1252 werden erkannt.
  - Endsignal auch je Spielblock abschaltbar (z. B. wenn die Stadionuhr bei 00:00 selbst eine Sirene auslöst), mit Standardwert in den Turnierangaben (`defaultGameEndSignal`), der für neue Spielblöcke und „Standardwerte auf alle Spielblöcke anwenden“ gilt. Abgeschaltet ertönt bei 00:00 nichts (auch nicht bei Sync), der Timer endet trotzdem; die Buzzer-Marken bleiben.
  - Pausen- und Penaltyblöcke direkt vor einem Block mit fester Uhrzeit reichen bis zu dieser; ihre Dauer ergibt sich (Editor zeigt „bis 12:30 (22 min)“ statt des Dauerfelds). Blockliste, Editorzeiten und Einstiegsblock stimmen damit mit dem Countdown überein; beim Zurückstellen auf „im Anschluss“ bleibt das Ende erhalten.
  - Planeditor: IDs gelöschter Blöcke werden nicht mehr neu vergeben.
- Phase 5 Teil 5, Schritt 1:
  - Berechtigungen der Oberfläche gesperrt: Anfragen wie Mikrofon oder Kamera werden abgelehnt und protokolliert. Nur die Liste der Audio-Ausgänge bleibt sichtbar, damit die Warnung bei Wechsel oder Wegfall des Ausgabegeräts weiter funktioniert.
  - Startdiagnose im technischen Protokoll: Versionen, Art des Builds, Betriebssystem, Startzeiten und Kenndaten des Audio-Kontexts, auch nach jedem Wechsel des Ausgabegeräts.
  - Knopf „Protokollordner öffnen“ unter „Über“.
- Phase 5 Teil 5, Schritt 2:
  - Windows-Build als ZIP mit entpackter Anwendung (empfohlene Auslieferung) und als portable EXE. Die portable EXE entpackt sich bei jedem Start und brauchte mit Firmen-Virenschutz über 2 min; das ZIP startet nach dem ersten Mal in 3–4 s.
  - Nur deutsche und englische Chromium-Sprachdateien: 310 statt 358 MB, 20 statt 73 Dateien.
- `Build.cmd`: baut die Auslieferung per Doppelklick (nur aus einem Commit, nach bestandenen Tests) und legt ZIP und EXE nach Version und Commit getrennt neben dem Repository ab.
- Fenster ohne Menüleiste und ohne Rahmen: Die Kopfzeile der App ist die Titelleiste (Fenster daran ziehen, Doppelklick maximiert), rechts nur die Windows-Knöpfe −, □, × in den Farben der App. Neu laden (Strg+R) und Entwicklerwerkzeuge sind damit nicht mehr erreichbar.

### Geändert (Abgleich mit der Spezifikation)
- „für alle folgenden Spiele übernehmen“: je Spiel zunächst aus, gilt nur solange angehakt, zeigt den Wert; Abhaken hebt die Vorgabe nicht mehr auf.
- Speicher-Rückfrage mit Fokus auf „Abbrechen“; Sync-Hinweis nennt die passende Aktion.
- Rückgängig auch in der festen Steuerleiste; Steuerleiste auch in den Einstellungen.
- Banner schweben über der Ansicht; Hauptzeit größer (≥ 20 % der Fensterhöhe).
- Import speichert unverändert; Namenskonflikt-Rückfrage auch bei „Neuer Plan“ und „Speichern unter“.
- Warnung zum Ausgabegerät nur bei Änderungen der Audio-Ausgänge; gleicher Ton auch bei zweimal gewählter Datei erkannt.
- Code nach 11.4 aufgeräumt: `clockBlocks.js`, `correction.js`, `blockTypes.js`; typabhängige Regeln in `blockKinds.js`.

### Hinzugefügt (vorgezogen aus Phase 4)
- Technisches Protokoll im App-Datenverzeichnis (`logs/turniermanager.log`, 2 × 512 KB) mit Fehlern, Diagnosen der Signalausgabe und Bedienaktionen, ohne Turnierinhalte.

### Korrigiert
- Absturz der Anzeige nach Startzeit-Korrektur mit Mitverschieben fester Uhrzeiten aus dem Turniertag; die Render-Schleife fängt Fehler jetzt ab.
- „Turnier zurücksetzen – mit den Korrekturen von heute“ scheiterte stumm, wenn die Kopie eine feste Uhrzeit vor dem Start enthielt.
- Laufzeitvorgabe blieb angezeigt, obwohl ihr Ankerblock per Plankorrektur gelöscht wurde (jetzt nicht mehr löschbar).
- Pausen-Endsignal nach verlängernder Plankorrektur nicht wieder scharf; Sync auf 00:00 mit gleichzeitigem Nachhol-Buzzer; „übersprungen“ nach verworfenem Besuch; Mitternachtsprüfung nur für das Turnierende.
- Korrektur nach oben genau auf eine übersprungene Marke öffnet sie wieder (Spezifikation 5.5 ergänzt).
- Vor dem Anpfiff bzw. pausiert genau auf eine Marke gestellt (z. B. 23:00), blieb diese Marke stumm; sie ertönt jetzt beim Start bzw. Weiter, „Nächster Wechsel“ zeigt „in 0:00“.
- Nach erneutem Laden oder Zurücksetzen eines Turniers blieben Buzzer und Aufblinken teilweise aus: Die Signal-Kennungen wiederholten sich (Durchläufe begannen jedes Mal bei 1) und galten als schon gespielt. Kennungen sind jetzt je Turnier eindeutig.
- Ton und Aufblinken konnten versetzt sein, weil Töne bis zu 24 Minuten im Voraus im Audiosystem eingeplant wurden und Audio-Uhr und Systemuhr auseinanderliefen. Töne werden jetzt erst 1 s vorher mit frischem Abgleich eingeplant.
- Nachhol-Buzzer nach Korrektur oder Sync kurz vor einer Marke blieb stumm (nur das Aufblinken erschien), weil der vorgemerkte Ton gleich danach storniert wurde.
- Ein bereits vom Audiosystem begonnener Ton konnte wegen der Ausgabelatenz noch gestoppt werden und klang dann abgehackt; das Pausen-Endsignal wurde wegen kleinster Uhrschwankungen ständig neu eingeplant.
- Optisches Doppel kam bis zu ca. 100 ms nach dem Ton; jetzt zeitgleich.
- Spezifikation 5.4: Beispiel „20:00 mit 90 s“ endet bei 00:30, nicht bei 01:00.
