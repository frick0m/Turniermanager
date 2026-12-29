# Phase 5 Teil 5 – Windows-EXE, Latenzmessung, Abnahmetest

Arbeitsdokument, Stand 03.12.2026. **Status: Definition fertig, Schritt 1 (Pakete 4 und 3) umgesetzt, Build (Paket 1) erstellt und geprüft; EXE-Test und Startzeit (Paket 2): mit dem ZIP 3–4 s auf dem Entwicklungsgerät, die Messung auf dem Einsatzgerät steht aus (Stand 10.12.2026).** Jeder weitere Schritt wird einzeln freigegeben.

## Ist-Zustand

- **Build:** `npm run dist` ruft `electron-builder --win portable` auf. `build.files` umfasst nur `web/**`, `electron/**` und `package.json`, das Symbol ist `web/assets/icon.png` (512 × 512). Ein Build liegt derzeit nicht vor (`dist/` fehlt), die EXE ist noch nicht getestet.
- **Version:** `0.1.0` in `package.json`, Anzeige unter „Über“, `CHANGELOG.md` vorhanden.
- **Tests:** 452 Kerntests (Node) und 110 Smoke-Prüfungen. Der Smoke-Test startet die Entwicklungs-App (`electron .`), nicht die gebaute EXE.
- **Signale:** Das nächste Signal wird über `getOutputTimestamp` auf die monotone Zeit umgerechnet und im Audiosystem vorausgeplant. Die vom System gemeldete Ausgabelatenz ist damit berücksichtigt; ein Nachweis der tatsächlichen Latenz fehlt.
- **Technisches Protokoll** (`%APPDATA%\Turniermanager\logs\turniermanager.log`, 2 × 512 KB), ohne Plan- und Turnierinhalte:
  - Start mit App- und Electron-Version, Status der Datenbank.
  - Jede Signal-Entscheidung von Player und Signalausgabe, mit Audio-Zustand und `outputLatency` laut System.
  - Jede Bedienaktion mit Status und Restzeit, alle Fehler.
- **Berechtigungen:** Der Hauptprozess setzt keinen Handler für Berechtigungsanfragen (`setPermissionRequestHandler`, `setPermissionCheckHandler`). Electron genehmigt Anfragen der Seite dann standardmäßig, z. B. den Mikrofonzugriff. Die Inhalte kommen nur über `app://local/` mit CSP, das Risiko ist klein, widerspricht aber „secure by default“.
- **Rahmen:** Eigene EXE-Dateien starte ich nicht selbst und steuere sie nicht fern (Fehlalarm von Windows Defender). Tests der EXE führt der Nutzer aus.

## Anforderungen (Spezifikation v1.5)

- **11.3:**
  - Windows 10/11 (x64) als Portable EXE, ohne App-Store, manuelle Updates, kein Auto-Update.
  - Startzeit der EXE messen (sie entpackt sich bei jedem Start). Ist sie zu lang, ein ZIP mit entpackter Anwendung als Alternative vorlegen.
  - Der Build enthält nur Programmdateien, App-Symbol und Beispielplan, nie Musik oder `ASSETS/`.
  - Die Build-Schritte werden dokumentiert.
- **5.8:** Bei Kabelverbindung (1.1) ertönt ein Signal spätestens 100 ms nach seinem Zeitpunkt. Bei Bluetooth gibt es keine Zusage.
- **13, Phase 5:**
  - Windows-Build erstellen und testen, Startzeit messen.
  - Latenzmessung der Signale bei Kabelverbindung.
  - Abnahmetest mit echter Stadionuhr vor der ersten Freigabe: ein vollständiges Probespiel, Reihenwechsel-Buzzer nach Start und Sync synchron zur Tafel.
- **15, Definition of Done:**
  - Signale ertönen nachweislich (Latenzmessung) spätestens 100 ms nach ihrem Zeitpunkt.
  - Ein lauffähiger Windows-Build ist bereitgestellt.
  - Der Abnahmetest mit echter Stadionuhr ist bestanden.
- **Offene-Punkte, Entscheidung 7:** Ducking beim Abnahmetest in der Halle prüfen.

## Arbeitspakete (Vorschlag)

### 1. Build und Paketprüfung

- `npm run dist` ausführen und den Paketinhalt prüfen (`app.asar` auflisten): nur `web/`, `electron/` und `package.json`; kein `ASSETS/`, kein `test/`, keine `scripts/`.
- Dateieigenschaften der EXE prüfen: Produktname, Version, Symbol.
- Build-Schritte in `Doc/Doku.md`: Voraussetzungen, Befehl, Ausgabe, was weitergegeben wird.

**Ergebnis (03.12.2026, Version 0.1.0, electron-builder 26.18.0):**
- Der Build läuft ohne Fehler. Beim ersten Mal lädt electron-builder NSIS und 7-Zip nach, es gibt keine Probleme mit winCodeSign.
- **Ausgabe:**
  - `dist/Turniermanager 0.1.0.exe`: 105,6 MB.
  - `dist/win-unpacked/`: 357,8 MB in 73 Dateien. Davon entfallen 239 MB auf die Electron-EXE und 49 MB auf 55 Sprachdateien unter `locales/`.
- **`app.asar`:** enthält nur `web/`, `electron/` und `package.json`, ohne `ASSETS/`, Tests, Skripte, Doku und `node_modules`. Daneben liegt nur das `elevate.exe` von electron-builder.
- **Dateieigenschaften beider EXE:**
  - Produktname „Turniermanager“, Version 0.1.0, Hersteller `frick0m`, Copyright 2026.
  - Beschreibung der portablen EXE: Text aus `package.json`.
  - Symbol: Stoppuhr (aus der EXE ausgelesen, nicht gestartet).
- Die Build-Schritte stehen in `Doc/Doku.md` unter „Windows-Build“.

### 2. Startzeit

- Der Nutzer misst mit der Stoppuhr vom Doppelklick bis zum Fenster:
  - die portable EXE,
  - den entpackten Ordner `dist/win-unpacked`, der beim Build ohnehin entsteht.
- Gemessen wird je zweimal (erster und wiederholter Start). Der Unterschied ist die Entpackzeit.
- Braucht die EXE länger als 5 s (Entscheidung 2), gibt es zusätzlich ein ZIP.
- Die portable EXE entpackt nach `%TEMP%` und startet von dort. Meldet Defender das fälschlich, ist das ZIP die Lösung.
- **Möglicher Hebel, falls es knapp wird:** Mit `electronLanguages` nur Deutsch und Englisch mitliefern. Das spart ca. 47 MB beim Entpacken. Es ist nur eine Einstellung, wird aber erst nach Rückfrage umgesetzt.

**Prüfliste für den EXE-Test (führt der Nutzer aus):**

*Vorbereitung:*
- Die App muss vor jedem Start ganz geschlossen sein. Es läuft nur eine Instanz, ein zweiter Start holt sonst nur das offene Fenster nach vorn.
- Die EXE nutzt dieselben Daten wie `npm start` (`%APPDATA%\Turniermanager`). Vorhandene Pläne und Einstellungen sind also schon da.

*Messen und prüfen:*
1. **Startzeit EXE:** `dist\Turniermanager 0.1.0.exe` doppelklicken. Mit der Stoppuhr messen, bis die Oberfläche (Planauswahl) erscheint. Schließen, ein zweites Mal messen. Beim ersten Mal auch notieren, ob SmartScreen oder Defender sich melden.
2. **Startzeit entpackt:** `dist\win-unpacked\Turniermanager.exe` ebenso zweimal messen.
3. **Über:** Unter Einstellungen → Über steht „Version 0.1.0 · Plattform electron“. „Protokollordner öffnen“ öffnet den Explorer im Ordner `logs`.
4. **Signale:** Testton für Reihenwechsel und Endsignal ist hörbar.
5. **Musik:** Musikordner bzw. Playlist abspielen, ohne laufendes Turnier.
6. **Turnier:** Beispielplan laden, Spiel starten, einen Buzzer abwarten oder per Korrektur auslösen, Sync drücken.
7. **Wiederherstellung:** Bei laufendem Spiel die App schließen und neu starten. Das Spiel kommt pausiert zurück, mit Hinweis auf die Unterbrechung.

*Auswertung:* Die gemessenen Zeiten und Auffälligkeiten an mich. Das Protokoll lese ich selbst. Die Startzeilen zeigen „gebaut, portable EXE“ bzw. „gebaut, entpackt“ und die Startzeiten ohne Entpacken.

Ist ein anderer Laptop das Einsatzgerät, die Startzeit dort noch einmal messen (EXE per USB-Stick kopieren).

**Ergebnis erste Messung (10.12.2026, Firmen-Laptop mit Defender for Endpoint `MsSense`):**
- Portable EXE über 2 min, entpackter Ordner über 30 s bis zur Oberfläche.
- Laut Protokoll ist die App ab Prozessstart nach ca. 140 ms bereit und hat nach ca. 250 ms das Fenster angelegt. Die Zeit vergeht also vor dem Prozessstart. Vermutete Ursache: Der Virenschutz prüft die unsignierten, unbekannten Dateien (bei der portablen EXE bei jedem Start neu in `%TEMP%`). Nicht bewiesen, die Ausnahmen sind ohne Administratorrechte nicht lesbar.
- Ein Start (10.12., 13:31) brauchte außerdem 7,2 s vom Seitenaufruf bis zur fertigen Oberfläche, sonst 0,2–1 s. Wird gesondert untersucht.
- Die Größe an sich ist dem Nutzer weniger wichtig als die Startzeit. Tauri statt Electron (ca. 10 MB) ist nur zu erwägen, falls der Start auch mit dem ZIP schlecht bleibt.

**Umsetzung (vom Nutzer freigegeben, 10.12.2026):**
- `npm run dist` baut zusätzlich `dist/Turniermanager-0.1.0-win.zip` (135,4 MB) mit der entpackten Anwendung (Entscheidung 2: die 5-s-Grenze ist überschritten).
- `electronLanguages: ["de", "en-US"]`: `win-unpacked/` jetzt 310 MB in 20 Dateien (vorher 358 MB in 73), portable EXE 98,2 MB (vorher 105,6). `app.asar` weiterhin nur `web/`, `electron/`, `package.json`.

**Zweite Messung (führt der Nutzer aus):**
1. Was tun: ZIP nach `D:\` (nicht in `%TEMP%`) entpacken, `Turniermanager.exe` dreimal hintereinander starten (App jeweils ganz schließen) und je bis zur Planauswahl stoppen. OK, wenn: der zweite und dritte Start unter 5 s liegen. Bleiben alle über 30 s, prüft der Virenschutz bei jedem Start → Freigabe des Ordners durch die IT oder Arbeitsdokument „Tauri“.
2. Was tun: Einstellungen → Über öffnen. OK, wenn: die Oberfläche deutsch ist (Sprachdateien reduziert, nur die Chromium-eigenen Texte wie Kontextmenüs wären betroffen).
3. Was tun: Protokollordner öffnen. OK, wenn: je Start eine Zeile „Start, Version 0.1.0, … gebaut, entpackt …“ steht.

**Ergebnis zweite Messung (10.12.2026, ZIP, derselbe Firmen-Laptop):**
- Gestoppt: erster Start etwas länger, zweiter und dritter ca. 3–4 s.
- Protokoll (Prozess bis Fenster / Seitenaufruf bis Oberfläche bereit): 181 ms / 8,2 s, 130 ms / 3,0 s, 121 ms / 2,9 s. Die Wartezeit vor dem Prozessstart ist weg.
- Die verbleibenden ca. 3 s in der Oberfläche (am 04.12. ohne Virenschutz-Verdacht 0,23 s) sind nicht aufgeschlüsselt. Eine Protokollzeile mit Zwischenzeiten der Startphasen ist zurückgestellt und kommt nur, falls das Einsatzgerät ebenfalls ≥ 3 s braucht.
- **Dieser Laptop ist nur das Entwicklungsgerät, nicht das Einsatzgerät.** Offen: dieselbe Messung (ZIP per USB-Stick, dreimal starten) auf dem Einsatzgerät. OK, wenn auch der erste Start dort unter 5 s liegt; dann ist Paket 2 abgeschlossen.

### 3. Diagnose für die EXE-Tests

Das Protokoll deckt Signale, Bedienung und Fehler schon im Normalbetrieb ab. Es fehlen einmalige Angaben, die beim Test der EXE helfen:

- **Start:** App-, Electron- und Chromium-Version, gebaut oder Entwicklung (`app.isPackaged`), portabel ja/nein, Windows-Version.
- **Startphasen in ms:** Prozessstart → `ready` → Fenster sichtbar → Oberfläche bereit. Das zeigt den Anteil der App an der Startzeit, ohne die Entpackzeit.
- **Audio beim Start und bei jedem Gerätewechsel:** Abtastrate, `baseLatency`, `outputLatency`, Zustand des Audio-Kontexts.

Weitere Punkte:

- **Knopf „Protokollordner öffnen“** unter „Über“, weil `%APPDATA%` versteckt ist. Das ist eine neue Plattformmethode; dazu kommen Vertrag, alle Implementierungen und der Vertragstest.
- **Kein Verbose-Schalter:** Er lohnte nur für sehr häufige Einträge (jedes Speichern, jede Sekunde), dafür gibt es derzeit keinen Bedarf (Entscheidung 6).

### 4. Berechtigungen sperren

- Im Hauptprozess lehnen `setPermissionRequestHandler` und `setPermissionCheckHandler` alles ab: Nicht Konfiguriertes ist verboten.
- Ausnahme nur bei Variante B in Paket 5: der Audioeingang, solange die Latenzmessung läuft.
- Prüfen, dass die Warnung zum Ausgabegerät (`devicechange`, `enumerateDevices`) weiter funktioniert.
  - **Ergebnis der Probe:** Werden alle Prüfungen abgelehnt, liefert `enumerateDevices` nur einen leeren Eintrag je Geräteart. Ein Wechsel wäre dann nie erkennbar.
  - Deshalb ist als einzige Prüfung `speaker-selection` erlaubt: Die Audio-Ausgänge sind mit Kennung sichtbar, Mikrofone und Kameras bleiben verborgen, `getUserMedia` wird abgelehnt.
- Der Smoke-Test prüft, dass eine Berechtigungsanfrage abgelehnt wird.

### 5. Signal-Vorlauf und Latenztest (ersetzt die Latenzmessung, Entscheidung 8)

Statt die Verzögerung nur festzustellen, wird sie ausgeglichen: Signale starten um einen einstellbaren Vorlauf früher und kommen so zur Marke in der Halle an. Der Latenztest dient dazu, den Vorlauf vorab, z. B. beim Aufbau, einzustellen.

**Signal-Vorlauf:**
- Geräteeinstellung `signals.leadMs` unter Einstellungen → Signale, Feld „Signal-Vorlauf (ms)“. Standard 0, erlaubt 0–500 ms (benannte Konstanten), beim Laden erneut begrenzt (ungültig → 0).
- Gilt für alle vorausgeplanten Signale: Reihenwechsel-Buzzer, Endsignal im Spiel- und Pausenblock. Der Player plant den Ton um `leadMs` früher ein; die Vorausplanung (1 s) reicht dafür.
- Das optische Doppel bleibt genau auf der Marke (Bildschirm ohne nennenswerte Verzögerung).
- Nicht vorausplanbare Signale (Nachhol-Buzzer nach Korrektur oder Sync, Testton) spielen wie bisher sofort.
- Jede Änderung des Werts kommt ins Protokoll (Quelle `signal`), dazu der Wert in der Startdiagnose (Quelle `audio`).

**Latenztest (Vorschlag, siehe offene Punkte):**
- Knopf „Latenztest“ unter Einstellungen → Signale. Startbar nur, wenn kein Spiel läuft; die Musik wird dafür ausgeblendet und gestoppt.
- Die App zeigt groß einen Sekundenzähler und lässt ihn jede volle Sekunde aufblinken. Zu jedem Aufblinken plant sie über denselben Weg wie die Signale einen kurzen Ton ein, mit dem aktuellen Vorlauf.
- Während der Test läuft, ändern −50/−10/+10/+50 ms den Vorlauf sofort; die nächsten Töne nutzen ihn. Ziel: Ton und Aufblinken fallen am Platz des Zeitnehmers zusammen.
- „Übernehmen“ speichert den Wert, „Abbrechen“ stellt den vorherigen wieder her. Der Test endet auch beim Verlassen der Einstellungen.
- Keine Mikrofonfreigabe nötig: Der Audioeingang bleibt dauerhaft gesperrt (Paket 4).

**Bausteine:**
- Grenzen und Normalisierung in `web/runtime/signalSettings.js`, mit Tests.
- Vorlauf beim Einplanen in `web/audio/signalPlayer.js`, mit Tests (manuelle Audio-Uhr).
- Latenztest: Taktgeber als kleine Einheit in `web/audio/` (plant Töne, meldet die Blinkzeitpunkte), Oberfläche in `settingsView.js`.
- Smoke-Test: Feld vorhanden und begrenzt, Latenztest startbar ohne Spiel und nicht im Spiel, Abbrechen stellt den alten Wert wieder her.

**Spezifikationsänderungen (nach Abschluss der Definition):**
- 5.8 „Latenz“: Vorlauf als Ausgleich der Ausgabeverzögerung, einstellbar per Latenztest; auch für Bluetooth nutzbar, eine Zusage gibt es dort weiterhin nicht.
- 13, Phase 5: „Latenzmessung der Signale“ → „Signal-Vorlauf und Latenztest“.
- 15: „nachweislich (Latenzmessung)“ → „beim Abnahmetest gegen die Tafel abgeglichen, bei Bedarf per Vorlauf ausgeglichen“.

**Testpunkte (Entwurf):**
- T1 (E8): Vorlauf 0 → Signale unverändert; Vorlauf 200 ms → Ton 200 ms früher eingeplant, Aufblinken unverändert auf der Marke.
- T2 (E8): Ungültige Werte (negativ, > 500, kein Zahlwert) werden begrenzt bzw. auf 0 gesetzt, auch beim Laden.
- T3 (E8): Nachhol-Buzzer und Testton spielen unabhängig vom Vorlauf sofort.
- T4 (E8): Latenztest nicht startbar bei laufendem Spiel; Musik ist während des Tests aus.
- T5 (E8): Im Latenztest wirkt eine Änderung auf den nächsten Ton; „Abbrechen“ stellt den alten Wert wieder her, „Übernehmen“ speichert ihn.
- T6 (E12): Änderung des Vorlaufs bei vorausgeplantem, noch nicht begonnenem Signal plant es neu ein; die Vorausplanung (1 s) bleibt trotz Vorlauf erhalten.
- T7 (E14): Marke 100 ms entfernt bei 200 ms Vorlauf → Ton sofort, der Kern-Auslöser danach ergibt „läuft bereits“, kein Doppel.
- T8 (E15): Pause nach Tonbeginn, vor der Marke → genau ein Aufblinken sofort; nach „Weiter“ beim Erreichen der Marke weder Ton noch Aufblinken.
- T9 (E11): Latenztest mit Buzzer → Abstand 3 s; mit kurzem Ton → 2 s; läuft parallel zu einem geplanten Pausen-Endsignal, ohne es zu verdrängen.
- T10 (E16): Wechsel des Ausgabegeräts → Warnung enthält „Signal-Vorlauf prüfen“.

#### Frühere Definition (durch Entscheidung 8 ersetzt)

**Variante A (pragmatisch, ohne neuen Code):** Als Messung gelten die Werte im Protokoll (`outputLatency`, Abgleich über `getOutputTimestamp`) und der Höreindruck beim Abnahmetest. Das ist kein unabhängiger Nachweis, denn die Werte sind Angaben des Treibers.

**Variante B (entschieden): Messmodus in den Einstellungen.**

- **Freigabe:**
  - Im Auslieferungszustand aus.
  - Nur ohne Turnier oder außerhalb von Spiel- und Penaltyblock startbar.
  - Die Musik ist während der Messung aus.
- **Aufbau:** ein Mikrofon (eingebaut oder extern) nahe am Lautsprecher der Anlage, oder ein Kabel vom Ausgang in einen Line- oder Mikrofoneingang.
- **Ablauf:**
  - Die App plant ca. 20 kurze Klicks im Abstand von ca. 1 s auf demselben Weg wie die Signale voraus.
  - Sie nimmt den Eingang über denselben Audio-Kontext auf, ohne Echounterdrückung, Rauschunterdrückung und automatische Pegelanpassung.
  - Sie erkennt den Einsatz jedes Klicks.
- **Ergebnis:**
  - Verzögerung je Klick, dazu Minimum, Median und Maximum.
  - „Bestanden“ bei einem Maximum ≤ 100 ms; Eintrag ins Protokoll.
- **Was gemessen wird:** die Zeit vom Abspielen im Audiosystem bis zum Wiedereintreffen am Eingang, also Ausgang + Eingang + Schallweg (ca. 3 ms je Meter).
  - Das ist eine Obergrenze für die Verspätung eines Signals. Liegt sie unter 100 ms, ist die Anforderung nachgewiesen.
  - Mit dem Mikrofon am Hallenlautsprecher zählt die ganze Kette mit (Mischpult, Verstärker).
  - Liegt sie darüber, ist das Ergebnis nicht eindeutig, weil die Eingangslatenz unbekannt ist. Dann wird mit einem anderen Eingang wiederholt.
- **Bausteine:**
  - Aufnahme und Klickplanung in `web/audio/` mit Standard-Web-APIs (Android-tauglich).
  - Einsatzerkennung und Auswertung als reine Funktionen in `web/core/` mit Tests.
  - Ein Abschnitt in `settingsView.js`.
- **Ressourcen:** nur während der Messung, ca. 25 s Aufnahme (48 kHz Mono, ca. 5 MB).

### 6. Abnahmetest mit Stadionuhr

**Reihenfolge geändert (29.12.2026):** Einsatzgerät ist das Galaxy Tab A. Zuerst kommt die Android-App als `0.4.0` (`Doc/Android.md`, Entscheidung 10), danach der Abnahmetest mit dem Tablet; ein Windows-Laptop ist die Reserve.

`Doc/Abnahmetest.md` ist das Protokoll zum Ausdrucken und Ausfüllen in der Halle (fertig am 29.12.2026, dort gelten 24:00 und 60 s; die folgenden Stichpunkte waren die Vorgabe dafür).

- **Vorbereitung:**
  - Einsatz-Checkliste, Kabel zur Anlage, Lautstärken.
  - Signal-Vorlauf per Latenztest einstellen, Wert eintragen (Entscheidung 8).
  - Plan für den Test.
- **Testplan:**
  - Probespiel mit hallenüblicher Spieldauer und Reihenzeit, z. B. 20:00 und 90 s (13 Marken, letzte bei 00:30).
  - Danach ein Pausenblock mit Musik.
  - Endsignal an oder aus, je nach Hallensirene.
- **Ablauf:**
  - Start gleichzeitig mit der Tafel.
  - Jede Marke festhalten: Buzzer synchron zur Tafel (ja/nein, geschätzte Abweichung).
  - Eine Unterbrechung mit Pause und Weiter.
  - Mindestens ein Sync mitten im Spiel, danach weitere Marken.
  - Endsignal bzw. Sirene bei 00:00.
  - Im Pausenblock: Musik, Ducking beim Pausen-Endsignal (Entscheidung 7).
- **Ergänzungen (10.12.2026):**
  - Kein Auseinanderlaufen: Versatz bei der ersten Marke und bei der letzten Marke vor dem Sync notieren. Ein fester Versatz kommt vom Start per Hand; wächst er, laufen App-Uhr und Tafel unterschiedlich schnell.
  - Getestet wird mit dem Einsatzgerät und der ZIP-Auslieferung, inklusive Startzeit.
  - Optional: Wiederherstellung üben – bei laufendem Spiel schließen und neu starten, pausiert zurück, mit Sync weiter.
- **Bestanden, wenn:** alle Marken genau einmal ertönen (kein Ausfall, kein Doppel), Buzzer und Sprung der Tafel hörbar und sichtbar zusammenfallen, auch nach Pause/Weiter und nach dem Sync, 00:00 richtig behandelt wird und das Ducking hörbar ist.
- **Ergebnis:** bestanden/nicht bestanden, Auffälligkeiten; die Protokolldatei sichern.
- **Auswertung:** Ich lese danach `turniermanager.log` (Signal-Entscheidungen mit Restzeit).

### 7. Abschluss

- **Version:** Testbuilds als `0.x`, nach bestandenem Abnahmetest `1.0.0` (Entscheidung 5); Eintrag in `CHANGELOG.md`.
- **Dokumentation:**
  - `Doc/Doku.md`, `CLAUDE.md`, `AGENTS.md`.
  - Kurzanleitung: Hinweis auf die SmartScreen-Warnung beim ersten Start, ggf. das ZIP.
- **Definition of Done (15)** abhaken.

## Offene Punkte

Keine. O1–O8 hat der Nutzer am 10.12.2026 wie vorgeschlagen entschieden (Entscheidungen 10–17). Der Text bleibt zur Begründung stehen.

Zum Latenztest (Paket 5, Entscheidung 8). Vorschläge nach unabhängiger Prüfung (10.12.2026):

- **O1 – Bezugsgröße:** das Aufblinken auf dem Bildschirm des Einsatzgeräts, nicht die Tafel (deren Start enthält die Reaktionszeit des Zeitnehmers, 100–250 ms). Dafür ein eigenes, hartes Ein/Aus-Blinken (das heutige `flash-line` pulsiert weich und taugt nicht als Bezug). Das Bild selbst kommt am Laptop ca. 20–40 ms zu spät, der Vorlauf wird also etwas zu klein eingestellt; vertretbar gegenüber 100 ms. Ein Beamer oder Fernseher (z. B. Pi per HDMI) verfälscht deutlich mehr, deshalb am Laptop-Bildschirm einstellen. Die Tafel bleibt die Abnahme (Paket 6).
- **O2 – Ton im Test:** ein kurzer Ton mit harter Flanke im Sekundentakt; wahlweise der gewählte Reihenwechsel-Buzzer alle 3 s, weil eigene Tondateien Stille am Anfang haben können, die der kurze Ton nicht erfasst.
- **O3 – Bereich und Schritte:** 0–500 ms, Knöpfe ±10 und ±50 ms; kein negativer Wert. Höchster Vorlauf < Vorausplanung (`lookaheadMs`), im Code festgehalten.
- **O4 – Testton:** spielt weiter sofort, ohne Vorlauf (keine Marke, nichts vorzuverlegen).
- **O5 – Marke näher als der Vorlauf** (Start, Weiter, Korrektur kurz davor): Der Ton ertönt sofort (verhält sich heute schon so, `audioTimeFor` klemmt auf die aktuelle Audio-Zeit); kein Doppel, weil der Kern ihn danach als „läuft bereits“ erkennt.
- **O6 – Pause kurz vor der Marke:** Hat der Ton wegen des Vorlaufs schon begonnen, läuft er zu Ende und gilt als gespielt. Heute fehlt dann das Aufblinken, und es käme später ohne Ton nach. Vorschlag: in diesem Fall sofort aufblinken.
- **O7 – Wechsel des Ausgabegeräts:** Der Vorlauf passt dann meist nicht mehr (z. B. Klinke ↔ Bluetooth). Vorschlag: ein Wert je Gerät, die vorhandene Warnung zum Ausgabegerät um „Signal-Vorlauf prüfen“ ergänzen.
- **O8 – Was der Vorlauf ausgleicht:** nur den Rest über der Latenz, die das System meldet und die `getOutputTimestamp` schon ausgleicht (unter Linux meldet Chromium sie vermutlich kaum, dort trägt der Vorlauf fast alles). Das steht im Hilfetext des Felds. Eingestellt wird am Platz des Zeitnehmers (Schallweg ca. 3 ms je Meter).

**Technische Vorgaben aus der Prüfung (keine Entscheidung nötig, am Code belegt):**
- Der Vorlauf wirkt erst bei der Umrechnung auf die Audio-Zeit (`start()`/`audioTimeFor` in `signalPlayer.js`). `pending.atMono` und das Ziel aus `levelTargets` bleiben die Marke, sonst blinkt es nicht mehr auf der Marke, und die 20-ms-Toleranz würde nie greifen (Neuplanung bei jedem Takt).
- `setLead()` im Player plant ein noch nicht begonnenes Signal neu ein (Muster `setBuffer`); `schedule()` kehrt heute bei gleichem Schlüssel sofort zurück.
- Die Wartezeit bis zum Einplanen zieht den Vorlauf ab (`plan()`, `delay`), damit die Vorausplanung erhalten bleibt.
- Der Latenztest bekommt eine eigene Methode im Player, nicht über `schedule()`: Es gibt nur eine Vormerkung, Test und Pausen-Endsignal würden sich verdrängen.
- Protokollzeile „eingeplant“ nennt den Vorlauf; Kommentar in `signalOutput.js` („blinkt zum Zeitpunkt des Tons“) und `CLAUDE.md` anpassen.
- Ducking (`onSound` mit tatsächlichem `when`), Nachhol-Buzzer und Pausen-Endsignal sind nicht betroffen.

## Entscheidungen

Vom Nutzer am 03.12.2026 getroffen:

1. **Latenzmessung:** Variante B, ein Messmodus in den Einstellungen. Grund: 15 verlangt einen Nachweis, A gibt nur Treiberangaben wieder.
2. **Startzeit:** Das ZIP kommt nur dazu, wenn die EXE länger als 5 s bis zum Fenster braucht.
3. **Eingang am Einsatzgerät:** das eingebaute Mikrofon. Der Messmodus nimmt den Standard-Eingang von Windows; der Laptop steht bei der Messung nahe am Hallenlautsprecher. Eine Auswahl des Eingangs entfällt vorerst.
4. **Berechtigungen:** werden in Teil 5 gesperrt (Paket 4). Der Audioeingang wird nur während der Latenzmessung freigegeben.
5. **Versionsschema:** Testbuilds als `0.x` (z. B. `0.2.0`), erste Freigabe nach bestandenem Abnahmetest als `1.0.0`.
6. **Diagnose (Paket 3):**
   - Die Startangaben kommen fest ins normale Protokoll, ohne eigenen Verbose-Schalter.
   - Unter „Über“ kommt der Knopf „Protokollordner öffnen“. Er öffnet nur den festen Ordner `logs` im App-Datenverzeichnis, ohne Parameter von der Oberfläche.
7. **Code-Signierung:** keine. Die Kurzanleitung erklärt die SmartScreen-Warnung „Unbekannter Herausgeber“ („Weitere Informationen“ → „Trotzdem ausführen“).

Vom Nutzer am 10.12.2026 getroffen:

8. **Vorlauf statt Latenzmessung:** Die Verzögerung wird nicht gemessen, sondern über einen eingebbaren Signal-Vorlauf ausgeglichen. Dazu kommt ein Latenztest, mit dem man den Vorlauf vorab einstellt (Paket 5). Ersetzt Entscheidung 1 und 3; die Ausnahme für den Audioeingang aus Entscheidung 4 entfällt, der Eingang bleibt dauerhaft gesperrt. Die Spezifikation (5.8, 13, 15) wird angepasst.
9. **Version:** Testbuild `0.2.0` (Entscheidung 5 bestätigt, `1.0.0` erst nach dem Abnahmetest). Auslieferung als ZIP über `Build.cmd`.
10. **(O1) Bezugsgröße des Latenztests:** hartes An/Aus-Blinken am Laptop-Bildschirm im Sekundentakt, nicht die Tafel.
11. **(O2) Ton im Latenztest:** kurzer Ton mit harter Flanke ~~jede Sekunde~~ alle 2 s (nach Ansicht der Umsetzung vom Nutzer geändert, 10.12.2026); umschaltbar auf den gewählten Reihenwechsel-Buzzer alle 3 s.
12. **(O3) Bereich:** 0–500 ms, Knöpfe ±10 und ±50 ms, kein negativer Wert; höchster Vorlauf < Vorausplanung.
13. **(O4) Testton:** spielt sofort, ohne Vorlauf.
14. **(O5) Marke näher als der Vorlauf:** Ton sofort, kein Doppel.
15. **(O6) Pause nach Tonbeginn, vor der Marke:** Ton läuft zu Ende, sofort aufblinken; beim späteren Erreichen der Marke kein zweites Aufblinken.
16. **(O7) Ausgabegerät:** ein Vorlauf je Gerät; die Warnung zum Ausgabegerät nennt zusätzlich „Signal-Vorlauf prüfen“.
17. **(O8) Hilfetext:** „Gleicht die Verzögerung der Anlage aus, die das System nicht selbst meldet. Am Platz des Zeitnehmers per Latenztest einstellen.“

## Reihenfolge nach Freigabe

1. Pakete 4 und 3: klein und im Smoke-Test prüfbar. **Erledigt** (467 Tests, 118 Smoke-Prüfungen).
2. Paket 1: Build; der Nutzer testet die EXE und misst die Startzeit (Paket 2). **Build erledigt.** Erste Messung zu langsam; ZIP und reduzierte Sprachdateien gebaut (10.12.2026), damit 3–4 s auf dem Entwicklungsgerät. Die Messung auf dem Einsatzgerät steht aus.
3. Paket 5: Signal-Vorlauf und Latenztest (Entscheidung 8), nach Bestätigung von O1–O8. **Erledigt** (486 Tests, 133 Smoke-Prüfungen), siehe „Umsetzung Paket 5“.
4. Paket 6: Protokoll, dann der Abnahmetest in der Halle.
5. Paket 7: Abschluss.

## Umsetzung Paket 5 (10.12.2026, noch nicht committet)

**Revisionen:**
- `web/runtime/signalSettings.js`: `leadMs` mit `LEAD_MIN_MS`/`LEAD_MAX_MS` (0/500), `LEAD_STEPS_MS` (±10/±50), `normalizeLeadMs` (E12).
- `web/audio/signalPlayer.js`: `setLead` (plant ein nicht begonnenes Signal neu ein), Vorlauf nur in der Umrechnung auf die Audio-Zeit, Wartezeit bis zum Einplanen um den Vorlauf kürzer (E8, E12); Marke näher als der Vorlauf → sofort (E14); `schedule` meldet einen verworfenen, schon begonnenen Ton (E15); `testAt` für den Latenztest; Vorlauf in `describeAudio` und in der Diagnose „eingeplant … vorlauf=…ms“. Testton und Nachhol-Buzzer ohne Vorlauf (E13).
- `web/audio/signalOutput.js`: sofortiges Aufblinken bei gemeldetem, schon begonnenem Ton (E15).
- `web/audio/latencyTest.js` (neu): Takt 2 s bzw. 3 s (E11), Ton `PREPARE_MS` (700 ms) vor dem Schlag, Schlag genau auf seinem Zeitpunkt. `web/audio/sounds.js`: kurzer Ton `latency-click` (nicht als Signalton wählbar).
- `web/audio/signalController.js`: Vorlauf anwenden, Änderung protokollieren, `previewLead`/`revertLead`, Latenztest starten/beenden.
- `web/ui/settingsView.js`, `styles.css`, `app.js`: Zeile „Signal-Vorlauf“ mit ±10/±50 ms und Hilfetext (E17), Latenztest mit hartem Aufblinken (E10), Tonwahl, „Übernehmen“/„Abbrechen“; endet beim Verlassen der Einstellungen und wenn ein Spiel startet. `web/main.js`: Warnung beim Gerätewechsel nennt den Signal-Vorlauf (E16).
- Tests: `test/audio/signalPlayer.test.js` (T1–T3, T6–T8, Latenzton neben vorgemerktem Endsignal), `signalOutput.test.js` (T8), `latencyTest.test.js` (T9), Smoke-Test (T4, T5, Mindestgrößen).
- Nicht automatisiert geprüft: T10 (Gerätewechsel, nur am Code gegengeprüft) und „Musik während des Tests aus“ aus T4 (Aufruf `music.stop()` vor dem Start).

**Prüfliste für den Test am Gerät (nicht gebaut; das ZIP 0.2.0 enthält Paket 5 noch nicht):**

| Was tun | OK, wenn |
|---|---|
| Einstellungen öffnen | „Signal-Vorlauf 0 ms“ mit −50/−10/+10/+50 ms und Knopf „Latenztest“ |
| +10 ms drücken | „10 ms“; im Protokoll `Signal-Vorlauf 0 → 10 ms` |
| „Latenztest“ drücken | Feld blinkt alle 2 s hart weiß mit Zähler, kurzer Ton dazu; laufende Musik stoppt; Protokoll `Latenztest gestartet (click), Vorlauf 10 ms` |
| Ton auf „Reihenwechsel-Ton (alle 3 s)“ umstellen | Blinken und Buzzer alle 3 s |
| +50 ms drücken | Anzeige „60 ms (nicht übernommen)“, die nächsten Töne kommen früher |
| „Abbrechen“ | Anzeige wieder „10 ms“, Takt endet; Protokoll `Latenztest beendet, Vorlauf 10 ms` |
| Test erneut starten, verstellen, „Übernehmen“ | Wert bleibt nach Neustart der App erhalten; Protokoll `Signal-Vorlauf 10 → … ms` |
| Spiel laufen lassen, in den Einstellungen „Latenztest“ | Hinweis „Latenztest nur, wenn kein Spiel läuft“ |
| Spiel mit Reihenwechsel bei gesetztem Vorlauf | Protokollzeile `eingeplant buzzer:… vorlauf=…ms`; Ton am Lautsprecher zusammen mit dem Aufblinken |
| Audio-Ausgang wechseln (Kopfhörer ab/an) | Banner nennt „… und Signal-Vorlauf prüfen (Einstellungen → Latenztest)“; Protokoll zeigt `… Signal-Vorlauf n ms` |
