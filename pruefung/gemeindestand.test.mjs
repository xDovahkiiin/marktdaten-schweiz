import assert from 'node:assert/strict';
import { test } from 'node:test';

import { kantonssummen, legeAnzahlUm, legeZifferUm, zuordnung } from '../lauf/gemeindestand.mjs';
import { gemeinde, mutation } from './hilfe.mjs';

const JAHRE = [2024, 2025];

/** Legt Anzahl, Ziffer und Kantone in einem Zug um. */
function lege(gemeinden, verzeichnis, mutationen) {
  const plan = zuordnung(Object.keys(gemeinden).map(Number), verzeichnis, mutationen);
  return {
    ab: plan.ab,
    anzahl: legeAnzahlUm(JAHRE, gemeinden, verzeichnis, plan),
    ziffer: legeZifferUm(JAHRE, gemeinden, verzeichnis, plan),
    kantone: kantonssummen(JAHRE, gemeinden, verzeichnis, plan),
  };
}

test('Ohne Mutation bleibt jede Zahl, wie sie ist', () => {
  assert.deepEqual(lege({ 351: [1, 2] }, [gemeinde(351, 'Bern', 'BE')], []), { ab: null, anzahl: { 351: [1, 2] }, ziffer: { 351: [1, 2] }, kantone: { BE: [1, 2] } });
});

test('Fusion zu einer neuen Nummer: Die Anzahlen der Vorgänger zählen zusammen, die Ziffer bleibt leer', () => {
  const ergebnis = lege({ 2016: [10, 11], 2027: [20, 22] }, [gemeinde(2056, 'Fétigny-Ménières', 'FR')], [
    mutation(4000, '2026-01-01', [2016], [2056]),
    mutation(4000, '2026-01-01', [2027], [2056]),
  ]);
  assert.deepEqual(ergebnis, { ab: '2026-01-01', anzahl: { 2056: [30, 33] }, ziffer: { 2056: [null, null] }, kantone: { FR: [30, 33] } });
});

test('Fusion unter einer bestehenden Nummer: Die alte Ziffer bleibt nicht stehen', () => {
  const ergebnis = lege({ 4095: [100, 101], 4122: [5, 6] }, [gemeinde(4095, 'Brugg', 'AG')], [
    mutation(4003, '2026-01-01', [4095], [4095]),
    mutation(4003, '2026-01-01', [4122], [4095]),
  ]);
  assert.deepEqual([ergebnis.anzahl, ergebnis.ziffer], [{ 4095: [105, 107] }, { 4095: [null, null] }]);
});

test('Wechsel des Kantons: Anzahl und Ziffer gehen mit, die Kantone bilden sich neu', () => {
  const ergebnis = lege({ 351: [300, 310], 700: [40, 41], 6711: [60, 61] }, [gemeinde(351, 'Bern', 'BE'), gemeinde(6711, 'Delémont', 'JU'), gemeinde(6831, 'Moutier', 'JU')], [
    mutation(3999, '2026-01-01', [700, 'Moutier', 'BE'], [6831, 'Moutier', 'JU']),
  ]);
  assert.deepEqual(ergebnis.anzahl, { 351: [300, 310], 6711: [60, 61], 6831: [40, 41] });
  assert.deepEqual(ergebnis.ziffer[6831], [40, 41]);
  assert.deepEqual(ergebnis.kantone, { BE: [300, 310], JU: [100, 102] });
});

const TEILUNG = [mutation(5000, '2027-01-01', [100], [100]), mutation(5000, '2027-01-01', [100], [101])];

test('Aufteilung: Die Jahre davor bleiben für alle Nachfolger leer, der Kanton zählt weiter mit', () => {
  const ergebnis = lege({ 99: [1, 2], 100: [50, 60] }, [gemeinde(99, 'A', 'BE'), gemeinde(100, 'B', 'BE'), gemeinde(101, 'C', 'BE')], TEILUNG);
  assert.deepEqual(ergebnis, {
    ab: '2027-01-01',
    anzahl: { 99: [1, 2], 100: [null, null], 101: [null, null] },
    ziffer: { 99: [1, 2], 100: [null, null], 101: [null, null] },
    kantone: { BE: [51, 62] },
  });
});

test('Aufteilung auf zwei Kantone: Beide Kantone bleiben in den Jahren davor leer', () => {
  const { kantone } = lege({ 99: [1, 2], 100: [50, 60] }, [gemeinde(99, 'A', 'BE'), gemeinde(100, 'B', 'BE'), gemeinde(101, 'C', 'JU')], TEILUNG);
  assert.deepEqual(kantone, { BE: [null, null], JU: [null, null] });
});

test('Aufteilung: Führt die Quelle die neue Nummer schon, bleibt jede Zahl', () => {
  const ergebnis = lege({ 100: [50, 60], 101: [5, 6] }, [gemeinde(100, 'B', 'BE'), gemeinde(101, 'C', 'BE')], TEILUNG);
  assert.deepEqual([ergebnis.ab, ergebnis.anzahl], [null, { 100: [50, 60], 101: [5, 6] }]);
});

test('Mehrere Mutationen nacheinander führen zur heutigen Gemeinde', () => {
  const ergebnis = lege({ 10: [1, 1], 11: [2, 2], 12: [4, 4] }, [gemeinde(14, 'D', 'BE')], [
    mutation(2, '2026-04-06', [13], [14]),
    mutation(2, '2026-04-06', [12], [14]),
    mutation(1, '2026-01-01', [10], [13]),
    mutation(1, '2026-01-01', [11], [13]),
  ]);
  assert.deepEqual([ergebnis.ab, ergebnis.anzahl], ['2026-01-01', { 14: [7, 7] }]);
});

test('Eine Mutation, die die Quelle schon kennt, wirkt nicht nochmals', () => {
  const ergebnis = lege({ 100: [50, 60], 102: [7, 8] }, [gemeinde(100, 'B', 'BE'), gemeinde(103, 'E', 'BE')], [
    // Früher spaltete sich 104 von 100 ab und ging danach in 102 auf. Beides liegt vor dem Stand der Quelle.
    mutation(1, '2005-01-01', [100], [100]),
    mutation(1, '2005-01-01', [100], [104]),
    mutation(2, '2010-01-01', [104], [102]),
    mutation(3, '2027-01-01', [102], [103]),
  ]);
  assert.deepEqual([ergebnis.ab, ergebnis.anzahl], ['2027-01-01', { 100: [50, 60], 103: [7, 8] }]);
});

test('Eine Gemeinde, die weder im Verzeichnis noch in den Mutationen steht, lässt die Quelle durchfallen', () => {
  assert.throws(() => lege({ 351: [1, 2], 999: [1, 1] }, [gemeinde(351, 'Bern', 'BE')], []), /Die Gemeinde mit der Nummer 999 steht weder im Verzeichnis noch in den Mutationen/);
});
