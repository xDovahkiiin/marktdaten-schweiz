import { holeJson } from '../hilfe/abruf.mjs';

/**
 * Der Tag, an dem das BFS eine Tabelle zuletzt veröffentlicht hat. Die
 * Tabellen selbst nennen ihn nicht, das Verzeichnis der Publikationen schon.
 */
const adresse = (tabelle) => `https://dam-api.bfs.admin.ch/hub/api/dam/assets?language=de&orderNr=${tabelle}`;

export const rufeAb = (tabelle, hole = holeJson) => hole(adresse(tabelle), { headers: { Accept: 'application/json' } });

export function lies(antwort) {
  const tag = antwort?.data?.map((eintrag) => eintrag?.bfs?.embargo?.slice(0, 10)).sort().at(-1);
  if (tag === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) {
    throw new Error('Der Tag der Veröffentlichung fehlt');
  }
  return tag;
}
