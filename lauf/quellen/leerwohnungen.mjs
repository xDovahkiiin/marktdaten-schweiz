import { holeJson, holeText } from '../hilfe/abruf.mjs';
import { objekteAusCsv } from '../hilfe/csv.mjs';
import * as publikation from './publikation.mjs';

/** Leer stehende Wohnungen am 1. Juni, Anzahl und Ziffer. Die Ziffer rechnet das BFS. */
export const LEERWOHNUNGEN = {
  quelle: 'BFS, Leerwohnungszählung',
  adresse: 'https://disseminate.stats.swiss/rest/data/CH1.LWZ,DF_LWZ_1,1.1.0/._T._T..A?startPeriod=2002',
};

const TABELLE = 'DF_LWZ_1';
const SCHWEIZ = '8100';
const SPALTEN = ['GR_KT_GDE', 'WOHN_ANZAHL', 'LEERWOHN_TYP', 'MEASURE_DIMENSION', 'FREQ', 'TIME_PERIOD', 'OBS_VALUE'];

export const rufeAb = async (holeCsv = holeText, holeAngaben = holeJson) => ({
  tabelle: await holeCsv(LEERWOHNUNGEN.adresse, { headers: { Accept: 'application/vnd.sdmx.data+csv' } }),
  publikation: await publikation.rufeAb(TABELLE, holeAngaben),
});

/** Gebiete sind die Schweiz, die Kürzel der Kantone und die Nummern der Gemeinden. Grossregionen und Bezirke fallen weg. */
const alsGebiet = (code) => (code === SCHWEIZ ? 'CH' : /^(\d{1,4}|[A-Z]{2})$/.test(code) ? code : undefined);

export function lies({ tabelle, publikation: angaben }) {
  const zeilen = objekteAusCsv(tabelle, ',', SPALTEN);
  const jahre = [...new Set(zeilen.map((zeile) => Number(zeile.TIME_PERIOD)))].sort((a, b) => a - b);
  if (jahre.length === 0 || jahre.some((jahr) => !Number.isInteger(jahr))) {
    throw new Error('Die Antwort führt keine Jahre');
  }
  const stelle = new Map(jahre.map((jahr, nummer) => [String(jahr), nummer]));
  const reihen = { OBS: {}, RATE: {} };
  for (const zeile of zeilen) {
    const gebiet = alsGebiet(zeile.GR_KT_GDE);
    if (gebiet === undefined || zeile.OBS_VALUE === '') {
      continue;
    }
    if (zeile.WOHN_ANZAHL !== '_T' || zeile.LEERWOHN_TYP !== '_T' || zeile.FREQ !== 'A' || !(zeile.MEASURE_DIMENSION in reihen)) {
      throw new Error('Die Antwort führt mehr als Anzahl und Ziffer aller leer stehenden Wohnungen je Jahr');
    }
    const wert = Number(zeile.OBS_VALUE);
    if (!(wert >= 0) || (zeile.MEASURE_DIMENSION === 'OBS' && !Number.isInteger(wert))) {
      throw new Error(`«${zeile.OBS_VALUE}» im Gebiet ${zeile.GR_KT_GDE} ist kein gültiger Wert`);
    }
    const reihe = (reihen[zeile.MEASURE_DIMENSION][gebiet] ??= jahre.map(() => null));
    reihe[stelle.get(zeile.TIME_PERIOD)] = wert;
  }
  const { CH: schweiz } = reihen.OBS;
  if (schweiz === undefined || reihen.RATE.CH === undefined) {
    throw new Error('Die Schweiz fehlt in der Antwort');
  }
  return { veroeffentlicht: publikation.lies(angaben), jahre, anzahl: reihen.OBS, ziffer: reihen.RATE };
}
