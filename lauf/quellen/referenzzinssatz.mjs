import { holeText } from '../hilfe/abruf.mjs';
import { tagAusPunkten } from '../hilfe/tage.mjs';

/** Hypothekarischer Referenzzinssatz, je Veröffentlichung der Tag, ab dem er gilt, und der Satz. */
export const REFERENZZINSSATZ = {
  quelle: 'BWO, Referenzzinssatz',
  adresse: 'https://www.bwo.admin.ch/de/entwicklung-referenzzinssatz-und-durchschnittszinssatz',
};

const SPALTE_SATZ = /Referenzzinssatz/;
const SPALTE_TAG = /gültig ab/;

export const rufeAb = (hole = holeText) => hole(REFERENZZINSSATZ.adresse);

/**
 * Die Seite trägt ihre Tabelle als Daten in einem Skript. Jeder Eintrag einer
 * Liste oder eines Objekts ist dort die Nummer eines anderen Eintrags.
 */
export function lies(html) {
  const skript = /<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html);
  if (skript === null) {
    throw new Error('Die Daten der Seite fehlen');
  }
  const daten = JSON.parse(skript[1]);
  const text = (nummer, tiefe = 0) => {
    const eintrag = Number.isInteger(nummer) ? daten[nummer] : undefined;
    if (tiefe > 20 || eintrag === undefined || eintrag === null) {
      return '';
    }
    if (typeof eintrag === 'string') {
      return eintrag.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s+/g, ' ').trim();
    }
    if (Array.isArray(eintrag)) {
      return eintrag.map((teil) => text(teil, tiefe + 1)).join(' ').trim();
    }
    return text(eintrag.text ?? eintrag.cellContent, tiefe + 1);
  };
  const tabelle = daten
    .filter((eintrag) => eintrag !== null && typeof eintrag === 'object' && 'headerColumns' in eintrag && 'bodyRows' in eintrag)
    .map((eintrag) => ({ kopf: daten[eintrag.headerColumns].map((spalte) => text(spalte)), zeilen: daten[eintrag.bodyRows] }))
    .find(({ kopf }) => kopf.some((spalte) => SPALTE_SATZ.test(spalte)) && kopf.some((spalte) => SPALTE_TAG.test(spalte)));
  if (tabelle === undefined) {
    throw new Error('Die Tabelle mit dem Referenzzinssatz fehlt');
  }
  const stelleSatz = tabelle.kopf.findIndex((spalte) => SPALTE_SATZ.test(spalte));
  const stelleTag = tabelle.kopf.findIndex((spalte) => SPALTE_TAG.test(spalte));
  const zeilen = tabelle.zeilen.map((zeile) => daten[zeile].map((zelle) => text(zelle)));
  // Die letzte Zeile der Tabelle ist eine Fussnote, sie beginnt mit einem Stern und nennt keinen Tag.
  const istFussnote = (zellen) => zellen[0].startsWith('*') && !zellen[stelleTag];
  const werte = zeilen.filter((zellen) => !istFussnote(zellen)).map((zellen) => {
    // Ein Stern verweist auf eine Fussnote der Seite.
    const satz = /^(\d+(?:[.,]\d+)?) ?% ?\*?$/.exec(zellen[stelleSatz]);
    if (satz === null) {
      throw new Error(`«${zellen[stelleSatz]}» ist kein Satz`);
    }
    return [tagAusPunkten(zellen[stelleTag] ?? ''), Number(satz[1].replace(',', '.'))];
  });
  if (werte.length === 0) {
    throw new Error('Die Tabelle führt keinen Satz');
  }
  werte.sort(([a], [b]) => (a < b ? -1 : 1));
  return { veroeffentlicht: werte.at(-1)[0], werte };
}
