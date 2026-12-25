import * as pxweb from './pxweb.mjs';

const TABELLE = 'px-x-0102010000_101';

/** Ständige Wohnbevölkerung am 31. Dezember. */
export const EINWOHNER = { quelle: 'BFS, Statistik der Bevölkerung und der Haushalte', adresse: pxweb.adresse(TABELLE) };

const TOTAL = ['Ständige Wohnbevölkerung', 'Staatsangehörigkeit (Kategorie) - Total', 'Geschlecht - Total', 'Alter - Total'];

export const rufeAb = (hole) => pxweb.rufeAb(TABELLE, hole);
export const lies = (antwort) => pxweb.lies(antwort, TOTAL);
