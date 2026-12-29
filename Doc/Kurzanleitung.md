# Turniermanager – Kurzanleitung für Zeitnehmer

*Eine Seite zum Ausdrucken (Spezifikation 10.3). Der Turniermanager steuert nur die Zeit: Spieluhr, Reihenwechsel-Buzzer, Pausen und Musik. Er startet nichts von selbst.*

## Aufbau (vor dem ersten Spiel)

1. **Netzteil** anschließen, **Audio per Kabel** mit der Lautsprecheranlage verbinden.
2. Windows: Updates pausieren, „Nicht stören“ an, keine anderen Programme mit Ton im Vordergrund. Linux: „Nicht stören“ an (KDE und GNOME im Benachrichtigungsbereich), keine Updates während des Turniers. Android: „Nicht stören“ bzw. Flugmodus; Musikordner, eigene Töne und Logo vor dem ersten Spiel wählen, denn ein Auswahldialog pausiert ein laufendes Spiel. Chrome nicht deaktivieren (Android 8 und 9), es liefert die Anzeige.
3. App starten, **Pläne → Laden**. Bei einem Plan von einem anderen Tag fragt die App nach dem Datum.
4. Die **Einsatz-Checkliste** in der rechten Spalte abhaken (blockiert nichts, jederzeit über den Knopf „Einsatz-Checkliste“ erreichbar).
5. **Einstellungen → Testton** für Reihenwechsel und Endsignal, Lautstärken einstellen. Kommt der Ton am Platz hörbar zu spät: **Latenztest**, Vorlauf verstellen, bis Ton und Blinken zusammenfallen, **Übernehmen**. Musik: **Playlist …** (auch Import einer `.m3u`-Playlist).
6. **Sync einmal üben** (siehe unten).

## Ablauf eines Spiels

| Situation | Bedienung |
|---|---|
| Spielblock wartet („Wartet auf Pfiff“) | Spieldauer und Reihenzeit prüfen, ggf. ändern |
| **Anpfiff** | **Leertaste** (oder große Taste „Start“) |
| Unterbrechung / Pfiff | **Leertaste** = Pause, nochmals **Leertaste** = Weiter |
| Stadionuhr springt auf einen glatten 10-s-Wert (z. B. 23:50), App zeigt mehr (z. B. 23:56) | **`S`** = Sync ▼: Restzeit auf genau diesen Wert (Normalfall) |
| … App zeigt weniger (z. B. 23:44) | **Shift + `S`** = Sync ▲ |
| Abweichung größer als 9 s | **↑ / ↓** = ±1 s, **Shift + ↑ / ↓** = ±10 s, oder Restzeit direkt eingeben |
| Reihenwechsel | Buzzer ertönt von selbst an den Marken (Spieldauer − n × Reihenzeit) |
| 00:00 | Endsignal ertönt (außer im Plan für das Spiel abgeschaltet, z. B. wegen Stadionsirene); danach **„Nächster Block“** |

Am Tablet ohne Tastatur gibt es für alles gleichwertige Tasten auf dem Bildschirm. Die Tasten der Tastatur wirken immer, auch wenn ein Zeitfeld den Fokus hat – nur nicht in Namensfeldern und in offenen Dialogen. Ist eine Funktion gerade nicht möglich, erscheint ein deutlicher Hinweis.

## Pause zwischen den Spielen

- Die Hauptzeit zählt bis zum geplanten Beginn des nächsten Blocks; am Ende ertönt das Endsignal.
- **Pause anpassen:** „+5 min“, „−5 min“ oder „Ende auf HH:MM“.
- **Musik** nur hier: ▶ startet. Beim Wechsel in ein Spiel wird sie automatisch ausgeblendet.
- Weiter mit der großen Taste **„Weiter zu: ‹nächster Block›“**. Nichts wechselt von selbst.

## Fehlbedienung

- **Falscher Blockwechsel:** 10 Sekunden lang **„Rückgängig“** – das Spiel läuft danach korrekt weiter.
- **Falsch gestartet oder vergessen:** Restzeit per Sync, Pfeiltasten oder Eingabe korrigieren; verpasste Buzzer werden nach der Nachhol-Regel nachgeholt oder still übersprungen.
- **Falsche Zeiten im Plan:** **„Plan korrigieren“** ändert nur die heutige Turnierkopie; gespeichert wird erst beim Beenden nach Rückfrage.

## Absturz, Neustart, Standby

- Der Stand wird laufend gespeichert. Nach einem Neustart ist das Turnier wieder da; ein laufendes Spiel steht auf **pausiert**, die Dauer der Unterbrechung wird angezeigt.
- Dann: **Leertaste = Weiter**, sobald bereit, und per **Sync** oder Korrektur auf die Stadionuhr abgleichen.
- Nach Standby gilt dasselbe, unter Android auch nach Home-Taste, Ein-/Aus-Taste oder Anruf. Verdecktes oder minimiertes Fenster unter Windows: Timer läuft weiter.
- Meldungen erscheinen oben rechts als Banner und blockieren nichts. Bei Problemen mit Signalen: Protokoll `%APPDATA%\Turniermanager\logs\turniermanager.log`, unter Android **Einstellungen → Über → Protokoll exportieren …**.
