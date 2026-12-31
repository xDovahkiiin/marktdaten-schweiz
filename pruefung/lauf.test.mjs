import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { anfangsbestand, laufe, quellenImNetz } from '../lauf/lauf.mjs';
import { lies, schreibe } from '../lauf/paket.mjs';
import { fuehreNach } from '../lauf/zusammensetzen.mjs';
import { faelltAus, gelesen, gemeinde, mutation, quellen } from './hilfe.mjs';

const BESTAND = { bundesobligation: [['2025-12-30', 0.333], ['2026-11-30', 0.55]], leitzins: [['2025-06-19', 0.25], ['2025-06-20', 0], ['2026-11-30', 0]] };
const ersterLauf = (anders) => fuehreNach({ heute: '2026-12-28', anfangsbestand: BESTAND, quellen: quellen(anders) });
const naechsterLauf = (bisher, anders) => fuehreNach({ bisher, heute: '2027-01-04', anfangsbestand: BESTAND, quellen: quellen(anders) });

test('Erster Lauf: Jede Reihe steht mit Quelle, Adresse, Tag der Veröffentlichung und Prüfdatum im Paket', async () => {
  const { paket, berichtigungen, fehler } = await ersterLauf();
  assert.deepEqual([paket.aufbau, paket.lauf, berichtigungen, fehler], [1, '2026-12-28', [], []]);
  const kopf = ({ quelle, adresse, veroeffentlicht, geprueft }) => [quelle, adresse.split('/')[2], veroeffentlicht, geprueft];
  assert.deepEqual(Object.fromEntries(Object.entries({ ...paket.zinsen, ...paket.gemeinden }).map(([reihe, angaben]) => [reihe, kopf(angaben)])), {
    referenzzinssatz: ['BWO, Referenzzinssatz', 'www.bwo.admin.ch', '2026-12-02', '2026-12-28'],
    festhypothek: ['SNB, Median Festhypothek zehn Jahre', 'data.snb.ch', '2026-12-01', '2026-12-28'],
    bundesobligation: ['SNB, Rendite der Bundesobligation zehn Jahre', 'www.snb.ch', '2026-12-24', '2026-12-28'],
    leitzins: ['SNB, Leitzins', 'www.snb.ch', '2026-12-24', '2026-12-28'],
    verzeichnis: ['BFS, Amtliches Gemeindeverzeichnis der Schweiz', 'www.agvchapp.bfs.admin.ch', '2026-01-01', '2026-12-28'],
    leerwohnungen: ['BFS, Leerwohnungszählung', 'disseminate.stats.swiss', '2026-09-10', '2026-12-28'],
    einwohner: ['BFS, Statistik der Bevölkerung und der Haushalte', 'www.pxweb.bfs.admin.ch', '2026-08-20', '2026-12-28'],
    neubau: ['BFS, Bau- und Wohnbaustatistik', 'www.pxweb.bfs.admin.ch', '2026-07-21', '2026-12-28'],
  });
});

test('Erster Lauf: Die Zinsreihe beginnt mit dem Anfangsbestand', async () => {
  const { paket } = await ersterLauf();
  assert.deepEqual(paket.zinsen.bundesobligation.werte, [
    ['2025-12-30', 0.333],
    ['2026-11-30', 0.55],
    ['2026-12-21', 0.57],
    ['2026-12-22', 0.599],
    ['2026-12-23', 0.592],
  ]);
});

test('Anfangsbestand im Repo: Monatsende bis Juli 2025, danach Tageswerte ab dem 29.12.2025', () => {
  const { bundesobligation, festhypothek } = anfangsbestand(fileURLToPath(new URL('../anfangsbestand', import.meta.url)));
  assert.deepEqual([bundesobligation[0], bundesobligation[450], bundesobligation[451], bundesobligation[452], bundesobligation.at(-1), bundesobligation.length], [
    ['1988-01-31', 4.092],
    ['2025-07-31', 0.378],
    ['2025-12-29', 0.335],
    ['2025-12-30', 0.333],
    ['2026-12-23', 0.592],
    701,
  ]);
  assert.deepEqual([festhypothek[0], festhypothek.at(-1), festhypothek.length], [['2007-12-31', 4.3], ['2026-10-31', 2.09], 227]);
});

test('Anfangsbestand im Repo: Der Leitzins führt alle 1967 Tage des Würfels seit dem 13.06.2019, jede Änderung an ihrem Tag', () => {
  const { leitzins } = anfangsbestand(fileURLToPath(new URL('../anfangsbestand', import.meta.url)));
  assert.deepEqual([leitzins.length, leitzins.at(-1)], [1967, ['2026-12-25', 0]]);
  assert.deepEqual(
    leitzins.filter(([, satz], stelle) => satz !== leitzins[stelle - 1]?.[1]),
    [
      ['2019-06-13', -0.75],
      ['2022-06-17', -0.25],
      ['2022-09-23', 0.5],
      ['2022-12-16', 1],
      ['2023-03-24', 1.5],
      ['2023-06-23', 1.75],
      ['2024-03-22', 1.5],
      ['2024-06-21', 1.25],
      ['2024-09-27', 1],
      ['2024-12-13', 0.5],
      ['2025-03-21', 0.25],
      ['2025-06-20', 0],
    ],
  );
});

test('Erster Lauf: Einwohner und Neubau führen die letzten zehn Jahre, Leerwohnungen alle', async () => {
  const { paket } = await ersterLauf();
  const { einwohner, neubau, leerwohnungen } = paket.gemeinden;
  assert.deepEqual([einwohner.jahre[0], einwohner.jahre.at(-1), einwohner.anzahl.CH.length], [2016, 2025, 10]);
  assert.deepEqual([neubau.jahre[0], neubau.jahre.at(-1), neubau.anzahl.CH.length], [2015, 2024, 10]);
  assert.deepEqual(leerwohnungen.jahre, [2018, 2025, 2026]);
});

test('Erster Lauf: Einwohner stehen auf dem heutigen Verzeichnis, Moutier zählt zum Jura', async () => {
  const { anzahl } = (await ersterLauf()).paket.gemeinden.einwohner;
  const im2025 = Object.fromEntries(Object.entries(anzahl).map(([gebiet, reihe]) => [gebiet, reihe.at(-1)]));
  // In der Tabelle stehen Bern mit 920 und der Jura mit 710, darin Moutier mit 510 bei Bern.
  assert.deepEqual(im2025, { 231: 210, 351: 410, 2056: 250, 2275: 610, 2525: 336, 3781: 310, 6711: 710, 6831: 510, ZH: 210, BE: 410, FR: 860, SO: 336, GR: 310, JU: 1220, CH: 3346 });
});

test('Leerwohnungen: Für die Kantone gelten die veröffentlichten Zahlen', async () => {
  const { anzahl, ziffer } = (await ersterLauf()).paket.gemeinden.leerwohnungen;
  // 2018 ergeben die Gemeinden 30 für Bern und 47 für Freiburg.
  assert.deepEqual([anzahl.BE[0], anzahl.FR[0], ziffer.BE[0]], [31, 46, 0.61]);
});

test('Ohne neue Zahl rückt nur das Prüfdatum vor', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, berichtigungen, fehler } = await naechsterLauf(bisher);
  assert.deepEqual([berichtigungen, fehler], [[], []]);
  assert.equal(schreibe(paket), schreibe(bisher).replaceAll('2026-12-28', '2027-01-04'));
});

test('Quelle fällt aus: Ihre Reihe behält Werte und Prüfdatum, die übrigen rücken vor, der Lauf nennt den Grund', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, fehler } = await naechsterLauf(bisher, {
    festhypothek: faelltAus('Status 503 von data.snb.ch'),
    referenzzinssatz: async () => gelesen('referenzzinssatz', ({ werte }) => void werte.push(['2027-01-03', 1])),
  });
  assert.deepEqual(fehler, [{ reihe: 'festhypothek', grund: 'Status 503 von data.snb.ch' }]);
  assert.deepEqual(paket.zinsen.festhypothek, bisher.zinsen.festhypothek);
  assert.equal(paket.zinsen.festhypothek.geprueft, '2026-12-28');
  assert.deepEqual([paket.zinsen.referenzzinssatz.werte.at(-1), paket.zinsen.referenzzinssatz.geprueft, paket.lauf], [['2027-01-03', 1], '2027-01-04', '2027-01-04']);
});

test('Quelle fällt durch: Kein Wert von ihr kommt ins Paket, auch kein richtiger', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, berichtigungen, fehler } = await naechsterLauf(bisher, {
    festhypothek: async () => gelesen('festhypothek', ({ werte }) => void (werte.push(['2026-11-30', 2.1], ['2026-12-31', 21]), (werte[0][1] = 2.04))),
  });
  assert.deepEqual(fehler, [
    { reihe: 'festhypothek', grund: 'Der Satz der Festhypothek ändert sich vom 30.11.2026 zum 31.12.2026 von 2.1 auf 21 %, zulässig ist 1 Prozentpunkt von Monat zu Monat' },
  ]);
  assert.deepEqual([paket.zinsen.festhypothek, berichtigungen], [bisher.zinsen.festhypothek, []]);
});

for (const [reihe, aendere, grund] of [
  ['referenzzinssatz', ({ werte }) => void (werte.at(-1)[1] = 1.3), 'Der Referenzzinssatz vom 02.12.2026 ist mit 1.3 % kein Vielfaches von 0.25 %'],
  ['bundesobligation', ({ werte }) => void (werte.at(-1)[1] = 5.92), 'Die Rendite der Bundesobligation ändert sich vom 30.11.2026 zum 23.12.2026 von 0.55 auf 5.92 %, zulässig ist 1 Prozentpunkt von Monat zu Monat'],
  ['leitzins', ({ werte }) => void (werte.at(-1)[1] = 1.01), 'Der Leitzins ändert sich vom 30.11.2026 zum 24.12.2026 von 0 auf 1.01 %, zulässig ist 1 Prozentpunkt von Monat zu Monat'],
  ['verzeichnis', ({ gemeinden }) => void gemeinden.shift(), 'Zell (ZH) (231) fehlt im Verzeichnis, und keine Mutation nennt den Grund'],
  ['leerwohnungen', ({ anzahl }) => void (anzahl[231][2] = 6), 'Im Jahr 2026 ergeben die Gemeinden 6 statt 5 für ZH'],
  ['einwohner', ({ gemeinden }) => void (gemeinden[231][11] = 211), 'Im Jahr 2025 ergeben die Gemeinden 211 statt 210 für Zürich'],
  ['neubau', ({ schweiz }) => void (schweiz[11] = 335), 'Im Jahr 2024 ergeben die Kantone 334 statt 335 für die Schweiz'],
]) {
  test(`Jede Reihe geht durch ihre Regel: ${reihe}`, async () => {
    const { paket: bisher } = await ersterLauf();
    const { paket, fehler } = await naechsterLauf(bisher, { [reihe]: async () => gelesen(reihe, aendere) });
    assert.deepEqual(fehler, [{ reihe, grund }]);
    const teil = reihe in bisher.zinsen ? 'zinsen' : 'gemeinden';
    assert.deepEqual(paket[teil][reihe], bisher[teil][reihe]);
  });
}

test('Gemeindereihe: Fehlt eine Gemeinde des Verzeichnisses in der Quelle, fällt die Quelle durch, auch wenn das Paket sie schon führt', async () => {
  const { paket: bisher } = await ersterLauf();
  const { fehler } = await naechsterLauf(bisher, {
    leerwohnungen: async () => gelesen('leerwohnungen', ({ ziffer }) => void delete ziffer[231]),
    neubau: async () =>
      gelesen('neubau', (angaben) => {
        delete angaben.gemeinden[231];
        angaben.kantone[0] = { ...angaben.kantone[0], gemeinden: [], werte: angaben.jahre.map(() => 0) };
        angaben.schweiz = angaben.jahre.map((_, stelle) => angaben.kantone.reduce((summe, { werte }) => summe + werte[stelle], 0));
      }),
  });
  const grund = 'Zell (ZH) (231) steht im Verzeichnis und fehlt in der Reihe';
  assert.deepEqual(fehler, [
    { reihe: 'leerwohnungen', grund },
    { reihe: 'neubau', grund },
  ]);
});

test('Quelle kürzt ihre Reihe: Das Paket behält jeden Wert, den sie nicht mehr führt', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, berichtigungen, fehler } = await naechsterLauf(bisher, {
    bundesobligation: async () => ({ veroeffentlicht: '2027-01-04', werte: [['2026-12-23', 0.592], ['2027-01-04', 0.6]] }),
    einwohner: async () =>
      gelesen('einwohner', (angaben) => {
        const ab = (reihe) => reihe.slice(8);
        angaben.jahre = ab(angaben.jahre);
        angaben.schweiz = ab(angaben.schweiz);
        angaben.kantone.forEach((kanton) => (kanton.werte = ab(kanton.werte)));
        angaben.gemeinden = Object.fromEntries(Object.entries(angaben.gemeinden).map(([nummer, reihe]) => [nummer, ab(reihe)]));
      }),
  });
  assert.deepEqual([berichtigungen, fehler], [[], []]);
  assert.deepEqual(
    paket.zinsen.bundesobligation.werte.map(([tag]) => tag),
    ['2025-12-30', '2026-11-30', '2026-12-21', '2026-12-22', '2026-12-23', '2027-01-04'],
  );
  assert.deepEqual([paket.gemeinden.einwohner.jahre, paket.gemeinden.einwohner.anzahl], [bisher.gemeinden.einwohner.jahre, bisher.gemeinden.einwohner.anzahl]);
});

test('Berichtigung: Der neue Wert gilt, alt und neu stehen im Protokoll', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, berichtigungen } = await naechsterLauf(bisher, {
    festhypothek: async () => gelesen('festhypothek', ({ werte }) => void (werte[1][1] = 2.21)),
    leerwohnungen: async () => gelesen('leerwohnungen', ({ ziffer }) => void (ziffer[2275][1] = 0.95)),
  });
  assert.deepEqual(berichtigungen, [
    { reihe: 'festhypothek', groesse: 'Satz', gebiet: '', zeitpunkt: '2026-09-30', alt: 2.2, neu: 2.21 },
    { reihe: 'leerwohnungen', groesse: 'Ziffer', gebiet: '2275', zeitpunkt: '2025', alt: 0.9, neu: 0.95 },
  ]);
  assert.deepEqual([paket.zinsen.festhypothek.werte[1], paket.gemeinden.leerwohnungen.ziffer[2275]], [['2026-09-30', 2.21], [1, 0.95, 0.91]]);
});

test('Ein neues Jahr kommt dazu, das älteste bleibt', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket } = await naechsterLauf(bisher, {
    neubau: async () =>
      gelesen('neubau', (angaben) => {
        angaben.jahre.push(2025);
        [angaben.schweiz, ...angaben.kantone.map(({ werte }) => werte), ...Object.values(angaben.gemeinden)].forEach((reihe) => reihe.push(reihe.at(-1)));
      }),
  });
  assert.deepEqual([paket.gemeinden.neubau.jahre[0], paket.gemeinden.neubau.jahre.at(-1), paket.gemeinden.neubau.jahre.length], [2015, 2025, 11]);
});

/** Auf den 01.01.2027 fusioniert Bever mit Zell, das Verzeichnis kennt es, die Tabellen noch nicht. */
const nachFusion = async () =>
  gelesen('verzeichnis', (angaben) => {
    angaben.veroeffentlicht = '2027-01-01';
    angaben.gemeinden = [...angaben.gemeinden.filter(({ nummer }) => nummer !== 231 && nummer !== 351), gemeinde(360, 'Bernzell', 'BE')];
    angaben.mutationen.push(mutation(4010, '2027-01-01', [231, 'Zell (ZH)', 'ZH'], [360, 'Bernzell', 'BE']), mutation(4010, '2027-01-01', [351, 'Bern', 'BE'], [360, 'Bernzell', 'BE']));
  });

test('Fusion im Verzeichnis vor den Tabellen: Anzahlen zählen zusammen, die Ziffer ist leer, bis das BFS umrechnet', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, berichtigungen, fehler } = await naechsterLauf(bisher, { verzeichnis: nachFusion });
  assert.deepEqual([berichtigungen, fehler], [[], []]);
  const { leerwohnungen, einwohner } = paket.gemeinden;
  assert.deepEqual([leerwohnungen.anzahl[360], leerwohnungen.ziffer[360], leerwohnungen.anzahl[231]], [[33, 35, 37], [null, null, null], undefined]);
  assert.deepEqual([einwohner.anzahl[360].at(-1), einwohner.anzahl.BE.at(-1)], [620, 620]);
  const umgerechnet = async () =>
    gelesen('leerwohnungen', ({ anzahl, ziffer }) => {
      anzahl[360] = [33, 35, 37];
      ziffer[360] = [0.55, 0.59, 0.62];
      [anzahl, ziffer].forEach((reihen) => (delete reihen[231], delete reihen[351]));
      anzahl.BE = [34, 35, 37];
      delete anzahl.ZH;
    });
  const danach = await naechsterLauf(paket, { verzeichnis: nachFusion, leerwohnungen: umgerechnet });
  assert.deepEqual([danach.fehler, danach.paket.gemeinden.leerwohnungen.ziffer[360]], [[], [0.55, 0.59, 0.62]]);
});

test('Fusion, während die Quelle ausfällt: Auch die behaltene Reihe steht auf dem neuen Verzeichnis', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket } = await naechsterLauf(bisher, { verzeichnis: nachFusion, einwohner: faelltAus(), leerwohnungen: faelltAus() });
  const { einwohner, leerwohnungen } = paket.gemeinden;
  assert.deepEqual([einwohner.geprueft, einwohner.anzahl[360].at(-1), einwohner.anzahl[351], einwohner.anzahl.BE.at(-1), einwohner.anzahl.CH.at(-1)], ['2026-12-28', 620, undefined, 620, 3346]);
  assert.deepEqual([leerwohnungen.anzahl[360], leerwohnungen.ziffer[360], leerwohnungen.anzahl.BE], [[33, 35, 37], [null, null, null], [31, 31, 32]]);
});

test('Fällt das Verzeichnis aus, bleiben Gemeinden und Mutationen, und die Tabellen gehen trotzdem auf', async () => {
  const bisher = lies(schreibe((await ersterLauf()).paket));
  const { paket, fehler } = await naechsterLauf(bisher, { verzeichnis: faelltAus() });
  assert.deepEqual(fehler.map(({ reihe }) => reihe), ['verzeichnis']);
  assert.deepEqual([paket.gemeinden.verzeichnis.geprueft, paket.gemeinden.einwohner.geprueft, paket.gemeinden.leerwohnungen.geprueft], ['2026-12-28', '2027-01-04', '2027-01-04']);
});

const SIEBEN = ['referenzzinssatz', 'festhypothek', 'bundesobligation', 'verzeichnis', 'leerwohnungen', 'einwohner', 'neubau'];

for (const reihe of [...SIEBEN, 'leitzins']) {
  test(`Ohne Bestand gibt es kein Paket, solange eine Quelle fehlt: ${reihe}`, async () => {
    const { paket, fehler } = await ersterLauf({ [reihe]: faelltAus() });
    assert.deepEqual([paket, fehler], [null, [{ reihe, grund: 'Status 503 von beispiel.ch' }]]);
  });
}

/** Ein Paket, wie es vor der Aufnahme des Leitzinses aussah. `ausser` nimmt weitere Reihen weg. */
async function paketVorDemLeitzins(...ausser) {
  const { paket } = await ersterLauf();
  const ohne = (reihen) => Object.fromEntries(Object.entries(reihen).filter(([reihe]) => ![...ausser, 'leitzins'].includes(reihe)));
  return { ...paket, zinsen: ohne(paket.zinsen), gemeinden: ohne(paket.gemeinden) };
}

test('Erster Lauf mit dem Leitzins: Er beginnt mit dem Anfangsbestand, und jede andere Reihe bleibt Byte für Byte', async () => {
  const bisher = await paketVorDemLeitzins();
  const { paket, berichtigungen, fehler } = await naechsterLauf(bisher);
  assert.deepEqual([berichtigungen, fehler], [[], []]);
  const dazu = `,
"leitzins":{
"quelle":"SNB, Leitzins",
"adresse":"https://www.snb.ch/public/rates/interestRates.xlsx",
"veroeffentlicht":"2026-12-24",
"geprueft":"2027-01-04",
"werte":[
["2025-06-19",0.25],
["2025-06-20",0],
["2026-11-30",0],
["2026-12-21",0],
["2026-12-22",0],
["2026-12-23",0],
["2026-12-24",0]
]
}`;
  const mit = schreibe(paket);
  assert.equal(mit.split(dazu).length, 2);
  assert.equal(mit.replace(dazu, ''), schreibe(bisher).replaceAll('2026-12-28', '2027-01-04'));
});

for (const reihe of SIEBEN) {
  test(`Erster Lauf mit dem Leitzins: Fehlt eine der anderen Reihen, gibt es kein Paket: ${reihe}`, async () => {
    const { paket, fehler } = await naechsterLauf(await paketVorDemLeitzins(reihe), { [reihe]: faelltAus() });
    assert.deepEqual([paket, fehler.map((eintrag) => eintrag.reihe)], [null, [reihe]]);
  });
}

test('Zweiter Lauf: Fällt der Leitzins aus, behält er Werte und Prüfdatum wie jede andere Reihe', async () => {
  const { paket: bisher } = await naechsterLauf(await paketVorDemLeitzins());
  const { paket, fehler } = await fuehreNach({ bisher, heute: '2027-01-11', anfangsbestand: BESTAND, quellen: quellen({ leitzins: faelltAus() }) });
  assert.deepEqual(fehler, [{ reihe: 'leitzins', grund: 'Status 503 von beispiel.ch' }]);
  assert.deepEqual(paket.zinsen.leitzins, bisher.zinsen.leitzins);
  assert.deepEqual([paket.zinsen.leitzins.geprueft, paket.zinsen.bundesobligation.geprueft, paket.zinsen.leitzins.werte.length], ['2027-01-04', '2027-01-11', 7]);
});

test('Berichtigung des Leitzinses: Der neue Satz gilt ab dem berichtigten Tag, alt und neu stehen im Protokoll', async () => {
  const { paket: bisher } = await ersterLauf();
  const { paket, berichtigungen } = await naechsterLauf(bisher, { leitzins: async () => gelesen('leitzins', ({ werte }) => void (werte[2][1] = 0.25)) });
  assert.deepEqual(berichtigungen, [{ reihe: 'leitzins', groesse: 'Satz', gebiet: '', zeitpunkt: '2026-12-23', alt: 0, neu: 0.25 }]);
  assert.deepEqual(paket.zinsen.leitzins.werte.slice(-2), [['2026-12-23', 0.25], ['2026-12-24', 0]]);
});

test('Datei: Schreiben und Lesen ergeben dasselbe Paket, jede Gemeinde steht auf einer Zeile', async () => {
  const text = schreibe((await ersterLauf()).paket);
  assert.equal(schreibe(lies(text)), text);
  const zeilen = text.split('\n');
  assert.ok(zeilen.includes('[2275,"Murten","FR"],'));
  assert.ok(zeilen.includes('[3957,"2022-01-01",661,"Clavaleyres","BE",2275],'));
  assert.ok(zeilen.includes('"2275":[45,40,41],'));
  assert.ok(!text.includes('Klosters'), 'ein blosser Wechsel des Namens steht nicht unter den Vorgängern');
});

/** Ein Ordner wie das Repo, mit dem Anfangsbestand und ohne Paket. */
function ordner(t) {
  const pfad = mkdtempSync(join(tmpdir(), 'lauf-'));
  t.after(() => rmSync(pfad, { recursive: true }));
  cpSync(new URL('../anfangsbestand', import.meta.url), join(pfad, 'anfangsbestand'), { recursive: true });
  return pfad;
}

test('Lauf im Ordner: Er schreibt Paket und Protokoll und meldet eine durchgefallene Quelle', async (t) => {
  const pfad = ordner(t);
  const erster = await laufe({ ordner: pfad, heute: '2026-12-28', quellen: quellen(), ohneSchreiben: false });
  assert.equal(erster.bestanden, true);
  const zweiter = await laufe({
    ordner: pfad,
    heute: '2027-01-04',
    quellen: quellen({ neubau: faelltAus('Status 500 von beispiel.ch'), festhypothek: async () => gelesen('festhypothek', ({ werte }) => void (werte[1][1] = 2.21)) }),
    ohneSchreiben: false,
  });
  assert.equal(zweiter.bestanden, false);
  assert.match(zweiter.bericht, /^FEHLER BFS, neu erstellte Wohnungen: Status 500 von beispiel\.ch$/m);
  assert.match(zweiter.bericht, /^- BFS, neu erstellte Wohnungen: veröffentlicht am 21\.07\.2026, geprüft am 28\.12\.2026$/m);
  assert.equal(readFileSync(join(pfad, 'berichtigungen.csv'), 'utf8'), 'Lauf;Reihe;Grösse;Gebiet;Zeitpunkt;alt;neu\n2027-01-04;festhypothek;Satz;;2026-09-30;2.2;2.21\n');
  assert.equal(JSON.parse(readFileSync(join(pfad, 'paket.json'), 'utf8')).lauf, '2027-01-04');
});

test('Lauf ohne Schreiben: Er meldet dasselbe und legt keine Datei an', async (t) => {
  const pfad = ordner(t);
  const { bericht, bestanden } = await laufe({ ordner: pfad, heute: '2026-12-28', quellen: quellen(), ohneSchreiben: true });
  assert.equal(bestanden, true);
  assert.match(bericht, /^Grösse von paket\.json: \d+ Bytes, gepackt \d+ Bytes$/m);
  assert.deepEqual([existsSync(join(pfad, 'paket.json')), existsSync(join(pfad, 'berichtigungen.csv'))], [false, false]);
});

for (const [fall, quelle, grund] of [
  ['aus', faelltAus('Status 503 von www.snb.ch'), 'Status 503 von www.snb.ch'],
  ['durch', async () => gelesen('leitzins', ({ werte }) => void (werte.at(-1)[1] = 1.01)), 'Der Leitzins ändert sich vom 30.11.2026 zum 24.12.2026 von 0 auf 1.01 %, zulässig ist 1 Prozentpunkt von Monat zu Monat'],
]) {
  test(`Erster Lauf ohne den Leitzins: Fällt er ${fall}, erscheint das Paket ohne ihn, und der nächste Lauf holt ihn nach`, async (t) => {
    const pfad = ordner(t);
    const datei = join(pfad, 'paket.json');
    const bisher = schreibe(await paketVorDemLeitzins());
    writeFileSync(datei, bisher);
    const erster = await laufe({ ordner: pfad, heute: '2027-01-04', quellen: quellen({ leitzins: quelle }), ohneSchreiben: false });
    assert.equal(erster.bestanden, false);
    assert.deepEqual(erster.bericht.split('\n').filter((zeile) => zeile.includes('Leitzins')), [`FEHLER SNB, Leitzins: ${grund}`]);
    const ohne = readFileSync(datei, 'utf8');
    assert.deepEqual(Object.keys(JSON.parse(ohne).zinsen), ['referenzzinssatz', 'festhypothek', 'bundesobligation']);
    assert.equal(ohne, bisher.replaceAll('2026-12-28', '2027-01-04'));
    const zweiter = await laufe({
      ordner: pfad,
      heute: '2027-01-11',
      quellen: quellen({ leitzins: async () => gelesen('leitzins', ({ werte }) => void werte.push(['2026-12-28', 0])) }),
      ohneSchreiben: false,
    });
    assert.equal(zweiter.bestanden, true);
    const { leitzins } = JSON.parse(readFileSync(datei, 'utf8')).zinsen;
    assert.deepEqual([leitzins.geprueft, leitzins.werte.length, leitzins.werte[0], leitzins.werte.at(-1)], ['2027-01-11', 1968, ['2019-06-13', -0.75], ['2026-12-28', 0]]);
  });
}

test('Bericht des Laufs: Der Leitzins steht nach der Bundesobligation, mit den Tagen der Veröffentlichung und der Prüfung', async (t) => {
  const { bericht } = await laufe({ ordner: ordner(t), heute: '2026-12-28', quellen: quellen(), ohneSchreiben: true });
  assert.deepEqual(bericht.split('\n').slice(4, 6), [
    '- SNB, Bundesobligation: veröffentlicht am 24.12.2026, geprüft am 28.12.2026',
    '- SNB, Leitzins: veröffentlicht am 24.12.2026, geprüft am 28.12.2026',
  ]);
});

test('Lauf im Netz: Er fragt nach jeder Reihe des Pakets', () => {
  assert.deepEqual(Object.keys(quellenImNetz('2026-12-28')).sort(), [...SIEBEN, 'leitzins'].sort());
});
