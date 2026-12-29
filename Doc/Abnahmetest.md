# Abnahmetest mit Stadionuhr

*Protokoll zum Ausdrucken und Ausfüllen (Spezifikation 13 und 15, `Doc/Teil5.md` Paket 6).*

**Status: Entwurf vom 29.12.2026, alle offenen Punkte entschieden (E1–E4 am Ende).** Einsatzgerät ist das Galaxy Tab A, ein Windows-Laptop ist die Reserve.

**Ziel:** Die Buzzer der App passen über ein ganzes Spiel zur Stadionuhr. Danach kann `1.0.0` erscheinen.

> Das Repository ist öffentlich. Das ausgefüllte Protokoll, Videos und die Protokolldatei der App kommen **nicht** hinein, nur eine kurze Zusammenfassung ohne Halle, Verein und Namen.

## Teil A – Vorab zu Hause

Mit der signierten App auf dem Tablet, einige Tage vor dem Hallentermin.

| Nr. | Was tun | OK, wenn | Ergebnis |
|---|---|---|---|
| V1 | **Einstellungen → Über** ansehen | die Version stimmt mit der ausgegebenen überein: ________ | ☐ |
| V1a | Nach dem Update auf 0.4.2: Turnier, Playlist, eigenen Ton und Logo ansehen | alles ist noch vorhanden | ☐ |
| V1b | Ansicht **Musik** öffnen und kurz warten | Titel sind gut lesbar; MP3-Dateien mit Tags zeigen „Interpret – Titel“, die übrigen den Dateinamen | ☐ |
| V2 | Tablet **gleichzeitig laden und per Kabel** an einen Lautsprecher anschließen, 2 Stunden ein Turnier mit Musik laufen lassen | Akku nimmt nicht ab; kein Brummen; keine Warnung zum Audio-Ausgabegerät | Akku Start ____ % Ende ____ % ☐ |
| V3 | Flugmodus an, App neu starten, Plan laden, Testton und Musik abspielen | alles geht wie sonst | ☐ |
| V4 | Laufendes Spiel, App aus der Übersicht **wegwischen**, neu starten | Spiel pausiert mit fast derselben Restzeit; Hinweis „Unterbrechung: … (Programm war geschlossen)“ | ☐ |
| V5 | **Musik → Playlist** exportieren und wieder importieren, dazu eine `.m3u` importieren | Titel sind in der richtigen Reihenfolge da | ☐ |
| V6 | Nur mit SIM-Karte: Flugmodus aus, bei laufendem Spiel anrufen lassen | Spiel pausiert, sobald der Anruf die App verdeckt | ☐ / entfällt ☐ |
| V7 | Reserve-Laptop: ZIP entpacken, App starten, Testplan laden | Fenster erscheint nach ____ s; Testton hörbar | ☐ |

### Testplan anlegen

In der App unter **Pläne → Neuer Plan**, auf Tablet und Laptop (oder exportieren und importieren):

| Block | Typ | Dauer | Reihenzeit | Endsignal |
|---|---|---|---|---|
| Aufbau | Pause | 45 min | – | aus |
| Probespiel | Spiel | 24:00 | 60 s | **aus** (die Tafel hat eine eigene Sirene) |
| Pause | Pause | 5 min | – | an |
| Kurzspiel | Spiel | 3:00 | 30 s | an (läuft ohne Tafel) |

Turnierstart im Plan: 45 min vor dem geplanten Beginn des Probespiels. Weicht die Halle von 24:00 und 60 s ab, die Werte der Halle nehmen und die Marken in Teil C neu eintragen: Spieldauer − n × Reihenzeit.

## Teil B – Aufbau in der Halle

Mitnehmen: Tablet, Netzteil, Audiokabel, Reserve-Laptop mit Netzteil, dieses Protokoll, Stift, Handy zum Filmen der Tafel. Mit Aufbau gut eine Stunde einplanen und eine zweite Person mitnehmen, die Tafel und Buzzer vergleicht. **Eis und Tafel müssen frei sein: kein Test während eines echten Spiels.**

Datum: __________ Version: __________ Gerät: ____________________

| Nr. | Was tun | OK, wenn | Ergebnis |
|---|---|---|---|
| H1 | Einsatz-Checkliste in der App durchgehen | alle Punkte abgehakt | ☐ |
| H2 | Beide **Testtöne** abspielen | in der ganzen Halle hörbar und gut zu unterscheiden | Lautstärke App ____ % ☐ |
| H3 | **Latenztest** am Platz des Zeitnehmers, Vorlauf verstellen, **Übernehmen** | Ton und Blinken fallen zusammen | Vorlauf ____ ms ☐ |
| H4 | Tafel kurz laufen lassen | sie zählt **abwärts**, und nach dem Start bleibt die volle Zeit eine Sekunde stehen, wie in der App | ☐ |
| H5 | Musik in der Pause „Aufbau“ starten, Testton Reihenwechsel | Musik wird beim Ton leiser, der Ton ist klar zu hören | ☐ |
| H6 | Reserve-Laptop anschließen: App starten, beide Testtöne, Latenztest und Vorlauf **übernehmen**, danach das Tablet wieder anschließen | Töne hörbar, Ton und Blinken fallen zusammen; Warnung zum Audio-Ausgabegerät am Tablet mit × schließen | Vorlauf ____ ms ☐ |

Zählt die Tafel bei H4 aufwärts oder springt sie sofort auf 23:59, im Protokoll notieren: Dann bleibt zwischen Tafel und App ein fester Unterschied, der kein Fehler der App ist.

## Teil C – Probespiel (24:00, Reihenzeit 60 s)

**So wird verglichen:** Die zweite Person achtet nur auf Tafel und Buzzer. Eintragen: **0** = zusammen, **+** = Buzzer nach der Tafel, **−** = davor, dazu geschätzt in Zehntelsekunden. Bei 23:00, 18:00 und 1:00 die Tafel mit dem Handy filmen (nahe am Zeitnehmerplatz, nur die Tafel, keine Personen); im Video lässt sich der Abstand genauer ablesen.

**Ein kleiner fester Unterschied ist normal:** Start und Sync drückt ein Mensch, meist 0,1–0,3 s nach der Tafel. Um diesen Wert kommen auch die Buzzer später.

| Marke | Was tun | Buzzer genau einmal | Abweichung |
|---|---|---|---|
| 24:00 | **Start** gleichzeitig mit der Tafel, danach bis 18:00 **kein** Sync | – | – |
| 23:00 | filmen | ☐ | ______ |
| 22:00 |  | ☐ | ______ |
| 21:00 |  | ☐ | ______ |
| 20:00 |  | ☐ | ______ |
| 19:00 |  | ☐ | ______ |
| 18:00 | filmen; danach bei 17:40 **Sync ▼** drücken, genau wenn die Tafel auf 17:40 springt (geht die App vor: **▲**) | ☐ | ______ |
| 17:00 |  | ☐ | ______ |
| 16:00 |  | ☐ | ______ |
| 15:00 |  | ☐ | ______ |
| 14:00 | danach bei etwa 13:30 Tafel und App **anhalten**, 30 s warten, beide **weiter**, bei 13:20 **Sync** | ☐ | ______ |
| 13:00 |  | ☐ | ______ |
| 12:00 |  | ☐ | ______ |
| 11:00 |  | ☐ | ______ |
| 10:00 |  | ☐ | ______ |
| 9:00 |  | ☐ | ______ |
| 8:00 | danach **+1 s** viermal drücken: Die App geht jetzt 4 s nach | ☐ | ______ |
| 7:00 | **Sync ▼**, genau wenn die Tafel auf 7:00 springt: Der Buzzer wird sofort nachgeholt | ☐ | ______ |
| 6:00 |  | ☐ | ______ |
| 5:00 |  | ☐ | ______ |
| 4:00 |  | ☐ | ______ |
| 3:00 |  | ☐ | ______ |
| 2:00 |  | ☐ | ______ |
| 1:00 | filmen | ☐ | ______ |
| 0:00 | nichts drücken | Sirene der Tafel ertönt, die App bleibt **stumm** und blinkt nicht ☐ | ______ |

Nach 00:00: Die App bleibt im Block „Probespiel“ und wechselt nicht von selbst. ☐

## Teil D – Pause, Musik und Kurzspiel

| Nr. | Was tun | OK, wenn | Ergebnis |
|---|---|---|---|
| D1 | Große Taste **„Weiter zu: Pause“**, dann unter **Pause anpassen** das Ende auf die Uhrzeit in etwa 3 Minuten setzen | Countdown zeigt die neue Zeit | ☐ |
| D2 | Musik starten und bis 00:00 laufen lassen | Musik wird beim Endsignal leiser, danach wieder lauter; das Endsignal ist klar zu hören | ☐ |
| D3 | **„Weiter zu: Kurzspiel“**, während Musik läuft | Musik blendet aus und stoppt; das Spiel wartet auf den Start | ☐ |
| D4 | Starten, nach der ersten Marke (2:30) die **Home-Taste** drücken, nach 10 s zurück | Spiel pausiert; Hinweis „Unterbrechung: … (Standby)“ | ☐ |
| D5 | **Weiter**, dann App aus der Übersicht wegwischen und neu starten | Spiel pausiert, kein Ton von selbst | ☐ |
| D6 | **Weiter** und bis 00:00 laufen lassen | jede restliche Marke und das Endsignal genau einmal; keine Marke doppelt | ☐ |

**Zum Schluss, noch in der Halle:** **Einstellungen → Über → Protokoll exportieren …** (am Laptop „Protokollordner öffnen“ und die Dateien kopieren). Danach „Turnier beenden“.

## Ergebnis

**Bestanden, wenn:**
- K1: Alle Marken ertönen genau einmal: kein Ausfall, kein Doppel.
- K2: Ton und Blinken fallen im Latenztest zusammen (H3).
- K3: Buzzer und Tafel liegen höchstens 0,5 s auseinander, auch nach Sync und nach Anhalten und Weiter.
- K4: Der Unterschied wächst bis zum ersten Sync nicht an: die Abweichungen bei 23:00 und 18:00 unterscheiden sich um höchstens 0,2 s.
- K5: 00:00 ist richtig behandelt: im Probespiel nur die Sirene der Tafel, in Pause und Kurzspiel das Endsignal der App, kein Blockwechsel von selbst.
- K6: Die Musik wird bei Signalen hörbar leiser, und die Signale sind in der Halle klar zu verstehen.
- K7: Teil A und Teil D sind in Ordnung.

☐ bestanden  ☐ nicht bestanden

Auffälligkeiten:

____________________________________________________________________

____________________________________________________________________

____________________________________________________________________

## Auswertung der Protokolldatei

Wird nach dem Test gemeinsam mit den Notizen gelesen:

- je Marke eine Zeile `eingeplant buzzer:… vorlauf=…ms` und eine Zeile `Aufblinken buzzer:… (Timer, …ms nach Soll)`
- Marke 7:00: `Kern-Signal buzzer:…: sofort gespielt`, höchstens ein Buzzer
- Bedienung: `Aktion remaining/sync …` mit der Restzeit danach
- keine Einträge der Stufe `error`

## Entscheidungen

Vom Nutzer am 29.12.2026 getroffen:

- **E1 – Halle:** Spieldauer 24:00, Reihenzeit 60 s. Die Tafel löst bei 00:00 selbst eine Sirene aus, deshalb ist das Endsignal der App im Probespiel aus. Das Endsignal der App wird in Pause und Kurzspiel geprüft.
- **E2 – Grenze gegenüber der Tafel (K3):** höchstens 0,5 s, weil Start und Sync von Hand kommen. Die 100 ms der Spezifikation gelten für Ton gegen Blinken (K2).
- **E3 – Sofort ausgelöste Töne:** Testton und nachgeholte Buzzer kommen auf dem Tablet rund 170 ms später, die Spezifikation erlaubt 100 ms. Als bekannte Abweichung angenommen, wenn die Marke 7:00 in der Halle nicht stört. Vorausgeplante Buzzer sind nicht betroffen.
- **E4 – Reserve-Laptop:** nur Start, Testton und Latenztest (V7, H6), kein zweites Probespiel.
