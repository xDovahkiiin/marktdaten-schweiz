# Marktdaten Schweiz

Die Datei `paket.json` führt Zinsen, Leerwohnungen, Einwohner und Neubau der Schweiz aus amtlichen Quellen. Ein Lauf auf GitHub holt die Zahlen jeden Montag früh, prüft sie und schreibt die Datei neu. Sie liegt unter

`https://raw.githubusercontent.com/xDovahkiiin/marktdaten-schweiz/main/paket.json`

und lässt sich dort auch aus einer lokalen HTML-Datei laden. Ihren Aufbau beschreibt [`FORMAT.md`](FORMAT.md).

## Was das Paket führt und woher es stammt

| Reihe | Umfang | Quelle |
|---|---|---|
| Referenzzinssatz | jede Veröffentlichung seit September 2008 | Bundesamt für Wohnungswesen (BWO), [Entwicklung Referenzzinssatz und Durchschnittszinssatz](https://www.bwo.admin.ch/de/entwicklung-referenzzinssatz-und-durchschnittszinssatz) |
| Festhypothek zehn Jahre, Median der publizierten Sätze | Monatsende seit Dezember 2007 | Schweizerische Nationalbank (SNB), Datenportal, [Würfel zikrepro](https://data.snb.ch/de/topics/ziredev/cube/zikrepro) |
| Rendite der Bundesobligation, zehn Jahre | Monatsende von Januar 1988 bis Juli 2025, danach jeder Handelstag seit dem 29.12.2025 | SNB, bis Juli 2025 Datenportal, Würfel rendoblim, danach [`interestRates.xlsx`](https://www.snb.ch/public/rates/interestRates.xlsx) |
| Leitzins der SNB | Tageswerte seit dem 13.06.2019, davor gab es keinen Leitzins | SNB, bis zum 25.12.2026 Datenportal, [Würfel snbgwdzid](https://data.snb.ch/de/topics/snb/cube/snbgwdzid), danach [`interestRates.xlsx`](https://www.snb.ch/public/rates/interestRates.xlsx) |
| Leer stehende Wohnungen und Leerwohnungsziffer | jeder 1. Juni seit 2002 | Bundesamt für Statistik (BFS), Leerwohnungszählung |
| Einwohner, ständige Wohnbevölkerung | jeder 31. Dezember seit 2016 | BFS, Statistik der Bevölkerung und der Haushalte |
| Neu erstellte Wohnungen | jedes Jahr seit 2015 | BFS, Bau- und Wohnbaustatistik |
| Gemeinden mit Nummer, Name und Kanton, dazu die Vorgänger seit 2002 | Stand am Tag des Laufs | BFS, Amtliches Gemeindeverzeichnis der Schweiz |

Die drei Reihen zu Wohnungen und Einwohnern stehen je Gemeinde, Kanton und Schweiz. Zu jeder Reihe nennt das Paket die Adresse der Quelle, den Tag der Veröffentlichung und den Tag, an dem die Quelle zuletzt geantwortet und die Prüfung bestanden hat.

Die SNB führt in ihrer Datei nur die Tage der letzten zwölf Monate und hat die Monatsreihe im Juli 2025 beendet. Was sie nicht mehr führt, steht als Anfangsbestand unter `anfangsbestand/`. Vom August 2025 bis zum 28.12.2025 hat das Paket darum keinen Wert der Bundesobligation. Der Anfangsbestand des Leitzinses stammt aus dem Würfel und reicht vom 13.06.2019 bis zum 25.12.2026. Nachgeführt wird der Leitzins aus der Datei, weil sie ihn bis zum Tag des Abrufs nennt.

## Unter welchen Bedingungen

Die Zahlen gehören ihren Quellen, und wer sie weiterverwendet, hält sich an deren Bedingungen.

- SNB. Die Zahlen dürfen für nicht kommerzielle Zwecke mit Angabe der Quelle verwendet werden ([Rechtliche Hinweise](https://www.snb.ch/de/srv/disclaimer_copyright)).
- BFS. Die Zahlen sind seit dem 15.07.2026 frei nutzbar, auch für kommerzielle Zwecke, mit Angabe der Quelle ([Open Government Data](https://www.bfs.admin.ch/de/open-government-data-bfs-de), [Nutzungsbedingungen](https://www.bfs.admin.ch/de/nutzungsbedingungen)).
- BWO. Es gelten die [rechtlichen Hinweise der Bundesbehörden](https://www.admin.ch/de/rechtliches). Das Paket übernimmt von der Seite nur den Satz und sein Datum.

## Was der Lauf prüft

Eine Quelle kommt nur ins Paket, wenn sie alle ihre Regeln besteht.

- Der Referenzzinssatz ist ein Vielfaches von 0.25 % und ändert sich je Veröffentlichung um höchstens 0.25 Prozentpunkte.
- Festhypothek, Bundesobligation und Leitzins ändern sich von Monat zu Monat um höchstens 1 Prozentpunkt. Ein Tageswert zählt gegen den letzten Wert des Monats davor.
- Die Gemeinden eines Kantons ergeben den Kanton, die Kantone die Schweiz.
- Keine Reihe wird kürzer, und keine Gemeinde des Verzeichnisses fehlt.

Fällt eine Quelle durch oder antwortet sie nicht, behält ihre Reihe Werte und Prüfdatum. Die übrigen Reihen werden nachgeführt und veröffentlicht, und der Lauf endet rot mit dem Grund. Berichtigt eine Quelle einen früheren Wert, gilt der neue, und `berichtigungen.csv` hält alt und neu fest.

## Gemeinden, die fusionieren oder den Kanton wechseln

Alle Reihen stehen auf dem Gemeindestand des heutigen Verzeichnisses. Führt eine Quelle noch den alten Stand, legt der Lauf ihre Zahlen nach den Mutationen des BFS um.

- Nach einer Fusion ist die Anzahl die Summe der Vorgänger. Die Leerwohnungsziffer lässt sich nicht addieren und bleibt leer, bis das BFS sie auf dem neuen Stand rechnet.
- Teilt sich eine Gemeinde auf mehrere auf, bleiben die Jahre davor leer.
- Bei Einwohnern und Neubau ist der Kanton die Summe seiner heutigen Gemeinden. Bern und Jura weichen dadurch von der Tabelle des BFS ab, weil Moutier seit dem 01.01.2026 zum Jura gehört.
- Bei den Leerwohnungen gelten für die Kantone die veröffentlichten Zahlen. Die Summe der Gemeinden darf davon nur abweichen, wenn später eine Gemeinde zwischen den zwei betroffenen Kantonen gewechselt hat. Das trifft auf das Jahr 2018 in Bern und Freiburg zu.

## Lauf von Hand starten

Auf GitHub unter «Actions» links den Ablauf «Lauf» wählen und mit «Run workflow» auf `main` starten. Nach etwa einer Minute steht das neue Paket auf `main`.

GitHub schaltet den Zeitplan eines öffentlichen Repos nach 60 Tagen ohne Aktivität ab. Der Lauf schreibt darum jede Woche das Prüfdatum und schaltet seinen Zeitplan jedes Mal wieder ein. Steht er trotzdem still, hilft an derselben Stelle der Knopf «Enable workflow».

## Auf dem eigenen Rechner

Verlangt ist Node 22, weitere Pakete braucht es nicht.

- `npm test` prüft ohne Netz.
- `npm run trocken` holt und prüft alle Quellen, ohne eine Datei zu ändern.
- `npm run lauf` schreibt `paket.json` und `berichtigungen.csv`.

Je Quelle liegt unter `lauf/quellen/` ein Modul, in dem Abruf und Lesen getrennt sind. Die Regeln stehen in `lauf/pruefen.mjs`, die Umlegung auf den heutigen Gemeindestand in `lauf/gemeindestand.mjs`. Die Antworten unter `pruefung/antworten/` haben die Form der echten, ihre Zahlen zu den Gemeinden sind erfunden.
