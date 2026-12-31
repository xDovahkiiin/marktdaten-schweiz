/**
 * Der Lauf: holt alle Quellen, prüft sie und schreibt `paket.json`. Fällt eine
 * Quelle aus oder durch, veröffentlicht er die übrigen und meldet den Grund.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { objekteAusCsv } from './hilfe/csv.mjs';
import { inPunkten, monatsende } from './hilfe/tage.mjs';
import { lies, schreibe } from './paket.mjs';
import * as bundesobligation from './quellen/bundesobligation.mjs';
import * as einwohner from './quellen/einwohner.mjs';
import * as festhypothek from './quellen/festhypothek.mjs';
import * as leerwohnungen from './quellen/leerwohnungen.mjs';
import * as leitzins from './quellen/leitzins.mjs';
import * as neubau from './quellen/neubau.mjs';
import * as referenzzinssatz from './quellen/referenzzinssatz.mjs';
import * as verzeichnis from './quellen/verzeichnis.mjs';
import { fuehreNach } from './zusammensetzen.mjs';

const KOPF_DES_PROTOKOLLS = 'Lauf;Reihe;Grösse;Gebiet;Zeitpunkt;alt;neu\n';

const NAMEN = {
  referenzzinssatz: 'BWO, Referenzzinssatz',
  festhypothek: 'SNB, Festhypothek zehn Jahre',
  bundesobligation: 'SNB, Bundesobligation',
  leitzins: 'SNB, Leitzins',
  verzeichnis: 'BFS, Gemeindeverzeichnis',
  leerwohnungen: 'BFS, Leerwohnungen',
  einwohner: 'BFS, Einwohner',
  neubau: 'BFS, neu erstellte Wohnungen',
};

/** Je Reihe der Abruf im Netz und das Lesen der Antwort. */
export const quellenImNetz = (heute) => ({
  referenzzinssatz: async () => referenzzinssatz.lies(await referenzzinssatz.rufeAb()),
  festhypothek: async () => festhypothek.lies(await festhypothek.rufeAb()),
  bundesobligation: async () => bundesobligation.lies(await bundesobligation.rufeAb()),
  leitzins: async () => leitzins.lies(await leitzins.rufeAb()),
  verzeichnis: async () => verzeichnis.lies(await verzeichnis.rufeAb(heute)),
  leerwohnungen: async () => leerwohnungen.lies(await leerwohnungen.rufeAb()),
  einwohner: async () => einwohner.lies(await einwohner.rufeAb()),
  neubau: async () => neubau.lies(await neubau.rufeAb()),
});

/** Zinsreihen, die beim ersten Lauf schon da sind, weil ihre Quelle sie nicht mehr ganz führt. */
export function anfangsbestand(ordner) {
  const bestand = (datei, spalteTag, spalteWert, alsTag) =>
    objekteAusCsv(readFileSync(join(ordner, datei), 'utf8'), ';', [spalteTag, spalteWert]).map((zeile) => [alsTag(zeile[spalteTag]), Number(zeile[spalteWert])]);
  return {
    festhypothek: bestand('festhypothek-zehn-jahre.csv', 'Monat', 'Satz in %', monatsende),
    bundesobligation: [
      ...bestand('bundesobligation-monatsende.csv', 'Monat', 'Rendite in %', monatsende),
      ...bestand('bundesobligation-tageswerte.csv', 'Datum', 'Rendite in %', (tag) => tag),
    ],
    leitzins: bestand('leitzins.csv', 'Datum', 'Satz in %', (tag) => tag),
  };
}

/**
 * Führt `paket.json` im Ordner nach und schreibt Berichtigungen ins Protokoll.
 * Gibt den Bericht zurück und ob jede Quelle bestanden hat.
 */
export async function laufe({ ordner, heute, quellen, ohneSchreiben }) {
  const datei = join(ordner, 'paket.json');
  const protokoll = join(ordner, 'berichtigungen.csv');
  const { paket, berichtigungen, fehler } = await fuehreNach({
    bisher: existsSync(datei) ? lies(readFileSync(datei, 'utf8')) : undefined,
    anfangsbestand: anfangsbestand(join(ordner, 'anfangsbestand')),
    heute,
    quellen,
  });
  const bericht = [`Lauf vom ${inPunkten(heute)}`, ''];
  if (paket === null) {
    bericht.push('Kein Paket, weil nicht jede Reihe einen Bestand hat.');
  } else {
    const text = schreibe(paket);
    for (const [reihe, { veroeffentlicht, geprueft }] of [...Object.entries(paket.zinsen), ...Object.entries(paket.gemeinden)]) {
      bericht.push(`- ${NAMEN[reihe]}: veröffentlicht am ${inPunkten(veroeffentlicht)}, geprüft am ${inPunkten(geprueft)}`);
    }
    bericht.push('', `Berichtigungen: ${berichtigungen.length}`, `Grösse von paket.json: ${Buffer.byteLength(text)} Bytes, gepackt ${gzipSync(text).length} Bytes`);
    if (!ohneSchreiben) {
      writeFileSync(datei, text);
      if (!existsSync(protokoll)) {
        writeFileSync(protokoll, KOPF_DES_PROTOKOLLS);
      }
      appendFileSync(protokoll, berichtigungen.map(({ reihe, groesse, gebiet, zeitpunkt, alt, neu }) => `${heute};${reihe};${groesse};${gebiet};${zeitpunkt};${alt};${neu}\n`).join(''));
    }
  }
  for (const { reihe, grund } of fehler) {
    bericht.push('', `FEHLER ${NAMEN[reihe]}: ${grund}`);
  }
  return { bericht: `${bericht.join('\n')}\n`, bestanden: fehler.length === 0 };
}
