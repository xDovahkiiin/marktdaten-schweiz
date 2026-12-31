import { kantonssummen, legeAnzahlUm, legeZifferUm, zuordnung } from './gemeindestand.mjs';
import {
  ausWechselDesKantons,
  pruefeJahreNichtKuerzer,
  pruefeReferenzzinssatz,
  pruefeSummen,
  pruefeVerzeichnis,
  pruefeVollstaendigkeit,
  pruefeZinsreihe,
  pruefeZinsreiheNichtKuerzer,
} from './pruefen.mjs';
import { BUNDESOBLIGATION } from './quellen/bundesobligation.mjs';
import { EINWOHNER } from './quellen/einwohner.mjs';
import { FESTHYPOTHEK } from './quellen/festhypothek.mjs';
import { LEERWOHNUNGEN } from './quellen/leerwohnungen.mjs';
import { LEITZINS } from './quellen/leitzins.mjs';
import { NEUBAU } from './quellen/neubau.mjs';
import { REFERENZZINSSATZ } from './quellen/referenzzinssatz.mjs';
import { VERZEICHNIS } from './quellen/verzeichnis.mjs';

/** Nummer des Aufbaus. Eine Änderung am Aufbau bekommt eine neue Datei neben der alten. */
export const AUFBAU = 1;

/** Einwohner und Neubau beginnen beim ersten Lauf mit den letzten zehn Jahren. */
const JAHRE_BEIM_ERSTEN_LAUF = 10;

/** So viele Gründe nennt der Lauf je Reihe, den Rest zählt er. */
const GRUENDE_IM_BERICHT = 5;

/** Eine Quelle hat die Prüfung nicht bestanden. */
export class Durchgefallen extends Error {
  constructor(gruende) {
    const weitere = gruende.length - GRUENDE_IM_BERICHT;
    super(`${gruende.slice(0, GRUENDE_IM_BERICHT).join('. ')}${weitere > 0 ? `. Dazu ${weitere} weitere Gründe` : ''}`);
  }
}

const verlange = (gruende) => {
  if (gruende.length > 0) {
    throw new Durchgefallen(gruende);
  }
};

/**
 * `darfFehlen` trägt eine Reihe, die erst nach dem ersten Paket dazukam. Fällt
 * ihre Quelle aus oder durch, bevor das Paket sie führt, erscheint es ohne sie.
 */
const ZINSREIHEN = {
  referenzzinssatz: { angaben: REFERENZZINSSATZ, pruefe: pruefeReferenzzinssatz },
  festhypothek: { angaben: FESTHYPOTHEK, pruefe: (werte) => pruefeZinsreihe('Der Satz der Festhypothek', werte) },
  bundesobligation: { angaben: BUNDESOBLIGATION, pruefe: (werte) => pruefeZinsreihe('Die Rendite der Bundesobligation', werte) },
  leitzins: { angaben: LEITZINS, pruefe: (werte) => pruefeZinsreihe('Der Leitzins', werte), darfFehlen: true },
};

/**
 * Führt das Paket mit den Antworten der Quellen nach. Fällt eine Quelle aus
 * oder durch, behält ihre Reihe Werte und Prüfdatum.
 *
 * `quellen` nennt je Reihe eine Funktion, die ihre Quelle abruft und liest.
 * Ohne bisheriges Paket beginnen die Zinsreihen mit dem Anfangsbestand.
 */
export async function fuehreNach({ bisher, anfangsbestand = {}, heute, quellen }) {
  const berichtigungen = [];
  const fehler = [];
  const zinsen = {};
  const gemeinden = {};
  const versuche = async (reihe, arbeit, sonst) => {
    try {
      return await arbeit();
    } catch (grund) {
      fehler.push({ reihe, grund: grund.message });
      return sonst;
    }
  };

  for (const [reihe, { angaben, pruefe, darfFehlen }] of Object.entries(ZINSREIHEN)) {
    const alt = bisher?.zinsen[reihe];
    const nachgefuehrt = await versuche(
      reihe,
      async () => {
        const gelesen = await quellen[reihe]();
        const vorhanden = alt?.werte ?? anfangsbestand[reihe] ?? [];
        const { werte, geaendert } = vereint(vorhanden, gelesen.werte);
        verlange([...pruefe(werte), ...pruefeZinsreiheNichtKuerzer(vorhanden, werte)]);
        berichtigungen.push(...geaendert.map((eintrag) => ({ reihe, groesse: 'Satz', gebiet: '', ...eintrag })));
        return { ...angaben, veroeffentlicht: gelesen.veroeffentlicht, geprueft: heute, werte };
      },
      alt,
    );
    // Auch der Schlüssel fällt weg, ein Schlüssel ohne Wert wäre in der Datei kein JSON.
    if (nachgefuehrt !== undefined || bisher === undefined || !darfFehlen) {
      zinsen[reihe] = nachgefuehrt;
    }
  }

  const altesVerzeichnis = bisher?.gemeinden.verzeichnis;
  gemeinden.verzeichnis = await versuche(
    'verzeichnis',
    async () => {
      const gelesen = await quellen.verzeichnis();
      verlange(pruefeVerzeichnis(altesVerzeichnis?.gemeinden ?? [], gelesen.gemeinden, gelesen.mutationen));
      return {
        ...VERZEICHNIS,
        veroeffentlicht: gelesen.veroeffentlicht,
        geprueft: heute,
        kantone: gelesen.kantone,
        gemeinden: gelesen.gemeinden,
        mutationen: folgenreiche(gelesen.mutationen),
      };
    },
    altesVerzeichnis,
  );
  if (gemeinden.verzeichnis === undefined) {
    return { paket: null, berichtigungen: [], fehler };
  }

  const stand = { verzeichnis: gemeinden.verzeichnis.gemeinden, mutationen: gemeinden.verzeichnis.mutationen };
  for (const [reihe, lege] of [
    ['leerwohnungen', legeLeerwohnungen],
    ['einwohner', legeBestand(EINWOHNER)],
    ['neubau', legeBestand(NEUBAU)],
  ]) {
    const alt = bisher?.gemeinden[reihe] && aufHeutigemStand(bisher.gemeinden[reihe], altesVerzeichnis.gemeinden, stand);
    gemeinden[reihe] = await versuche(
      reihe,
      async () => {
        const gelesen = await quellen[reihe]();
        const { geaendert, ...neu } = lege(alt, gelesen, stand);
        verlange(pruefeJahreNichtKuerzer(alt?.jahre ?? [], neu.jahre));
        berichtigungen.push(...geaendert.map((eintrag) => ({ reihe, ...eintrag })));
        return { ...neu.angaben, veroeffentlicht: gelesen.veroeffentlicht, geprueft: heute, jahre: neu.jahre, anzahl: neu.anzahl, ...(neu.ziffer && { ziffer: neu.ziffer }) };
      },
      alt,
    );
  }

  const vollstaendig = [...Object.values(zinsen), ...Object.values(gemeinden)].every((reihe) => reihe !== undefined);
  return { paket: vollstaendig ? { aufbau: AUFBAU, lauf: heute, zinsen, gemeinden } : null, berichtigungen, fehler };
}

/** Vereint bisherige und neue Werte je Tag. Der neue Wert gilt, ein Tag ohne neuen behält den bisherigen. */
function vereint(bisher, neu) {
  const werte = new Map(bisher);
  const geaendert = [];
  for (const [tag, wert] of neu) {
    if (werte.has(tag) && werte.get(tag) !== wert) {
      geaendert.push({ zeitpunkt: tag, alt: werte.get(tag), neu: wert });
    }
    werte.set(tag, wert);
  }
  return { werte: [...werte].sort(([a], [b]) => (a < b ? -1 : 1)), geaendert };
}

/** Nur Mutationen, bei denen eine Nummer aufgeht oder sich teilt. Blosse Wechsel von Name oder Bezirk fallen weg. */
function folgenreiche(mutationen) {
  const ziele = new Map();
  const schluessel = ({ mutation, von }) => `${mutation}/${von.nummer}`;
  for (const eintrag of mutationen) {
    ziele.set(schluessel(eintrag), new Set([...(ziele.get(schluessel(eintrag)) ?? []), eintrag.zu.nummer]));
  }
  return mutationen.filter((eintrag) => eintrag.von.nummer !== eintrag.zu.nummer || ziele.get(schluessel(eintrag)).size > 1);
}

const istKanton = (gebiet) => /^[A-Z]{2}$/.test(gebiet);
const nurGemeinden = (reihen) => Object.fromEntries(Object.entries(reihen).filter(([gebiet]) => !istKanton(gebiet)));
const nurKantone = (reihen) => Object.fromEntries(Object.entries(reihen).filter(([gebiet]) => istKanton(gebiet)));

/** Eine bisherige Reihe auf dem Gemeindestand des neuen Verzeichnisses. */
function aufHeutigemStand(reihe, altesVerzeichnis, { verzeichnis, mutationen }) {
  const plan = zuordnung(altesVerzeichnis.map(({ nummer }) => nummer), verzeichnis, mutationen);
  if (plan.ab === null) {
    return reihe;
  }
  const { jahre } = reihe;
  const alte = nurGemeinden(reihe.anzahl);
  const kantone = nurKantone(reihe.anzahl);
  // Bei den Leerwohnungen gelten für die Kantone die veröffentlichten Zahlen, sonst die Summe der Gemeinden.
  if (reihe.ziffer === undefined) {
    for (const [kanton, summen] of Object.entries(kantonssummen(jahre, alte, verzeichnis, plan))) {
      kantone[kanton] = summen;
    }
  }
  return {
    ...reihe,
    anzahl: { ...legeAnzahlUm(jahre, alte, verzeichnis, plan), ...kantone },
    ...(reihe.ziffer && { ziffer: { ...legeZifferUm(jahre, nurGemeinden(reihe.ziffer), verzeichnis, plan), ...nurKantone(reihe.ziffer) } }),
  };
}

/** Einwohner und Neubau: Summen auf dem Stand der Quelle prüfen, umlegen, Kantone neu bilden. */
const legeBestand = (angaben) => (alt, gelesen, { verzeichnis, mutationen }) => {
  verlange(pruefeSummen(gelesen));
  const plan = zuordnung(Object.keys(gelesen.gemeinden).map(Number), verzeichnis, mutationen);
  const gemeinden = legeAnzahlUm(gelesen.jahre, gelesen.gemeinden, verzeichnis, plan);
  verlange(pruefeVollstaendigkeit(verzeichnis, gemeinden));
  const erstes = alt?.jahre[0] ?? gelesen.jahre.at(-JAHRE_BEIM_ERSTEN_LAUF) ?? gelesen.jahre[0];
  const neu = { CH: gelesen.schweiz, ...kantonssummen(gelesen.jahre, gelesen.gemeinden, verzeichnis, plan), ...gemeinden };
  const { jahre, reihen, geaendert } = vereinteJahre(alt?.jahre ?? [], alt?.anzahl ?? {}, gelesen.jahre, neu, erstes);
  return { angaben, jahre, anzahl: reihen, geaendert: geaendert.map((eintrag) => ({ ...eintrag, groesse: 'Anzahl' })) };
};

/** Leerwohnungen: Das BFS rechnet auf den neuen Gemeindestand um, bis dahin legt der Lauf um. */
function legeLeerwohnungen(alt, gelesen, { verzeichnis, mutationen }) {
  const gemeinden = nurGemeinden(gelesen.anzahl);
  const nummern = Object.keys(gemeinden).map(Number);
  const plan = zuordnung(nummern, verzeichnis, mutationen);
  const heute = new Map(verzeichnis.map(({ nummer, kanton }) => [nummer, kanton]));
  const frueher = new Map(mutationen.map(({ von, zu }) => [von.nummer, von.kanton ?? heute.get(zu.nummer)]));
  const kantone = Object.entries(nurKantone(gelesen.anzahl)).filter(([kanton]) => kanton !== 'CH').map(([kanton, werte]) => ({
    name: kanton,
    werte,
    gemeinden: nummern.filter((nummer) => (heute.get(nummer) ?? frueher.get(nummer)) === kanton),
  }));
  verlange(pruefeSummen({ jahre: gelesen.jahre, schweiz: gelesen.anzahl.CH, kantone, gemeinden }, ausWechselDesKantons(mutationen, gemeinden)));
  const lege = (feld, um) => {
    const umgelegt = um(gelesen.jahre, nurGemeinden(gelesen[feld]), verzeichnis, plan);
    verlange(pruefeVollstaendigkeit(verzeichnis, umgelegt));
    return vereinteJahre(alt?.jahre ?? [], alt?.[feld] ?? {}, gelesen.jahre, { ...nurKantone(gelesen[feld]), ...umgelegt }, alt?.jahre[0] ?? gelesen.jahre[0]);
  };
  const anzahl = lege('anzahl', legeAnzahlUm);
  const ziffer = lege('ziffer', legeZifferUm);
  return {
    angaben: LEERWOHNUNGEN,
    jahre: anzahl.jahre,
    anzahl: anzahl.reihen,
    ziffer: ziffer.reihen,
    geaendert: [...anzahl.geaendert.map((eintrag) => ({ ...eintrag, groesse: 'Anzahl' })), ...ziffer.geaendert.map((eintrag) => ({ ...eintrag, groesse: 'Ziffer' }))],
  };
}

/** Vereint Reihen je Gebiet und Jahr ab dem Jahr `erstes`. Ein leerer neuer Wert lässt den bisherigen stehen. */
function vereinteJahre(bisherJahre, bisher, neuJahre, neu, erstes) {
  const jahre = [...new Set([...bisherJahre, ...neuJahre])].filter((jahr) => jahr >= erstes).sort((a, b) => a - b);
  const wert = (jahreDerReihe, reihe, jahr) => reihe?.[jahreDerReihe.indexOf(jahr)] ?? null;
  const geaendert = [];
  const reihen = Object.fromEntries(
    [...new Set([...Object.keys(bisher), ...Object.keys(neu)])].map((gebiet) => [
      gebiet,
      jahre.map((jahr) => {
        const alter = wert(bisherJahre, bisher[gebiet], jahr);
        const neuer = wert(neuJahre, neu[gebiet], jahr);
        if (alter !== null && neuer !== null && alter !== neuer) {
          geaendert.push({ gebiet, zeitpunkt: String(jahr), alt: alter, neu: neuer });
        }
        return neuer ?? alter;
      }),
    ]),
  );
  return { jahre, reihen, geaendert };
}
