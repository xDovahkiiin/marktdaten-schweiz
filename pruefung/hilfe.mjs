/**
 * Antworten in der Form der echten Quellen, gekürzt auf wenige Einträge.
 *
 * Die Zahlen der Gemeinden, Kantone und der Schweiz sind erfunden, damit sie
 * zusammen aufgehen. Tage und Sätze der Zinsreihen stammen aus den Quellen.
 *
 * `zinssaetze.xlsx` ist die Datei der SNB, wie sie am 24.12.2026 stand.
 * `zinssaetze-juni-2022.xlsx` führt in derselben Form die Tage, an denen der
 * Leitzins von -0.75 auf -0.25 % stieg.
 */
import { readFileSync } from 'node:fs';

import { dateienAusZip } from '../lauf/hilfe/xlsx.mjs';
import * as bundesobligation from '../lauf/quellen/bundesobligation.mjs';
import * as einwohner from '../lauf/quellen/einwohner.mjs';
import * as festhypothek from '../lauf/quellen/festhypothek.mjs';
import * as leerwohnungen from '../lauf/quellen/leerwohnungen.mjs';
import * as leitzins from '../lauf/quellen/leitzins.mjs';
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
  leitzins: bytes('zinssaetze.xlsx'),
  verzeichnis: { gemeinden: text('gemeinden.csv'), mutationen: text('mutationen.csv') },
  leerwohnungen: { tabelle: text('leerwohnungen.csv'), publikation: json('publikation-leerwohnungen.json') },
  einwohner: { tabelle: json('einwohner.json'), publikation: json('publikation-einwohner.json') },
  neubau: { tabelle: json('neubau.json'), publikation: json('publikation-neubau.json') },
});

const LESER = { referenzzinssatz, festhypothek, bundesobligation, leitzins, verzeichnis, leerwohnungen, einwohner, neubau };

/** Dieselbe Arbeitsmappe mit geändertem erstem Blatt, ungepackt. */
export function mitAnderemBlatt(mappe, aendere) {
  const teile = [];
  const verzeichnis = [];
  let stelle = 0;
  for (const [name, inhalt] of dateienAusZip(mappe)) {
    const daten = Buffer.from(name === 'xl/worksheets/sheet1.xml' ? aendere(inhalt()) : inhalt());
    const kopf = Buffer.alloc(30);
    kopf.writeUInt32LE(0x04034b50, 0);
    kopf.writeUInt16LE(name.length, 26);
    const eintrag = Buffer.alloc(46);
    eintrag.writeUInt32LE(0x02014b50, 0);
    eintrag.writeUInt32LE(daten.length, 20);
    eintrag.writeUInt16LE(name.length, 28);
    eintrag.writeUInt32LE(stelle, 42);
    teile.push(kopf, Buffer.from(name), daten);
    verzeichnis.push(eintrag, Buffer.from(name));
    stelle += kopf.length + name.length + daten.length;
  }
  const ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0);
  ende.writeUInt16LE(verzeichnis.length / 2, 10);
  ende.writeUInt32LE(stelle, 16);
  return new Uint8Array(Buffer.concat([...teile, ...verzeichnis, ende]));
}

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
