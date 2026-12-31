import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as bundesobligation from '../lauf/quellen/bundesobligation.mjs';
import * as einwohner from '../lauf/quellen/einwohner.mjs';
import * as festhypothek from '../lauf/quellen/festhypothek.mjs';
import * as leerwohnungen from '../lauf/quellen/leerwohnungen.mjs';
import * as leitzins from '../lauf/quellen/leitzins.mjs';
import * as neubau from '../lauf/quellen/neubau.mjs';
import * as publikation from '../lauf/quellen/publikation.mjs';
import * as referenzzinssatz from '../lauf/quellen/referenzzinssatz.mjs';
import * as verzeichnis from '../lauf/quellen/verzeichnis.mjs';
import { antworten, bytes, json, mitAnderemBlatt, text } from './hilfe.mjs';

test('Festhypothek: Median für zehn Jahre je Monatsende, ohne andere Laufzeit, Mittelwert oder leeren Monat', () => {
  assert.deepEqual(festhypothek.lies(text('festhypothek.csv')), {
    veroeffentlicht: '2026-12-01',
    werte: [
      ['2026-08-31', 2.03],
      ['2026-09-30', 2.2],
      ['2026-10-31', 2.09],
    ],
  });
});

test('Festhypothek: Eine Antwort ohne den Kopf der Tabelle fällt durch', () => {
  assert.throws(() => festhypothek.lies(text('festhypothek.csv').replace('"D1"', '"Laufzeit"')), /nicht die erwartete Form/);
});

test('Festhypothek: Ein Wert, der keine Zahl ist, fällt durch', () => {
  assert.throws(() => festhypothek.lies(text('festhypothek.csv').replace('"2.09"', '"n/a"')), /«n\/a» ist keine Zahl/);
});

test('Bundesobligation: Spalte R10 je Handelstag, der Tag ohne Wert fehlt, das Kürzel in der Legende zählt nicht', () => {
  assert.deepEqual(bundesobligation.lies(bytes('zinssaetze.xlsx')), {
    veroeffentlicht: '2026-12-24',
    werte: [
      ['2026-12-21', 0.57],
      ['2026-12-22', 0.599],
      ['2026-12-23', 0.592],
    ],
  });
});

test('Bundesobligation: Eine Antwort, die keine Arbeitsmappe ist, fällt durch', () => {
  assert.throws(() => bundesobligation.lies(new TextEncoder().encode('<html>Wartung, bitte später nochmals versuchen</html>')), /kein ZIP-Archiv/);
});

test('Leitzins: Spalte SNBLZ je Tag, auch negativ und auch an einem Tag, an dem die Bundesobligation fehlt', () => {
  const datei = bytes('zinssaetze-juni-2022.xlsx');
  assert.deepEqual(leitzins.lies(datei), {
    veroeffentlicht: '2022-06-17',
    werte: [
      ['2022-06-14', -0.75],
      ['2022-06-15', -0.75],
      ['2022-06-16', -0.75],
      ['2022-06-17', -0.25],
    ],
  });
  assert.deepEqual(bundesobligation.lies(datei), {
    veroeffentlicht: '2022-06-17',
    werte: [
      ['2022-06-14', 1.255],
      ['2022-06-15', 1.429],
      ['2022-06-16', 1.371],
    ],
  });
});

/** Die Prüfantwort vom Juni 2022, in der einzelne Zellen einen anderen Inhalt haben, ohne Angabe keinen. */
const mitZellen = (inhalte) =>
  mitAnderemBlatt(bytes('zinssaetze-juni-2022.xlsx'), (blatt) =>
    Object.entries(inhalte).reduce((stand, [zelle, inhalt]) => {
      const muster = new RegExp(`<c r="${zelle}"[^>]*>.*?</c>`);
      assert.match(stand, muster);
      return stand.replace(muster, `<c r="${zelle}"${inhalt ?? '/>'}`);
    }, blatt),
  );

test('Leitzins: Eine Datei ohne die Spalte SNBLZ fällt durch, auch wenn die Legende das Kürzel noch nennt', () => {
  assert.throws(() => leitzins.lies(mitZellen({ B10: undefined })), /^Error: Die Spalte «SNBLZ» fehlt$/);
});

test('Leitzins: Ein Tag ohne Wert fällt weg, eine Spalte ohne jeden Wert fällt durch', () => {
  assert.deepEqual(leitzins.lies(mitZellen({ B12: undefined })).werte, [
    ['2022-06-14', -0.75],
    ['2022-06-15', -0.75],
    ['2022-06-17', -0.25],
  ]);
  assert.throws(() => leitzins.lies(mitZellen({ B11: undefined, B12: undefined, B13: undefined, B14: undefined })), /^Error: Die Antwort führt keinen Wert$/);
});

test('Leitzins: Ein Wert, der keine Zahl ist, fällt durch', () => {
  assert.throws(() => leitzins.lies(mitZellen({ B12: ' t="str"><v>n/a</v></c>' })), /^Error: «n\/a» ist keine Zahl$/);
});

test('Referenzzinssatz: Tag und Satz je Veröffentlichung, auch fett oder mit Stern, ohne die Fussnote', () => {
  assert.deepEqual(referenzzinssatz.lies(text('referenzzinssatz.html')), {
    veroeffentlicht: '2026-12-02',
    werte: [
      ['2025-03-04', 1.5],
      ['2025-06-03', 1.5],
      ['2025-09-02', 1.25],
      ['2026-12-02', 1.25],
    ],
  });
});

test('Referenzzinssatz: Eine Zeile ohne lesbaren Satz fällt durch, statt zu fehlen', () => {
  assert.throws(() => referenzzinssatz.lies(text('referenzzinssatz.html').replace('1,5 % *', 'unverändert')), /«unverändert» ist kein Satz/);
});

test('Referenzzinssatz: Eine Seite ohne die Tabelle fällt durch', () => {
  assert.throws(() => referenzzinssatz.lies(text('referenzzinssatz.html').replace('gültig ab', 'seit')), /Die Tabelle mit dem Referenzzinssatz fehlt/);
});

test('Leerwohnungen: Anzahl und Ziffer je Gemeinde, Kanton und Schweiz', () => {
  const { veroeffentlicht, jahre, anzahl, ziffer } = leerwohnungen.lies(antworten().leerwohnungen);
  assert.equal(veroeffentlicht, '2026-09-10');
  assert.deepEqual(jahre, [2018, 2025, 2026]);
  assert.deepEqual([anzahl[2275], anzahl.FR, anzahl.CH], [[45, 40, 41], [46, 43, 42], [226, 228, 231]]);
  assert.deepEqual([ziffer[2275], ziffer.FR, ziffer.CH], [[1, 0.9, 0.91], [0.97, 0.91, 0.89], [1.45, 1.11, 1.08]]);
});

test('Leerwohnungen: Grossregionen und Bezirke fallen weg', () => {
  const { anzahl } = leerwohnungen.lies(antworten().leerwohnungen);
  assert.deepEqual(Object.keys(anzahl).sort(), ['2056', '2275', '231', '2525', '351', '3781', '6711', '6831', 'BE', 'CH', 'FR', 'GR', 'JU', 'SO', 'ZH']);
});

test('Leerwohnungen: Eine Aufteilung nach Zimmern fällt durch', () => {
  const antwort = antworten().leerwohnungen;
  antwort.tabelle = antwort.tabelle.replace(',231,_T,_T,OBS', ',231,3,_T,OBS');
  assert.throws(() => leerwohnungen.lies(antwort), /mehr als Anzahl und Ziffer aller leer stehenden Wohnungen/);
});

test('Einwohner: Je Jahr und Gebiet, die Gemeinden unter ihrem Kanton', () => {
  const { veroeffentlicht, jahre, schweiz, kantone, gemeinden } = einwohner.lies(antworten().einwohner);
  assert.equal(veroeffentlicht, '2026-08-20');
  assert.deepEqual([jahre[0], jahre.at(-1), jahre.length], [2014, 2025, 12]);
  assert.deepEqual([schweiz[0], schweiz.at(-1)], [2136, 3346]);
  assert.deepEqual(
    kantone.map(({ name, gemeinden: nummern }) => [name, nummern]),
    [
      ['Zürich', [231]],
      ['Bern / Berne', [351, 700]],
      ['Fribourg / Freiburg', [2016, 2027, 2275]],
      ['Solothurn', [2520, 2525, 2529]],
      ['Graubünden / Grigioni / Grischun', [3781]],
      ['Jura', [6711]],
    ],
  );
  assert.deepEqual([gemeinden[700][0], gemeinden[700].at(-1)], [400, 510]);
});

test('Einwohner: Eine Antwort für einen Teil der Bevölkerung fällt durch', () => {
  const antwort = antworten().einwohner;
  antwort.tabelle.dimension.Geschlecht.category.label = { '-99999': 'Mann' };
  assert.throws(() => einwohner.lies(antwort), /«Geschlecht» trägt nicht das Total, sondern «Mann»/);
});

test('Einwohner: Ein Gebiet ohne Zahl fällt durch', () => {
  const antwort = antworten().einwohner;
  antwort.tabelle.value[3] = null;
  assert.throws(() => einwohner.lies(antwort), /Ein Wert im Jahr 2014 ist keine Anzahl/);
});

test('Neubau: Die Tabelle stellt das Gebiet vor das Jahr und nennt Jahre nur in der Beschriftung', () => {
  const { veroeffentlicht, jahre, schweiz, gemeinden } = neubau.lies(antworten().neubau);
  assert.equal(veroeffentlicht, '2026-07-21');
  assert.deepEqual([jahre[0], jahre.at(-1)], [2013, 2024]);
  assert.deepEqual([schweiz[0], schweiz.at(-1)], [213, 334]);
  assert.deepEqual([gemeinden[2275][0], gemeinden[2275].at(-1)], [50, 61]);
});

test('Verzeichnis: Der Kanton kommt über den Bezirk, auch wenn eine Gemeinde denselben Code trägt wie ein Bezirk', () => {
  const { gemeinden, kantone } = verzeichnis.lies(antworten().verzeichnis);
  // Zell (ZH) und die Region Maloja tragen beide den Code 10312.
  assert.deepEqual(
    gemeinden.map(({ nummer, name, kanton }) => `${nummer} ${name} ${kanton}`),
    ['231 Zell (ZH) ZH', '351 Bern BE', '2056 Fétigny-Ménières FR', '2275 Murten FR', '2525 Kriegstetten SO', '3781 Bever GR', '6711 Delémont JU', '6831 Moutier JU'],
  );
  assert.deepEqual(kantone[1], { kurz: 'BE', name: 'Bern / Berne' });
});

test('Verzeichnis: Eine Mutation nennt beide Gemeinden mit ihrem Kanton, veröffentlicht gilt ab der jüngsten', () => {
  const { mutationen, veroeffentlicht } = verzeichnis.lies(antworten().verzeichnis);
  assert.equal(veroeffentlicht, '2026-01-01');
  assert.deepEqual(
    mutationen.find(({ von }) => von.nummer === 700),
    { mutation: 3999, datum: '2026-01-01', von: { nummer: 700, name: 'Moutier', kanton: 'BE' }, zu: { nummer: 6831, name: 'Moutier', kanton: 'JU' } },
  );
});

test('Verzeichnis: Eine Gemeinde ohne Bezirk fällt durch', () => {
  const antwort = antworten().verzeichnis;
  antwort.gemeinden = antwort.gemeinden.replace(',3,10074,Zell', ',3,99999,Zell');
  assert.throws(() => verzeichnis.lies(antwort), /Zell \(ZH\) gehört zu keinem Bezirk/);
});

test('Publikation: Ohne Tag der Veröffentlichung fällt die Tabelle durch', () => {
  assert.equal(publikation.lies(json('publikation-neubau.json')), '2026-07-21');
  assert.throws(() => publikation.lies({ total: 0, data: [] }), /Der Tag der Veröffentlichung fehlt/);
});
