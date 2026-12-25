import { holeText } from '../hilfe/abruf.mjs';
import { zeilenAusCsv } from '../hilfe/csv.mjs';
import { monatsende } from '../hilfe/tage.mjs';

/** Median der publizierten Sätze für Festhypotheken mit zehn Jahren Laufzeit, je Monatsende. */
export const FESTHYPOTHEK = {
  quelle: 'SNB, Median Festhypothek zehn Jahre',
  adresse: 'https://data.snb.ch/api/cube/zikrepro/data/csv/de?dimSel=D0(05Q),D1(10)&fromDate=2007-12',
};

const MEDIAN = '05Q';
const ZEHN_JAHRE = '10';

export const rufeAb = (hole = holeText) => hole(FESTHYPOTHEK.adresse);

export function lies(text) {
  const zeilen = zeilenAusCsv(text, ';');
  const veroeffentlicht = zeilen.find((zeile) => zeile[0] === 'PublishingDate')?.[1]?.slice(0, 10);
  const kopf = zeilen.findIndex((zeile) => zeile.join(';') === 'Date;D0;D1;Value');
  if (veroeffentlicht === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(veroeffentlicht) || kopf < 0) {
    throw new Error('Die Antwort hat nicht die erwartete Form');
  }
  const werte = zeilen
    .slice(kopf + 1)
    .filter((zeile) => zeile[1] === MEDIAN && zeile[2] === ZEHN_JAHRE && zeile[3] !== '')
    .map(([monat, , , wert]) => [monatsende(monat), zahl(wert)]);
  if (werte.length === 0) {
    throw new Error('Die Antwort führt keinen Wert');
  }
  return { veroeffentlicht, werte: werte.sort(([a], [b]) => (a < b ? -1 : 1)) };
}

function zahl(text) {
  if (!/^-?\d+(\.\d+)?$/.test(text)) {
    throw new Error(`«${text}» ist keine Zahl`);
  }
  return Number(text);
}
