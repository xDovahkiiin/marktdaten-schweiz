/**
 * Legt Zahlen, die eine Quelle auf einem älteren Gemeindestand führt, auf den
 * Stand des heutigen Verzeichnisses um. Grundlage sind die Mutationen des BFS.
 */

/** Die Mutationen nach Datum, je mit den Nummern davor und danach. */
function gruppiert(mutationen) {
  const gruppen = new Map();
  for (const { mutation, datum, von, zu } of mutationen) {
    const gruppe = gruppen.get(mutation) ?? { datum, folgen: new Map() };
    gruppe.folgen.set(von.nummer, new Set([...(gruppe.folgen.get(von.nummer) ?? []), zu.nummer]));
    gruppen.set(mutation, gruppe);
  }
  return [...gruppen.values()]
    .map(({ datum, folgen }) => {
      const danach = new Set([...folgen.values()].flatMap((nummern) => [...nummern]));
      return {
        datum,
        folgen,
        aufgehoben: [...folgen.keys()].filter((nummer) => !danach.has(nummer)),
        neu: [...danach].filter((nummer) => !folgen.has(nummer)),
      };
    })
    .sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
}

/**
 * Wohin jede Gemeinde der Quelle gehört. Der Stand der Quelle ist der Tag vor
 * der ersten Mutation, die sie noch nicht kennt. Erkannt wird das an einer
 * aufgehobenen Nummer, die sie noch führt, oder bei einer Abspaltung an der
 * neuen Nummer, die ihr fehlt.
 */
export function zuordnung(nummern, verzeichnis, mutationen) {
  const quelle = new Set(nummern);
  const heute = new Set(verzeichnis.map(({ nummer }) => nummer));
  const gruppen = gruppiert(mutationen);
  const ersteOffene = gruppen.find(
    ({ folgen, aufgehoben, neu }) =>
      aufgehoben.some((nummer) => quelle.has(nummer)) ||
      (aufgehoben.length === 0 && neu.length > 0 && neu.every((nummer) => heute.has(nummer) && !quelle.has(nummer)) && [...folgen.keys()].some((nummer) => quelle.has(nummer))),
  );
  const ziele = new Map([...quelle].map((nummer) => [nummer, { nummern: new Set([nummer]), geteilt: false }]));
  if (ersteOffene !== undefined) {
    for (const { datum, folgen } of gruppen) {
      if (datum < ersteOffene.datum) {
        continue;
      }
      for (const ziel of ziele.values()) {
        const vorher = [...ziel.nummern];
        ziel.nummern = new Set(vorher.flatMap((nummer) => [...(folgen.get(nummer) ?? [nummer])]));
        ziel.geteilt ||= vorher.some((nummer) => (folgen.get(nummer)?.size ?? 1) > 1);
      }
    }
  }
  for (const [nummer, ziel] of ziele) {
    for (const neue of ziel.nummern) {
      if (!heute.has(neue)) {
        throw new Error(`Die Gemeinde mit der Nummer ${nummer} steht weder im Verzeichnis noch in den Mutationen`);
      }
    }
  }
  return { ab: ersteOffene?.datum ?? null, ziele };
}

/** Je Gemeinde des Verzeichnisses die Gemeinden der Quelle, aus denen sie besteht. */
function herkunft(verzeichnis, { ziele }) {
  const teile = new Map(verzeichnis.map(({ nummer }) => [nummer, []]));
  for (const [nummer, { nummern, geteilt }] of ziele) {
    for (const neue of nummern) {
      teile.get(neue).push({ nummer, geteilt });
    }
  }
  return teile;
}

const addiert = (reihen, jahre) => jahre.map((_, stelle) => (reihen.some((reihe) => reihe[stelle] === null) ? null : reihen.reduce((summe, reihe) => summe + reihe[stelle], 0)));

const leer = (jahre) => jahre.map(() => null);

/**
 * Addiert Anzahlen je Gemeinde. Aus mehreren Vorgängern wird ihre Summe, nach
 * einer Aufteilung bleiben die Jahre davor leer. Eine Gemeinde ohne Zahl in
 * der Quelle fehlt im Ergebnis.
 */
export function legeAnzahlUm(jahre, gemeinden, verzeichnis, plan) {
  const ergebnis = {};
  for (const [nummer, teile] of herkunft(verzeichnis, plan)) {
    if (teile.length > 0) {
      ergebnis[nummer] = teile.some(({ geteilt }) => geteilt) ? leer(jahre) : addiert(teile.map((teil) => gemeinden[teil.nummer]), jahre);
    }
  }
  return ergebnis;
}

/**
 * Eine Ziffer lässt sich nicht addieren. Sie geht mit, wenn die Gemeinde nur
 * Nummer oder Kanton gewechselt hat, und bleibt sonst leer, bis die Quelle sie
 * auf dem neuen Stand rechnet.
 */
export function legeZifferUm(jahre, gemeinden, verzeichnis, plan) {
  const ergebnis = {};
  for (const [nummer, teile] of herkunft(verzeichnis, plan)) {
    if (teile.length > 0 && teile.every((teil) => teil.nummer in gemeinden)) {
      ergebnis[nummer] = teile.length === 1 && !teile[0].geteilt ? gemeinden[teile[0].nummer] : leer(jahre);
    }
  }
  return ergebnis;
}

/**
 * Der Kanton als Summe seiner Gemeinden auf dem heutigen Stand. Eine geteilte
 * Gemeinde zählt mit, wenn alle ihre Nachfolger im selben Kanton liegen. Liegen
 * sie in mehreren, bleiben diese Kantone in den betroffenen Jahren leer.
 */
export function kantonssummen(jahre, gemeinden, verzeichnis, { ziele }) {
  const kantonVon = new Map(verzeichnis.map(({ nummer, kanton }) => [nummer, kanton]));
  const reihen = new Map([...new Set(kantonVon.values())].map((kanton) => [kanton, []]));
  for (const [nummer, { nummern }] of ziele) {
    const kantone = new Set([...nummern].map((neue) => kantonVon.get(neue)));
    for (const kanton of kantone) {
      reihen.get(kanton).push(kantone.size === 1 ? gemeinden[nummer] : leer(jahre));
    }
  }
  return Object.fromEntries([...reihen].map(([kanton, teile]) => [kanton, addiert(teile, jahre)]));
}
