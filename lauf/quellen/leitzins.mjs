import { hole as holeBytes } from '../hilfe/abruf.mjs';
import { liesSpalte } from './bundesobligation.mjs';

/**
 * Leitzins der SNB je Tag, aus derselben Datei wie die Bundesobligation. Auch
 * hier führt sie nur die letzten zwölf Monate, frühere Werte behält das Paket.
 */
export const LEITZINS = {
  quelle: 'SNB, Leitzins',
  adresse: 'https://www.snb.ch/public/rates/interestRates.xlsx',
};

const SPALTE = 'SNBLZ';

export const rufeAb = (hole = holeBytes) => hole(LEITZINS.adresse);

export const lies = (bytes) => liesSpalte(bytes, SPALTE);
