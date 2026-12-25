/**
 * Antworten in der Form der echten Quellen, gekürzt auf wenige Einträge.
 *
 * Die Zahlen der Gemeinden, Kantone und der Schweiz sind erfunden, damit sie
 * zusammen aufgehen. Tage und Sätze der Zinsreihen stammen aus den Quellen.
 */
import { readFileSync } from 'node:fs';

import * as bundesobligation from '../lauf/quellen/bundesobligation.mjs';
import * as einwohner from '../lauf/quellen/einwohner.mjs';
import * as festhypothek from '../lauf/quellen/festhypothek.mjs';
import * as leerwohnungen from '../lauf/quellen/leerwohnungen.mjs';
import * as neubau from '../lauf/quellen/neubau.mjs';
import * as referenzzinssatz from '../lauf/quellen/referenzzinssatz.mjs';
import * as verzeichnis from '../lauf/quellen/verzeichnis.mjs';

export const bytes = (datei) => new Uint8Array(readFileSync(new URL(`antworten/${datei}`, import.meta.url)));
export const text = (datei) => readFileSync(new URL(`antworten/${datei}`, import.meta.url), 'utf8');
export const json = (datei) => JSON.parse(text(datei));

export const antworten = () => ({
  referenzzinssatz: text('referenzzinssatz.html'),
  festhypothek: text('festhypothek.csv'),
  bundesobligation: bytes('zinssaetze.xlsx'),
  verzeichnis: { gemeinden: text('gemeinden.csv'), mutationen: text('mutationen.csv') },
  leerwohnungen: { tabelle: text('leerwohnungen.csv'), publikation: json('publikation-leerwohnungen.json') },
  einwohner: { tabelle: json('einwohner.json'), publikation: json('publikation-einwohner.json') },
  neubau: { tabelle: json('neubau.json'), publikation: json('publikation-neubau.json') },
});

const LESER = { referenzzinssatz, festhypothek, bundesobligation, verzeichnis, leerwohnungen, einwohner, neubau };

/** Je Reihe eine Funktion, die statt des Netzes die Prüfantwort liest. `anders` ersetzt einzelne davon. */
export function quellen(anders = {}) {
  const roh = antworten();
  return { ...Object.fromEntries(Object.entries(LESER).map(([reihe, { lies }]) => [reihe, async () => lies(roh[reihe])])), ...anders };
}

/** Eine Quelle, die nicht antwortet. */
export const faelltAus = (grund = 'Status 503 von beispiel.ch') => async () => {
  throw new Error(grund);
};

/** Was die Prüfantwort zu einer Reihe ergibt, danach verändert. */
export const gelesen = (reihe, aendere = (wert) => wert) => {
  const wert = LESER[reihe].lies(antworten()[reihe]);
  return aendere(wert) ?? wert;
};

export const mutation = (nummer, datum, von, zu) => ({ mutation: nummer, datum, von: { nummer: von[0], name: von[1] ?? '', kanton: von[2] }, zu: { nummer: zu[0], name: zu[1] ?? '', kanton: zu[2] } });
export const gemeinde = (nummer, name, kanton) => ({ nummer, name, kanton });
