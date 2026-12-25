import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as regeln from '../lauf/pruefen.mjs';
import { gemeinde, mutation } from './hilfe.mjs';

test('Referenzzinssatz: Nur Vielfache von 0.25 % bestehen', () => {
  assert.deepEqual(regeln.pruefeReferenzzinssatz([['2026-09-02', 1.25], ['2026-12-02', 1.5]]), []);
  assert.deepEqual(regeln.pruefeReferenzzinssatz([['2026-09-02', 1.25], ['2026-12-02', 1.3]]), ['Der Referenzzinssatz vom 02.12.2026 ist mit 1.3 % kein Vielfaches von 0.25 %']);
});

test('Referenzzinssatz: Je Veröffentlichung höchstens 0.25 Prozentpunkte, auf und ab', () => {
  assert.deepEqual(regeln.pruefeReferenzzinssatz([['2026-06-02', 1.5], ['2026-09-02', 1.25], ['2026-12-02', 1.5]]), []);
  assert.deepEqual(regeln.pruefeReferenzzinssatz([['2026-06-02', 1.75], ['2026-09-02', 1.25], ['2026-12-02', 1.75]]), [
    'Der Referenzzinssatz ändert sich am 02.09.2026 von 1.75 auf 1.25 %, zulässig sind 0.25 Prozentpunkte je Veröffentlichung',
    'Der Referenzzinssatz ändert sich am 02.12.2026 von 1.25 auf 1.75 %, zulässig sind 0.25 Prozentpunkte je Veröffentlichung',
  ]);
});

test('Zinsreihe: Von Monat zu Monat höchstens 1 Prozentpunkt', () => {
  assert.deepEqual(regeln.pruefeZinsreihe('Der Satz', [['2026-09-30', 1.09], ['2026-10-31', 2.09]]), []);
  assert.deepEqual(regeln.pruefeZinsreihe('Der Satz', [['2026-09-30', 1.08], ['2026-10-31', 2.09]]), [
    'Der Satz ändert sich vom 30.09.2026 zum 31.10.2026 von 1.08 auf 2.09 %, zulässig ist 1 Prozentpunkt von Monat zu Monat',
  ]);
});

test('Zinsreihe: Ein Tag mitten im Monat zählt gegen den letzten Wert des Monats davor, nicht gegen den Vortag', () => {
  assert.deepEqual(regeln.pruefeZinsreihe('Die Rendite', [['2026-11-30', 0.5], ['2026-12-01', 1.2], ['2026-12-02', 1.6], ['2026-12-23', 0.6]]), [
    'Die Rendite ändert sich vom 30.11.2026 zum 02.12.2026 von 0.5 auf 1.6 %, zulässig ist 1 Prozentpunkt von Monat zu Monat',
  ]);
});

const summen = () => ({
  jahre: [2018, 2026],
  schweiz: [100, 110],
  kantone: [
    { name: 'BE', werte: [60, 65], gemeinden: [351, 352] },
    { name: 'FR', werte: [40, 45], gemeinden: [2275] },
  ],
  gemeinden: { 351: [50, 54], 352: [10, 11], 2275: [40, 45] },
});

test('Summen: Die Gemeinden eines Kantons ergeben den Kanton', () => {
  assert.deepEqual(regeln.pruefeSummen(summen()), []);
  const falsch = summen();
  falsch.gemeinden[352][1] = 12;
  assert.deepEqual(regeln.pruefeSummen(falsch), ['Im Jahr 2026 ergeben die Gemeinden 66 statt 65 für BE']);
});

test('Summen: Die Kantone ergeben die Schweiz', () => {
  const falsch = summen();
  falsch.schweiz[0] = 101;
  assert.deepEqual(regeln.pruefeSummen(falsch), ['Im Jahr 2018 ergeben die Kantone 100 statt 101 für die Schweiz']);
});

/** 2018 zählt der Kanton Bern eine Wohnung mehr als seine Gemeinden, Freiburg eine weniger. */
const mitWechsel = (abweichung = 1) => {
  const angaben = summen();
  angaben.kantone[0].werte[0] += abweichung;
  angaben.kantone[1].werte[0] -= abweichung;
  return angaben;
};
const CLAVALEYRES = mutation(3957, '2022-01-01', [661, 'Clavaleyres', 'BE'], [2275, 'Murten', 'FR']);
const gruende = (angaben, mutationen) => regeln.pruefeSummen(angaben, regeln.ausWechselDesKantons(mutationen, angaben.gemeinden)).length;

test('Leerwohnungen: Eine Abweichung besteht, wenn später eine Gemeinde zwischen den zwei Kantonen gewechselt hat', () => {
  assert.equal(gruende(mitWechsel(), [CLAVALEYRES]), 0);
  assert.equal(gruende(mitWechsel(), []), 2);
});

test('Leerwohnungen: Ein Wechsel vor dem Stichtag des Jahres erklärt keine Abweichung', () => {
  assert.equal(gruende(mitWechsel(), [{ ...CLAVALEYRES, datum: '2018-06-01' }]), 2);
  assert.equal(gruende(mitWechsel(), [{ ...CLAVALEYRES, datum: '2018-06-02' }]), 0);
});

test('Leerwohnungen: Ein Wechsel zwischen anderen Kantonen erklärt keine Abweichung', () => {
  assert.equal(gruende(mitWechsel(), [mutation(3999, '2026-01-01', [700, 'Moutier', 'BE'], [2275, 'Murten', 'JU'])]), 2);
});

test('Leerwohnungen: Abweichungen, die sich nicht aufheben, fallen durch', () => {
  const falsch = mitWechsel();
  falsch.kantone[0].werte[0] += 1;
  falsch.schweiz[0] += 1;
  assert.equal(gruende(falsch, [CLAVALEYRES]), 2);
});

test('Leerwohnungen: Keine Abweichung ist grösser als die Zahl der aufnehmenden Gemeinde', () => {
  assert.equal(gruende(mitWechsel(40), [CLAVALEYRES]), 0);
  assert.equal(gruende(mitWechsel(41), [CLAVALEYRES]), 2);
});

test('Vollständigkeit: Keine Gemeinde aus dem Verzeichnis fehlt in einer Reihe', () => {
  const verzeichnis = [gemeinde(351, 'Bern', 'BE'), gemeinde(2275, 'Murten', 'FR')];
  assert.deepEqual(regeln.pruefeVollstaendigkeit(verzeichnis, { 351: [1], 2275: [null] }), []);
  assert.deepEqual(regeln.pruefeVollstaendigkeit(verzeichnis, { 351: [1] }), ['Murten (2275) steht im Verzeichnis und fehlt in der Reihe']);
});

test('Verzeichnis: Eine Gemeinde fällt nur weg, wenn eine Mutation es sagt', () => {
  const bisher = [gemeinde(661, 'Clavaleyres', 'BE'), gemeinde(2275, 'Murten', 'FR')];
  const neu = [gemeinde(2275, 'Murten', 'FR')];
  assert.deepEqual(regeln.pruefeVerzeichnis(bisher, neu, [CLAVALEYRES]), []);
  assert.deepEqual(regeln.pruefeVerzeichnis(bisher, neu, []), ['Clavaleyres (661) fehlt im Verzeichnis, und keine Mutation nennt den Grund']);
});

test('Zinsreihe: Kein Tag, den die Reihe schon führt, fällt weg', () => {
  assert.deepEqual(regeln.pruefeZinsreiheNichtKuerzer([['2025-12-30', 0.333]], [['2025-12-30', 0.333], ['2026-01-05', 0.34]]), []);
  assert.deepEqual(regeln.pruefeZinsreiheNichtKuerzer([['2025-12-30', 0.333]], [['2026-01-05', 0.34]]), ['Der Wert vom 30.12.2025 fehlt, die Reihe wird kürzer']);
});

test('Gemeindereihe: Kein Jahr, das die Reihe schon führt, fällt weg', () => {
  assert.deepEqual(regeln.pruefeJahreNichtKuerzer([2016, 2017], [2016, 2017, 2018]), []);
  assert.deepEqual(regeln.pruefeJahreNichtKuerzer([2016, 2017], [2017, 2018]), ['Das Jahr 2016 fehlt, die Reihe wird kürzer']);
});
