import { inflateRawSync } from 'node:zlib';

/** Die Dateien eines ZIP-Archivs, nach dem Verzeichnis an seinem Ende. */
export function dateienAusZip(bytes) {
  const daten = Buffer.from(bytes);
  let ende = daten.length - 22;
  while (ende >= 0 && daten.readUInt32LE(ende) !== 0x06054b50) {
    ende -= 1;
  }
  if (ende < 0) {
    throw new Error('Die Antwort ist kein ZIP-Archiv');
  }
  const dateien = new Map();
  let stelle = daten.readUInt32LE(ende + 16);
  for (let anzahl = daten.readUInt16LE(ende + 10); anzahl > 0; anzahl -= 1) {
    if (daten.readUInt32LE(stelle) !== 0x02014b50) {
      throw new Error('Das Verzeichnis des ZIP-Archivs ist beschädigt');
    }
    const art = daten.readUInt16LE(stelle + 10);
    const gepackt = daten.readUInt32LE(stelle + 20);
    const laengeName = daten.readUInt16LE(stelle + 28);
    const name = daten.toString('utf8', stelle + 46, stelle + 46 + laengeName);
    const kopf = daten.readUInt32LE(stelle + 42);
    const beginn = kopf + 30 + daten.readUInt16LE(kopf + 26) + daten.readUInt16LE(kopf + 28);
    const inhalt = daten.subarray(beginn, beginn + gepackt);
    dateien.set(name, () => (art === 0 ? inhalt : inflateRawSync(inhalt)).toString('utf8'));
    stelle += 46 + laengeName + daten.readUInt16LE(stelle + 30) + daten.readUInt16LE(stelle + 32);
  }
  return dateien;
}

const entschluesselt = (text) =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, zahl) => String.fromCodePoint(parseInt(zahl, 16)))
    .replace(/&#(\d+);/g, (_, zahl) => String.fromCodePoint(Number(zahl)))
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');

/**
 * Das erste Blatt einer Arbeitsmappe, je Zeile eine Zuordnung von der Spalte
 * zum Wert. Zahlen kommen als Zahl, Texte als Text, leere Zellen fehlen.
 */
export function erstesBlatt(bytes) {
  const dateien = dateienAusZip(bytes);
  const blatt = dateien.get('xl/worksheets/sheet1.xml');
  if (blatt === undefined) {
    throw new Error('Das erste Blatt fehlt');
  }
  const texte = [...(dateien.get('xl/sharedStrings.xml')?.() ?? '').matchAll(/<si>(.*?)<\/si>/gs)].map((eintrag) =>
    entschluesselt([...eintrag[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((teil) => teil[1]).join('')),
  );
  return [...blatt().matchAll(/<row [^>]*?(?:\/>|>(.*?)<\/row>)/gs)].map((zeile) => {
    const werte = new Map();
    for (const zelle of (zeile[1] ?? '').matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const spalte = /r="([A-Z]+)\d+"/.exec(zelle[1])?.[1];
      const roh = /<v>([^<]*)<\/v>/.exec(zelle[2] ?? '')?.[1];
      if (spalte === undefined || roh === undefined || roh === '') {
        continue;
      }
      const wert = /t="s"/.test(zelle[1]) ? texte[Number(roh)] : /t="str"/.test(zelle[1]) ? entschluesselt(roh) : Number(roh);
      werte.set(spalte, wert);
    }
    return werte;
  });
}
