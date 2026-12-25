import { inPunkten } from './hilfe/tage.mjs';

/**
 * Die Regeln, die eine Reihe bestehen muss, bevor sie veröffentlicht wird. Jede
 * gibt die Gründe zurück, aus denen die Reihe durchfällt, eine leere Liste
 * heisst bestanden.
 */

const SCHRITT_REFERENZZINSSATZ = 0.25;
const GROESSTE_AENDERUNG_JE_MONAT = 1;
/** Gleitkommazahlen treffen eine Grenze nicht genau. */
const SPIELRAUM = 1e-9;

export function pruefeReferenzzinssatz(werte) {
  const gruende = [];
  werte.forEach(([tag, satz], stelle) => {
    if (!Number.isInteger(satz / SCHRITT_REFERENZZINSSATZ)) {
      gruende.push(`Der Referenzzinssatz vom ${inPunkten(tag)} ist mit ${satz} % kein Vielfaches von 0.25 %`);
    }
    const vorher = werte[stelle - 1];
    if (vorher !== undefined && Math.abs(satz - vorher[1]) > SCHRITT_REFERENZZINSSATZ + SPIELRAUM) {
      gruende.push(`Der Referenzzinssatz ändert sich am ${inPunkten(tag)} von ${vorher[1]} auf ${satz} %, zulässig sind 0.25 Prozentpunkte je Veröffentlichung`);
    }
  });
  return gruende;
}

/**
 * Von Monat zu Monat höchstens ein Prozentpunkt. Bei Tageswerten zählt jeder
 * Wert gegen den letzten des Monats davor, für den es einen gibt.
 */
export function pruefeZinsreihe(name, werte) {
  const gruende = [];
  let letzterDavor;
  werte.forEach(([tag, wert], stelle) => {
    const vorher = werte[stelle - 1];
    if (vorher !== undefined && vorher[0].slice(0, 7) !== tag.slice(0, 7)) {
      letzterDavor = vorher;
    }
    if (letzterDavor !== undefined && Math.abs(wert - letzterDavor[1]) > GROESSTE_AENDERUNG_JE_MONAT + SPIELRAUM) {
      gruende.push(`${name} ändert sich vom ${inPunkten(letzterDavor[0])} zum ${inPunkten(tag)} von ${letzterDavor[1]} auf ${wert} %, zulässig ist 1 Prozentpunkt von Monat zu Monat`);
    }
  });
  return gruende;
}

/** Gemeinden ergeben den Kanton, Kantone die Schweiz, auf dem Gemeindestand der Quelle. */
export function pruefeSummen({ jahre, schweiz, kantone, gemeinden }, erlaubt = () => false) {
  const gruende = [];
  jahre.forEach((jahr, stelle) => {
    const summeKantone = kantone.reduce((summe, kanton) => summe + kanton.werte[stelle], 0);
    if (summeKantone !== schweiz[stelle]) {
      gruende.push(`Im Jahr ${jahr} ergeben die Kantone ${summeKantone} statt ${schweiz[stelle]} für die Schweiz`);
    }
    const abweichungen = kantone
      .map(({ name, werte, gemeinden: nummern }) => ({ kanton: name, summe: nummern.reduce((summe, nummer) => summe + gemeinden[nummer][stelle], 0), veroeffentlicht: werte[stelle] }))
      .filter(({ summe, veroeffentlicht }) => summe !== veroeffentlicht);
    if (abweichungen.length > 0 && !erlaubt(jahr, stelle, abweichungen)) {
      for (const { kanton, summe, veroeffentlicht } of abweichungen) {
        gruende.push(`Im Jahr ${jahr} ergeben die Gemeinden ${summe} statt ${veroeffentlicht} für ${kanton}`);
      }
    }
  });
  return gruende;
}

/**
 * Das BFS rechnet die Leerwohnungen der Gemeinden auf den neuen Stand um, die
 * der Kantone nicht immer. Zulässig ist eine Abweichung nur, wenn später eine
 * Gemeinde zwischen genau diesen Kantonen gewechselt hat, die Abweichungen sich
 * aufheben und keine grösser ist als die Zahl der aufnehmenden Gemeinde.
 */
export function ausWechselDesKantons(mutationen, gemeinden) {
  const wechsel = mutationen.filter(({ von, zu }) => von.kanton !== undefined && zu.kanton !== undefined && von.kanton !== zu.kanton);
  return (jahr, stelle, abweichungen) => {
    if (abweichungen.length !== 2) {
      return false;
    }
    const [eine, andere] = abweichungen.map(({ summe, veroeffentlicht }) => summe - veroeffentlicht);
    const kantone = abweichungen.map(({ kanton }) => kanton);
    return (
      eine + andere === 0 &&
      wechsel.some(
        ({ datum, von, zu }) =>
          datum > `${jahr}-06-01` && kantone.includes(von.kanton) && kantone.includes(zu.kanton) && Math.abs(eine) <= (gemeinden[zu.nummer]?.[stelle] ?? 0),
      )
    );
  };
}

/** Jede Gemeinde des Verzeichnisses führt eine Reihe. */
export function pruefeVollstaendigkeit(verzeichnis, gemeinden) {
  return verzeichnis.filter(({ nummer }) => !(nummer in gemeinden)).map(({ nummer, name }) => `${name} (${nummer}) steht im Verzeichnis und fehlt in der Reihe`);
}

/** Keine Gemeinde verschwindet aus dem Verzeichnis, ohne dass eine Mutation es sagt. */
export function pruefeVerzeichnis(bisher, neu, mutationen) {
  const heute = new Set(neu.map(({ nummer }) => nummer));
  const aufgehoben = new Set(mutationen.map(({ von }) => von.nummer));
  return bisher
    .filter(({ nummer }) => !heute.has(nummer) && !aufgehoben.has(nummer))
    .map(({ nummer, name }) => `${name} (${nummer}) fehlt im Verzeichnis, und keine Mutation nennt den Grund`);
}

/** Keine Zinsreihe verliert einen Tag, den sie schon führt. */
export function pruefeZinsreiheNichtKuerzer(bisher, neu) {
  const tage = new Set(neu.map(([tag]) => tag));
  return bisher.filter(([tag]) => !tage.has(tag)).map(([tag]) => `Der Wert vom ${inPunkten(tag)} fehlt, die Reihe wird kürzer`);
}

/** Keine Gemeindereihe verliert ein Jahr, das sie schon führt. */
export function pruefeJahreNichtKuerzer(bisher, neu) {
  const jahre = new Set(neu);
  return bisher.filter((jahr) => !jahre.has(jahr)).map((jahr) => `Das Jahr ${jahr} fehlt, die Reihe wird kürzer`);
}
