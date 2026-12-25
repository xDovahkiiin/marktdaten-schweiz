/** Tage im Format JJJJ-MM-TT, ohne Uhrzeit. */

const zweistellig = (zahl) => String(zahl).padStart(2, '0');

/** Der Tag, wenn es ihn im Kalender gibt, sonst ein Fehler. */
export function tag(jahr, monat, tagImMonat) {
  const datum = new Date(Date.UTC(jahr, monat - 1, tagImMonat));
  if (datum.getUTCFullYear() !== jahr || datum.getUTCMonth() !== monat - 1 || datum.getUTCDate() !== tagImMonat) {
    throw new Error(`Den Tag ${tagImMonat}.${monat}.${jahr} gibt es nicht`);
  }
  return `${jahr}-${zweistellig(monat)}-${zweistellig(tagImMonat)}`;
}

/** «02.12.2026» wird zu «2026-12-02». */
export function tagAusPunkten(text) {
  const teile = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
  if (teile === null) {
    throw new Error(`«${text}» ist kein Datum`);
  }
  return tag(Number(teile[3]), Number(teile[2]), Number(teile[1]));
}

/** «2026-10» wird zum letzten Tag des Monats. */
export function monatsende(text) {
  const teile = /^(\d{4})-(\d{2})$/.exec(text);
  if (teile === null || Number(teile[2]) < 1 || Number(teile[2]) > 12) {
    throw new Error(`«${text}» ist kein Monat`);
  }
  const letzter = new Date(Date.UTC(Number(teile[1]), Number(teile[2]), 0)).getUTCDate();
  return tag(Number(teile[1]), Number(teile[2]), letzter);
}

/** Die Tageszahl, wie Excel sie ab dem 01.03.1900 führt. */
export function tagAusExcel(zahl) {
  if (!Number.isInteger(zahl) || zahl < 61) {
    throw new Error(`«${zahl}» ist keine Tageszahl`);
  }
  return new Date(Date.UTC(1899, 11, 30) + zahl * 86_400_000).toISOString().slice(0, 10);
}

/** Der heutige Tag in der Schweiz. */
export function heute(jetzt = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(jetzt);
}

/** «2026-12-28» wird zu «28.12.2026». */
export const inPunkten = (text) => text.split('-').reverse().join('.');
