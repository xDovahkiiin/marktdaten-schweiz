import { holeText } from '../hilfe/abruf.mjs';
import { objekteAusCsv } from '../hilfe/csv.mjs';
import { tagAusPunkten } from '../hilfe/tage.mjs';

const WURZEL = 'https://www.agvchapp.bfs.admin.ch/api/communes';

/** Das amtliche Gemeindeverzeichnis mit den Mutationen seit 2002. */
export const VERZEICHNIS = { quelle: 'BFS, Amtliches Gemeindeverzeichnis der Schweiz', adresse: `${WURZEL}/snapshot` };

const KANTON = '1';
const BEZIRK = '2';
const GEMEINDE = '3';

/** «2026-12-28» wird zu «28-12-2026», wie die Schnittstelle es verlangt. */
const inStrichen = (tag) => tag.split('-').reverse().join('-');

export const rufeAb = async (heute, hole = holeText) => ({
  gemeinden: await hole(`${WURZEL}/snapshot?date=${inStrichen(heute)}`),
  mutationen: await hole(`${WURZEL}/mutations?includeTerritoryExchange=false&startPeriod=01-01-2002&endPeriod=${inStrichen(heute)}`),
});

/**
 * Eine `HistoricalCode` kommt auf mehreren Ebenen vor, etwa als Gemeinde und
 * als Bezirk. Gesucht wird sie darum immer mit ihrer Ebene.
 */
export function lies({ gemeinden, mutationen }) {
  const zeilen = objekteAusCsv(gemeinden, ',', ['HistoricalCode', 'BfsCode', 'Level', 'Parent', 'Name', 'ShortName']);
  const aufEbene = (ebene) => zeilen.filter((zeile) => zeile.Level === ebene);
  const kantone = new Map(aufEbene(KANTON).map((zeile) => [zeile.HistoricalCode, zeile]));
  const bezirke = Object.fromEntries(
    aufEbene(BEZIRK).map((zeile) => {
      const kanton = kantone.get(zeile.Parent);
      if (kanton === undefined) {
        throw new Error(`${zeile.Name} gehört zu keinem Kanton`);
      }
      return [zeile.HistoricalCode, kanton.ShortName];
    }),
  );
  const liste = aufEbene(GEMEINDE).map((zeile) => {
    const kanton = bezirke[zeile.Parent];
    if (kanton === undefined) {
      throw new Error(`${zeile.Name} gehört zu keinem Bezirk`);
    }
    return { nummer: Number(zeile.BfsCode), name: zeile.Name, kanton };
  });
  const spalten = ['MutationNumber', 'MutationDate', 'InitialCode', 'InitialName', 'InitialParentHistoricalCode', 'TerminalCode', 'TerminalName', 'TerminalParentHistoricalCode'];
  const wechsel = objekteAusCsv(mutationen, ',', spalten).map((zeile) => ({
    mutation: Number(zeile.MutationNumber),
    datum: tagAusPunkten(zeile.MutationDate),
    von: { nummer: Number(zeile.InitialCode), name: zeile.InitialName, kanton: bezirke[zeile.InitialParentHistoricalCode] },
    zu: { nummer: Number(zeile.TerminalCode), name: zeile.TerminalName, kanton: bezirke[zeile.TerminalParentHistoricalCode] },
  }));
  if (kantone.size === 0 || liste.length === 0 || wechsel.length === 0) {
    throw new Error('Kantone, Gemeinden oder Mutationen fehlen');
  }
  return {
    veroeffentlicht: wechsel.map(({ datum }) => datum).sort().at(-1),
    kantone: [...kantone.values()].map((zeile) => ({ kurz: zeile.ShortName, name: zeile.Name })),
    gemeinden: liste.sort((a, b) => a.nummer - b.nummer),
    mutationen: wechsel,
  };
}
