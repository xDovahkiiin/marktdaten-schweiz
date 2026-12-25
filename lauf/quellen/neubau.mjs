import * as pxweb from './pxweb.mjs';

const TABELLE = 'px-x-0904030000_105';

/** Neu erstellte Wohnungen je Jahr. */
export const NEUBAU = { quelle: 'BFS, Bau- und Wohnbaustatistik', adresse: pxweb.adresse(TABELLE) };

export const rufeAb = (hole) => pxweb.rufeAb(TABELLE, hole);
export const lies = (antwort) => pxweb.lies(antwort, ['Wohnungen - Total']);
