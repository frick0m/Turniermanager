# Linux-Build

Arbeitsdokument, Stand 29.12.2026. **Status: Definition fertig (Entscheidungen 1–8). L1 erledigt, L2 umgesetzt, L3 im Wesentlichen bestanden (Flatpak auf der Fedora-VM, `.deb` auf dem Inspiron mit Kubuntu 26.04), L4 mit Version 0.3.0 erledigt. Nicht erprobte Wege siehe „Umsetzung“.** Auf Wunsch des Nutzers kommt der Linux-Build vor den Abnahmetest (Teil 5, Paket 6). Umgesetzt wird erst, wenn die Definition als fertig erklärt ist.

## Ist-Zustand

- **Build:** `npm run dist` ruft `electron-builder --win portable zip` auf, `build.win` legt die Ziele fest. Ein Linux-Ziel gibt es nicht. `Build.cmd` und `scripts/build-release.js` sind auf Windows ausgelegt (Dateinamen `…-win.zip` und `… .exe`, Aufruf über `cmd`).
- **Entwicklungsgerät:** Windows 11, kein WSL, kein Docker (geprüft am 10.12.2026).
- **Code:** Der Web-Kern (`web/`) ist plattformneutral. Im Hauptprozess gibt es keine Abfrage auf das Betriebssystem. Windows-spezifisch sind nur:
  - die Erkennung der portablen EXE (`PORTABLE_EXECUTABLE_DIR` in `startDiagnostics.js`, unter Linux einfach nie gesetzt),
  - das Fenster ohne Rahmen (`titleBarStyle: 'hidden'` mit `titleBarOverlay`); unter Linux ungeprüft.
- **Speicherorte:** Electron legt `userData` unter Linux nach `~/.config/Turniermanager/` (Protokoll `~/.config/Turniermanager/logs/turniermanager.log`). „Protokollordner öffnen“ nutzt `shell.openPath` (unter Linux `xdg-open`).
- **Tests:** Kerntests laufen unter Node und sollten unter Linux gleich laufen; einzelne Tests mit Windows-Pfaden sind möglich und noch nicht geprüft. Der Smoke-Test braucht eine grafische Sitzung.

## Anforderungen

- **Spezifikation 11.3:** Linux (x64) mit Priorität 2, „AppImage und `.deb`“. Build-Umgebung laut 11.3: WSL2 oder das Docker-Image von electron-builder.
- **Spezifikation 13:** Linux gehört zu Phase 6 („Linux- und Android-Build“). Der Nutzer zieht den Linux-Teil vor den Abnahmetest von Phase 5; Android bleibt in Phase 6.
- **Spezifikation 15:** „ein lauffähiger Linux-Build (AppImage, `.deb`)“.
- **Electron-Vorgaben 11.2** gelten unverändert, insbesondere die Sandbox.
- **Nutzer (10.12.2026):**
  - Formate: AppImage und `.tar.gz` (Vorschlag angenommen).
  - Möglichst auf dem Entwicklungsgerät bauen; sonst ein eigenes Skript neben `Build.cmd` (etwa `build-linux`), notfalls fehlende Abhängigkeiten installieren.
  - Zielsysteme: Ubuntu/Kubuntu und/oder Fedora, x64. Raspberry Pi (arm64) später.

## Bekannte Stolpersteine

- **AppImage unter Windows bauen:** electron-builder braucht dafür Linux-Werkzeuge (u. a. `mksquashfs`). `.tar.gz` lässt sich unter Windows voraussichtlich bauen, AppImage eher nicht. Wird mit einem Probe-Build geklärt.
- **Chromium-Sandbox unter Ubuntu ab 23.10/24.04:** AppArmor schränkt unprivilegierte User-Namespaces ein. Electron-Apps aus AppImage oder `.tar.gz` brechen dann beim Start mit einem Sandbox-Fehler ab. Die übliche Abhilfe `--no-sandbox` schaltet die Sandbox ganz ab und widerspricht 11.2. Sichere Wege: ein AppArmor-Profil für die App (Installation mit Root-Rechten) oder beim `.tar.gz` `chrome-sandbox` mit SUID-Root. Fedora ist davon nicht betroffen.
- **AppImage braucht FUSE 2:** Ubuntu ab 22.04 bringt `libfuse2` nicht mehr mit (`sudo apt install libfuse2t64` bzw. `libfuse2`). Fedora hat es meist.
- **`.deb` laut Spezifikation:** deckt nur Ubuntu/Kubuntu ab, nicht Fedora. Ein `.deb` richtet beim Installieren die Sandbox korrekt ein und löst damit den AppArmor-Punkt für Ubuntu.
- **Fenster ohne Rahmen:** `titleBarOverlay` wird unter Linux von Electron unterstützt, das Aussehen hängt aber von der Desktop-Umgebung ab (KDE, GNOME). Der Smoke-Test prüft das bereits und muss unter Linux laufen.
- **Audio:** Ausgabe über PipeWire/PulseAudio. Zu prüfen: Wechsel des Ausgabegeräts wird erkannt (5.8), Kenndaten im Protokoll, Latenztest, Musik und Ducking.
- **Standby:** `powerMonitor` meldet Suspend/Resume unter Linux über systemd-logind; zu prüfen.

## Arbeitspakete (Vorschlag)

### L1. Probe-Build auf dem Entwicklungsgerät
- `electron-builder --linux tar.gz AppImage` versuchsweise unter Windows ausführen und das Ergebnis festhalten.
- Ergebnis entscheidet L2: alles unter Windows, nur `.tar.gz` unter Windows oder alles auf dem Linux-Gerät.
- **Ergebnis (10.12.2026, electron-builder 26.18.0, Ausgabe nur im Scratchpad, danach gelöscht):**
  - `.tar.gz`: gebaut (118 MB).
  - AppImage: scheitert, `mksquashfs` gibt es nur für Linux/macOS (`spawn …\darwin\mksquashfs ENOENT`).
  - `.deb`: verlangt zuerst eine Projekt-Homepage und einen Maintainer; mit Platzhaltern scheitert es an `fpm` (`spawn fpm ENOENT`).
  - Flatpak braucht ohnehin `flatpak-builder` unter Linux.
  - Hinweise von electron-builder: `desktopName` fehlt (Fenster-Zuordnung unter KDE/GNOME), Kategorie fehlt, kein Linux-Symbol gesetzt.
- **Folge:** Alle Linux-Pakete werden auf Linux gebaut (Entscheidungen 2 und 7, `build-linux.sh`). Ein `Build_Linux.cmd` nur für `.tar.gz` lohnt nicht.

**Umsetzung L2 (10.12.2026):**
- `package.json`: `homepage`, `desktopName` (`io.github.frick0m.turniermanager.desktop`, Fenster-Zuordnung), Skript `dist:linux`, `build.linux` (Ziele, `executableName` `turniermanager`, Symbol, Kategorie, Maintainer mit noreply-Adresse, einheitliche Dateinamen `Turniermanager-<Version>-linux.<Endung>`), `build.flatpak` (Laufzeit 25.08; Rechte nur Wayland/X11-Rückfall, Grafik, Audio, IPC, `xdg-music:ro`, logind; kein Netz, kein Home).
- Das `.deb` bringt über electron-builder ein AppArmor-Profil mit und spielt es beim Installieren ein (Ubuntu ab 24.04); kein eigenes Profil nötig.
- `scripts/build-release.js --linux`: Linux-Pakete, Abbruch auf dem falschen Betriebssystem, Prüfung „schon abgelegt“ jetzt je Datei statt je Ordner (Windows und Linux im selben Ordner).
- `build-linux.sh` (neu, LF, ausführbar): Voraussetzungen prüfen, Installation nur nach Rückfrage, Flatpak-Laufzeit für den eigenen Benutzer.
- Geprüft unter Windows: Konfiguration gültig (`.tar.gz`-Probe mit neuem Dateinamen, keine Hinweise mehr zu `desktopName`, Symbol, Kategorie), `bash -n build-linux.sh`. Nicht unter Linux gebaut, nicht getestet.
- Offen für L3: ob der Dateidialog im Flatpak über das Portal auch Ordner außerhalb von `~/Musik` freigibt (LT2a); ob `chrome-sandbox` mit SUID im `.tar.gz` unter Ubuntu 26.04 genügt.

**L3, erster Lauf (Fedora 43 in der VM, 10.12.2026):** `npm test` 486/486 bestanden. Build brach beim `.deb` ab: Das von electron-builder geladene `fpm` bringt ein Ruby mit, das `libcrypt.so.1` braucht (`ruby: error while loading shared libraries: libcrypt.so.1`). Fedora liefert sie nur im Paket `libxcrypt-compat`. `build-linux.sh` prüft das jetzt und bietet die Installation an.

**L3, zweiter Lauf:** `.deb`-Hürde behoben (`libxcrypt-compat` von Hand installiert). Das Flatpak scheiterte beim Kopieren nach `/tmp` mit `Unknown system error -122` (EDQUOT): `/tmp` liegt bei Fedora im Arbeitsspeicher mit Obergrenze bzw. Kontingent. `build-linux.sh` setzt `TMPDIR` jetzt auf `~/.cache/turniermanager-build-tmp` (Festplatte) und löscht den Ordner am Ende; das gilt gleich für Fedora und Ubuntu/Kubuntu. Auf der VM lief noch Commit `182b1b4`, `git pull` dort prüfen.

**L3, dritter Lauf (Commit `2031194`):** Build erfolgreich, alle vier Pakete liegen in `Turniermanager-Builds/0.2.0 (2031194)/`. Als Nächstes die Prüfliste: Start und Bedienung auf der Fedora-VM (Flatpak), dann auf dem Inspiron (Kubuntu 26.04).

**L3, Flatpak auf der Fedora-VM (10.12.2026):** Läuft laut Nutzer einwandfrei, Testton hörbar, Musikordner wählbar. Protokoll:
- Start: „App bereit nach 179 ms“, „Oberfläche bereit nach 322 ms“, Datenbank bereit, Art des Builds „gebaut, entpackt“, `System linux 7.3.6-100.fc43.x86_64 x64`.
- Sandbox aktiv; abgelehnte Prüfungen `media (audio)`, `media (video)`, `background-sync` unter `security`, wie vorgesehen.
- Audio 48000 Hz, Ausgabelatenz beim Start 56 ms, während der Wiedergabe 224–232 ms (Audioweg der VM). Ist bereits eingerechnet: Buzzer bei 23:00 und 22:00 eingeplant, Aufblinken „0ms nach Soll“, Kern-Signal „läuft bereits“, kein Doppel. Korrekturen (−10 s) planen korrekt neu.
- Menüeintrag erscheint nach Ab- und Anmelden (Benutzer-Flatpak, `XDG_DATA_DIRS`).
- Befund: Die Hauptzeit überlagerte die Taste „Weiter“, weil die Systemschrift breitere fette Ziffern hat als Segoe UI (damals Noto Sans zugeschrieben; laut Messung vom 29.12.2026 ist es Adwaita Sans, die Systemschrift von GNOME). Behoben: `mainView.js` misst die Textbreite und verkleinert über `--fit`; Smoke-Test prüft die Überschneidung (auch mit Verdana).
- Nachprüfung mit Commit `e084ff2` (Flatpak neu installiert): Hauptzeit endet vor der großen Taste, keine Überschneidung, Ziffern weiterhin über 20 % der Fensterhöhe (Screenshot des Nutzers, Fenster etwa 1560 × 950). Der zunächst gescheiterte `--reinstall` lag an einem falschen Pfad (Datei im Repository- statt im Build-Ordner gesucht), der Befehl im README stimmt.
- Noch offen auf dem Inspiron: hörbare Pünktlichkeit (Latenztest), `.deb` und `.tar.gz` unter Kubuntu 26.04 (Sandbox), Standby, Fenster unter KDE/Wayland, Startzeit und Last auf alter Hardware (LT8).

**L3, `.deb` auf dem Inspiron 7520 (Kubuntu 26.04, Kernel 7.0.0, 17.12.2026):** Läuft laut Nutzer einwandfrei, das Flatpak auf der Fedora-VM ebenso. Protokoll (`~/.config/Turniermanager/logs/turniermanager.log`, per SSH gelesen), keine Warnungen und Fehler:
- LT2: `.deb` installiert und startet ohne Sandbox-Fehler; abgelehnte Prüfungen unter `security` wie vorgesehen.
- LT4: Fenster ohne Rahmen, Fensterknöpfe und Kopfzeile unter KDE wie erwartet.
- LT8 Startzeit (drei Starts): „App bereit nach 197–277 ms“, „Fenster angelegt nach 275–383 ms“, „Oberfläche bereit nach 613–1118 ms“ (der erste Start am langsamsten); vom Klick bis zum Fenster laut Nutzer deutlich unter 5 s.
- LT5: Audio 48000 Hz, Basislatenz 11 ms, Ausgabelatenz 32–40 ms. Alle Buzzer und das Endsignal „0ms nach Soll“ aufgeblinkt (einmal −1 ms), Kern-Signal jeweils „läuft bereits“, kein Doppel. Kein Versatz zwischen Ton und Blinken hörbar, Signal-Vorlauf 0 ms genügt. Korrekturen, Pause und Weiter planen richtig neu; Nachhol-Buzzer beim Setzen auf 01:00 sofort.
- 9.1: Nach Beenden und Neustart kam das Spiel pausiert mit derselben Restzeit zurück, ein beendetes Spiel als beendet.
- LT6 Standby: Spiel lief (Restzeit 1430,5 s), Zuklappen → sofort pausiert, etwa 35 s Ruhezustand (laut `journalctl`), nach dem Aufklappen weiter pausiert mit derselben Restzeit; „Weiter“ plant den nächsten Buzzer passend neu. Ob der Hinweis zur Unterbrechung erschien, steht nicht im Protokoll.
- Beobachtung: Electron meldet unter Linux Standby und Aufwachen je zweimal (`powerMonitor`). Ohne Wirkung: Das zweite `SYSTEM_SUSPEND` findet kein laufendes Spiel mehr, das zweite `SYSTEM_RESUME` trägt dieselbe Dauer erneut ein. Keine Änderung nötig.
- LT8 Last: Bei laufendem Spiel über 30 s gemessen (`top`) braucht die App zusammen etwa 7,5 % eines Kerns (Oberfläche 5,0 %, Grafik 1,5 %, Audio 0,9 %, Hauptprozess unter 0,5 %), also rund 1 % des i7-3612QM (8 Threads). Läuft unter Wayland (`--ozone-platform=wayland`). Hauptzeit und Blinken laut Nutzer ruckelfrei.
- LT3: `npm test` im Repository auf dem Inspiron (Stand `4bd6098`, Node 22.22.1): 486/486 bestanden. Den Smoke-Test dort nicht ausgeführt: Im Repository fehlt Electron (`npm install` nötig), und Kubuntu sperrt die Sandbox für Programme ohne AppArmor-Profil (`kernel.apparmor_restrict_unprivileged_userns = 1`); das Profil des `.deb` gilt nur für `/opt/Turniermanager`. Der Smoke-Test läuft stattdessen auf der Fedora-VM.
- Noch offen: `.tar.gz` mit und ohne SUID-Schritt (LT2), Flatpak-Musikordner außerhalb von `~/Musik` (LT2a). Smoke-Test auf der Fedora-VM (LT3) am 29.12.2026 nachgeholt, siehe unten.

**Pakete 0.3.0 und Smoke-Test auf der Fedora-VM (Commit `4d64909`, 29.12.2026):**
- Build: `npm test` 486/486 bestanden, alle vier Pakete liegen in `Turniermanager-Builds/0.3.0 (4d64909)/` neben den Windows-Paketen. Die Pakete selbst sind noch nicht installiert oder gestartet.
- LT3: Smoke-Test im Repository unter GNOME/Wayland ausgeführt, eine Prüfung nicht bestanden, alle anderen bestanden.
- **Abweichung in 0.3.0:** Im Standardfenster (1280 × 800) sind die Ziffern der Hauptzeit 18,9 % statt mindestens 20 % der Fensterhöhe hoch (Spezifikation 10). Bei 1280 × 720 und 1920 × 1080 ist die Vorgabe erfüllt. Ursache: Adwaita Sans, die Systemschrift von GNOME, hat rund 15 % breitere Ziffern als Segoe UI (Noto Sans ist gleich breit); `--fit` verkleinert die Zeit, damit sie nicht in die große Taste ragt, und bei 16:10 reicht die Breite dann nicht für 20 % der Höhe. Die Bedienung ist nicht betroffen. Nach 0.3.0 behoben (29.12.2026): Die Hauptzeit nimmt Segoe UI, Roboto oder Noto Sans vor der Systemschrift. Gemessen auf der Fedora-VM: 20,4 % bei 1280 × 800 und 20,7 % bei 1440 × 900 (vorher 19,1 %); unter Windows unverändert. Der Smoke-Test prüft beide Größen.

**Prüfliste L3 (Fedora-VM, dann Inspiron):**

| Was tun | OK, wenn |
|---|---|
| `git clone https://github.com/frick0m/Turniermanager.git`, dann `./build-linux.sh` | fehlende Pakete werden mit `dnf`/`apt`-Befehl genannt und nach „j“ installiert; danach „Tests“ ohne Fehler und am Ende „Fertig. Abgelegt in: …/Turniermanager-Builds/0.x.y (<Commit>)“ mit vier Dateien `…-linux.AppImage`, `.tar.gz`, `.deb`, `.flatpak` |
| `flatpak install --user ./Turniermanager-…-linux.flatpak`, App aus dem Startmenü starten | Fenster ohne Rahmen erscheint, Fensterknöpfe rechts, Kopfzeile verschiebt das Fenster (LT4) |
| Einstellungen → Testton, Latenztest | Töne hörbar, Blinken im Takt (LT5) |
| Einstellungen → Musikordner wählen (`~/Musik` und ein Ordner außerhalb) | `~/Musik` funktioniert; Ergebnis für den anderen Ordner notieren (LT2a) |
| Einstellungen → Über → Protokollordner öffnen | Dateimanager öffnet `…/Turniermanager/logs`; erste Zeilen nennen `System linux …` (LT7) |
| Kubuntu: `sudo apt install ./Turniermanager-…-linux.deb`, starten | startet ohne Sandbox-Fehler (LT2) |
| Kubuntu: `.tar.gz` entpacken, `chrome-sandbox` per `chown root`/`chmod 4755`, `./turniermanager` | startet ohne Sandbox-Fehler; Ergebnis ohne SUID-Schritt notieren (LT2) |
| Spiel laufen lassen, Laptop zuklappen und öffnen | Spiel pausiert, Hinweis zur Unterbrechung (LT6) |
| `npm test` und `npm run test:smoke` im Repository | „# fail 0“ bzw. „Smoke-Test bestanden“ (LT3) |

### L2. Build-Skript
- `package.json`: `build.linux` mit Zielen (AppImage, `tar.gz`, `deb`, `flatpak`), Kategorie, Symbol; `build.flatpak` mit minimalen Rechten (Wayland/X11, Audio, Musikordner nur lesend, kein Netz); Skript `dist:linux`.
- `scripts/build-release.js` um `--linux` erweitern (gleiche Prüfungen: nicht committete Änderungen, `npm test`, Ablage unter `..\Turniermanager-Builds\<Version> (<Commit>)\`, nie überschreiben, nur relative Pfade).
- Je nach L1:
  - **unter Windows:** `Build_Linux.cmd` neben `Build.cmd`,
  - **auf dem Linux-Gerät:** `build-linux.sh` (prüft Node, npm und Git, nennt fehlende Pakete mit dem passenden `apt`/`dnf`-Befehl, installiert nichts ungefragt mit Root-Rechten).

### L3. Lauffähigkeit unter Linux
- Sandbox-Weg nach Entscheidung (siehe offene Punkte), ohne `--no-sandbox`.
- `npm test` und `npm run test:smoke` auf dem Linux-Gerät (führt der Nutzer aus, Claude hat keinen Zugriff).
- Anpassungen nur, wo Tests oder Prüfliste es verlangen.

### L4. Doku
- `Doc/Doku.md` (Abschnitt „Linux-Build“: Voraussetzungen, Bau, Start, FUSE, Sandbox), Kurzanleitung (Start unter Linux), `CHANGELOG.md`, `CLAUDE.md`, `AGENTS.md`.
- Spezifikation 11.3/13/15 an die Entscheidungen anpassen (Formate, Reihenfolge).

## Offene Punkte

- **L-O1 – Formate gegenüber der Spezifikation:** Nutzer: AppImage + `.tar.gz`; Spezifikation: AppImage + `.deb`. Vorschlag: AppImage + `.tar.gz` für alle Distributionen und zusätzlich `.deb` für Ubuntu/Kubuntu, weil es die Sandbox ohne Handarbeit einrichtet. Alternative: Spezifikation auf AppImage + `.tar.gz` ändern.
- **L-O2 – Sandbox unter Ubuntu 24.04:** Vorschlag: `.deb` (richtet `chrome-sandbox` ein) bzw. für AppImage ein dokumentiertes AppArmor-Profil; `--no-sandbox` ist ausgeschlossen (11.2, secure by default).
- **L-O3 – Wo bauen, falls AppImage unter Windows nicht geht:** Vorschlag: direkt auf dem Ubuntu-/Fedora-Gerät mit `build-linux.sh` (keine Installation auf dem Firmen-Laptop nötig). Alternative: WSL2 auf dem Entwicklungsgerät (braucht Administratorrechte und Neustart).
- **L-O4 – Testgerät:** Welche Distribution und Version zuerst (z. B. Kubuntu 24.04 und Fedora 41)? Wie alt ist die Hardware?
- **L-O5 – Abnahmetest:** Nur auf dem Windows-Einsatzgerät oder zusätzlich mit Linux? Vorschlag: Abnahmetest auf dem Einsatzgerät; Linux bekommt eine eigene, kürzere Prüfliste (Start, Signale gegen die Tafel per Latenztest, Musik, Standby).
- **L-O6 – Version:** Linux-Build als `0.3.0` (neue Plattform), gleicher Stand für Windows und Linux? Vorschlag: ja.
- **L-O7 – Flatpak:** electron-builder kann ein Flatpak bauen (nur unter Linux, mit `flatpak-builder`).
  - Vorteile:
    - Läuft gleich auf Ubuntu/Kubuntu und Fedora, Fedora bringt Flatpak schon mit.
    - Die Chromium-Sandbox bleibt über Flatpaks eigene Sandbox aktiv (zypak in der Electron-Basis). Damit ist das AppArmor-Problem gelöst.
    - Rechte sind einzeln freigegeben, das passt zu „secure by default“.
  - Nachteile:
    - Ubuntu/Kubuntu brauchen einmalig `sudo apt install flatpak`.
    - Die Laufzeitumgebung (einige hundert MB, einmalig) kommt aus dem Internet; die Installation muss also vorab mit Netz erfolgen. Danach läuft die App offline.
    - Den Musikordner muss die App lesen dürfen. Dafür kommt entweder eine feste Freigabe (z. B. `xdg-music`, nur lesend) oder der Ordner wird über den Dateidialog des Systems (Portal) gewählt. Das muss geprüft werden.
    - Die Flatpak-Unterstützung von electron-builder ist weniger verbreitet als AppImage/`.deb`.

## Entscheidungen

Vom Nutzer am 10.12.2026 getroffen:

1. **(L-O1) Formate:** AppImage und `.tar.gz` für alle Distributionen, zusätzlich `.deb` für Ubuntu/Kubuntu.
2. **(L-O3) Bauort:** Geht AppImage nicht auf dem Entwicklungsgerät, wird auf dem Linux-Gerät mit `build-linux.sh` gebaut; nichts auf dem Firmen-Laptop installieren.
3. **(L-O5) Abnahmetest:** voller Abnahmetest auf dem Windows-Einsatzgerät, für Linux eine kürzere eigene Prüfliste.
4. **(L-O6) Version:** neuer Stand als `0.3.0` für Windows und Linux.

5. **(L-O2, L-O7) Sandbox und Flatpak:** Zusätzlich ein Flatpak als empfohlener Weg für Fedora und Ubuntu/Kubuntu (Sandbox ohne Handarbeit, Rechte einzeln freigegeben; nur lesender Zugriff auf den Musikordner). AppImage und `.tar.gz` unter Ubuntu ab 23.10 mit dokumentiertem AppArmor-Profil, `.deb` richtet die Sandbox selbst ein. `--no-sandbox` bleibt ausgeschlossen. Das Flatpak wird auf dem Linux-Gerät gebaut (Entscheidung 2).
6. **(L-O4) Testgerät:** Kubuntu 26.04 LTS auf einem Dell Inspiron 7520 (Baujahr etwa 2012, Intel Core der 3. Generation mit HD-4000-Grafik, 8 GB RAM, Festplatte ausreichend groß; vom Nutzer bestätigt). Folgen:
   - Das Gerät ist Prüfgerät für „ältere Hardware“ und kann auch bauen (Entscheidung 2).
   - Startzeit, Prozessorlast im laufenden Spiel und flüssige Anzeige (Hauptzeit, Blinken) werden gemessen (LT8).
   - KDE Plasma unter 26.04 läuft unter Wayland. Fenster ohne Rahmen und Fensterknöpfe dort gezielt prüfen (LT4).
   - Ubuntu ab 23.10 schränkt die Sandbox per AppArmor ein, also auch 26.04 (Entscheidung 5).
   - Fedora folgt später mit dem Flatpak.
7. **Bau-Rechner:** Zum Bauen steht zusätzlich eine Fedora-VM auf dem Haupt-PC des Nutzers zur Verfügung (schnell). Gebaut wird bevorzugt dort, sonst auf dem Inspiron. `build-linux.sh` nennt fehlende Pakete deshalb für `dnf` und `apt`. Die VM eignet sich nicht für Audio- und Latenzprüfungen; die laufen auf dem Inspiron (LT5, LT8). Die Fedora-VM dient zugleich als erster Fedora-Test (Start, Flatpak, LT2/LT2a).

8. **Paket-Metadaten (aus L1):** Homepage `https://github.com/frick0m/Turniermanager`, Maintainer `frick0m` mit der GitHub-noreply-Adresse (wie die Git-Identität des Repositorys), keine persönliche Adresse im Paket.

**Definition am 10.12.2026 vom Nutzer für fertig erklärt.**

## Testpunkte (Entwurf)

- LT1: Probe-Build liefert die gewählten Pakete; Inhalt nur `web/`, `electron/`, `package.json` (kein `ASSETS/`).
- LT2 (E1, E5): App startet aus AppImage, `.tar.gz`, `.deb` (Ubuntu/Kubuntu) und Flatpak auf Ubuntu/Kubuntu und Fedora mit aktiver Sandbox (kein `--no-sandbox`).
- LT2a (E5): Flatpak liest den Musikordner nur lesend, Plandateien, Einstellungen und Protokoll liegen im Datenordner des Flatpaks (`~/.var/app/<appId>/config/Turniermanager/`).
- LT3: `npm test` und `npm run test:smoke` bestehen unter Linux.
- LT4: Fenster ohne Rahmen: Knöpfe der Kopfzeile nicht unter den Fensterknöpfen, Fenster verschiebbar.
- LT5: Signale, Testton, Latenztest und Musik hörbar; Gerätewechsel zeigt die Warnung.
- LT6: Standby pausiert das Spiel, Wiederherstellung nach Neustart funktioniert.
- LT7: Protokoll unter `~/.config/Turniermanager/logs/`, „Protokollordner öffnen“ öffnet den Dateimanager.
- LT8 (E6): Auf dem Inspiron 7520: Startzeit bis zum Fenster (Ziel wie unter Windows: wenige Sekunden), Hauptzeit und Blinken ruckelfrei, Prozessorlast bei laufendem Spiel im Rahmen; Signale per Latenztest gegen das Blinken abgestimmt.

## Umsetzung

| Paket | Commits | Stand |
|---|---|---|
| Definition | `2c61cf2` | Entscheidungen 1–8, vom Nutzer am 10.12.2026 für fertig erklärt |
| L1, L2 | `182b1b4` | Konfiguration in `package.json`, `build-linux.sh`, `scripts/build-release.js --linux`, README |
| L3 | `e527192`, `2031194`, `e084ff2`, `4bd6098`, `9b4b92f`, `9bde31c` | Build auf der Fedora-VM; Korrekturen für fpm (`libcrypt.so.1`), `/tmp`-Kontingent und die Breite der Hauptzeit (Noto Sans); Prüfung auf Fedora und dem Inspiron |
| L4 | Commit mit Version 0.3.0 | Spezifikation 11.3/13/15 mit „Nachträge zu 1.5“, `CHANGELOG.md`, README, Kurzanleitung, `Doc/Doku.md`, `CLAUDE.md`, `AGENTS.md` |

**Testpunkte:**

| Testpunkt | Ergebnis |
|---|---|
| LT1 | bestanden (Build auf der Fedora-VM, vier Pakete) |
| LT2 | Flatpak (Fedora 43) und `.deb` (Kubuntu 26.04) bestanden; AppImage und `.tar.gz` nicht erprobt |
| LT2a | `~/Musik` bestanden; Ordner außerhalb nicht erprobt |
| LT3 | `npm test` auf Fedora und Kubuntu bestanden; Smoke-Test auf der Fedora-VM (29.12.2026) mit einer bekannten Abweichung: Ziffernhöhe 18,9 % statt 20 % bei 1280 × 800 (nach 0.3.0 behoben, danach Smoke-Test vollständig bestanden) |
| LT4 | bestanden (Fedora-VM, KDE unter Wayland auf Kubuntu) |
| LT5 | bestanden (Testton, Latenztest, Signale 0 ms nach Soll, Musikordner wählbar); Gerätewechsel nicht gesondert geprüft |
| LT6 | bestanden (Standby mit laufendem Spiel, Wiederherstellung nach Neustart) |
| LT7 | bestanden (Protokoll an der vorgesehenen Stelle, auf beiden Systemen gelesen) |
| LT8 | bestanden (Oberfläche bereit nach 613–1118 ms, etwa 7,5 % eines Kerns, ruckelfrei, Vorlauf 0 ms) |

Die offenen Punkte (AppImage, `.tar.gz` mit SUID, Flatpak-Musikordner außerhalb `~/Musik`, Smoke-Test unter Linux) hält der Nutzer für 0.3.0 nicht für nötig (17.12.2026); sie stehen als „noch nicht erprobt“ in README und `Doc/Doku.md`. Der Smoke-Test ist seit dem 29.12.2026 nachgeholt (LT3).
