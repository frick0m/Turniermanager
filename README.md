# Turniermanager

Offline-Anwendung zur **zeitlichen Steuerung von Eishockey-Turnieren** im Nachwuchsbereich, bei denen die Reihen auf ein Signal wechseln.

Der Turniermanager führt durch den Tagesplan aus Spielen, Pausen und Penaltyschießen. Er zeigt die Spielzeit groß an und gibt den Reihenwechsel-Buzzer und das Endsignal über die Hallenanlage aus. In den Pausen kann er Musik spielen. Mannschaften, Ergebnisse und Tabellen gibt es bewusst nicht, ebenso keine Cloud und kein Konto: Alles läuft lokal auf dem Gerät des Zeitnehmers.

> **Stand:** Testversion `0.4.2` für Windows, Linux und Android, noch nicht in der Halle abgenommen. Die erste freigegebene Version `1.0.0` erscheint nach dem Abnahmetest mit einer echten Stadionuhr.

---

## Inhalt

- [Funktionen](#funktionen)
- [Grundsätze](#grundsätze)
- [Systemvoraussetzungen](#systemvoraussetzungen)
- [Installation](#installation)
- [Bedienung in Kürze](#bedienung-in-kürze)
- [Signale und Signal-Vorlauf](#signale-und-signal-vorlauf)
- [Daten und Datenschutz](#daten-und-datenschutz)
- [Selbst bauen](#selbst-bauen)
- [Entwicklung](#entwicklung)
- [Aufbau des Projekts](#aufbau-des-projekts)
- [Dokumentation](#dokumentation)
- [Lizenz](#lizenz)

---

## Funktionen

**Turnierplan**
- Planeditor für Spiel-, Pausen- und Penaltyblöcke mit fester Uhrzeit oder „im Anschluss“. Die geplanten Zeiten berechnet die App.
- Eine Pause vor einem fest angesetzten Block reicht immer bis zu dessen Beginn.
- Pläne als JSON-Dateien speichern, importieren und exportieren; ein Beispielplan ist dabei.
- Prüfung des Plans (Überschneidungen, Zeitgrenzen, kein Block über Mitternacht).

**Turnierablauf**
- Beim Laden wählt die App den passenden Einstiegsblock nach Uhrzeit, mit Datumsprüfung.
- In Pausen zählt ein Countdown bis zum nächsten Block. „Pause anpassen“ verschiebt das Ende (±5 min oder auf eine Uhrzeit).
- Die Abweichung vom Zeitplan wird angezeigt.
- Blockwechsel, Sprünge und übersprungene Blöcke. **Rückgängig** ist 10 Sekunden lang möglich; ein laufendes Spiel läuft danach korrekt weiter.
- **Plankorrektur** im laufenden Turnier: Sie ändert nur die Turnierkopie des Tages. Ob die Plandatei überschrieben wird, fragt die App erst beim Beenden.

**Spieluhr**
- Start, Pause und Weiter mit der **Leertaste**.
- Die Restzeit wird wie auf der Stadiontafel aufgerundet angezeigt.
- **Sync** auf die Stadionuhr: `S` rundet ab (Normalfall), `Shift`+`S` rundet auf, jeweils auf 10 s mit 1 s Reaktionstoleranz.
- Feinkorrektur mit ↑/↓ (±1 s) und `Shift`+↑/↓ (±10 s) oder durch direkte Eingabe.
- Spieldauer und Reihenzeit lassen sich je Spiel anpassen, wahlweise für alle folgenden Spiele.

**Signale**
- Der Reihenwechsel-Buzzer ertönt an festen Marken (Spieldauer − n × Reihenzeit).
- Wird eine Marke durch eine Korrektur übersprungen, holt die App den Buzzer nach festen Regeln nach oder überspringt ihn still.
- Das Endsignal ertönt bei 00:00, auch am Ende einer Pause. Es ist je Block abschaltbar, z. B. wenn die Halle eine eigene Sirene hat.
- Jedes Signal erscheint auch **optisch** als Aufblinken des Bildschirms.
- Die Töne werden eingebaut erzeugt, eigene Tondateien sind möglich. Dazu kommen Testton, eigene Lautstärke und eine Warnung, wenn das Audio-Ausgabegerät wechselt.
- Der **Signal-Vorlauf** mit **Latenztest** gleicht die Verzögerung der Hallenanlage aus (siehe unten).

**Musik**
- Pausenmusik aus einem wählbaren Ordner mit Playlist, Zufall, Wiederholen und Ausblenden.
- Die Playlist zeigt bei MP3-Dateien „Interpret – Titel“ aus den ID3-Tags, sonst den Dateinamen.
- Während eines Signals wird die Musik kurz leiser (Ducking).
- Playlists lassen sich als JSON exportieren und importieren, auch M3U/M3U8 aus anderen Programmen.
- Musik spielt nur in Pausen und nur auf Knopfdruck. Beim Wechsel in ein Spiel wird sie automatisch ausgeblendet.

**Robustheit**
- Der Turnierstand wird laufend gespeichert. Nach einem Absturz, Neustart oder Standby ist das Turnier wieder da; ein laufendes Spiel steht dann auf „pausiert“, und die Dauer der Unterbrechung wird angezeigt.
- Ein verdecktes oder minimiertes Fenster bremst den Timer nicht.
- Ein technisches Protokoll ohne Turnierinhalte hilft bei der Fehlersuche.

**Oberfläche**
- Für Touch und Tastatur ausgelegt: große Bedienelemente (mindestens 64 × 64 px) und eine große Hauptzeit.
- Im Querformat ab 1280 × 720 passt alles ohne Scrollen auf den Bildschirm.
- Auf Android-Smartphones erscheint dieselbe Oberfläche verkleinert, als Notbehelf mit kleinen Tasten.
- Einsatz-Checkliste für den Aufbau, optional ein eigenes Logo in der Kopfzeile.
- Eine druckbare [Kurzanleitung](Doc/Kurzanleitung.md) für Zeitnehmer.

## Grundsätze

- **Nichts passiert automatisch:** Die App wechselt keinen Block von selbst (auch nicht bei 00:00), startet keinen Timer und keine Musik. Die einzige Ausnahme ist die Wahl des Einstiegsblocks beim Laden.
- **Drei getrennte Zeiten:** Zeitplan und Countdowns richten sich nach der Uhrzeit, die Spieluhr nach einer monotonen Uhr. Ein Verstellen der Systemuhr bringt die Spieluhr deshalb nicht durcheinander.
- **Offline und lokal:** keine Netzwerkzugriffe, keine Telemetrie, keine Konten.
- **Sicher voreingestellt:** Mikrofon, Kamera und Gerätezugriffe sind gesperrt. Die Oberfläche läuft in der Sandbox von Electron. Die Android-App verlangt keine Berechtigungen, auch kein Internet.
- **Vereinsneutral:** keine Vereinsnamen, -logos oder -farben im Code und in den Beispielen. Ein eigenes Logo lässt sich lokal einbinden.

## Systemvoraussetzungen

| Plattform | Stand | Hinweise |
|---|---|---|
| Windows 10/11 (x64) | Testversion verfügbar | ZIP (empfohlen) oder portable EXE, keine Installation |
| Linux (x64) | Testversion, erprobt auf Fedora 43 (Flatpak) und Kubuntu 26.04 (`.deb`) | Flatpak (empfohlen), `.deb`, AppImage, `.tar.gz` (siehe [Doc/Linux.md](Doc/Linux.md)) |
| Android ab 8.0 | Testversion, erprobt auf Samsung Galaxy Tab A (Android 8.1) | APK zum direkten Installieren, Tablet ab 10 Zoll (Smartphone nur als Notbehelf), Chrome bzw. WebView ab Version 120 |

Für den Einsatz in der Halle:
- Audio **per Kabel** zur Lautsprecheranlage. Bei Bluetooth gibt es keine Zusage zur Genauigkeit.
- Netzteil anschließen.
- Bildschirm mindestens 1280 × 720.

## Installation

Fertige Pakete werden bis zur Version `1.0.0` noch nicht als GitHub-Release veröffentlicht. Bis dahin baut man sie selbst (siehe [Selbst bauen](#selbst-bauen)).

### Windows

1. `Turniermanager-<Version>-win.zip` in einen festen Ordner entpacken, nicht nach `%TEMP%`.
2. `Turniermanager.exe` starten.
3. Die Anwendung ist nicht signiert. Beim ersten Start meldet SmartScreen deshalb „Unbekannter Herausgeber“; weiter geht es über „Weitere Informationen“ → „Trotzdem ausführen“.

Die portable EXE entpackt sich bei jedem Start neu und ist deshalb langsamer. Mit Virenschutz in Unternehmensumgebungen dauerte das im Test über zwei Minuten, das ZIP startete in 3–4 Sekunden.

### Linux mit Flatpak (empfohlen)

Flatpak läuft auf Fedora, Ubuntu, Kubuntu und den meisten anderen Distributionen gleich. Die App läuft dabei in einer eigenen Sandbox mit nur den nötigen Rechten: Bild, Ton, Standby-Meldungen und lesender Zugriff auf `~/Musik`, kein Netz.

**1. Flatpak einrichten** (einmalig, mit Internet)

```bash
# Fedora: Flatpak ist schon installiert.
# Ubuntu/Kubuntu:
sudo apt install flatpak

# Flathub als Quelle für die Laufzeitumgebung (nur für den eigenen Benutzer):
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
```

Nach der allerersten Einrichtung einmal ab- und wieder anmelden, damit Flatpak-Apps im Startmenü erscheinen.

**2. Turniermanager installieren** (im Ordner mit der Datei)

```bash
flatpak install --user ./Turniermanager-<Version>-linux.flatpak
```

Fehlt noch die Laufzeitumgebung (`org.freedesktop.Platform`, einige hundert MB), bietet Flatpak an, sie von Flathub zu laden; mit „y“ bestätigen. Danach läuft die App ohne Internet, die Installation also vor dem Turnier erledigen.

**3. Starten**
- Über das Startmenü (GNOME/KDE): „Turniermanager“ unter „Zubehör“.
- Oder im Terminal: `flatpak run io.github.frick0m.turniermanager`.

**Aktualisieren, entfernen**

```bash
flatpak install --user --reinstall ./Turniermanager-<neue Version>-linux.flatpak   # Update, Daten bleiben erhalten
flatpak uninstall --user io.github.frick0m.turniermanager                         # entfernen
flatpak uninstall --user --delete-data io.github.frick0m.turniermanager           # entfernen samt Plänen und Einstellungen
```

**Musik:** Die App darf nur `~/Musik` lesen (in der englischen Oberfläche `~/Music`). Die Pausenmusik dort ablegen, gern in Unterordnern. Ob der Ordnerdialog auch andere Ordner freigibt, ist noch nicht geprüft.

**Daten:** Pläne, Einstellungen, Turnierstand und Protokoll liegen unter `~/.var/app/io.github.frick0m.turniermanager/config/Turniermanager/`. Das Protokoll öffnet auch **Einstellungen → Über → Protokollordner öffnen**.

### Linux ohne Flatpak

- **`.deb`** (Ubuntu/Kubuntu): `sudo apt install ./Turniermanager-<Version>-linux.deb`. Der Eintrag im Startmenü ist sofort da. Unter Ubuntu ab 24.04 richtet das Paket auch das AppArmor-Profil ein, das die Sandbox braucht. Entfernen: `sudo apt remove turniermanager`.
- **AppImage / `.tar.gz`:** ohne Installation, aber ohne Startmenü-Eintrag. Unter Ubuntu ab 23.10 starten sie wegen AppArmor ohne zusätzliche Schritte nicht; diese Wege sind noch nicht erprobt. Hinweise zu FUSE und zur Sandbox stehen in [Doc/Doku.md](Doc/Doku.md#linux-build).

Ohne Flatpak liegen die Daten unter `~/.config/Turniermanager/`. Die App wird nie mit `--no-sandbox` gestartet.

### Android

1. `Turniermanager-<Version>-android.apk` auf das Tablet kopieren (USB-Kabel oder Speicherkarte) und dort im Dateimanager antippen.
2. Beim ersten Mal erlaubt man dem Dateimanager einmalig „Unbekannte Apps installieren“. Play Protect kann warnen, weil die App nicht aus dem Play Store stammt.
3. Unter Android 8 und 9 **Chrome nicht deaktivieren**: Es liefert die Anzeige der App.

**Update:** die neue APK genauso installieren, ohne die alte App vorher zu entfernen. Pläne und Einstellungen bleiben erhalten. Beim Deinstallieren werden sie gelöscht.

**Im Einsatz:** „Nicht stören“ oder Flugmodus einschalten. Ein Anruf, die Home- und die Ein-/Aus-Taste schicken die App in den Hintergrund und pausieren ein laufendes Spiel. Töne, Logo und Musikordner deshalb vor dem Spiel wählen.

## Bedienung in Kürze

1. **Aufbau:** Audio per Kabel anschließen, App starten, unter **Pläne** einen Plan laden und die Einsatz-Checkliste abhaken.
2. Unter **Einstellungen** den Testton abspielen und die Lautstärken einstellen. Kommt der Ton am Platz hörbar zu spät, den **Latenztest** nutzen.
3. **Spiel:** Anpfiff = **Leertaste**. Jeder weitere Pfiff = Leertaste (Pause bzw. Weiter).
4. Springt die Stadionuhr auf einen glatten 10-s-Wert, mit **`S`** synchronisieren.
5. Nach 00:00 mit **„Nächster Block“** weiter. In der Pause läuft der Countdown, Musik startet nur per ▶.

| Taste | Funktion |
|---|---|
| Leertaste | Start / Pause / Weiter |
| `S` | Sync ▼ (abrunden, Normalfall) |
| `Shift` + `S` | Sync ▲ (aufrunden) |
| ↑ / ↓ | Restzeit ±1 s |
| `Shift` + ↑ / ↓ | Restzeit ±10 s |

Die Tasten wirken auch, wenn ein Zeitfeld den Fokus hat, nicht aber in Namensfeldern und offenen Dialogen. Details stehen in der [Kurzanleitung](Doc/Kurzanleitung.md).

## Signale und Signal-Vorlauf

Die App plant jedes Signal im Audiosystem voraus. So ertönt es pünktlich zur Marke, ohne auf den nächsten Programmtakt zu warten. Die vom System gemeldete Ausgabelatenz ist dabei schon berücksichtigt.

Mischpult, Funkstrecke, HDMI oder Bluetooth verzögern den Ton zusätzlich, und diese Verzögerung meldet das System nicht. Dafür gibt es den **Signal-Vorlauf** (Einstellungen, 0–500 ms): Vorausgeplante Signale starten um diesen Wert früher. Das Aufblinken bleibt auf der Marke.

Den passenden Wert findet man mit dem **Latenztest**: Der Bildschirm blinkt im Takt, dazu kommt ein Ton. Am Platz des Zeitnehmers verstellt man den Vorlauf, bis beides zusammenfällt, und übernimmt ihn dann. Ein Mikrofon ist dafür nicht nötig.

## Daten und Datenschutz

Alle Daten bleiben auf dem Gerät:

| Was | Windows | Linux |
|---|---|---|
| Pläne, eigene Dateien, Einstellungen, Turnierstand | `%APPDATA%\Turniermanager\` | `~/.config/Turniermanager/` (Flatpak: `~/.var/app/io.github.frick0m.turniermanager/config/Turniermanager/`) |
| Technisches Protokoll | `…\logs\turniermanager.log` | `…/logs/turniermanager.log` |

- Das Protokoll enthält keine Plan- oder Turnierinhalte, nur technische Ereignisse (Signale, Bedienaktionen mit Restzeit, Fehler). Es ist auf 2 × 512 KB begrenzt und lässt sich unter **Einstellungen → Über → Protokollordner öffnen** aufrufen.
- Vom gewählten Musikordner kennt die Oberfläche nur Titelnamen. Gelesen wird nur innerhalb dieses Ordners.
- Unter Android liegen alle Daten im privaten Speicher der App, nur sie selbst kann darauf zugreifen. Das Protokoll sichert man dort mit **Einstellungen → Über → Protokoll exportieren …**.
- Updates werden nicht automatisch geladen: Eine neue Version ersetzt einfach die alte, die Daten bleiben erhalten.

## Selbst bauen

Voraussetzungen: [Node.js](https://nodejs.org/) 22 oder neuer und Git.

```bash
git clone https://github.com/frick0m/Turniermanager.git
cd Turniermanager
git checkout v0.4.2   # Stand einer Ausgabe; ohne diese Zeile der aktuelle Entwicklungsstand
npm ci
```

Jede Ausgabe ab 0.4.2 hat einen Tag `v<Version>`.

**Windows:** `Build.cmd` doppelklicken. Das Skript
- bricht bei nicht committeten Änderungen ab,
- führt die Tests aus und baut ZIP und portable EXE,
- legt beides unter `..\Turniermanager-Builds\<Version> (<Commit>)\` ab.

Ohne Skript: `npm run dist` (Ausgabe in `dist/`).

**Linux:** `./build-linux.sh`. Das Skript
- prüft die Voraussetzungen (u. a. `flatpak-builder`) und installiert fehlende Pakete nur nach Rückfrage,
- baut AppImage, `.tar.gz`, `.deb` und Flatpak,
- legt sie im selben Ordner wie die Windows-Pakete ab.

Unter Windows lassen sich die Linux-Pakete nicht vollständig bauen.

**Android:** `./build-android.sh` unter Linux baut eine Testversion, `--release` die signierte App. Für die signierte App erzeugt man einmalig einen eigenen Schlüssel (`--create-key`). Fehlende Werkzeuge richtet das Skript nach Rückfrage ein (siehe [Doc/Android.md](Doc/Android.md)).

Ausführlich: [Doc/Doku.md](Doc/Doku.md), Abschnitte „Windows-Build“, „Linux-Build“ und „Android-Build“.

## Entwicklung

| Befehl | Zweck |
|---|---|
| `npm start` | App in Electron starten |
| `npm run dev:web` | Oberfläche im Browser unter http://localhost:5173, Daten nur im Arbeitsspeicher |
| `npm test` | alle Kerntests (`node:test`, ohne Electron) |
| `node --test test/core/machine.test.js` | eine einzelne Testdatei |
| `npm run test:smoke` | Smoke-Test: startet die echte App mit eigenem Datenordner und bedient die Oberfläche |
| `node scripts/make-icon.js` | App-Symbol neu erzeugen |

- Es gibt keinen Bundler, keinen Linter und keinen Build-Schritt für den Code, und keine Laufzeit-Abhängigkeiten.
- `electron`, `electron-builder` und die Capacitor-Pakete für Android sind exakt festgelegte Entwicklungsabhängigkeiten. Capacitor verlangt Node 24; unter Node 22 warnt `npm install` nur, für Windows- und Linux-Build genügt das.
- Jede fachliche Regel des Kerns ist mit simulierter Zeit getestet.

**Mitmachen:** Fehlerberichte und Vorschläge gern als Issue. Bei Signalproblemen bitte die betreffenden Zeilen aus dem technischen Protokoll anhängen. Texte, Kommentare und Testnamen sind auf Deutsch.

## Aufbau des Projekts

```
web/            gemeinsamer Web-Kern (Vanilla JavaScript, HTML, CSS, ES-Module)
  core/         reiner Zustandsautomat: Turnierablauf, Spieluhr, Marken, Planprüfung – ohne Zeitabfragen, unter Node testbar
  runtime/      verbindet Kern, Zeit und Effekte (Takt, Speichern, Musik- und Signaleinstellungen)
  audio/        Signalausgabe per Web Audio, Latenztest, Musik
  platform/     Plattformschnittstelle (Pläne, Laufzeitstand, Einstellungen, Medien, System) und Adapter
  ui/           Oberfläche: nur Anzeige und Eingabe
electron/       Desktop-Hülle: Fenster, Protokoll app://, SQLite (node:sqlite), Dateien, Berechtigungen
android/        Android-Hülle (Capacitor) mit eigenen Plugins für Dateien, Musikordner und Audio-Ausgang
scripts/        Entwicklungsserver, Build-Skript, App-Symbol
test/           Tests, gleiche Gliederung wie web/
Doc/            Dokumentation und Arbeitsdokumente
```

- Der Kern ist ein reiner Zustandsautomat `reduce(state, event) → { state, effects }`. Jedes Ereignis trägt seinen Zeitstempel, der Kern fragt die Zeit nie selbst ab.
- Effekte wie Töne, Speichern und Musik laufen getrennt davon und halten den Timer nie an.
- Plattformspezifisches gehört nur in `electron/`, `android/` und die Adapter in `web/platform/`, damit der Web-Kern unverändert in einer Android-WebView läuft.

## Dokumentation

| Datei | Inhalt |
|---|---|
| [Turniermanager_Spezifikation_v1.5.md](Turniermanager_Spezifikation_v1.5.md) | maßgebliche fachliche Spezifikation |
| [Doc/Kurzanleitung.md](Doc/Kurzanleitung.md) | eine Seite für Zeitnehmer, zum Ausdrucken |
| [Doc/Doku.md](Doc/Doku.md) | Projektstand, Build, Protokoll, Hinweise |
| [Doc/Abnahmetest.md](Doc/Abnahmetest.md) | Protokoll für den Abnahmetest mit Stadionuhr, zum Ausdrucken |
| [Doc/Teil5.md](Doc/Teil5.md) | Windows-Build, Signal-Vorlauf, Abnahmetest |
| [Doc/Linux.md](Doc/Linux.md) | Linux-Build |
| [Doc/Android.md](Doc/Android.md) | Android-App: Entscheidungen, Umsetzung, Prüfliste |
| [Doc/Offene-Punkte.md](Doc/Offene-Punkte.md) | Entscheidungen zu Auslegungsfragen |
| [CHANGELOG.md](CHANGELOG.md) | Änderungen je Version |

## Lizenz

[MIT](LICENSE) © 2026 frick0m

Die eingebauten Signaltöne erzeugt die App selbst per Klangsynthese. Es werden keine fremden Tondateien, Musikstücke oder Logos mitgeliefert.

Die Android-App enthält fremde Open-Source-Bausteine. Ihre Lizenztexte stehen in [web/lizenzen.txt](web/lizenzen.txt) und in der App unter **Einstellungen → Über → Lizenzen anzeigen …**. Den Windows- und Linux-Paketen liegen die Lizenztexte von Electron und Chromium bei.
