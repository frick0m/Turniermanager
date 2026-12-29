# Turniermanager – Projektspezifikation 1.5

**Stand:** November 2026, Nachträge Dezember 2026 (siehe „Nachträge zu 1.5“)  
**Lizenz:** Open Source (MIT), Veröffentlichung auf GitHub vorgesehen  
**Zielplattformen:** Windows (Priorität 1), Linux (Priorität 2), Android als APK (Priorität 3) – jeweils PC, Laptop oder Tablet  
**Technologie:** Gemeinsamer Web-Kern (Vanilla JavaScript, HTML, CSS); Electron für Windows und Linux, Capacitor für Android

---

## Nachträge zu 1.5 (17. und 29.12.2026)

| Bereich | Änderung | Abschnitt |
|---|---|---|
| Windows-Auslieferung | ZIP mit entpackter Anwendung als empfohlener Weg, weil die portable EXE wegen des Virenschutzes deutlich langsamer startet; die portable EXE bleibt zusätzlich (`Doc/Teil5.md`) | 11.3, 13, 15 |
| Linux-Build | Vor den Abnahmetest in Phase 5 vorgezogen. Formate: Flatpak (empfohlen), `.deb` für Ubuntu/Kubuntu, AppImage und `.tar.gz`. Gebaut wird direkt unter Linux statt unter WSL2 oder Docker; die Sandbox bleibt in allen Formaten aktiv (`Doc/Linux.md`) | 11.3, 13, 15 |
| Android-Build | Mindestversion Android 8.0 und WebView 120, bei älterer WebView ein Hinweis statt der Oberfläche; fest Querformat; gebaut unter Linux ohne Android Studio (`Doc/Android.md`) | 11.3 |

## Änderungen gegenüber 1.4

| Bereich | Änderung | Abschnitt |
|---|---|---|
| Umsetzungsreihenfolge | Plattformen werden strikt nacheinander umgesetzt: Windows, dann Linux, dann Android (Nachtrag 29.12.2026: Android noch vor dem Abnahmetest, weil das Tablet in der Halle eingesetzt werden soll) | 11.5, 13 |
| Android-Erkundung | Aus Phase 0 an den Anfang von Phase 6 verschoben; bis dahin sichert die plattformneutrale Gestaltung von `web/` die Android-Tauglichkeit ab | 11.5 Nr. 12, 13 |
| Buzzer-Beispiel | Rechenfehler im Beispiel korrigiert: Bei 20:00 und 90 s ist die letzte Marke 00:30, nicht 01:00 | 5.4 |
| Genau getroffene Marke | Klarstellung: Wird die Restzeit in `stopped`/`paused`/`finished` genau auf eine Marke korrigiert, bleibt sie offen und ertönt bei Start bzw. Weiter. Eine Korrektur nach oben genau auf eine still übersprungene Marke öffnet diese wieder | 5.5 |
| Laufzeitvorgabe | Klarstellung: „für alle folgenden Spiele übernehmen“ gilt nur für Änderungen, solange es angehakt ist; Abhaken hebt eine Vorgabe nicht auf. Der Block, an dem eine Vorgabe hängt, ist in der Plankorrektur nicht löschbar | 4.4, 4.12, 8.3 |
| Mitternacht | Kein Block darf nach Mitternacht enden, nicht nur der letzte | 8 |
| Technisches Protokoll | Vorgezogen aus Phase 4, ergänzt um Diagnosen der Signalausgabe und Bedienaktionen (ohne Turnierinhalte) | 11.5 Nr. 16, 13 |
| Endsignal im Spielblock | Je Spielblock abschaltbar (z. B. bei automatischer Stadionsirene), Standardwert `defaultGameEndSignal` in den Turnierangaben | 2, 5.7, 8, 8.2 |
| Uhrzeitblock vor fester Uhrzeit | Ein Uhrzeitblock direkt vor einem Block mit fester Uhrzeit endet mit dieser; seine Dauer ergibt sich, statt eine Lücke oder Überschneidung zu erzeugen. Im Editor Anzeige statt Dauerfeld | 3.2, 4.3, 8, 8.2, 8.3 |
| Größe der Hauptzeit | Klarstellung: 20 % Ziffernhöhe gelten im Querformat für „MM:SS“; im Hochformat so groß, wie die Breite zulässt; lange Anzeigen dürfen kleiner sein | 10 |

## Änderungen gegenüber 1.3

| Bereich | Änderung | Abschnitt |
|---|---|---|
| Einsatzbild | Stadionanzeigetafel ist Zeitmaster; das Tool läuft synchron dazu und gibt das Reihenwechsel-Signal | 1.1 |
| Plattformen | Linux und Android (APK) zusätzlich zu Windows; gemeinsamer Web-Kern mit Plattformschicht | 1, 11 |
| Planeditor | Turnierpläne werden im Tool erstellt, bearbeitet, gespeichert und geladen; Standardwerte je Turnier | 8, 8.2 |
| Plankorrektur | Korrekturen am laufenden Turnier über die Turnierkopie, ohne bisherige Durchläufe zu verlieren | 8.3 |
| Datenmodell | Turnierstart im Plan; Blöcke in fester Reihenfolge, Beginn im Anschluss oder zu fester Uhrzeit | 8 |
| Turnierablauf | Ein Turnier zur Zeit; Laden, Fortsetzen, Neu beginnen, Turnier zurücksetzen, Turnier beenden | 4.2, 4.10 |
| Einstieg | Beim Laden wird der Block aktiv, der laut Uhrzeit gerade dran ist; Warnung bei Plan bzw. Stand von einem anderen Tag | 4.2 |
| Uhrzeitblöcke | Pause und Penalty ohne eigenen Timer: Countdown bis zum geplanten Start des nächsten Blocks; Pause direkt in der Hauptansicht verlängern/verkürzen; große Taste „Weiter zu …“ | 2, 4.3 |
| Spielblöcke | Timer startet nie automatisch, sondern erst mit dem Pfiff (Start); Musik ist ab Aktivierung aus | 4.4 |
| Spieldauer und Reihenzeit | Vor dem Start je Spiel einstellbar, auch als Vorgabe für alle folgenden Spiele; danach nur über „Block neu starten“ | 4.4, 4.12 |
| Buzzer | Hängen an der Restzeit (feste Marken ab Spieldauer), damit sie nach Korrektur synchron zur Stadionuhr bleiben | 5.4, 5.5 |
| Sync | Ein Tastendruck gleicht die Restzeit im 10-Sekunden-Raster auf die Stadionuhr ab (▼ App geht nach, ▲ App geht vor) | 5.3 |
| Anzeige | Restzeit wird wie die Tafel aufgerundet | 5.1 |
| Bedienung | Große Start/Pause/Weiter-Taste; feste Tasten für Start/Pause/Weiter, Sync und ±1 s | 10.1 |
| Durchläufe | Jede Aktivierung eines Blocks wird als eigener, später unveränderlicher Durchlauf geführt | 4.1 |
| Springen | Jederzeit zu jedem Block, bei Spielblöcken mit Rückfrage „Neu starten / Weitermachen“ | 4.6 |
| Rückgängig | „Nächster Block“, Sprünge und „Block neu starten“ 10 Sekunden lang rückgängig machbar | 4.7 |
| Endsignal | Eigener Ton bei 00:00 in Spiel- und Pausenblöcken, je Block abschaltbar | 5.7 |
| Signale | Optisches Doppel, eigene Lautstärke, Testton, wählbare Töne, Warnung bei Wechsel des Ausgabegeräts | 5.8 |
| Turnierstartzeit | Änderbar beim Laden (Datumsprüfung) und über die Plankorrektur, auch während des Turniers | 3.2 |
| Letzter Block | Anzeige des geplanten Turnierendes | 6.1 |
| Open Source | MIT-Lizenz, vereinsneutral, keine urheberrechtlich geschützten Inhalte im Repository | 1.2 |
| Logo | Optional eigenes Logo in der Kopfzeile (Geräteeinstellung) | 10.2 |
| Signaltöne | Standardtöne werden von der App selbst erzeugt; eigene Tondateien wählbar | 5.8 |
| Musik | Auswählbarer Musikordner; eine Playlist mit Bearbeiten, Zufall, Wiederholen, Fortsetzen, Export/Import; Ausblenden und Ducking; Musik ist nie Teil des Builds | 7, 11.3 |
| Speicherort | Plattformübliches App-Datenverzeichnis statt Anwendungsverzeichnis | 9 |
| Wachhalten | System und Bildschirm bleiben wach, solange ein Turnier läuft | 9.2 |
| Android | App im Hintergrund pausiert einen laufenden Spieltimer | 9.2 |
| Codequalität | SOLID und Gesetz von Demeter, Testpflicht für Kernregeln | 11.4 |
| Architektur | Architekturentscheidungen (SQLite-Anbindung, ES-Module, Zustandsautomat, Signalplanung, Versionierung u. a.); neue Phase 0 | 11.5, 13 |
| Einsatz | Einsatz-Checkliste in der App, Kurzanleitung, Abnahmetest mit echter Stadionuhr | 10.3, 13 |
| Rahmen | Bildschirme ab 1280 × 720 bzw. Tablet ab 10 Zoll; Versionierung nach SemVer mit `CHANGELOG.md`; keine Publikumsanzeige | 10, 11.3, 14 |
| Phasen | Planeditor in Phase 2; neue Phase 6 „Linux- und Android-Build“ | 13 |

---

## 1. Ziel und Rahmen

Der Turniermanager ist eine lokal laufende Anwendung zur zeitlichen Steuerung von Eishockey-Turnieren, insbesondere im Nachwuchsbereich mit Reihenwechsel auf Signal.

Die Anwendung soll:
- Turnierpläne mit geplanten Uhrzeiten erstellen, speichern und laden.
- Turnierabläufe anhand des Plans darstellen.
- Spielblöcke mit einem Timer begleiten, der synchron zur Stadionanzeigetafel läuft.
- Das Signal zum Wechsel der Spielerreihen (Reihenwechsel-Buzzer) ausgeben.
- Zeitabweichungen zwischen geplantem und tatsächlichem Ablauf anzeigen.
- Musik in Pausen ermöglichen.
- Ohne Internetverbindung vollständig funktionieren.
- Als portable Windows-Anwendung, als Linux-Paket und als Android-APK bereitgestellt werden können.

Es sind weder Benutzerkonten noch Cloud-Dienste erforderlich. Die Daten werden lokal gespeichert. Mannschaften, Spielergebnisse, Tabellen und Spielstände sind ausdrücklich nicht Bestandteil des Projekts.

### 1.1 Einsatzbild

- **Zeitmaster ist immer die Stadionanzeigetafel.** Sie wird pro Spiel auf die Spieldauer (z. B. 24:00) gestellt und läuft grundsätzlich durch. Angehalten wird sie nur ausnahmsweise, z. B. bei einer Verletzung. Die Tafel zeigt `MM:SS` ohne Zehntel.
- Es gibt **keine Softwareschnittstelle** zur Anzeigetafel. Das Tool wird deshalb von Hand mitgeführt: Start mit dem Pfiff des Schiedsrichters, Pause/Weiter bei Unterbrechungen, Korrektur der Restzeit auf den Stand der Tafel.
- Zweck des Spieltimers ist, dass der **Reihenwechsel-Buzzer synchron zur Stadionuhr** ertönt.
- Die Uhrzeiten des Plans sind **Fixzeiten** zur Orientierung und zur Berechnung der Zeitplanabweichung. Verzögerungen verschieben den Plan nicht.
- Typischer Aufbau: Laptop (Windows 10/11, 64 Bit) oder Tablet am Zeitnehmertisch, **per Kabel** (Klinke oder USB) an die Lautsprecheranlage angeschlossen, am Netzteil. Bluetooth-Lautsprecher sind möglich, verzögern die Signale aber um ca. 150–250 ms; die Genauigkeitszusage für Signale (5.8) gilt nur bei Kabelverbindung.
- Der Plan wird am Vortag mit dem Tool erstellt. Am Turniertag wird er geladen, und das Tool ist sofort einsatzbereit.
- Spiele werden nicht verlängert.

### 1.2 Open Source

- Das Projekt wird als Open Source unter der **MIT-Lizenz** entwickelt; eine Veröffentlichung auf GitHub ist vorgesehen.
- Anwendung, Spezifikation und Repository sind **vereinsneutral**: keine Vereinsnamen, -logos oder -farben. Vereinsbezogene Anpassungen erfolgen nur über Einstellungen (z. B. eigenes Logo, 10.2) und eigene Pläne.
- Das Repository enthält **keine urheberrechtlich geschützten Inhalte Dritter**: keine Musik, keine fremden Logos, keine Tondateien mit ungeklärter Lizenz. Die Standard-Signaltöne erzeugt die App selbst (5.8).
- Lokales Entwicklungsmaterial (z. B. Beispielmusik) liegt in `ASSETS/` und ist von der Versionsverwaltung ausgeschlossen.

## 2. Turnierstruktur und Blocktypen

Ein Turnier besteht aus einer frei definierbaren, geordneten Folge von Zeitblöcken. Die Anzahl der Blöcke ist nicht fest vorgegeben.

| Typ | Bezeichnung | Bedeutung | Zeitanzeige | Reihenwechsel-Buzzer | Endsignal | Musik |
|---|---|---|---|---|---|---|
| `normal` | **Spielblock** | Spiel | Spieltimer (Start mit Pfiff) | Optional | Je Block abschaltbar (Standard aus den Turnierangaben, sonst an) | Nein |
| `pause` | **Pausenblock** | Vorbereitung, Pause, Abbau | Countdown bis zum geplanten Start des nächsten Blocks | Nein | Je Block abschaltbar (Standard an) | Ja |
| `penalty` | **Penaltyblock** | Penaltyschießen | Countdown bis zum geplanten Start des nächsten Blocks | Nein | Nein | Nein |

Pausen- und Penaltyblöcke heißen zusammen **Uhrzeitblöcke**: Sie haben keinen eigenen Timer, sondern zeigen einen Countdown nach der Uhrzeit (4.3).

Beispiel (Turnierstart 10:00, alle Blöcke im Anschluss):

| Geplante Startzeit | Block | Dauer | Typ |
|---|---|---:|---|
| 10:00 | Vorbereitung | 75 min | pause |
| 11:15 | Spiel 1 | 24 min | normal |
| 11:39 | Pause | 5 min | pause |
| 11:44 | Spiel 2 | 24 min | normal |
| 12:08 | Pause | 20 min | pause |
| 12:28 | Spiel 3 | 24 min | normal |
| 12:52 | Penaltyschießen | 15 min | penalty |
| 13:07 | Abbau | 23 min | pause |

Die Blocktypen steuern Zeitanzeige, Signale und Musik. Sie lösen keinen automatischen Blockwechsel aus.

## 3. Zeitmodell

Die Anwendung unterscheidet drei unabhängige Zeitgrößen:

1. **Reale Uhrzeit:** lokale Systemzeit des Geräts.
2. **Geplanter Zeitplan:** aus Turnierstartzeit und Blockdefinitionen errechnete Soll-Zeitpunkte (Fixzeiten).
3. **Spieluhr:** Restzeit des aktiven Spielblocks.

Die reale Uhrzeit und die Spieluhr dürfen nicht miteinander verwechselt werden.

Die Spieluhr wird über eine monotone Zeitquelle fortgeschrieben, beispielsweise `performance.now()`. Sie darf nicht durch bloßes Herunterzählen eines `setInterval`-Zählers bestimmt werden. Änderungen der Systemuhr beeinflussen die Spieluhr nicht.

Der Zeitplan und der Countdown in Uhrzeitblöcken beruhen dagegen auf der realen Uhrzeit. Änderungen der Systemuhr wirken sich dort aus. Für den Zeitplan gilt die lokale Zeitzone des Geräts.

### 3.1 Aktive Blocklaufzeit

Zusätzlich zur Restzeit wird je Durchlauf die tatsächlich gelaufene Zeit (aktive Blocklaufzeit) monoton gemessen. Sie ist eine **rein interne Größe** für die Wiederherstellung und wird dem Benutzer **nicht** angezeigt. Buzzer richten sich nicht nach ihr, sondern nach der Restzeit (5.4).

### 3.2 Turnierstartzeit

- Der Turnierplan enthält Datum und Uhrzeit des Turnierstarts.
- Der Benutzer kann Datum und Uhrzeit des Turnierstarts in der App ändern:
  - beim Laden über die Datumsprüfung (4.2) – nur das Datum,
  - jederzeit über die Plankorrektur (8.3), auch während des Turniers.
  Eine direkte Änderung in der Hauptansicht gibt es bewusst nicht, damit Verzug nicht versehentlich „weggeschoben“ wird.
- Eine Änderung in der Plankorrektur wird einmal bestätigt. Ändert sich dabei die Uhrzeit und enthält der Plan Blöcke mit fester Uhrzeit, fragt dieselbe Bestätigung, ob diese **um denselben Betrag mitverschoben** werden sollen.
- Die Änderung wirkt auf die Turnierkopie (8.3) und wird mit dem Laufzeitstatus gespeichert. In die Plandatei gelangt sie nur über die Speicher-Rückfrage bei „Turnier beenden“ bzw. „Neu beginnen“ (8.3).
- Nach einer Änderung werden alle geplanten Zeitpunkte sofort neu berechnet. Spieluhr und Buzzer bleiben unverändert.
- Entstehen durch die Änderung zeitliche Konflikte (feste Uhrzeit vor dem Turnierstart, Überschneidungen), werden sie als **Warnung** angezeigt; das laufende Turnier bleibt aktiv.
- Eine Änderung, durch die das geplante Turnierende nach Mitternacht läge, wird abgelehnt.
- Springt ein Countdown durch die Änderung über 00:00, ertönt kein Endsignal (5.7).

Berechnung der geplanten Zeitpunkte (Blöcke in Planreihenfolge):
- Erster Block: `geplanter Start = Turnierstartzeit`
- Weitere Blöcke mit fester Uhrzeit: `geplanter Start = feste Uhrzeit am Turniertag`
- Weitere Blöcke ohne feste Uhrzeit: `geplanter Start = geplantes Ende des Vorgängers`
- `Geplantes Blockende = geplanter Start + Dauer`
- Ausnahme: Ein **Uhrzeitblock (Pause, Penalty) direkt vor einem Block mit fester Uhrzeit** endet mit dieser festen Uhrzeit, frühestens mit seinem eigenen Beginn: `geplantes Blockende = max(geplanter Start, feste Uhrzeit des Folgeblocks)`. Seine Dauer ergibt sich daraus; die im Plan eingetragene Dauer hat dann keine Bedeutung. So reicht z. B. die Pause vor einem fest angesetzten Spiel immer bis zu dessen Beginn. Spielblöcke dauern immer ihre Spieldauer.
- `Geplantes Turnierende = geplantes Ende des letzten Blocks`

Die geplanten Zeitpunkte beruhen immer auf der Plandauer der Blöcke. Spieldauern, die am Turniertag abweichend eingestellt werden (4.4), verändern den Zeitplan nicht.

## 4. Blocksteuerung

### 4.1 Grundprinzip und Durchläufe

Der aktive Block bleibt aktiv, bis der Benutzer ausdrücklich einen anderen Block aktiviert („Nächster Block“, Sprung oder „Block neu starten“). Ein Blockwechsel erfolgt niemals automatisch – auch nicht bei 00:00 und nicht, wenn die geplante Zeit erreicht ist. Einzige Ausnahme ist die einmalige Wahl des Einstiegsblocks beim Laden eines Plans (4.2).

Jede Aktivierung eines Blocks erzeugt einen **Durchlauf**. Ein Durchlauf eines Spielblocks umfasst Spieldauer, Reihenzeit, Status, Restzeit, aktive Blocklaufzeit und den Zustand der Buzzer-Marken (offen, ertönt, still übersprungen, 5.5). Ein Durchlauf eines Uhrzeitblocks umfasst Beginn und Ende der Aktivierung. Ein Block kann mehrere Durchläufe haben, z. B. nach einem Rücksprung.

Wird ein Block verlassen oder neu gestartet, wird sein Durchlauf **festgeschrieben** und gespeichert. Ein festgeschriebener Durchlauf ist unveränderlich. Einzige Ausnahme ist das Rückgängigmachen innerhalb der Frist (4.7).

**Nie gestartete Spieldurchläufe:** Wird ein Spielblock verlassen, dessen Durchlauf nie im Status `running` war (z. B. nur kurz durchgesprungen oder zu früh „Nächster Block“ gedrückt), wird dieser Durchlauf verworfen. Der Block gilt danach als nicht gelaufen: kein Status „unterbrochen“, keine Rückfrage „Neu starten / Weitermachen“, keine Sperre in der Plankorrektur und weiterhin von einer Laufzeitvorgabe erfasst.

Durchläufe dienen ausschließlich dem Ablauf und der Wiederherstellung. Sie werden beim Zurücksetzen oder Beenden des Turniers gelöscht (4.10).

### 4.2 Plan laden und Einstiegsblock

Es läuft immer höchstens **ein Turnier** zur Zeit. Ein Turnier beginnt mit dem **Laden** eines fehlerfreien Plans in der Hauptansicht (im Editor wird ein Plan dagegen nur geöffnet). Beim Laden legt die App eine **Turnierkopie** des Plans an, mit der das Turnier arbeitet (8.3). Läuft bereits ein Turnier, fragt die App vor dem Laden eines anderen Plans, ob das laufende Turnier beendet werden soll (4.10).

**Prüfung des Datums:** Fällt das Datum des Plans nicht auf den heutigen Tag, weist die App darauf hin und bietet an, das Datum auf heute zu setzen oder den Plan unverändert zu laden (z. B. für einen Probelauf). Diese Datumsanpassung gilt nicht als Korrektur der Turnierkopie: Sie löst keine Speicher-Rückfrage aus und wird nicht in die Plandatei geschrieben. Dieselbe Prüfung findet bei „Turnier zurücksetzen“ statt.

**Einstiegsblock:** Beim Laden aktiviert die App einmalig den Block, der laut Uhrzeit dran ist:
- Vor dem geplanten Turnierstart: der erste Block.
- Während des geplanten Turniers: der Block, in dessen geplanten Zeitraum die aktuelle Uhrzeit fällt. Fällt die Uhrzeit wegen einer Überschneidung in zwei Blöcke, gilt der spätere. Liegt die Uhrzeit in einer Lücke zwischen zwei Blöcken, wird der folgende Block aktiviert.
- Nach dem geplanten Turnierende: der letzte Block.
- Blöcke vor dem Einstiegsblock behalten den Status „geplant“.

Danach ist das Tool sofort einsatzbereit:
- Ist der Einstiegsblock ein Uhrzeitblock (z. B. Vorbereitung), läuft dessen Countdown bis zum nächsten Block. In einem Pausenblock kann Musik abgespielt werden.
- Ist der Einstiegsblock ein Spielblock, steht dessen Spieltimer im Status `stopped` und wartet auf den Pfiff. Musik ist aus. Läuft das Spiel auf der Tafel bereits, siehe „Einstieg in ein laufendes Spiel“ (4.4).

Der Benutzer kann den Einstiegsblock jederzeit über einen Sprung (4.6) ändern.

**Fortsetzen nach Neustart:** Beim Programmstart wird ein laufendes Turnier wiederhergestellt (9.1). Stammt der letzte gespeicherte Stand von einem anderen Kalendertag, fragt die App vorher (Fokus auf „Neu beginnen“, da ein Turnier nicht über Mitternacht geht):
- **„Neu beginnen“:** neues Turnier mit der **Plandatei**, mit Datumsprüfung und Einstiegsblock nach Uhrzeit. So hinterlässt z. B. ein Probelauf vom Vortag keine Spuren. Enthält die Turnierkopie Korrekturen, die noch nicht in der Plandatei stehen, kommt vorher die Speicher-Rückfrage (8.3).
- **„Fortsetzen“:** Stand wiederherstellen; danach folgt die Datumsprüfung.

### 4.3 Uhrzeitblöcke (Pause und Penalty)

- Ein Uhrzeitblock hat keinen eigenen Timer und keine Start-, Pause- oder Weiter-Funktion.
- Die Hauptanzeige zeigt den **Countdown bis zum geplanten Start des nächsten Blocks** (beim letzten Block: bis zum geplanten Turnierende). Der Countdown beginnt sofort mit der Aktivierung.
- Ist der geplante Startzeitpunkt erreicht, zeigt der Countdown 00:00. In einem Pausenblock ertönt dabei das Endsignal, sofern es für diesen Block eingeschaltet ist (5.7); in einem Penaltyblock nie. Danach wird die Überschreitung als **„überfällig“** mit negativer Zeit angezeigt.
- Wird ein Uhrzeitblock wegen Verzug später aktiviert, ist er entsprechend kürzer bzw. sofort überfällig. Das ist gewollt: Die Uhrzeiten des Plans sind Fixzeiten.
- Zeitkorrekturen und Sync sind in Uhrzeitblöcken nicht vorgesehen.
- **Pause anpassen:** Soll ein laufender Uhrzeitblock verlängert oder verkürzt werden (z. B. weil die Eisaufbereitung länger dauert), bietet die Hauptansicht **„+5 min“ / „−5 min“** und **„Ende auf HH:MM setzen“**. Damit wird der Zielzeitpunkt des Countdowns verschoben:
  - Beginnt der nächste Block im Anschluss, ändert sich die Dauer des aktiven Uhrzeitblocks.
  - Hat der nächste Block eine feste Uhrzeit, wird diese verschoben; der aktive Uhrzeitblock reicht weiterhin bis dahin (3.2).
  - Die Änderung wirkt auf die Turnierkopie (8.3); alle folgenden geplanten Zeitpunkte ohne feste Uhrzeit verschieben sich entsprechend. Eine Bestätigung ist nicht nötig.
  - Wird ein bereits überfälliger Countdown dadurch wieder positiv, ist das Endsignal erneut scharf (5.7).
- **Große Taste:** Im Uhrzeitblock zeigt die Fläche der großen Taste **„Weiter zu: ‹nächster Block›“**. Ein Tipp darauf entspricht „Nächster Block“ (4.5); der Spieltimer des Folgeblocks startet dadurch nicht. Ab Erreichen von 00:00 wird die Taste optisch hervorgehoben. Die Leertaste löst diese Funktion nicht aus (10.1).
- Musik ist nur in Pausenblöcken erlaubt (Abschnitt 7). Beim Aktivieren eines Penaltyblocks wird laufende Musik ausgeblendet und gestoppt (7.3).

### 4.4 Spielblöcke

**Aktivierung:** Beim Aktivieren eines Spielblocks wird laufende Musik ausgeblendet und gestoppt (7.3). Der Spieltimer steht im Status `stopped`. Spieldauer und Reihenzeit des Durchlaufs ergeben sich in dieser Reihenfolge aus:
1. einer gültigen Laufzeitvorgabe für folgende Spiele (4.12),
2. sonst den Werten des Blocks in der Turnierkopie.

Die Restzeit ist gleich der Spieldauer.

**Einstellungen im Status `stopped`:** Solange der Timer `stopped` ist, kann der Zeitnehmer für dieses Spiel einstellen:
- **Spieldauer** (eigenes Zeitfeld mit Stepper ±1 min, 1:00 bis 180:00), z. B. 20:00 für ein wegen Verzug verkürztes Spiel. Eine Änderung der Spieldauer setzt die Restzeit auf denselben Wert und alle Buzzer-Marken zurück.
- **Reihenzeit:** 15 bis 300 Sekunden oder „aus“, z. B. 90 statt 60 Sekunden nach Absprache vor dem Bully.
- Optional je Wert getrennt **„für alle folgenden Spiele übernehmen“**, mit Anzeige des Werts (z. B. „Ab jetzt alle Spiele: 20:00“ bzw. „Ab jetzt alle Spiele: Reihenzeit 90 s“). Der gewählte Wert gilt dann als **Laufzeitvorgabe** (4.12). So wird z. B. eine einmalige Verkürzung nicht versehentlich auf alle Spiele übertragen.

Zeitkorrekturen ändern dagegen immer nur die Restzeit, nie die Spieldauer (5.2). Weicht die Restzeit im Status `stopped` von der Spieldauer ab, wird das deutlich angezeigt, damit eine vergessene Korrektur vor dem Anpfiff auffällt.

Mit dem Start sind Spieldauer und Reihenzeit festgelegt. Danach lassen sie sich nur über „Block neu starten“ (4.9) ändern. Die Anpassungen wirken nur auf den Durchlauf bzw. die Laufzeitvorgabe; die Turnierkopie und der Zeitplan bleiben unverändert.

**Anzeige:** Spieldauer und Reihenzeit des aktiven Spiels werden in der Hauptansicht angezeigt, auch während das Spiel läuft.

**Start:** Der Spieltimer startet **niemals automatisch**. Er startet erst, wenn der Benutzer beim Pfiff des Schiedsrichters **Start** betätigt. Ein Spielblock bleibt auch nach 00:00 aktiv (4.11).

**Einstieg in ein laufendes Spiel** (z. B. Plan erst während eines Spiels geladen, Turnier zurückgesetzt): Die Spieldauer bleibt wie geplant (z. B. 24:00). Der Zeitnehmer korrigiert die Restzeit auf einen Wert knapp unter dem Stand der Tafel (z. B. 17:30) und drückt **Start** genau in dem Moment, in dem die Tafel **auf** diesen Wert springt. Die Buzzer-Marken bleiben am Raster der Spieldauer (5.5). Die Oberfläche gibt diesen Hinweis, sobald die Restzeit im Status `stopped` von der Spieldauer abweicht.

### 4.5 Nächster Block

Die Funktion **„Nächster Block“** beendet den bisherigen Durchlauf, schreibt ihn fest und aktiviert den in der Reihenfolge folgenden Block:
- Folgeblock ist ein Uhrzeitblock: Countdown läuft sofort (4.3).
- Folgeblock ist ein Spielblock **ohne** bisherigen Durchlauf: neuer Durchlauf nach 4.4, Musik aus.
- Folgeblock ist ein Spielblock **mit** bisherigem Durchlauf (z. B. nach einem Rücksprung): dieselbe Rückfrage „Neu starten / Weitermachen / Abbrechen“ wie beim Sprung (4.6).

**Bestätigung:** Ist der aktive Block ein Spielblock, der gestartet wurde und noch nicht `finished` ist (`running` oder `paused`), muss „Nächster Block“ bestätigt werden. So beendet ein versehentlicher Tipp kein laufendes Spiel. Ist zugleich die Rückfrage „Neu starten / Weitermachen“ nötig, werden beide in **einem** Dialog zusammengefasst.

Beim letzten Block ist die Funktion deaktiviert. Der letzte Block bleibt sichtbar und aktiv. Es gibt keinen automatischen Turnierabschluss; das Turnier wird über „Turnier beenden“ abgeschlossen (4.10).

### 4.6 Springen zu einem Block

Der Benutzer kann jederzeit über die Blockliste zu einem beliebigen Block springen – vorwärts oder rückwärts. Der aktive Block selbst ist kein Sprungziel (dafür: „Block neu starten“, 4.9).

Ablauf:
1. Der Benutzer wählt einen Block in der Liste.
2. **Uhrzeitblock oder Spielblock ohne bisherigen Durchlauf:** Bestätigungsabfrage „Zu Block … springen?“. Läuft oder pausiert gerade ein Spiel, nennt der Dialog dies ausdrücklich („Laufendes Spiel … wird verlassen“).
3. **Spielblock mit bisherigem Durchlauf:** Rückfrage mit drei Möglichkeiten; der Dialog zeigt Spieldauer, Reihenzeit und Restzeit des letzten Durchlaufs an:
   - **Neu starten:** neuer Durchlauf, Status `stopped`, Spieldauer und Reihenzeit des letzten Durchlaufs, Restzeit = Spieldauer, alle Marken offen.
   - **Weitermachen:** neuer Durchlauf, der Spieldauer, Reihenzeit, Restzeit, aktive Blocklaufzeit und die Zustände der Buzzer-Marken aus dem letzten Durchlauf dieses Blocks übernimmt. Status `paused`, bei Restzeit 00:00 `finished`. Der alte Durchlauf bleibt unverändert.
   - **Abbrechen:** keine Änderung.
4. Der bisherige Durchlauf wird festgeschrieben und gespeichert.

Nach einem Sprung läuft ein Spieltimer nie von selbst. Er läuft erst nach **Start** bzw. **Weiter**.

Bei einem Vorwärtssprung werden dazwischenliegende Blöcke ohne Durchlauf als **übersprungen** gekennzeichnet. Die Kennzeichnung entfällt, sobald ein solcher Block einen Durchlauf erhält.

Für die Musik gelten beim Sprung dieselben Regeln wie bei jeder Blockaktivierung (Abschnitt 7).

### 4.7 Rückgängig

Nach **„Nächster Block“**, nach jedem **Sprung** und nach **„Block neu starten“** wird für **10 Sekunden** die Funktion **„Rückgängig“** angeboten. Die verbleibende Frist ist deutlich sichtbar.

Die Frist endet vorzeitig,
- sobald am neuen Durchlauf eine Aktion ausgeführt wird (Start, Pause, Weiter, Zeitkorrektur, Sync, Änderung von Spieldauer oder Reihenzeit, Block neu starten, erneuter Blockwechsel),
- sobald eine Plankorrektur übernommen wird (8.3),
- bei Programmende oder Absturz.

Wirkung von „Rückgängig“:
- Der neue Durchlauf wird vollständig verworfen.
- Der vorherige Durchlauf wird wieder aktiv; seine Festschreibung wird aufgehoben.
- Durch diesen Wechsel gesetzte Übersprungen-Kennzeichnungen werden entfernt.
- **Lief der vorherige Spieltimer zum Zeitpunkt des Wechsels**, läuft er weiter, als wäre nicht gewechselt worden: Die seit dem Wechsel vergangene Zeit wird von der Restzeit abgezogen. Für dabei überschrittene Buzzer-Marken gilt die Nachhol-Regel aus 5.5. Erreicht die Restzeit dabei 00:00, wechselt der Timer ohne Endsignal in `finished`.
- **War der vorherige Spieltimer `stopped`, `paused` oder `finished`**, wird er unverändert in diesem Status wiederhergestellt.
- **War der vorherige Block ein Uhrzeitblock**, läuft dessen Countdown nach der Uhrzeit weiter. Ein in der Zwischenzeit erreichtes 00:00 löst kein Endsignal aus.
- Musik wird durch Rückgängig nicht gestartet. Ist im wiederhergestellten Block keine Musik erlaubt, wird laufende Musik ausgeblendet und gestoppt.

Es gibt nur eine Rückgängig-Stufe. Nach Ablauf der Frist ist ein Zurück nur über einen Sprung (4.6) möglich.

### 4.8 Start, Pause und Weiter (Spielblöcke)

- **Start:** Startet einen Spieltimer im Status `stopped` (beim Pfiff). Der Timer läuft ab dem Moment des Drückens mit der angezeigten Restzeit. Bei Restzeit 00:00 ist Start nicht möglich.
- **Pause:** Hält die Spieluhr an, z. B. wenn die Stadionuhr bei einer Verletzung angehalten wird.
- **Weiter:** Setzt einen pausierten Spieltimer fort.

Während der Pause stehen Restzeit und Buzzer-Fortschaltung still.

### 4.9 Block neu starten (Spielblöcke)

Für den aktiven Spielblock gibt es die Funktion **„Block neu starten“**, z. B. nach einem versehentlichen Start vor dem Bully, nach einem Fehlstart der Tafel oder wenn Spieldauer oder Reihenzeit nach dem Start geändert werden müssen.

- Verfügbar in jedem Timerstatus. In den Status `running` und `paused` ist vor der Ausführung eine Bestätigung erforderlich, da ein versehentlicher Neustart eines laufenden Spiels oft erst nach Ablauf der Rückgängig-Frist auffällt. In `stopped` und `finished` genügt Rückgängig.
- Der bisherige Durchlauf wird festgeschrieben (bzw. verworfen, wenn er nie `running` war, 4.1); es entsteht ein neuer Durchlauf mit Status `stopped`, Spieldauer und Reihenzeit des bisherigen Durchlaufs, Restzeit = Spieldauer und allen Marken offen.
- Spieldauer und Reihenzeit können danach wie gewohnt im Status `stopped` angepasst werden (4.4).
- „Block neu starten“ kann innerhalb von 10 Sekunden rückgängig gemacht werden (4.7).
- Die Funktion liegt räumlich getrennt von der Start/Pause/Weiter-Taste.

### 4.10 Turnier zurücksetzen und Turnier beenden

- **Turnier zurücksetzen** (mit Bestätigung): Verwirft alle Durchläufe und Laufzeitvorgaben des laufenden Turniers und beginnt neu, mit Datumsprüfung und Einstiegsblock nach Uhrzeit (4.2).
  - Unterscheidet sich die Turnierkopie von der Plandatei (ohne Berücksichtigung einer Datumsanpassung aus der Ladeprüfung), fragt derselbe Dialog: **„mit den Korrekturen von heute“** (Turnierkopie) oder **„mit der gespeicherten Plandatei“**. Sonst gibt es keine weitere Frage.
- **Turnier beenden** (mit Bestätigung): Schließt das Turnier ab und löscht seine Durchläufe und Laufzeitdaten. Danach ist kein Plan geladen: Musik ist erlaubt (z. B. zur Siegerehrung), das Gerät darf wieder in den Ruhezustand wechseln, und beim nächsten Programmstart wird nichts wiederhergestellt. Wird derselbe Plan später erneut geladen, beginnt ein neues Turnier.
  - Enthält die Turnierkopie Korrekturen, die noch nicht in der Plandatei stehen, kommt vorher die Speicher-Rückfrage (8.3).

### 4.11 Ablauf bei 00:00 (Spielblöcke)

Erreicht der Spieltimer 00:00, erhält er den Status `finished`, und das Endsignal ertönt (5.7). Der Block bleibt aktiv, es wird kein Folgeblock automatisch aktiviert, und der Timer läuft nicht negativ weiter.

Wird die Restzeit nach 00:00 wieder auf einen positiven Wert korrigiert (z. B. weil der Timer zu früh abgelaufen ist), wechselt der Timer in den Status `paused`. Er läuft erst nach ausdrücklicher Betätigung von **„Weiter“** wieder.

### 4.12 Laufzeitvorgabe für folgende Spiele

Ändert die Turnierleitung während des Turniers die Spieldauer oder Reihenzeit für alle restlichen Spiele (z. B. „ab jetzt 20 Minuten, 90 Sekunden“), stellt der Zeitnehmer dies einmal beim nächsten wartenden Spiel mit „für alle folgenden Spiele übernehmen“ ein (4.4) – getrennt für Spieldauer und Reihenzeit.

- **Geltungsbereich:** Der Spielblock, an dem die Vorgabe gesetzt wird, ist ihr **Ankerblock**. Die Vorgabe gilt für den Ankerblock und für jeden Spielblock, der in Planreihenfolge hinter dem Ankerblock liegt und bei seiner Aktivierung keinen gestarteten Durchlauf hat (4.1) – auch für Spiele, die im Plan abweichende Werte haben. Einzelne Spiele können vor ihrem Start weiterhin abweichend eingestellt werden.
- **Vorrang:** Die Laufzeitvorgabe geht den Werten der Turnierkopie immer vor, auch nach einer Plankorrektur. Die Plankorrektur zeigt bei betroffenen Blöcken deutlich „Vorgabe aktiv – überschreibt Spieldauer/Reihenzeit“.
- Der Plan und damit die Planzeiten bleiben unverändert. Durch verkürzte Spiele gewonnene Zeit wird als Aufholen in der Zeitplanabweichung sichtbar, und die Pausen bis zu den unveränderten Planzeiten werden entsprechend länger.
- Eine aktive Laufzeitvorgabe wird in der Hauptansicht angezeigt (z. B. „Vorgabe: 20 min / 90 s“), mit dem Laufzeitstatus gespeichert und kann jederzeit aufgehoben werden. Danach gelten wieder die Werte des Plans. Stimmen Spieldauer bzw. Reihenzeit eines gerade wartenden Spiels (`stopped`) noch mit der Vorgabe überein, werden sie dabei auf die Planwerte zurückgesetzt; sonst bleiben sie.

## 5. Spieltimer und Signale

### 5.1 Timerstatus und Anzeige (Spielblöcke)

- `stopped`: Noch nicht gestartet (wartet auf den Pfiff).
- `running`: Läuft.
- `paused`: Angehalten.
- `finished`: Restzeit hat 00:00 erreicht.

Die Restzeit wird wie auf der Tafel im Format `MM:SS` angezeigt, auch bei Werten ab 60 Minuten (z. B. `90:00`), und darf nicht negativ werden.

**Rundung:** Die Anzeige wird – wie bei der Stadionuhr – **aufgerundet**. Die Anzeige springt also genau in dem Moment auf einen Wert `X`, in dem die Restzeit exakt `X,000` Sekunden erreicht; 00:00 erscheint genau beim Ablauf.

### 5.2 Zeitkorrektur

Die Restzeit eines Spielblocks kann jederzeit manuell auf den Stand der Stadionuhr korrigiert werden, in allen Status (`stopped`, `running`, `paused`, `finished`).

Relative Korrekturen:
- +1 / −1 Sekunde (auch per Taste, 10.1)
- +10 / −10 Sekunden
- +30 / −30 Sekunden

Zusätzlich gibt es eine **absolute Eingabe** der Restzeit. Zulässig sind Werte von 00:00 bis 180:00.
- Der eingegebene Wert gilt ab dem Moment des **Bestätigens**. Bei laufendem Timer gibt der Benutzer den Wert ein und bestätigt in dem Moment, in dem die Tafel **auf** diesen Wert springt. Die Oberfläche weist darauf hin.

Regeln:
- Zeitkorrekturen verändern ausschließlich die Restzeit, nie die Spieldauer (diese hat im Status `stopped` ein eigenes Eingabefeld, 4.4).
- Eine negative Restzeit ist nicht zulässig; relative Korrekturen werden bei 00:00 begrenzt.
- Im Status `stopped` bleibt der Timer nach einer Korrektur `stopped`, auch bei 00:00 (Start ist dann nicht möglich).
- Eine Korrektur auf 00:00 in `running` oder `paused` versetzt den Timer in `finished`, ohne Endsignal.
- Eine Korrektur auf einen positiven Wert nach `finished` versetzt den Timer in `paused`.
- Zur Wirkung auf die Buzzer siehe 5.5.

### 5.3 Sync (10-Sekunden-Raster)

Für den schnellen Abgleich mit der Stadionuhr gibt es die Funktion **„Sync“** (Schaltfläche und Taste `S`, 10.1):
- Der Benutzer betätigt „Sync“ genau in dem Moment, in dem die Stadionuhr auf einen glatten 10-Sekunden-Wert springt (z. B. 23:50, 23:40 … oder 22:30).
- Es gibt zwei Richtungen, beide setzen die Restzeit exakt auf einen 10-Sekunden-Wert (`X,000`) und berücksichtigen die Reaktionszeit des Zeitnehmers (Toleranz 1 s):
  - **Sync ▼** (Taste `S`, Normalfall – die App wird nach dem Pfiff gestartet und geht nach): rundet ab. Ausgeglichen wird eine App, die bis knapp 9 s hinter oder bis 1 s vor der Tafel liegt. Beispiel: Tafel springt auf 23:50, App zeigt 23:56 → 23:50.
  - **Sync ▲** (`Shift`+`S`, App geht vor, z. B. nach einer zu großen Korrektur): rundet auf. Ausgeglichen wird eine App, die bis knapp 9 s vor oder bis 1 s hinter der Tafel liegt.
  - Größere Abweichungen werden mit den relativen Korrekturen (5.2) ausgeglichen.
  - Frühere Fassung: Sync rundete auf den nächstgelegenen Wert (±5 s). Das scheiterte im Normalfall, wenn die App mehr als 5 s nachging.
- Der erste Abgleich ist damit bereits 10 Sekunden nach dem Pfiff möglich, also lange vor dem ersten Reihenwechsel – auch bei Reihenzeiten wie 90 Sekunden (erste Marke 22:30).
- Sync ist nur im Status `running` verfügbar. In anderen Status und in Uhrzeitblöcken zeigt die Sync-Taste einen optischen Hinweis (z. B. „Sync nur bei laufendem Spiel – erst ‚Weiter‘“), statt nichts zu tun.
- Für überschrittene oder genau getroffene Buzzer-Marken gilt die Nachhol-Regel (5.5).
- Setzt Sync die Restzeit auf 00:00, wechselt der Timer in `finished`, und das Endsignal ertönt.

### 5.4 Reihenwechsel-Buzzer

Reihenwechsel-Buzzer gibt es ausschließlich in Spielblöcken. Maßgeblich ist die **Reihenzeit des Durchlaufs** (4.4). Ist die Reihenzeit „aus“, gibt es keine Buzzer. Zulässiger Bereich: 15 bis 300 Sekunden.

Die Buzzer hängen an **festen Restzeit-Marken**, gezählt von der Spieldauer des Durchlaufs, damit sie synchron zur Stadionuhr ertönen:

`Buzzer-Marke n = Spieldauer − n × Reihenzeit` (für n = 1, 2, …, solange die Marke ≥ 00:00 ist)

Beispiele:
- Spieldauer 24:00, Reihenzeit 60 s → Marken bei 23:00, 22:00, 21:00 … 01:00 und 00:00.
- Spieldauer 24:00, Reihenzeit 90 s → 22:30, 21:00, 19:30 … 01:30, 00:00.
- Spieldauer 20:00 (verkürzt), Reihenzeit 90 s → 18:30, 17:00, 15:30 … 02:00, 00:30.

Ein Buzzer ertönt genau in dem Moment, in dem die Restzeit den Markenwert exakt erreicht, also wenn die Anzeige auf diesen Wert springt (5.1).

Die Marke 00:00 fällt mit dem Endsignal zusammen; dort ertönt nur das Endsignal (5.7).

### 5.5 Verhalten bei Lauf, Pause und Korrektur

Jede Marke ist in einem von drei Zuständen: **offen**, **ertönt** oder **still übersprungen**.

- Ein Buzzer ertönt, wenn die Restzeit **durch Zeitablauf** (Status `running`) eine offene Marke erreicht. Die Marke ist danach **ertönt**.
- Eine ertönte Marke ertönt je Durchlauf **nie ein zweites Mal** – auch nicht, wenn die Restzeit später wieder über sie korrigiert wird.
- **Nachhol-Regel:** Überschreitet die Restzeit im Status `running` durch eine Korrektur nach unten, einen Sync oder ein Rückgängig (4.7) eine oder mehrere offene Marken, gilt:
  - Liegt die zuletzt überschrittene Marke **höchstens 5 Sekunden** über der neuen Restzeit (einschließlich genau getroffen), ertönt der Buzzer **sofort einmal**; die Marke ist danach ertönt.
  - Alle übrigen überschrittenen Marken sind still übersprungen.
  - Es ertönt dabei höchstens ein Buzzer.
- **Korrektur in `stopped`, `paused` oder `finished`:** Überschrittene offene Marken sind still übersprungen (z. B. beim Einstieg in ein laufendes Spiel, 4.4). „Nächster Wechsel“ zeigt damit sofort die richtige Marke. Eine genau getroffene Marke (Restzeit = Markenwert) ist nicht überschritten: Sie bleibt offen und ertönt bei Start bzw. Weiter sofort; „Nächster Wechsel“ zeigt sie mit „in 0:00“.
- **Korrektur nach oben:** Still übersprungene Marken, die wieder unterhalb oder genau auf der neuen Restzeit liegen, werden wieder **offen** und ertönen, wenn die Restzeit sie erreicht. So gehen bei einer zu weit nach unten geratenen und dann zurückgenommenen Korrektur (z. B. Tippfehler 7:30 statt 17:30) keine Buzzer verloren.
- Eine Änderung der Spieldauer (4.4) setzt alle Marken auf offen zurück.
- **Pause:** Restzeit und Buzzer-Fortschaltung stehen still. Bei „Weiter“ geht es an derselben Stelle weiter.
- Nach einer Korrektur sind die Buzzer damit wieder synchron zur Stadionuhr.

### 5.6 Anzeige des nächsten Buzzers

- Angezeigt werden die nächste offene Marke unterhalb der Restzeit und der Countdown dorthin, z. B. „Nächster Wechsel: 18:00 (in 0:42)“.
- `Countdown = aktuelle Restzeit − nächste Marke`
- Bei pausiertem Timer steht der Countdown still.
- Gibt es keine weitere offene Marke (Uhrzeitblock, Reihenzeit „aus“, alle ertönt bzw. übersprungen), wird „–“ angezeigt.

### 5.7 Endsignal

- Das Endsignal ist ein eigener Ton, der sich deutlich vom Reihenwechsel-Buzzer unterscheidet.
- Es ertönt:
  - **in Spielblöcken**, sofern es für den Block eingeschaltet ist (Standard: an, 8), wenn der Spieltimer im Status `running` durch Zeitablauf oder durch Sync 00:00 erreicht. Wird danach Zeit hinzugefügt und läuft die Restzeit erneut auf 00:00, ertönt es erneut. Abschalten ist für Hallen gedacht, deren Stadionuhr bei 00:00 selbst eine Sirene auslöst; der Timer wechselt dann trotzdem in `finished`, die Buzzer-Marken bleiben unberührt.
  - **in Pausenblöcken**, sofern es für den Block eingeschaltet ist (Standard: an, 8), wenn der Countdown bei aktivem Block und laufender App kontinuierlich 00:00 erreicht. Es ertönt einmal; erneut nur, wenn der Countdown durch „Pause anpassen“ (4.3) wieder positiv geworden ist und dann erneut 00:00 erreicht.
- Es ertönt **nicht**:
  - in Penaltyblöcken und in Spiel- bzw. Pausenblöcken mit ausgeschaltetem Endsignal (auch kein optisches Doppel und kein Nachhol-Buzzer bei Sync auf 00:00),
  - bei einer manuellen Korrektur auf 00:00 (z. B. Spielabbruch),
  - bei der Wiederherstellung nach Neustart, nach der Rückkehr aus Standby bzw. Hintergrund,
  - wenn der Countdown durch eine Änderung der Turnierstartzeit, eine Plankorrektur (8.3) oder eine Änderung der Systemuhr über 00:00 springt,
  - beim Aktivieren eines bereits überfälligen Pausenblocks,
  - beim Fortsetzen eines Durchlaufs mit Restzeit 00:00,
  - beim Rückgängigmachen (4.7).

### 5.8 Signalausgabe

- **Optisches Doppel:** Jedes Signal wird zusätzlich auf dem Bildschirm angezeigt (deutliches Aufblinken, für Reihenwechsel und Endsignal unterschiedlich). So fällt ein Ausfall der Tonausgabe sofort auf.
- **Lautstärke:** Die Signale haben eine eigene Lautstärke, unabhängig von der Musik.
- **Standardtöne:** Die App erzeugt die beiden Standardtöne (Reihenwechsel-Buzzer und Endsignal) selbst per Klangsynthese (Web Audio), ohne Tondatei. Sie sind deutlich voneinander unterscheidbar und laut genug für eine Hallenanlage. Es werden keine Tondateien mit der Anwendung ausgeliefert.
- **Signaltöne wählbar:** In den Geräteeinstellungen kann je Signal einer von mehreren eingebauten Klangvarianten oder eine eigene Tondatei gewählt werden, z. B. damit die Signale über die jeweilige Hallenanlage gut hörbar sind. Vorgabe: die beiden Standardtöne.
  - Eine eigene Tondatei wird beim Auswählen in das App-Datenverzeichnis **kopiert**; sie bleibt dadurch verfügbar, auch wenn die Originaldatei verschoben oder gelöscht wird.
  - Wird für beide Signale derselbe Ton gewählt, warnt die App, da Reihenwechsel und Endsignal unterscheidbar sein müssen.
  - Ist ein gewählter Ton nicht lesbar (z. B. beschädigt), verwendet die App den eingebauten Standardton und zeigt eine Warnung.
- **Testton:** Beide Signale können jederzeit probeweise abgespielt werden (z. B. beim Aufbau).
- **Ausgabegerät:** Meldet die Plattform einen Wechsel oder Wegfall des Audio-Ausgabegeräts (z. B. Kabel zur Anlage gezogen), zeigt die App eine deutliche Warnung.
- **Latenz:** Bei Kabelverbindung (1.1) ertönt ein Signal spätestens 100 ms nach Erreichen seines Zeitpunkts. Die Signaltöne werden dafür vorgeladen und im Audiosystem vorausgeplant (11.5). Bei Bluetooth-Ausgabe gibt es keine Genauigkeitszusage.
- **Signal-Vorlauf:** Verzögerungen der Anlage, die das System nicht selbst meldet (z. B. Mischpult, Funkstrecke, HDMI, Bluetooth), gleicht ein einstellbarer Vorlauf aus (Geräteeinstellung, 0–500 ms, Standard 0): Vorausgeplante Signale starten um diesen Wert früher. Das optische Doppel bleibt auf dem Zeitpunkt des Signals. Sofort ausgelöste Signale (z. B. Nachhol-Buzzer) und der Testton spielen ohne Vorlauf. Ändert sich das Ausgabegerät, weist die Warnung darauf hin, den Vorlauf zu prüfen.
- **Latenztest:** In den Einstellungen lässt sich der Vorlauf vorab einstellen: Die App blinkt im festen Takt hart auf und spielt dazu einen kurzen Ton (bzw. wahlweise den Reihenwechsel-Ton alle 3 s) mit dem aktuellen Vorlauf. Der Vorlauf wird am Platz des Zeitnehmers verstellt, bis Ton und Aufblinken zusammenfallen, und mit „Übernehmen“ gespeichert. Der Test ist nur möglich, solange kein Spiel läuft; die Musik ist dabei aus. Ein Mikrofon wird nicht verwendet.

## 6. Zeitplan und Abweichungsanzeige

Die Hauptansicht zeigt mindestens:
- aktuelle lokale Uhrzeit,
- aktiven Block mit Typ und geplantem Start,
- Hauptzeit: Restzeit des Spieltimers bzw. Countdown im Uhrzeitblock,
- bei Spielblöcken: Spieldauer und Reihenzeit des Durchlaufs sowie eine aktive Laufzeitvorgabe,
- nächsten Block und dessen geplanten Start (beim letzten Block: geplantes Turnierende),
- Zeit bis zum nächsten geplanten Blockstart bzw. Turnierende,
- Zeitplanabweichung,
- nächsten Reihenwechsel (bei Spielblöcken).

Countdowns und Zeitspannen nach der Uhrzeit (Countdown im Uhrzeitblock, Zeit bis zum nächsten Block) werden ab 60 Minuten als `H:MM:SS` angezeigt (z. B. in der Vorbereitung). Die Restzeit des Spieltimers bleibt immer `MM:SS` (5.1).

### 6.1 Zeit bis zum nächsten Block

Die Anzeige **„Zeit bis zum nächsten Block“** basiert auf dessen geplanter Startzeit und der aktuellen lokalen Uhrzeit.

Liegt der geplante Startzeitpunkt in der Vergangenheit, wird die Zeit negativ angezeigt und als **„überfällig“** gekennzeichnet. Der Zeitplan wird durch Verzögerungen nicht verschoben.

Ist der aktive Block der letzte Block, werden stattdessen **„Turnierende“**, das geplante Turnierende und die Zeit bis dahin angezeigt – mit derselben Überfällig-Kennzeichnung.

In Uhrzeitblöcken ist diese Zeit identisch mit der Hauptzeit (4.3).

### 6.2 Zeitplanabweichung

**Spielblöcke:**

`Voraussichtliches Blockende = aktuelle lokale Uhrzeit + aktuelle Restzeit`  
`Abweichung = voraussichtliches Blockende − geplantes Blockende`

In den Status `stopped` und `paused` ist das voraussichtliche Blockende eine Projektion unter der Annahme, dass der Timer ab jetzt läuft. Die Anzeige wird dann als **Prognose** gekennzeichnet. Wartet ein Spielblock auf den Pfiff, wächst die Abweichung also sichtbar mit. Ein verkürztes Spiel (4.4, 4.12) zeigt sich als negative Abweichung (Aufholen).

**Uhrzeitblöcke:**

`Abweichung = max(0, aktuelle lokale Uhrzeit − Zielzeitpunkt)`

Zielzeitpunkt ist der geplante Start des nächsten Blocks, beim letzten Block das geplante Turnierende. Solange der Countdown läuft, liegt das Turnier im Plan; danach wächst die Abweichung um die Überfälligkeit.

Interpretation:
- Negative Abweichung: Ablauf liegt vor dem Zeitplan.
- Null: Ablauf liegt im Zeitplan.
- Positive Abweichung: Ablauf liegt hinter dem Zeitplan.

Farbliche Unterstützung: Grün für vor dem Zeitplan, neutral für im Zeitplan, Rot für hinter dem Zeitplan.

### 6.3 Blockliste

Die Blockliste zeigt alle Blöcke mit geplanter Startzeit, Dauer, Typ und Status:
- **geplant** – noch kein Durchlauf,
- **aktiv** – aktueller Block (deutlich hervorgehoben),
- **abgeschlossen** – letzter Durchlauf festgeschrieben; bei Spielblöcken mit Status `finished`,
- **unterbrochen** – Spielblock, dessen letzter Durchlauf vor 00:00 verlassen wurde (Restzeit wird angezeigt),
- **übersprungen** – bei einem Vorwärtssprung ausgelassen; nur Blöcke vor dem aktiven Block können übersprungen sein.

Spielblöcke, die effektiv (nach Plan bzw. Laufzeitvorgabe) keine Reihenzeit haben, werden mit einem Hinweis gekennzeichnet. Ein Eintrag der Liste dient als Sprungziel (4.6).

## 7. Musiksteuerung

Die Anwendung kann lokale Musikdateien wiedergeben. Musik wird ausschließlich manuell gestartet. Es gibt keinen automatischen Musikstart – weder beim Laden, beim Blockwechsel, beim Sprung, beim Rückgängigmachen noch bei der Wiederherstellung.

**Musik darf ausschließlich laufen, wenn:**
- der aktive Block ein Pausenblock ist, **oder**
- kein Turnier läuft (kein Plan geladen, z. B. nach „Turnier beenden“).

Beim Aktivieren eines Spiel- oder Penaltyblocks – egal auf welchem Weg – wird laufende Musik **ausgeblendet** und gestoppt (7.3). Die Musik ist damit bereits aus, wenn auf das Spiel umgeschaltet wird, und nicht erst beim Pfiff.

### 7.1 Musikordner

- Musik wird **nicht** mit der Anwendung ausgeliefert. Der Benutzer wählt einen **Musikordner** auf dem Gerät (über den Ordnerdialog der Plattform).
- Die App zeigt die abspielbaren Titel des Ordners als Liste an (mindestens MP3; weitere Formate, soweit die Plattform sie unterstützt), mit Suche und der Möglichkeit, einen Titel vorzuhören.
- Der gewählte Ordner wird gespeichert und steht nach einem Neustart wieder zur Verfügung. Er kann jederzeit gewechselt werden.
- Die Musikdateien werden nur gelesen, nicht kopiert oder verändert.

### 7.2 Playlist

Es gibt genau **eine Playlist** je Gerät. Sie ist eine Geräteeinstellung (9), gehört nicht zum Turnierplan und bleibt über Turniere hinweg erhalten.

**Bearbeiten** (eigene Ansicht „Musik“, jederzeit erreichbar, auch während eines Spiels – abgespielt wird trotzdem nur, wenn Musik erlaubt ist):
- Titel aus dem Musikordner einzeln oder alle auf einmal hinzufügen; bereits enthaltene Titel sind gekennzeichnet.
- Titel entfernen, Playlist leeren.
- Reihenfolge ändern: per Ziehen und – für Touch – mit „nach oben“ / „nach unten“.
- Anzeige von Anzahl und Gesamtdauer der Titel sowie der Anzahl noch nicht gespielter Titel.
- Anzeige als „Interpret – Titel“ aus den ID3-Tags von MP3-Dateien; ohne Tag und bei anderen Dateiarten der Dateiname. Die Titelliste des Musikordners zeigt immer Dateinamen. Kennung eines Titels bleibt der Dateiname (Export, Import).
- Während der Bearbeitung bleiben Pausen-Countdown und laufender Titel in einer Leiste sichtbar.

**Export und Import:**
- Die Playlist kann als Datei exportiert und auf einem anderen Gerät importiert werden.
- Titel werden darin **relativ zum Musikordner** gespeichert. Auf dem Zielgerät werden sie im dortigen Musikordner gesucht; nicht gefundene Titel werden beim Import aufgelistet und übersprungen.
- Ein Import ersetzt die bestehende Playlist nach Bestätigung.

**Titel nicht mehr vorhanden:** Fehlt ein Titel der Playlist im Musikordner, wird er in der Playlist gekennzeichnet und beim Abspielen übersprungen.

### 7.3 Wiedergabe

Bedienung:
- Wiedergabe starten, pausieren und stoppen; vorheriger und nächster Titel,
- Anzeige des laufenden Titels mit Spielzeit sowie des folgenden Titels,
- Lautstärke einstellen (unabhängig von der Lautstärke der Signale, 5.8),
- **Zufallswiedergabe** an/aus,
- **Wiederholen** an/aus: Am Ende der Playlist beginnt sie von vorn (bei Zufall: neu gemischt).

Ablauf:
- Nach dem Ende eines Titels wird der nächste Titel der Playlist abgespielt, solange Musik erlaubt ist. Das gilt nicht als automatischer Musikstart, da die Wiedergabe zuvor manuell gestartet wurde. Ohne „Wiederholen“ endet die Wiedergabe nach dem letzten Titel.
- **Zufall ohne Wiederholung:** Bei Zufallswiedergabe läuft jeder Titel der Playlist einmal, bevor sich ein Titel wiederholt.
- **Fortsetzen:** Wird die Musik gestoppt (manuell oder beim Umschalten auf ein Spiel), merkt sich die App die Position in der Playlist. Der nächste Start – z. B. in der nächsten Pause – setzt mit dem **nächsten** Titel fort. Bei Zufall werden bereits gespielte Titel nicht wiederholt, bis alle einmal gelaufen sind. Die Position bleibt auch über einen Neustart der App erhalten. „Von vorn beginnen“ setzt Position und Zufallsreihenfolge zurück.
- **Ausblenden:** Beim Umschalten auf einen Spiel- oder Penaltyblock wird die Musik in ca. 1,5 s ausgeblendet und dann gestoppt. Die Dauer ist in den Geräteeinstellungen anpassbar (0 = sofort). Auch „Stopp“ blendet aus. Beim Wechsel der App in den Hintergrund (Android) wird sofort gestoppt.
- **Ducking:** Ertönt ein Signal (z. B. das Endsignal am Pausenende oder ein Testton), während Musik läuft, wird die Musik für die Dauer des Signals deutlich leiser und danach wieder auf die eingestellte Lautstärke geführt.

Die Musikwiedergabe darf Timer und Signale nicht beeinträchtigen.

Unter Android wird die Musik gestoppt, wenn die App in den Hintergrund wechselt (9.2).

## 8. Datenmodell und Turnierpläne

Turnierpläne werden in einem strukturierten JSON-Format gespeichert. Sie werden im Tool erstellt und bearbeitet (8.2) und können als Datei exportiert und importiert werden. Das konkrete Dateiformat ist noch nicht endgültig und wird mit dem Planeditor festgelegt; das folgende Beispiel zeigt den Inhalt.

Begriffe:
- Ein Plan wird im Editor **geöffnet**, um ihn zu bearbeiten.
- In der Hauptansicht wird er **geladen**, um damit ein Turnier durchzuführen (4.2).
- Das laufende Turnier arbeitet mit der **Turnierkopie** des Plans (8.3).

Beispiel eines Plans:

```json
{
  "formatVersion": 1,
  "name": "Beispielturnier",
  "plannedStart": "2026-11-21T10:00",
  "defaultGameMinutes": 24,
  "defaultIntervalSeconds": 60,
  "blocks": [
    { "id": "prep",   "name": "Vorbereitung",    "type": "pause",   "durationMinutes": 75 },
    { "id": "game-1", "name": "Spiel 1",         "type": "normal",  "durationMinutes": 24, "intervalSeconds": 60 },
    { "id": "pause-1","name": "Pause",           "type": "pause",   "durationMinutes": 5 },
    { "id": "game-2", "name": "Spiel 2",         "type": "normal",  "durationMinutes": 24, "intervalSeconds": 60 },
    { "id": "pause-2","name": "Pause",           "type": "pause",   "durationMinutes": 20 },
    { "id": "game-3", "name": "Spiel 3",         "type": "normal",  "durationMinutes": 24, "intervalSeconds": 60, "fixedStart": "12:30" },
    { "id": "penalty","name": "Penaltyschießen", "type": "penalty", "durationMinutes": 15 },
    { "id": "teardown","name": "Abbau",          "type": "pause",   "durationMinutes": 23, "endSignal": false }
  ]
}
```

Im Beispiel beginnt „Spiel 3“ fest um 12:30 statt im Anschluss um 12:28. Die „Pause“ davor reicht deshalb bis 12:30 und dauert 22 Minuten; die eingetragenen 20 Minuten haben keine Bedeutung (3.2). Am Ende des Abbaus ertönt kein Endsignal.

Felder des Plans:

| Feld | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `formatVersion` | Ganze Zahl | Ja | Version des Dateiformats, derzeit `1` |
| `name` | String | Ja | Anzeigename des Turniers |
| `plannedStart` | String | Ja | Turnierstart, lokale Zeit im Format `YYYY-MM-DDTHH:MM` |
| `defaultGameMinutes` | Ganze Zahl | Nein | Standard-Spieldauer für neue Spielblöcke (1–180); fehlend gilt 24 |
| `defaultIntervalSeconds` | Ganze Zahl oder `null` | Nein | Standard-Reihenzeit für neue Spielblöcke (15–300 oder `null` = aus); fehlend gilt 60 |
| `defaultGameEndSignal` | Boolean | Nein | Standard-Endsignal für neue Spielblöcke; fehlend gilt `true` |
| `blocks` | Array | Ja | Blöcke in Ablaufreihenfolge (mindestens ein Block) |

Die Standardwerte sind Vorgaben für den Editor (8.2). Maßgeblich für den Ablauf sind immer die Werte am einzelnen Block.

Felder eines Blocks:

| Feld | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `id` | String | Ja | Eindeutige Block-ID |
| `name` | String | Ja | Anzeigename |
| `type` | String | Ja | `normal`, `pause` oder `penalty` |
| `durationMinutes` | Ganze Zahl | Ja | Geplante Dauer in Minuten (bei `normal`: geplante Spieldauer). Bei einem Uhrzeitblock vor einem Block mit fester Uhrzeit ohne Bedeutung, die Dauer ergibt sich (3.2) |
| `intervalSeconds` | Ganze Zahl oder `null` | Nein | Reihenzeit (nur `normal`); fehlend gilt als `null` = aus |
| `fixedStart` | String oder `null` | Nein | Feste Startzeit `HH:MM` am Turniertag; fehlend = im Anschluss an den Vorgänger |
| `endSignal` | Boolean | Nein | Nur `normal` und `pause`: Endsignal bei 00:00; fehlend gilt `true` |

Die Reihenfolge der Blöcke ist die Reihenfolge im Array. Unbekannte Zusatzfelder werden ignoriert.

Validierung – **Fehler** (Plan kann gespeichert, aber nicht geladen werden):
- `formatVersion` fehlt oder wird nicht unterstützt.
- `name` fehlt oder ist leer.
- `plannedStart` fehlt oder ist kein gültiges Datum mit Uhrzeit.
- `blocks` fehlt oder ist leer.
- Block-IDs fehlen, sind leer oder nicht eindeutig.
- Pflichtfelder eines Blocks fehlen; Blocktyp ist ungültig.
- `durationMinutes` ist keine ganze Zahl von 1 bis 180 (nicht geprüft bei einem Uhrzeitblock vor einem Block mit fester Uhrzeit; seine Dauer ergibt sich und darf auch über 180 Minuten liegen).
- `intervalSeconds` ist bei `pause` oder `penalty` gesetzt (ungleich `null`).
- `intervalSeconds` ist bei `normal` gesetzt, aber keine ganze Zahl von 15 bis 300.
- `endSignal` ist bei `penalty` gesetzt oder bei `normal` bzw. `pause` kein Boolean.
- `defaultGameMinutes` bzw. `defaultIntervalSeconds` sind gesetzt, aber außerhalb ihres Bereichs; `defaultGameEndSignal` ist gesetzt, aber kein Boolean.
- `fixedStart` ist keine gültige Uhrzeit, liegt vor dem Turnierstart oder ist beim ersten Block gesetzt.
- Das geplante Turnierende liegt nach Mitternacht des Turniertags.

Validierung – **Warnungen** (Plan kann geladen werden):
- Ein Block mit fester Uhrzeit beginnt, bevor sein Vorgänger geplant endet (Überschneidung). Bei einem Uhrzeitblock als Vorgänger ist das der Fall, wenn die feste Uhrzeit vor dessen Beginn liegt.
- Ein Uhrzeitblock vor einem Block mit fester Uhrzeit dauert 0 Minuten, weil die feste Uhrzeit genau auf seinen Beginn fällt.
- Lücken zwischen Blöcken werden als Hinweis angezeigt. Vor einem Block mit fester Uhrzeit entsteht eine Lücke nur nach einem Spielblock.
- Ein Spielblock hat keine Reihenzeit (Hinweis, da das Spiel dann ohne Buzzer läuft).

Im laufenden Turnier gelten zeitliche Konflikte (feste Uhrzeit vor dem Turnierstart, Überschneidungen) nur als Warnung (3.2, 8.3). Ein geplantes Turnierende nach Mitternacht bleibt auch dort ein Fehler.

### 8.1 Ablage, Import und mitgelieferte Pläne

- Pläne liegen als JSON-Dateien im App-Datenverzeichnis (9).
- Über **Export** und **Import** (Dateidialog) lassen sich Pläne zwischen Geräten austauschen, z. B. vom Laptop zum Tablet.
- Beim Import werden nur Dateien abgelehnt, die nicht als Plan lesbar sind (kein gültiges JSON, Grundstruktur fehlt). Pläne mit Validierungsfehlern werden importiert und als fehlerhaft gekennzeichnet.
- Existiert bereits ein Plan mit gleichem Namen, fragt die App: **Umbenennen** (Standard), Überschreiben oder Abbrechen.
- Ein Beispielplan wird mitgeliefert und beim ersten Start in das App-Datenverzeichnis kopiert, sofern dort noch keine Pläne liegen. Vorhandene Pläne des Benutzers werden nie überschrieben.

### 8.2 Planeditor

Der Planeditor ermöglicht es, einen Turnierplan am Vortag vollständig im Tool zu erstellen.

Funktionen:
- Neuen Plan anlegen, vorhandenen Plan öffnen, bearbeiten, unter neuem Namen speichern, löschen.
- Turnierangaben: Name, Datum, Startzeit, **Standard-Spieldauer**, **Standard-Reihenzeit** und **Standard-Endsignal** der Spielblöcke (bei einem neuen Plan vorbelegt mit 24 min, 60 s und an).
- Blöcke hinzufügen, löschen, duplizieren und in der Reihenfolge verschieben.
- Je Block: Name, Typ, Dauer in Minuten, Reihenzeit (nur bei `normal`, optional), Endsignal an/aus (bei `normal` und `pause`) und Beginn („im Anschluss“ oder „feste Uhrzeit“).
- Bei einem Uhrzeitblock vor einem Block mit fester Uhrzeit zeigt der Editor statt des Dauerfelds das Ende und die sich ergebende Dauer („bis 12:30 (22 min)“, 3.2). Wird der Folgeblock wieder auf „im Anschluss“ gestellt, übernimmt der Uhrzeitblock diese Dauer, damit sich der Zeitplan nicht verschiebt (außer der Block ist in der Plankorrektur gesperrt).
- Wird ein Block auf „feste Uhrzeit“ umgestellt, ist sein bisher geplanter Beginn vorbelegt.
- Neue Spielblöcke übernehmen beim Anlegen die Standardwerte. Wird ein Block auf den Typ `normal` umgestellt, erhält er ebenfalls die Standardwerte. Danach kann jeder Block abweichend eingestellt werden.
- Funktion „Standardwerte auf alle Spielblöcke anwenden“ (mit Bestätigung): Die App listet vorher die Spielblöcke mit abweichenden Werten auf, die dabei überschrieben würden.
- Die geplanten Start- und Endzeiten aller Blöcke werden beim Bearbeiten sofort als Uhrzeiten angezeigt. Ändert sich eine Dauer, verschieben sich alle folgenden Blöcke ohne feste Uhrzeit.
- Fehler, Warnungen und Hinweise werden direkt am betroffenen Block angezeigt.
- Block-IDs werden vom Editor automatisch vergeben.
- Speichern ist immer möglich; ein fehlerhafter Plan lässt sich nicht laden.
- Der Editor ist mit Touch und mit Tastatur bedienbar.

### 8.3 Turnierkopie und Plankorrektur während des Turniers

Ein laufendes Turnier arbeitet mit der **Turnierkopie** des geladenen Plans. Sie enthält auch eine zur Laufzeit geänderte Startzeit und verschobene feste Uhrzeiten (3.2).

**Bearbeiten:** Wird während eines Turniers der geladene Plan im Editor geöffnet, öffnet der Editor die Turnierkopie – nicht die Plandatei. Andere Pläne werden normal bearbeitet; sie können nicht in das laufende Turnier übernommen werden.

**Bedienbarkeit während der Korrektur:** Solange ein Turnier läuft, bleiben Hauptzeit, Start/Pause/Weiter-Taste, Sync und die Signale auch im Editor sichtbar und bedienbar (z. B. als feste Leiste). Die festen Tasten (10.1) wirken, außer wenn gerade ein Freitextfeld den Fokus hat.

**Übernehmen:** Korrekturen an der Turnierkopie werden mit **„In laufendes Turnier übernehmen“** wirksam. Es gibt genau eine Bestätigung; ändert sich dabei die Startzeit-Uhrzeit und gibt es feste Uhrzeiten, enthält sie die Frage zum Mitverschieben (3.2).
- Änderbar sind Name und Startzeit des Turniers sowie alle Blöcke ohne gestarteten Durchlauf, die nicht aktiv sind: Dauer, Typ, Reihenzeit, Endsignal, Name und Beginn. Standardwerte sind im Korrekturmodus ausgeblendet; für alle folgenden Spiele dient die Laufzeitvorgabe (4.12).
- Neue Blöcke können nur **hinter** dem aktiven Block eingefügt werden; Blöcke können nur innerhalb des Bereichs hinter dem aktiven Block verschoben oder dort gelöscht werden.
- Beim **aktiven Uhrzeitblock** ist die Dauer änderbar (in der Regel einfacher über „Pause anpassen“, 4.3). Reicht er bis zur festen Uhrzeit des Folgeblocks (3.2), wird sein Ende über diese Uhrzeit geändert.
- Blöcke mit gestartetem Durchlauf und ein aktiver Spielblock sind gesperrt und bleiben unverändert. Alle bisherigen Durchläufe bleiben erhalten.
- Bei Spielblöcken, für die eine Laufzeitvorgabe gilt, zeigt der Editor „Vorgabe aktiv – überschreibt Spieldauer/Reihenzeit“ (4.12).
- Nach der Übernahme werden die geplanten Zeitpunkte aller Blöcke neu berechnet; die Zeitplanabweichung kann sich dadurch sprunghaft ändern. Spieluhr, Buzzer-Marken und Laufzeitvorgaben bleiben unverändert. Springt ein Countdown dabei über 00:00, ertönt kein Endsignal. Die Kennzeichnung „übersprungen“ wird neu bestimmt (nur Blöcke vor dem aktiven Block, 6.3).
- Die Übernahme beendet eine laufende Rückgängig-Frist (4.7).
- Die Übernahme ist nur möglich, wenn die nicht gesperrten Blöcke und die Turnierangaben fehlerfrei sind. Zeitliche Konflikte sind Warnungen; ein Turnierende nach Mitternacht ist ein Fehler. Fehler in gesperrten Blöcken blockieren die Übernahme nicht.

**Plandatei:** „Übernehmen“ ändert nur die Turnierkopie. Während des Turniers wird die Plandatei nicht verändert. Enthält die Kopie Korrekturen, die noch nicht in der Plandatei stehen (eine Datumsanpassung aus der Ladeprüfung zählt nicht dazu), kommt bei „Turnier beenden“ (4.10) und bei „Neu beginnen“ (4.2) genau eine **Speicher-Rückfrage**:
- Die Kopie wird vorher geprüft. Ist sie als Plandatei fehlerfrei, kann sie gespeichert werden („Korrekturen in Plandatei speichern / verwerfen“). Das Datum wird dabei nur übernommen, wenn es in der Plankorrektur geändert wurde.
- Wäre sie als Plandatei fehlerhaft (z. B. feste Uhrzeit vor dem Turnierstart), meldet die App: „Speichern nicht möglich: ‹Konflikte›“ mit der Wahl **„Korrekturen verwerfen und fortfahren“** oder **„Abbrechen“**.

**Plandatei nicht mehr vorhanden:** Wird die Plandatei des laufenden Turniers gelöscht, umbenannt oder durch einen Import ersetzt, läuft das Turnier mit der Turnierkopie unverändert weiter. Löschen und Überschreiben dieser Datei sind nur nach einer Warnung möglich. Fehlt die Plandatei bei „Neu beginnen“ oder „Turnier zurücksetzen“, wird die Turnierkopie verwendet und ein Hinweis angezeigt; bei der Speicher-Rückfrage wird die Datei neu angelegt.

## 9. Speicherung und Wiederherstellung

Alle Daten liegen im plattformüblichen App-Datenverzeichnis (Electron: `userData`; Android: privater App-Speicher), nicht im Programmverzeichnis. Turnierpläne werden als JSON-Dateien abgelegt, Laufzeitdaten in SQLite. Das Datenbankschema ist für alle Plattformen identisch.

Zu speichernde Laufzeitinformationen des laufenden Turniers:
- Verweis auf die Plandatei und die Turnierkopie (einschließlich Startzeit, verschobener fester Uhrzeiten und übernommener Korrekturen) sowie die Kennzeichnung, ob die Kopie nicht gespeicherte Korrekturen enthält,
- aktiver Block und aktiver Durchlauf,
- alle Durchläufe mit Block-ID, laufender Nummer, Art (neu / fortgesetzt), Beginn und Ende der Aktivierung, sowie bei Spielblöcken Spieldauer, Reihenzeit, Status, Restzeit, aktive Blocklaufzeit und der Zustand jeder Buzzer-Marke (offen / ertönt / still übersprungen); dazu Festschreibung (ja/nein) und deren Zeitpunkt,
- eine aktive Laufzeitvorgabe (4.12) mit Ankerblock,
- als übersprungen gekennzeichnete Blöcke,
- Datum und Uhrzeit der letzten Speicherung.

Beim Zurücksetzen und Beenden eines Turniers werden Durchläufe und Laufzeitdaten gelöscht (4.10).

**Geräteeinstellungen** werden getrennt vom Turnier gespeichert und bleiben beim Zurücksetzen oder Beenden eines Turniers erhalten: gewählter Musikordner, Playlist mit Wiedergabeposition und Zufallsreihenfolge, Zufall/Wiederholen, Ausblenddauer, Lautstärke der Musik, Lautstärke der Signale, gewählte Signaltöne, eigenes Logo.

Der Zustand wird bei jeder relevanten Zustandsänderung gespeichert. Während ein Spieltimer läuft, erfolgt zusätzlich mindestens einmal pro Sekunde eine Speicherung.

Beim Blockwechsel wird der beendete Durchlauf festgeschrieben und gespeichert. Festgeschriebene Durchläufe werden nicht mehr verändert (Ausnahme: Rückgängig, 4.7). Die Rückgängig-Frist selbst wird nicht gespeichert.

### 9.1 Wiederherstellung nach Programmneustart

Beim Neustart wird ein laufendes Turnier wiederhergestellt. Stammt der Stand von einem anderen Kalendertag, wird vorher gefragt (4.2).

- Ein zuvor laufender Spieltimer wird als `paused` wiederhergestellt. Die Zeit, in der die Anwendung geschlossen war, wird nicht angerechnet. Die App zeigt die Dauer der Unterbrechung an (z. B. „Unterbrechung: 1:02“).
- Ablauf für den Zeitnehmer: **„Weiter“** drücken, sobald er bereit ist, dann per **Sync** oder Korrektur auf die Stadionuhr abgleichen. Für dabei überschrittene Marken gilt die Nachhol-Regel (5.5). Die Oberfläche zeigt diesen Ablauf als Hinweis an.
- Ein aktiver Uhrzeitblock zeigt wieder den Countdown nach der Uhrzeit.
- Verbrauchte Buzzer-Marken ertönen nicht erneut. Es gibt kein Endsignal, keinen automatischen Blockwechsel und keinen automatischen Musikstart.
- Eine zuvor laufende Rückgängig-Frist ist verfallen.

### 9.2 Standby, Hintergrund und Wachhalten

**Wachhalten:** Solange ein Turnier läuft, verhindert die App, dass System und Bildschirm in den Ruhezustand wechseln (Electron: `powerSaveBlocker`; Android: Keep-Awake).

**Windows und Linux:**
- Systemereignisse werden über Electron `powerMonitor` erkannt.
- Beim Wechsel in Standby oder Ruhezustand wird ein laufender Spieltimer automatisch pausiert und der Zustand gespeichert.
- Nach dem Aufwachen bleibt der Spieltimer pausiert. Der Benutzer muss ausdrücklich **„Weiter“** betätigen und dann abgleichen (wie 9.1).
- Ein minimiertes oder verdecktes Fenster pausiert den Timer nicht; Timer und Signale laufen weiter. Die Hintergrund-Drosselung des Fensters ist deaktiviert.

**Android:**
- Wechselt die App in den Hintergrund (Home-Taste, App-Wechsel, Bildschirm aus, eingehender Anruf o. Ä.), wird ein laufender Spieltimer automatisch pausiert, laufende Musik gestoppt und der Zustand gespeichert.
- Bei Rückkehr in den Vordergrund bleibt der Spieltimer pausiert. Der Benutzer muss ausdrücklich **„Weiter“** betätigen und dann abgleichen (wie 9.1).
- Begründung: Android drosselt Anwendungen im Hintergrund; Timer und Signale wären dort nicht zuverlässig.

Uhrzeitblöcke sind von Standby und Hintergrund nicht betroffen, da ihr Countdown auf der Uhrzeit beruht. Ein währenddessen erreichtes 00:00 löst kein Endsignal aus (5.7).

## 10. Benutzeroberfläche

Die Benutzeroberfläche ist für den Einsatz am Zeitnehmertisch ausgelegt. Der Benutzer schaut überwiegend auf die Stadionuhr und das Spiel; die wichtigsten Informationen müssen aus einiger Entfernung lesbar und die wichtigsten Funktionen ohne Blick auf den Bildschirm auslösbar sein (Tastatur, 10.1).

Die Hauptansicht enthält:
- „Turniermanager“, Turniername und ggf. eigenes Logo (10.2),
- deutlich hervorgehobenen Blocknamen,
- große Hauptzeit (Restzeit bzw. Countdown),
- eine große Taste: bei Spielblöcken Start/Pause/Weiter, bei Uhrzeitblöcken „Weiter zu: ‹nächster Block›“ (4.3),
- Sync-Tasten ▼ und ▲ (bei laufendem Spieltimer; ▼ groß, ▲ schmaler daneben, 5.3),
- Zeitkorrektur (relativ und absolut),
- bei wartendem Spielblock (`stopped`): Spieldauer (Zeitfeld mit Stepper), Auswahl der Reihenzeit und je Wert die Option „für alle folgenden Spiele übernehmen“,
- bei Uhrzeitblöcken: „Pause anpassen“ mit „+5 min“, „−5 min“ und „Ende auf HH:MM setzen“ (4.3),
- Anzeige von Spieldauer, Reihenzeit und ggf. aktiver Laufzeitvorgabe (mit „Vorgabe aufheben“),
- Funktion „Nächster Block“,
- Funktion „Block neu starten“ (bei Spielblöcken),
- Funktion „Rückgängig“ mit sichtbarer Restfrist (nur während der Frist),
- aktuelle Uhrzeit,
- Zeit bis zum nächsten Block bzw. Turnierende,
- Zeitplanabweichung,
- nächsten Reihenwechsel,
- Blockliste mit Status und Sprungfunktion,
- Zugang zur Plankorrektur (8.3), über die auch die Turnierstartzeit geändert wird (3.2),
- Funktionen „Turnier zurücksetzen“ und „Turnier beenden“,
- Musiksteuerung mit Zufall und Wiederholen (Wiedergabe nur bei Pausenblöcken bzw. ohne laufendes Turnier) und Zugang zur Ansicht „Musik“ zum Bearbeiten der Playlist (7.2),
- Geräteeinstellungen: Lautstärke und Auswahl der Signaltöne, Testton, Signal-Vorlauf mit Latenztest (5.8), Musikordner.

Die aktive Blocklaufzeit wird **nicht** angezeigt.

Folgende Zustände müssen eindeutig unterscheidbar sein: Pausenblock, Penaltyblock, Spielblock wartet auf Pfiff (`stopped`, ggf. mit abweichender Restzeit), läuft, pausiert, abgelaufen, überfällig sowie Prognose-Anzeigen.

Die Oberfläche muss auf Laptop-Bildschirmen sowie auf Tablets im Quer- und Hochformat nutzbar sein.

**Messbare Mindestanforderungen:**
- Unterstützte Bildschirmgrößen: Laptop bzw. PC ab **1280 × 720** Pixel Fensterfläche, Tablet ab ca. **10 Zoll** (Quer- und Hochformat). Auf Smartphones (Android) zeigt die App dieselbe Oberfläche gleichmäßig verkleinert (logisch 720 Pixel Bildschirmhöhe), nur als Notbehelf: Die Mindestgrößen gelten dort nicht in wirklichen Maßen.
- Hauptzeit: Ziffernhöhe mindestens 20 % der Fensterhöhe **im Querformat** (Anzeige „MM:SS“). Im Hochformat ist die Hauptzeit so groß, wie die Fensterbreite es zulässt (bei 10-Zoll-Tablets ca. 15 %). Lange Anzeigen (Countdown ab 1 Stunde, Spieldauer ab 100 Minuten) dürfen kleiner sein, damit die Ansicht beim Wechsel auf „MM:SS“ nicht umspringt.
- Start/Pause/Weiter-Taste: mindestens 25 % der Fensterbreite und mindestens 120 px hoch.
- Alle übrigen Bedienelemente: mindestens 64 × 64 px Trefferfläche.

### 10.1 Bedienung und Tastatur

- **Start/Pause/Weiter** ist eine einzige, sehr große Taste, deren Beschriftung und Farbe dem jeweiligen Zustand entspricht. Im Uhrzeitblock zeigt dieselbe Fläche „Weiter zu: ‹nächster Block›“ (4.3).
- „Nächster Block“ und „Block neu starten“ liegen räumlich getrennt von der Start/Pause/Weiter-Taste, um Fehlbedienungen zu vermeiden.
- **Meldungen:** Ungefragt erscheinende Meldungen (z. B. Warnung zum Ausgabegerät, fehlende Tondatei) sind nie modal, sondern erscheinen als Banner; sie blockieren weder Tasten noch Schaltflächen.
- **Dialoge:** In Dialogen liegt der Fokus immer auf der sicheren Option (Abbrechen bzw. „nichts ändern“). Enter löst die fokussierte Schaltfläche aus, Escape bedeutet Abbrechen.

**Feste Tastenbelegung** (auf Geräten mit Tastatur):

| Taste | Funktion |
|---|---|
| Leertaste | Start / Pause / Weiter |
| `S` (auch `s`, unabhängig von der Feststelltaste) | Sync ▼ (App geht nach) |
| `Shift` + `S` | Sync ▲ (App geht vor) |
| `↑` / `↓` | Restzeit +1 s / −1 s |
| `Shift` + `↑` / `↓` | Restzeit +10 s / −10 s |

Für alle belegten Tasten gilt:
- Sie lösen **immer** ihre feste Funktion aus, unabhängig davon, welches Bedienelement zuletzt angeklickt wurde. Schaltflächen behalten nach einem Klick keinen Tastaturfokus; die Tasten scrollen weder Blockliste noch andere Bereiche.
- **Zeitfelder** (Spieldauer, absolute Restzeit, Uhrzeiten) nehmen weder Leerzeichen noch `S` noch Pfeiltasten auf; dort behalten die Tasten ihre feste Funktion. Die Pfeiltasten wirken also immer auf die Restzeit, auch wenn das Spieldauerfeld den Fokus hat; die Spieldauer ändert man per Eingabe oder Stepper. Zeitfelder sind Textfelder mit Zifferneingabe (keine Zahlenfelder, die auf Pfeiltasten oder Mausrad reagieren). Nach Enter geben sie den Fokus ab.
- Die Tasten wirken nicht, solange ein **Freitextfeld** (z. B. Namen im Editor) den Fokus hat oder ein Dialog geöffnet ist.
- Gedrückt gehaltene Tasten (Tastenwiederholung) werden ignoriert; nur das erste Drücken zählt.
- Ist die Funktion im aktuellen Zustand nicht verfügbar, zeigt die App einen deutlichen **optischen Hinweis** statt still nichts zu tun, z. B.:
  - Leertaste im Uhrzeitblock oder bei `finished`: „Kein Spiel aktiv – erst ‚Weiter zu …‘ / ‚Nächster Block‘“,
  - Leertaste bei `stopped` mit Restzeit 00:00: „Restzeit 00:00 – erst Spieldauer oder Restzeit einstellen“,
  - `S` bzw. `Shift`+`S` außerhalb von `running`: „Sync nur bei laufendem Spiel“.

### 10.2 Eigenes Logo (optional)

- In den Geräteeinstellungen kann ein eigenes Bild (PNG, JPG oder SVG) als Logo gewählt werden, z. B. das Logo des ausrichtenden Vereins. Es wird beim Auswählen in das App-Datenverzeichnis kopiert und in der Kopfzeile der Hauptansicht und im Planeditor angezeigt.
- Ohne eigenes Logo zeigt die Kopfzeile nur „Turniermanager“ und den Turniernamen.
- Das App-Symbol ist neutral (ohne Vereinsbezug) und wird mit der Anwendung entwickelt; es muss für Windows mindestens 256 × 256 und für Android 512 × 512 Pixel bereitstehen.

### 10.3 Einsatz-Checkliste und Kurzanleitung

**Checkliste in der App:** Beim Laden eines Plans (und jederzeit über das Menü) bietet die App eine kurze Aufbau-Checkliste an. Sie kann abgehakt oder übersprungen werden und blockiert nichts. Inhalte:
- Netzteil angeschlossen,
- Audio per Kabel mit der Lautsprecheranlage verbunden (1.1),
- Testton beider Signale abgespielt, Signal- und Musiklautstärke eingestellt (5.8),
- Musikordner und Playlist bereit (7),
- Windows: Updates pausiert, Benachrichtigungen aus („Nicht stören“), keine anderen Programme mit Ton im Vordergrund,
- Android: „Nicht stören“ bzw. Flugmodus aktiv, da ein eingehender Anruf die App in den Hintergrund schickt und den Spieltimer pausiert (9.2),
- Plan geladen, Datum und Startzeit geprüft (4.2),
- Sync an der Stadionuhr einmal geübt (5.3).

Der Haken-Stand gilt nur für das laufende Turnier; die Checkliste kann je Gerät dauerhaft ausgeblendet werden.

**Kurzanleitung:** Zusätzlich gehört eine einseitige, druckbare Kurzanleitung für Zeitnehmer zur Dokumentation des Projekts (Aufbau, Ablauf eines Spiels mit Start, Sync, Korrektur und Pause, Verhalten bei Fehlbedienung und Absturz).

## 11. Technische Architektur

| Bereich | Technologie |
|---|---|
| Gemeinsamer Kern und Oberfläche | HTML, CSS, Vanilla JavaScript |
| Desktop-Hülle (Windows, Linux) | Electron |
| Mobile Hülle (Android) | Capacitor |
| Spieluhr | JavaScript mit monotoner Zeitquelle |
| Laufzeitpersistenz | SQLite als Dokumentspeicher (Desktop: eingebautes `node:sqlite` im Electron-Hauptprozess; Android: Capacitor-SQLite-Plugin) |
| Turnierpläne | JSON |
| Musik | HTML Audio API |
| Signaltöne | Web Audio API, vorgeladen und vorausgeplant |
| Module | ES-Module ohne Bundler |
| Tests | `node:test` (Kern), Browser-E2E gegen Speicher-Adapter, Electron-Smoke-Test, manuelle Android-Checkliste |
| Builds | electron-builder (Windows, Linux); Capacitor + Gradle (Android) |

### 11.1 Schichten

1. **Kern:** Spieluhr, Buzzer-Marken, Endsignal-Logik, Zeitplanberechnung, Einstiegsblock, Planvalidierung, Turnierkopie und Plankorrektur, Laufzeitvorgaben, Durchläufe und Zustandsautomat. Ohne Abhängigkeit von Electron, Capacitor oder DOM; unter Node testbar.
2. **Oberfläche:** Hauptansicht und Planeditor in HTML, CSS, JavaScript – für alle Plattformen identisch.
3. **Plattformschicht:** eine einheitliche Schnittstelle mit je einer Implementierung für Electron und Capacitor sowie einer Speicher-Implementierung (`memory`) für Entwicklung im Browser und Tests.

Die Oberfläche greift ausschließlich über die Plattformschnittstelle auf Betriebssystemfunktionen zu. Die Schnittstelle umfasst mindestens:
- Pläne auflisten, laden, speichern, löschen, importieren und exportieren,
- Laufzeitstatus speichern, laden und löschen,
- Geräteeinstellungen speichern und laden,
- Musikordner auswählen, dessen Titel auflisten, vorhören und abspielbar machen; Playlist exportieren und importieren,
- eigene Signaltondateien und ein eigenes Logo auswählen, in das App-Datenverzeichnis kopieren und nutzbar machen,
- technisches Fehlerprotokoll schreiben (11.5),
- Wachhalten ein- und ausschalten,
- Ereignisse für Standby bzw. Hintergrund und für die Rückkehr,
- Ereignis bei Wechsel des Audio-Ausgabegeräts (soweit die Plattform es liefert).

### 11.2 Sicherheits- und Architekturvorgaben

- Electron: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; Zugriff auf Betriebssystemfunktionen ausschließlich über eine klar definierte Preload-API
- Electron: Hintergrund-Drosselung des Hauptfensters deaktiviert; Audio-Wiedergabe ohne vorherige Nutzergeste erlaubt
- Electron: Inhalte werden über ein eigenes Protokoll (`app://`) statt `file://` geladen; Musik nur über einen auf den gewählten Musikordner beschränkten Zugriff
- Es läuft immer höchstens eine Instanz der Anwendung
- Trennung zwischen Kern, Oberfläche, Plattformschicht und Datenpersistenz
- Keine Netzwerkverbindung als Voraussetzung für den Betrieb

### 11.3 Builds und Auslieferung

| Plattform | Priorität | Format |
|---|---|---|
| Windows 10/11 (x64) | 1 | ZIP mit entpackter Anwendung (empfohlen) und portable EXE |
| Linux (x64) | 2 | Flatpak (empfohlen), `.deb` (Ubuntu/Kubuntu), AppImage und `.tar.gz` |
| Android | 3 | Signierte APK zur direkten Installation |

- Die Auslieferung erfolgt ohne App-Store. Updates werden manuell eingespielt (neues ZIP, Linux-Paket bzw. APK); es gibt kein Auto-Update.
- Die portable EXE entpackt sich bei jedem Start und startete auf dem Entwicklungsgerät wegen des Virenschutzes erst nach über 2 Minuten, das ZIP in wenigen Sekunden. Deshalb ist das ZIP der empfohlene Weg. Die Startzeit auf dem Einsatzgerät wird in Phase 5 gemessen.
- Unter Linux bleibt die Chromium-Sandbox in allen Formaten aktiv (kein `--no-sandbox`). Das `.deb` richtet unter Ubuntu ab 24.04 das nötige AppArmor-Profil selbst ein; das Flatpak läuft in seiner eigenen Sandbox mit einzeln freigegebenen Rechten.
- Build-Umgebung: Windows-Build unter Windows; Linux-Build direkt unter Linux (x64) mit einem Skript, das fehlende Werkzeuge nennt (unter Windows entsteht nur das `.tar.gz`); Android-Build unter Linux (x64) mit Gradle und passendem JDK, ohne Android Studio, ebenfalls mit einem Skript. Die Schritte und die Sicherung des Signaturschlüssels werden dokumentiert.
- Der Build enthält nur Programmdateien, App-Symbol und Beispielplan (die Signaltöne werden erzeugt, 5.8). **Musik ist nie Bestandteil des Builds**; das Verzeichnis `ASSETS/` enthält nur lokales Entwicklungsmaterial und ist weder im Build noch im Repository enthalten (1.2).
- Für Android ist ein eigener Signaturschlüssel erforderlich. Er ist sicher aufzubewahren, da ohne ihn keine Updates einer installierten APK möglich sind.
- Android-Mindestversion: Android 8.0 (API 26) und eine WebView ab Version 120. Ist die WebView älter, zeigt die App einen Hinweis statt der Oberfläche. Die App läuft unter Android im Querformat.
- **Versionierung:** Versionsnummern nach dem Muster `Haupt.Neben.Fehler` (Semantic Versioning, z. B. 1.2.3), für alle Plattformen gleich. Die Version wird in der App unter „Über“ angezeigt. Je Ausgabe gibt es einen Eintrag in einer Änderungsliste (`CHANGELOG.md`). Bei Android wird zusätzlich der interne Versionszähler (`versionCode`) erhöht.

### 11.4 Codequalität

Der Code wird nach den **SOLID-Prinzipien** und dem **Gesetz von Demeter** entwickelt, angewandt auf Vanilla JavaScript ohne Framework:

| Prinzip | Umsetzung im Turniermanager |
|---|---|
| **S** – Single Responsibility | Jedes Modul hat genau eine Aufgabe, z. B. Spieluhr, Buzzer-Marken, Zeitplan, Planvalidierung, Turnierkopie, Durchläufe, Zustandsautomat. Die Oberfläche zeigt an und nimmt Eingaben entgegen; sie enthält keine Fachlogik. |
| **O** – Open/Closed | Das Verhalten je Blockart (Spielblock, Uhrzeitblock) ist gekapselt. Neue Varianten werden ergänzt, ohne bestehende Logik umzubauen; keine verstreuten Abfragen auf den Blocktyp. |
| **L** – Liskov Substitution | Die Electron- und die Capacitor-Implementierung erfüllen dieselbe Plattformschnittstelle vollständig und sind für die Oberfläche ohne Unterschied austauschbar. |
| **I** – Interface Segregation | Die Plattformschnittstelle ist nach Themen getrennt (Pläne, Laufzeitdaten, Geräteeinstellungen, Musik und Töne, System) statt in einem großen Objekt. |
| **D** – Dependency Inversion | Der Kern erhält seine Abhängigkeiten (Zeitquelle, Speicher, Tonausgabe) von außen und ruft keine Plattformfunktionen direkt auf. Dadurch ist er mit simulierter Zeit testbar. |
| **Demeter** | Module sprechen nur mit ihren direkten Partnern. Die Oberfläche fragt den Kern (z. B. „nächster Reihenwechsel“), statt sich durch dessen innere Struktur zu hangeln (nicht: `zustand.durchlauf.timer.marken[0]`). |

Ergänzend gilt:
- **Tests:** Jede fachliche Regel des Kerns ist durch automatisierte Tests abgedeckt – insbesondere Spieldauer und Reihenzeit, Laufzeitvorgabe, Buzzer-Marken, Rundung, Nachhol-Regel, Sync, Zeitkorrektur (auch in `stopped`), Endsignal, Rückgängig, Springen, Block neu starten, Einstiegsblock, Turnierkopie und Plankorrektur sowie Wiederherstellung. Kerntests laufen ohne Electron und ohne Android.
- **Angemessenheit:** Abstraktionen werden nur dort eingeführt, wo es tatsächlich mehrere Varianten gibt (Plattformen, Blockarten). Klarheit und Lesbarkeit gehen vor zusätzlichen Abstraktionsschichten.

### 11.5 Architekturentscheidungen

| # | Entscheidung | Begründung |
|---|---|---|
| 1 | **SQLite als Dokumentspeicher:** Desktop über das eingebaute `node:sqlite` im Electron-Hauptprozess (Zugriff per IPC), Android über das Capacitor-SQLite-Plugin. Schema bewusst einfach: eine Zeile mit dem gesamten Laufzeitzustand als JSON (`runtime_state`) und eine Tabelle für Geräteeinstellungen (Schlüssel/Wert). `journal_mode=WAL`, `synchronous=NORMAL`. | Transaktionale, absturzsichere Speicherung ohne natives Modul und ohne Rebuild je Plattform. Ein relationales Modell bringt keinen Nutzen, da keine Auswertungen vorgesehen sind (14). Eine selbst geschriebene JSON-Datei wäre unter Windows (Virenscanner sperren Umbenennen) und Android (keine Schreibgarantie) weniger robust. |
| 2 | **Electron aktuell und exakt festgelegt** (Version mit Node ≥ 24.15, ohne Versionsbereich); electron-builder wird mitgezogen. Beim Start prüft die Anwendung, dass `node:sqlite` verfügbar ist. Anhebung bewusst einmal pro Saison. | `node:sqlite` fehlte in einzelnen Electron-Versionen (z. B. 37.2.0). Voraussetzung: Windows 10/11 x64. |
| 3 | **ES-Module ohne Bundler**, relative Importe mit Endung `.js`, keine Paketnamen-Importe in Kern und Oberfläche. Preload bleibt CommonJS (`preload.cjs`). Electron lädt die Oberfläche über das eigene Protokoll `app://`. | Läuft unverändert in Electron, im Browser und in der Capacitor-WebView; kein Build-Schritt. Plugins werden in der Capacitor-Implementierung über `window.Capacitor.Plugins` angesprochen. |
| 4 | **Kern als reiner Zustandsautomat:** `(Zustand, Ereignis) → (neuer Zustand, Effekte)`. Jedes Ereignis trägt monotone und reale Zeit; auch der Takt ist ein Ereignis. Die Restzeit wird aus Ankerwert und Ankerzeit abgeleitet, nicht aufsummiert. Verhalten je Blockart als Strategie-Objekt. Die Oberfläche liest nur über Abfragefunktionen. | Vollständig mit simulierter Zeit testbar; Speicherung und Wiederherstellung sind ein Abbild des Zustands. |
| 5 | **Effekte zweigeteilt:** Ereignis-Effekte (Signal spielen) werden einmalig ausgeführt und per Schlüssel gegen Doppelausführung geschützt. Zustands-Effekte (Musik erlaubt, Wachhalten, Speichern nötig) werden laufend zwischen Soll und Ist abgeglichen. Effekte laufen isoliert voneinander erst nach der Zustandsänderung; Fehler erscheinen als Banner und stoppen den Timer nie. | Robust bei Wiederherstellung, Rückgängig und allen Wegen der Blockaktivierung (7). |
| 6 | **Rückgängig** = gemerkter Zustand vor dem Wechsel (nur im Speicher) plus Nachrechnen der Zwischenzeit nach den Regeln aus 4.7 und 5.5. Musik und Geräteeinstellungen sind nicht Teil des Turnierzustands. | Erfüllt 4.7 vollständig, ohne Musik oder Einstellungen zurückzudrehen. |
| 7 | **Takt und Signale:** Prüftakt ca. 50 ms gegen `performance.now()`; die Anzeige wird über `requestAnimationFrame` aktualisiert. Das jeweils nächste Signal wird im Web-Audio-System auf seinen Zeitpunkt **vorausgeplant** und nach jeder Zustandsänderung neu geplant oder abgebrochen. Der Audio-Kontext wird bei jeder Nutzeraktion und nach Rückkehr aus dem Hintergrund wieder aktiviert. | Die Genauigkeit hängt nicht von gedrosselten JavaScript-Timern ab; nur so sind 100 ms auch auf Android erreichbar. |
| 8 | **Takt-Lücken:** Weichen reale und monotone Zeit zwischen zwei Takten um mehr als ca. 2 s ab, gilt das nie als normaler Zeitablauf: bei Standby/Hintergrund Pause rückdatiert auf den letzten Takt, bei Uhrzeitsprung kein Endsignal (5.7). | Schutz vor Signalstürmen und verspätet eintreffenden Systemereignissen. |
| 9 | **Speichermodell:** Abbild des gesamten Laufzeitzustands bei jeder relevanten Änderung und ≥ 1×/s bei laufendem Spieltimer; höchstens ein Schreibvorgang gleichzeitig, der neueste Stand gewinnt. Gespeichert werden Restzeit und Speicherzeitpunkt (reale Zeit). Unter Android wird beim Wechsel in den Hintergrund sofort gespeichert. | Einfach und ausreichend; ein Ereignisprotokoll ist nicht nötig (14). |
| 10 | **Versionierung:** Das Laufzeitschema trägt eine Versionsnummer (`PRAGMA user_version` und im gespeicherten Zustand); Migrationen liegen im gemeinsamen Code. Trifft eine ältere Programmversion auf neuere Daten, schreibt sie nicht und zeigt eine Meldung. Pläne haben ihre eigene `formatVersion`. | Manuelle Updates (11.3) dürfen keine Daten zerstören (12). |
| 11 | **Plattformschnittstelle zuerst:** Der Vertrag (nach Themen: Pläne, Laufzeitdaten, Geräteeinstellungen, Medien, System) und die Speicher-Implementierung entstehen vor Phase 1. Ein gemeinsamer Vertragstest läuft gegen alle Implementierungen. Die Implementierung wird an genau einer Stelle (Einstiegspunkt) gewählt. | Kein Umbau der Oberfläche in Phase 4; Austauschbarkeit ist geprüft (11.4 L). |
| 12 | **Android-Erkundung zu Beginn von Phase 6:** Eine halbtägige Probe-App klärt, ob ES-Module, Sicherheitsrichtlinie (CSP), Plugins, SQLite und Audio in der Capacitor-WebView wie geplant zusammenspielen. Bis dahin gilt: `web/` enthält keinen Electron-spezifischen Code und nutzt nur Standard-Web-APIs, die auch eine Android-WebView bietet; alles Plattformspezifische liegt in `electron/` bzw. im Electron-Adapter der Plattformschnittstelle. | Schwerpunkt ist Windows, Android kommt zuletzt (13). Eine Probe vor Phase 1 würde Android vorziehen; das Risiko eines späten Scheiterns wird durch die strikte Plattformschnittstelle (Nr. 11) begrenzt und betrifft dann im Wesentlichen nur den Capacitor-Adapter. |
| 13 | **Android-Dateizugriff:** Musikordner, Plan-Import/-Export und Erkennung des Audio-Ausgabegeräts über ein kleines eigenes Capacitor-Plugin (Storage Access Framework, `AudioDeviceCallback`). Desktop: Ordner- bzw. Dateidialoge von Electron, Gerätewechsel über `devicechange`. | Die Capacitor-Standardplugins decken Ordnerzugriff und Gerätewechsel nicht ab. |
| 14 | **Ordnerstruktur:** `web/` (Kern, Oberfläche, Plattform-Implementierungen, App-Symbol, Beispielplan; zugleich Web-Verzeichnis für Capacitor), `electron/` (Hauptprozess, Preload, Datenbank), `android/` (Capacitor-Projekt), `test/`. `ASSETS/` bleibt lokales Entwicklungsmaterial außerhalb der Versionsverwaltung. | Capacitor braucht genau ein Web-Verzeichnis; Electron-Hülle und Oberfläche bleiben getrennt. |
| 15 | **Altdaten:** Keine Übernahme von Plänen und Zuständen aus Version 1.3; neue Pläne liegen in einem eigenen Unterverzeichnis. | Es gibt nur den Beispielplan; eine Migration lohnt nicht. |
| 16 | **Technisches Fehlerprotokoll:** kleine rotierende Logdatei (z. B. 2 × 512 KB) mit technischen Fehlern aus Oberfläche, Hauptprozess und Effekten, ohne Turnierinhalte. | Fehler nach einem Turnier nachvollziehbar machen, ohne ein Ablaufprotokoll (14) einzuführen. |

## 12. Fehlerbehandlung

| Situation | Erwartetes Verhalten |
|---|---|
| Ungültiger Turnierplan | Fehlermeldung; Plan nicht laden |
| Überschneidungen im Plan | Warnung anzeigen; Laden trotzdem möglich |
| Spielblock ohne Reihenzeit | Hinweis in Editor und Blockliste |
| Plan bzw. gespeicherter Stand von einem anderen Tag | Hinweis; „Datum auf heute setzen / unverändert laden“ bzw. „Fortsetzen / Neu beginnen“ |
| Anderer Plan soll geladen werden, während ein Turnier läuft | Rückfrage, ob das laufende Turnier beendet werden soll |
| Nicht gespeicherte Korrekturen in der Turnierkopie bei „Neu beginnen“ oder „Turnier beenden“ | Eine Speicher-Rückfrage; vorher Prüfung, bei Fehlern „Speichern nicht möglich“ mit „verwerfen und fortfahren / Abbrechen“ |
| Plandatei des laufenden Turniers gelöscht, umbenannt oder ersetzt | Turnier läuft mit der Turnierkopie weiter; Löschen/Überschreiben nur nach Warnung |
| Import einer unlesbaren Datei | Verständliche Meldung; vorhandene Pläne unverändert |
| Import mit Namenskonflikt | Rückfrage: Umbenennen (Standard), Überschreiben, Abbrechen |
| Titel der Playlist fehlt im Musikordner | In der Playlist kennzeichnen; beim Abspielen überspringen |
| Playlist-Import mit nicht gefundenen Titeln | Nicht gefundene Titel auflisten und überspringen |
| Musikordner nicht mehr vorhanden oder nicht lesbar | Verständliche Meldung; Ordner neu wählen lassen; Timer und Signale unbeeinträchtigt |
| Gewählter Signalton nicht lesbar | Mitgelieferten Standardton verwenden; Warnung |
| Gleicher Ton für Reihenwechsel und Endsignal gewählt | Warnung |
| Audio-Ausgabegerät gewechselt oder entfernt | Deutliche Warnung; optisches Doppel der Signale bleibt aktiv |
| Datenbankfehler | Fehler anzeigen und vorhandene Daten nicht stillschweigend überschreiben; Timer läuft weiter, Speichern wird wiederholt |
| Ältere Programmversion trifft auf neuere Daten | Nicht schreiben; verständliche Meldung |
| `node:sqlite` nicht verfügbar (Desktop) | Meldung beim Start; keine Laufzeitdaten schreiben |
| Zweite Instanz wird gestartet | Bereits laufende Instanz in den Vordergrund holen; keine zweite Instanz |
| Audio-Kontext nicht aktiv, wenn ein Signal fällig ist | Banner; optisches Doppel des Signals greift |
| Programmabsturz | Letzten gespeicherten Zustand wiederherstellen; Dauer der Unterbrechung anzeigen |
| Standby (Desktop) | Spieltimer pausieren; nach Aufwachen pausiert lassen |
| App im Hintergrund (Android) | Spieltimer pausieren, Musik stoppen; nach Rückkehr pausiert lassen |
| Systemuhr geändert | Spieluhr unverändert; Zeitplan und Countdown folgen der neuen Uhrzeit, ohne Endsignal |
| Spieltimer erreicht 00:00 | Block aktiv lassen, Status `finished`, Endsignal |
| Pausen-Countdown erreicht 00:00 | Block aktiv lassen, Endsignal (sofern eingeschaltet), danach „überfällig“ |
| Penalty-Countdown erreicht 00:00 | Block aktiv lassen, kein Signal, danach „überfällig“ |
| Taste ohne verfügbare Funktion (Leertaste, `S`) | Optischer Hinweis; keine Aktion |
| Ungefragte Warnung während des Spiels | Banner, nie modal; Tasten und Schaltflächen bleiben bedienbar |
| „Nächster Block“ bei laufendem oder pausiertem Spiel | Bestätigung erforderlich |
| Letzter Block erreicht | Kein automatischer Turnierabschluss; Turnierende anzeigen |
| Rückgängig-Frist abgelaufen | Rückgängig nicht mehr anbieten; Zurück nur per Sprung |
| Ungültige Turnierstartzeit eingegeben (auch: Turnierende nach Mitternacht) | Eingabe ablehnen; bisherige Startzeit beibehalten |
| Zeitliche Konflikte nach Startzeit-Änderung oder Plankorrektur | Warnung; Turnier bleibt aktiv |

## 13. Entwicklungsphasen und Prioritäten

**Abhängigkeiten:** Die Phasen bauen aufeinander auf. Durchläufe werden in Phase 1 über die Speicher-Implementierung der Plattformschnittstelle geführt und erst ab Phase 4 dauerhaft in SQLite gespeichert. Rückgängig wird in Phase 1 für Blockwechsel umgesetzt und in Phase 3 um die Behandlung der Buzzer-Marken ergänzt.

### Phase 0 – Grundlagen
- Electron auf aktuelle, exakt festgelegte Version heben; electron-builder mitziehen
- Ordnerstruktur, ES-Module, `app://`-Protokoll, Sandbox, Einzelinstanz (11.5)
- Plattformschnittstelle als Vertrag, Speicher-Implementierung und Vertragstest
- Kern-Gerüst (Zustandsautomat, Ereignisse mit Zeitstempeln, Effekt-Schicht) und Teststruktur mit `node:test`

### Phase 1 – Spieltimer und Blocksteuerung
- Turnierplan laden und als Liste anzeigen
- Spielblöcke: Spieldauer (eigenes Feld) und Reihenzeit im Status `stopped`, Start mit Pfiff, Pause, Weiter
- Laufzeitvorgabe „für alle folgenden Spiele“
- Große Start/Pause/Weiter-Taste und feste Tastenbelegung nach 10.1
- Restzeit mit Aufrundung anzeigen und korrigieren (±1s, ±10s, ±30s und absolute Eingabe bis 180:00, gültig ab Bestätigung)
- Sync im 10-Sekunden-Raster
- Manueller Wechsel zum nächsten Block (mit Bestätigung bei laufendem Spiel); Spielblöcke starten nicht automatisch
- Durchläufe anlegen und beim Verlassen festschreiben
- Springen zu beliebigen Blöcken mit Rückfrage „Neu starten / Weitermachen“ (auch bei „Nächster Block“); Übersprungen-Kennzeichnung
- Block neu starten
- Rückgängig mit 10-Sekunden-Frist
- Verhalten bei 00:00

### Phase 2 – Zeitplan, Turnierablauf und Planeditor
- Planeditor (Anlegen, Bearbeiten, Speichern, Import, Export, Namenskonflikte, Standardwerte, Endsignal je Spiel- und Pausenblock)
- Geplante Zeiten berechnen (Anschluss und feste Uhrzeiten), Turnierende
- Einstiegsblock nach Uhrzeit beim Laden; Datumsprüfung
- Uhrzeitblöcke (Pause, Penalty) mit Countdown bis zum nächsten Block
- Turnierstartzeit über Datumsprüfung (nur Datum) und Plankorrektur ändern, feste Uhrzeiten auf Nachfrage mitverschieben
- Pause anpassen (+5 / −5 min, Ende auf HH:MM) und große Taste „Weiter zu …“ im Uhrzeitblock
- Turnierkopie und Plankorrektur während des Turniers (inkl. Dauer des aktiven Uhrzeitblocks)
- Turnier zurücksetzen (Quelle nur bei Unterschied abfragen) und Turnier beenden; Speicher-Rückfrage mit Prüfung
- Nächsten Block bzw. Turnierende anzeigen; Zeit bis zum nächsten Block
- Zeitplanabweichung berechnen und darstellen (inkl. Prognose)
- Überfällige Blöcke kennzeichnen; Blockliste mit Status

### Phase 3 – Signale
- Reihenwechsel-Buzzer an festen Restzeit-Marken ab Spieldauer
- Markenzustände (offen / ertönt / still übersprungen), Nachhol-Regel und Verhalten bei Pause, Korrektur (auch in `stopped`), Sync und Rückgängig
- Endsignal für Spiel- und Pausenblöcke, sofern für den Block eingeschaltet
- Optisches Doppel, eigene Signallautstärke, wählbare Signaltöne, Testton, Warnung bei Wechsel des Ausgabegeräts
- Anzeige des nächsten Reihenwechsels

### Phase 4 – Persistenz, Plattformschicht und Robustheit
- Electron-Implementierung der Plattformschnittstelle vervollständigen
- SQLite integrieren (gemeinsames Schema, Versionierung, Startprüfung)
- Technisches Fehlerprotokoll (bereits in Phase 3 vorgezogen, siehe Änderungen gegenüber 1.4)
- Laufzeitstatus inkl. Durchläufen, Turnierkopie und Laufzeitvorgabe regelmäßig speichern
- Geräteeinstellungen speichern
- Zustand nach Neustart wiederherstellen; Rückfrage bei Stand von einem anderen Tag; Anzeige der Unterbrechungsdauer
- Standby- und Resume-Ereignisse behandeln
- Wachhalten von System und Bildschirm

### Phase 5 – Musik, Oberfläche, Windows- und Linux-Build
- Musikordner wählen, Playlist bearbeiten (inkl. Export/Import) und Musikwiedergabe mit Zufall, Wiederholen, Fortsetzen, Ausblenden und Ducking (nur in Pausenblöcken bzw. ohne laufendes Turnier)
- Optionales eigenes Logo und neutrales App-Symbol
- Touch-optimierte Oberfläche für Laptop und Tablet nach den Mindestanforderungen aus 10
- Statusanzeigen und visuelle Rückmeldungen
- Windows-Build (ZIP und portable EXE) erstellen und testen; Startzeit messen
- Linux-Build (Flatpak, `.deb`, AppImage, `.tar.gz`) erstellen und testen, vor den Abnahmetest vorgezogen (siehe „Nachträge zu 1.5“)
- Signal-Vorlauf und Latenztest (5.8)
- Einsatz-Checkliste in der App und druckbare Kurzanleitung (10.3)
- Versionsanzeige („Über“) und `CHANGELOG.md`
- **Abnahmetest mit echter Stadionuhr:** ein vollständiges Probespiel, bei dem die Reihenwechsel-Buzzer nach Start und Sync synchron zur Tafel ertönen, vor der ersten Freigabe

### Phase 6 – Android-Build
- Android-Erkundung (11.5 Nr. 12) als erster Android-Schritt, Ergebnisse vor der eigentlichen Android-Umsetzung einarbeiten
- Capacitor-Hülle für Android mit Implementierung der Plattformschnittstelle (inkl. eigenem Plugin für Ordnerzugriff, Dateiauswahl und Audiogerät)
- SQLite unter Android
- Hintergrundwechsel pausiert Spieltimer und stoppt Musik
- Wachhalten unter Android
- Signierte APK erstellen und auf einem Tablet testen

## 14. Nicht-Ziele

- Mannschafts- oder Spielerverwaltung
- Ergebnis- und Tabellenverwaltung
- Spielstandsanzeige
- Protokoll oder Export der tatsächlichen Abläufe (Durchläufe)
- Mehrere Playlists, Soundboard bzw. Einzel-Einspieler, Lautstärkeausgleich zwischen Titeln
- Anbindung an die Stadionanzeigetafel
- Verlängerungen mit eigenen Reihenwechsel-Buzzern
- Zehntelanzeige der Restzeit
- Netzwerk- oder Cloud-Synchronisierung
- Benutzerkonten und Rollenverwaltung
- Automatischer Wechsel zwischen Turnierblöcken
- Automatischer Start des Spieltimers
- Automatischer Start von Musik
- Mehrere gleichzeitig laufende Turniere
- Turniere über Mitternacht hinaus
- Zuverlässiger Timerbetrieb im Hintergrund unter Android
- Mehrstufiges Rückgängig
- macOS und iOS
- Vertrieb über App-Stores
- Publikumsanzeige bzw. zweiter Bildschirm für Bank oder Zuschauer
- Eigene Oberfläche für Smartphones (nur verkleinerte Darstellung, siehe 10)

## 15. Definition of Done

Die erste produktiv nutzbare Version gilt als fertig, wenn:

**Planung**
- [ ] ein Turnierplan im Tool erstellt, bearbeitet, gespeichert, exportiert und importiert werden kann,
- [ ] Standard-Spieldauer, Standard-Reihenzeit und Standard-Endsignal je Turnier hinterlegt und von neuen bzw. auf `normal` umgestellten Spielblöcken übernommen werden,
- [ ] das Endsignal je Spiel- und Pausenblock ein- und ausgeschaltet werden kann,
- [ ] geplante Uhrzeiten aus Turnierstart, Dauern und festen Uhrzeiten korrekt berechnet werden,
- [ ] beliebig viele Blöcke unterstützt werden, mit den Typen `normal`, `pause` und `penalty`,
- [ ] der Plan während des Turniers über die Turnierkopie korrigiert werden kann, ohne bisherige Durchläufe zu verlieren, inkl. der Dauer des aktiven Uhrzeitblocks.

**Turnierablauf**
- [ ] beim Laden der laut Uhrzeit aktuelle Block aktiv ist und das Tool sofort einsatzbereit ist,
- [ ] ein Plan bzw. gespeicherter Stand von einem anderen Tag erkannt und nachgefragt wird,
- [ ] ein Turnier zurückgesetzt und beendet werden kann, mit genau einer geprüften Speicher-Rückfrage bei nicht gespeicherten Korrekturen,
- [ ] ein Uhrzeitblock direkt in der Hauptansicht verlängert oder verkürzt werden kann, auch bei festem Folgeblock,
- [ ] ein nie gestarteter Spieldurchlauf beim Verlassen verworfen wird,
- [ ] Pausen- und Penaltyblöcke den Countdown bis zum geplanten Start des nächsten Blocks zeigen,
- [ ] Spielblöcke nie automatisch starten und erst mit Start (Pfiff) laufen,
- [ ] Spieldauer und Reihenzeit vor dem Start eingestellt und nach dem Start nur über „Block neu starten“ geändert werden können,
- [ ] eine Laufzeitvorgabe für alle folgenden Spiele gesetzt, angezeigt und aufgehoben werden kann, ohne den Plan zu ändern,
- [ ] der Einstieg in ein bereits laufendes Spiel mit korrektem Buzzer-Raster möglich ist,
- [ ] der Spieltimer zuverlässig startet, pausiert und fortgesetzt werden kann – per Taste und Leertaste,
- [ ] die belegten Tasten nie eine andere als ihre feste Funktion auslösen, auch nicht in Zeitfeldern, und ungefragte Meldungen nie modal sind,
- [ ] ein Block bei 00:00 aktiv bleibt und nicht automatisch gewechselt wird,
- [ ] „Nächster Block“ den Folgeblock aktiviert – mit Bestätigung bei laufendem oder pausiertem Spiel und mit Rückfrage bei bereits gelaufenen Spielblöcken,
- [ ] beim Verlassen eines Blocks dessen Durchlauf festgeschrieben und gespeichert wird,
- [ ] zu jedem Block gesprungen werden kann, mit Rückfrage bei bereits gelaufenen Spielblöcken,
- [ ] „Nächster Block“, Sprünge und „Block neu starten“ 10 Sekunden lang rückgängig gemacht werden können.

**Synchronität und Signale**
- [ ] die Restzeit wie die Tafel aufgerundet angezeigt wird,
- [ ] die Restzeit per Korrektur (auch per Pfeiltasten, absolute Eingabe gültig ab Bestätigung) und Sync (auch per Taste `S`) auf die Stadionuhr abgeglichen werden kann,
- [ ] Reihenwechsel-Buzzer an festen Restzeit-Marken ab Spieldauer ertönen und nach einer Korrektur synchron zur Stadionuhr bleiben,
- [ ] jede Buzzer-Marke je Durchlauf höchstens einmal ertönt, still übersprungene Marken nach einer Korrektur nach oben wieder offen sind und die Nachhol-Regel eingehalten wird,
- [ ] Reihenwechsel-Buzzer nur in Spielblöcken ertönen,
- [ ] das Endsignal in Spiel- und Pausenblöcken mit eingeschaltetem Endsignal bei 00:00 ertönt, nicht aber in Penaltyblöcken,
- [ ] jedes Signal optisch gedoppelt wird, Signale eine eigene Lautstärke, wählbare Töne und einen Testton haben,
- [ ] bei Wechsel oder Wegfall des Audio-Ausgabegeräts gewarnt wird,
- [ ] Signale bei Kabelverbindung spätestens 100 ms nach ihrem Zeitpunkt ertönen – beim Abnahmetest gegen die Tafel abgeglichen, bei Bedarf per Signal-Vorlauf ausgeglichen (5.8),
- [ ] der nächste Reihenwechsel angezeigt wird,
- [ ] die aktive Blocklaufzeit dem Benutzer nicht angezeigt wird.

**Zeitplan**
- [ ] Datum und Uhrzeit des Turnierstarts beim Laden (Datum) und über die Plankorrektur geändert werden können, mit Nachfrage zu festen Uhrzeiten,
- [ ] Zeitplan und Zeitplanabweichung korrekt angezeigt werden (inkl. Prognose-Kennzeichnung),
- [ ] ein überfälliger nächster Block gekennzeichnet wird,
- [ ] beim letzten Block das geplante Turnierende angezeigt wird,
- [ ] die Blockliste die Status geplant, aktiv, abgeschlossen, unterbrochen und übersprungen zeigt.

**Persistenz und Robustheit**
- [ ] der Laufzeitstatus inkl. aller Durchläufe, Turnierkopie und Laufzeitvorgabe lokal in SQLite gespeichert und wiederhergestellt wird,
- [ ] Durchläufe beim Zurücksetzen und Beenden eines Turniers gelöscht werden,
- [ ] Geräteeinstellungen gespeichert werden und ein Turnier überdauern; eigene Signaltöne werden ins App-Datenverzeichnis kopiert,
- [ ] eine ältere Programmversion neuere Daten nicht überschreibt und nur eine Instanz der Anwendung läuft,
- [ ] ein zuvor laufender Spieltimer nach Neustart pausiert wiederhergestellt und die Unterbrechungsdauer angezeigt wird,
- [ ] Standby den Spieltimer pausiert und Resume ihn nicht automatisch fortsetzt,
- [ ] System und Bildschirm wach bleiben, solange ein Turnier läuft,
- [ ] unter Android der Wechsel in den Hintergrund den Spieltimer pausiert und die Musik stoppt.

**Musik und Oberfläche**
- [ ] ein Musikordner gewählt werden kann und nach einem Neustart erhalten bleibt,
- [ ] die Playlist bearbeitet, exportiert und importiert werden kann und Zufall, Wiederholen und Fortsetzen ohne Wiederholung funktionieren,
- [ ] Musik bei Signalen leiser wird (Ducking),
- [ ] Musik nur manuell und nur in Pausenblöcken bzw. ohne laufendes Turnier abgespielt werden kann,
- [ ] keine Musik im Build enthalten ist,
- [ ] Musik beim Aktivieren eines Spiel- oder Penaltyblocks ausgeblendet und gestoppt wird,
- [ ] die Oberfläche die messbaren Mindestanforderungen aus Abschnitt 10 erfüllt,
- [ ] ein eigenes Logo optional gewählt und angezeigt werden kann,
- [ ] die Standard-Signaltöne von der App erzeugt werden (keine Tondateien im Build),
- [ ] Anwendung und Repository vereinsneutral sind und keine urheberrechtlich geschützten Inhalte Dritter enthalten.

**Plattformen**
- [ ] die Anwendung offline funktioniert,
- [ ] ein lauffähiger Windows-Build (ZIP und portable EXE) bereitgestellt werden kann,
- [ ] ein lauffähiger Linux-Build (Flatpak, `.deb`, AppImage, `.tar.gz`) bereitgestellt werden kann,
- [ ] eine lauffähige, signierte Android-APK bereitgestellt werden kann,
- [ ] die Version in der App angezeigt wird und ein `CHANGELOG.md` gepflegt ist.

**Einsatz**
- [ ] die Einsatz-Checkliste in der App verfügbar ist und eine druckbare Kurzanleitung vorliegt,
- [ ] der Abnahmetest mit echter Stadionuhr bestanden ist (Buzzer über ein vollständiges Spiel synchron zur Tafel).

**Codequalität**
- [ ] ein Code-Review gegen die Vorgaben aus 11.4 (SOLID, Gesetz von Demeter) ohne offene Punkte abgeschlossen ist,
- [ ] alle fachlichen Kernregeln durch automatisierte Tests abgedeckt sind und diese ohne Fehler durchlaufen.
