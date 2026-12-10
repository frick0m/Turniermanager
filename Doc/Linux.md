# Linux-Build

Arbeitsdokument, Stand 10.12.2026. **Status: Definition fertig (Entscheidungen 1–7), Umsetzung beginnt mit L1.** Auf Wunsch des Nutzers kommt der Linux-Build vor den Abnahmetest (Teil 5, Paket 6). Umgesetzt wird erst, wenn die Definition als fertig erklärt ist.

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
