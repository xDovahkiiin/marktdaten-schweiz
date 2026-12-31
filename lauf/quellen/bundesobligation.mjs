import { hole as holeBytes } from '../hilfe/abruf.mjs';
import { tagAusExcel } from '../hilfe/tage.mjs';
import { erstesBlatt } from '../hilfe/xlsx.mjs';

/**
 * Rendite der Bundesobligation, zehn Jahre, je Handelstag. Die Datei führt nur
 * die letzten zwölf Monate, frühere Werte behält das Paket.
 */
export const BUNDESOBLIGATION = {
  quelle: 'SNB, Rendite der Bundesobligation zehn Jahre',
  adresse: 'https://www.snb.ch/public/rates/interestRates.xlsx',
};

const SPALTE = 'R10';
const SPALTE_DER_TAGE = 'A';

export const rufeAb = (hole = holeBytes) => hole(BUNDESOBLIGATION.adresse);

export const lies = (bytes) => liesSpalte(bytes, SPALTE);

/** Eine Spalte der Datei nach ihrem Kürzel, je Tag der Wert. Ein Tag ohne Wert fällt weg. */
export function liesSpalte(bytes, kuerzel) {
  const zeilen = erstesBlatt(bytes);
  // Dasselbe Kürzel steht oberhalb der Tabelle auch in der Legende, dort in der Spalte der Tage.
  const spalteInZeile = (zeile) => [...zeile].find(([spalte, wert]) => spalte !== SPALTE_DER_TAGE && wert === kuerzel)?.[0];
  const kopf = zeilen.findIndex((zeile) => spalteInZeile(zeile) !== undefined);
  if (kopf < 0) {
    throw new Error(`Die Spalte «${kuerzel}» fehlt`);
  }
  const spalte = spalteInZeile(zeilen[kopf]);
  const tagesstand = [...zeilen[0].values()].find((wert) => typeof wert === 'number');
  if (tagesstand === undefined) {
    throw new Error('Der Tag der Veröffentlichung fehlt');
  }
  const werte = [];
  for (const zeile of zeilen.slice(kopf + 1)) {
    const wert = zeile.get(spalte);
    if (typeof zeile.get(SPALTE_DER_TAGE) !== 'number' || wert === undefined) {
      continue;
    }
    if (typeof wert !== 'number' || !Number.isFinite(wert)) {
      throw new Error(`«${wert}» ist keine Zahl`);
    }
    werte.push([tagAusExcel(zeile.get(SPALTE_DER_TAGE)), wert]);
  }
  if (werte.length === 0) {
    throw new Error('Die Antwort führt keinen Wert');
  }
  return { veroeffentlicht: tagAusExcel(tagesstand), werte: werte.sort(([a], [b]) => (a < b ? -1 : 1)) };
}
