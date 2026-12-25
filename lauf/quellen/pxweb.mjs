import { holeJson } from '../hilfe/abruf.mjs';
import * as publikation from './publikation.mjs';

export const adresse = (tabelle) => `https://www.pxweb.bfs.admin.ch/api/v1/de/${tabelle}/${tabelle}.px`;

/**
 * Fragt alle Gebiete und Jahre einer Tabelle ab und von jedem weiteren Merkmal
 * den ersten Wert. Bei den Tabellen dieses Repos ist das Total der erste Wert.
 */
export async function rufeAb(tabelle, hole = holeJson) {
  const { variables } = await hole(adresse(tabelle));
  const query = variables.map((merkmal) =>
    istGebiet(merkmal.code) || istJahr(merkmal.code)
      ? { code: merkmal.code, selection: { filter: 'all', values: ['*'] } }
      : { code: merkmal.code, selection: { filter: 'item', values: [merkmal.values[0]] } },
  );
  const tabellenwerte = await hole(adresse(tabelle), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, response: { format: 'json-stat2' } }),
  });
  return { tabelle: tabellenwerte, publikation: await publikation.rufeAb(tabelle, hole) };
}

const istGebiet = (merkmal) => merkmal.includes('Gemeinde');
const istJahr = (merkmal) => merkmal === 'Jahr';

/**
 * Liest eine Antwort in json-stat2. Die Gebiete stehen in der Reihenfolge der
 * Tabelle, auf jeden Kanton («- ») folgen seine Gemeinden («......0198 »).
 * `total` nennt je weiteres Merkmal, welchen Wert die Antwort tragen muss.
 */
export function lies({ tabelle, publikation: angaben }, total) {
  const merkmale = tabelle.id;
  const gebiet = merkmale.find(istGebiet);
  if (gebiet === undefined || !merkmale.some(istJahr)) {
    throw new Error('Gebiet oder Jahr fehlt in der Antwort');
  }
  for (const merkmal of merkmale.filter((name) => name !== gebiet && !istJahr(name))) {
    const bezeichnungen = Object.values(tabelle.dimension[merkmal].category.label);
    if (bezeichnungen.length !== 1 || !total.includes(bezeichnungen[0])) {
      throw new Error(`Das Merkmal «${merkmal}» trägt nicht das Total, sondern «${bezeichnungen.join('», «')}»`);
    }
  }
  const schritt = new Map();
  merkmale.reduceRight((produkt, merkmal, stelle) => {
    schritt.set(merkmal, produkt);
    return produkt * tabelle.size[stelle];
  }, 1);
  const eintraege = (merkmal) => {
    const { index, label } = tabelle.dimension[merkmal].category;
    return Object.entries(index)
      .sort(([, a], [, b]) => a - b)
      .map(([schluessel, stelle]) => ({ name: label[schluessel], stelle }));
  };
  const jahre = eintraege('Jahr').map(({ name, stelle }) => ({ jahr: Number(name), stelle }));
  const reihe = (stelle) =>
    jahre.map((jahr) => {
      const wert = tabelle.value[stelle * schritt.get(gebiet) + jahr.stelle * schritt.get('Jahr')];
      if (!Number.isInteger(wert) || wert < 0) {
        throw new Error(`Ein Wert im Jahr ${jahr.jahr} ist keine Anzahl`);
      }
      return wert;
    });
  const gelesen = { veroeffentlicht: publikation.lies(angaben), jahre: jahre.map(({ jahr }) => jahr), schweiz: undefined, kantone: [], gemeinden: {} };
  for (const { name, stelle } of eintraege(gebiet)) {
    const gemeinde = /^\.+(\d{4}) /.exec(name);
    if (name === 'Schweiz') {
      gelesen.schweiz = reihe(stelle);
    } else if (name.startsWith('- ')) {
      gelesen.kantone.push({ name: name.slice(2), werte: reihe(stelle), gemeinden: [] });
    } else if (gemeinde !== null) {
      const nummer = Number(gemeinde[1]);
      gelesen.gemeinden[nummer] = reihe(stelle);
      gelesen.kantone.at(-1).gemeinden.push(nummer);
    }
  }
  if (gelesen.schweiz === undefined || gelesen.kantone.length === 0) {
    throw new Error('Schweiz oder Kantone fehlen in der Antwort');
  }
  return gelesen;
}
