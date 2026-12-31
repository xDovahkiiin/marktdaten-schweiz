# Aufbau von paket.json

Die Datei ist JSON in UTF-8. Jeder Eintrag einer Liste und jedes Gebiet stehen auf einer eigenen Zeile, damit der Verlauf des Repos nur zeigt, was sich geändert hat. Alle Daten haben die Form JJJJ-MM-TT, alle Sätze stehen in Prozent.

Das Feld `aufbau` trägt die Nummer dieses Aufbaus, zurzeit 1. Eine spätere Änderung, nach der ein Leser die Datei falsch läse, bekommt eine neue Datei neben dieser. Wer liest, weist eine unbekannte Nummer ab.

```json
{
  "aufbau": 1,
  "lauf": "2026-12-28",
  "zinsen": {
    "referenzzinssatz": { … },
    "festhypothek": { … },
    "bundesobligation": { … },
    "leitzins": { … }
  },
  "gemeinden": {
    "verzeichnis": { … },
    "leerwohnungen": { … },
    "einwohner": { … },
    "neubau": { … }
  }
}
```

`lauf` ist der Tag, an dem der Lauf die Datei geschrieben hat. Das Paket führt immer alle Reihen ausser `leitzins`. Diese kam später dazu und fehlt samt ihrem Schlüssel, bis ihre Quelle zum ersten Mal geantwortet und die Prüfung bestanden hat. Danach bleibt auch sie im Paket.

## Felder jeder Reihe

| Feld | Bedeutung |
|---|---|
| `quelle` | Name der Quelle, wie eine Quellenangabe sie nennt |
| `adresse` | Adresse, unter der der Lauf sie abruft |
| `veroeffentlicht` | Tag, an dem die Quelle diesen Stand veröffentlicht hat |
| `geprueft` | Tag, an dem die Quelle zuletzt geantwortet und die Prüfung bestanden hat |

Fällt eine Quelle aus, liegt ihr `geprueft` vor dem Tag in `lauf`.

Beim Referenzzinssatz ist `veroeffentlicht` der jüngste Tag der Reihe, beim Verzeichnis der Tag, seit dem der jüngste Gemeindestand gilt.

## Zinsen

`werte` ist eine Liste von Paaren aus Tag und Satz, aufsteigend nach Tag, jeder Tag höchstens einmal.

```json
"werte": [
["2026-09-02",1.25],
["2026-12-02",1.25]
]
```

| Reihe | Der Tag bedeutet |
|---|---|
| `referenzzinssatz` | Tag, ab dem der Satz nach dem BWO gilt. Er gilt bis zum nächsten Tag der Reihe, auch wenn er gleich bleibt |
| `festhypothek` | letzter Tag des Monats, für den die SNB den Median nennt |
| `bundesobligation` | bis Juli 2025 der letzte Tag des Monats, danach der Handelstag |
| `leitzins` | Tag, an dem der Satz galt. Ein neuer Satz steht ab dem Tag, seit dem er gilt |

Fehlt ein Tag, führt die Quelle keinen Wert dafür. Leere Werte gibt es bei den Zinsen nicht.

## Verzeichnis

| Feld | Eintrag |
|---|---|
| `kantone` | `["ZH","Zürich"]`, Kürzel und Name, 26 Einträge in der Reihenfolge des BFS |
| `gemeinden` | `[198,"Uster","ZH"]`, Nummer des BFS, amtlicher Name, Kanton |
| `vorgaenger` | `[4000,"2026-01-01",2016,"Fétigny","FR",2056]`, Nummer der Mutation, Tag, an dem sie in Kraft trat, Nummer, Name und Kanton der Gemeinde davor, Nummer der Gemeinde danach |

`vorgaenger` führt die Mutationen seit dem 01.01.2002, bei denen eine Nummer aufgeht oder sich teilt. Blosse Wechsel von Name oder Bezirk fehlen. Der Kanton der Gemeinde davor ist `null`, wenn das BFS ihn zu dieser Mutation nicht nennt. Die Nummer danach kann ihrerseits seither aufgegangen sein.

## Leerwohnungen, Einwohner, Neubau

`jahre` ist die Liste der Jahre, aufsteigend. `anzahl` führt je Gebiet eine Liste mit einer ganzen Zahl je Jahr. Der Schlüssel ist die Nummer der Gemeinde, das Kürzel des Kantons oder `CH` für die Schweiz.

```json
"jahre": [2025,2026],
"anzahl": {
"198":[226,248],
"ZH":[3815,4189],
"CH":[48455,45493]
}
```

| Reihe | Die Anzahl bedeutet |
|---|---|
| `leerwohnungen` | leer stehende Wohnungen am 1. Juni |
| `einwohner` | ständige Wohnbevölkerung am 31. Dezember |
| `neubau` | im Jahr neu erstellte Wohnungen |

`leerwohnungen` führt zusätzlich `ziffer`, gleich gebaut wie `anzahl`, mit der Leerwohnungsziffer in Prozent.

Ein Wert ist `null`, wenn es für das Gebiet auf dem heutigen Gemeindestand keine Zahl gibt. Nach einer Aufteilung betrifft das `anzahl` und `ziffer` in den Jahren davor, nach einer Fusion nur `ziffer`, bis das BFS sie auf dem neuen Stand rechnet.

## berichtigungen.csv

Das Protokoll trennt mit Strichpunkten und führt je berichtigtem Wert eine Zeile. `Lauf` ist der Tag des Laufs, `Reihe` der Name aus dem Paket, `Grösse` ist «Satz», «Anzahl» oder «Ziffer». `Gebiet` steht wie im Paket und ist bei den Zinsen leer, `Zeitpunkt` ist der Tag oder das Jahr. Danach folgen der alte und der neue Wert.
