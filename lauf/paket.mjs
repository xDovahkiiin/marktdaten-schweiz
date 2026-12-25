/**
 * `paket.json` lesen und schreiben. In der Datei stehen Gemeinden und
 * Mutationen als kurze Listen, im Lauf als Objekte. FORMAT.md beschreibt sie.
 */

/** Je Eintrag eine Zeile, damit ein Lauf im Verlauf des Repos nur zeigt, was sich ändert. */
function alsText(wert) {
  if (Array.isArray(wert) && wert.some((eintrag) => typeof eintrag === 'object' && eintrag !== null)) {
    return `[\n${wert.map(alsText).join(',\n')}\n]`;
  }
  if (typeof wert === 'object' && wert !== null && !Array.isArray(wert)) {
    return `{\n${Object.entries(wert)
      .map(([name, inhalt]) => `${JSON.stringify(name)}:${alsText(inhalt)}`)
      .join(',\n')}\n}`;
  }
  return JSON.stringify(wert);
}

export function schreibe(paket) {
  const { mutationen, ...verzeichnis } = paket.gemeinden.verzeichnis;
  return `${alsText({
    ...paket,
    gemeinden: {
      ...paket.gemeinden,
      verzeichnis: {
        ...verzeichnis,
        kantone: verzeichnis.kantone.map(({ kurz, name }) => [kurz, name]),
        gemeinden: verzeichnis.gemeinden.map(({ nummer, name, kanton }) => [nummer, name, kanton]),
        vorgaenger: mutationen.map(({ mutation, datum, von, zu }) => [mutation, datum, von.nummer, von.name, von.kanton ?? null, zu.nummer]),
      },
    },
  })}\n`;
}

export function lies(text) {
  const paket = JSON.parse(text);
  const { vorgaenger, ...verzeichnis } = paket.gemeinden.verzeichnis;
  const gemeinden = verzeichnis.gemeinden.map(([nummer, name, kanton]) => ({ nummer, name, kanton }));
  const heute = new Map(gemeinden.map((gemeinde) => [gemeinde.nummer, gemeinde]));
  return {
    ...paket,
    gemeinden: {
      ...paket.gemeinden,
      verzeichnis: {
        ...verzeichnis,
        kantone: verzeichnis.kantone.map(([kurz, name]) => ({ kurz, name })),
        gemeinden,
        mutationen: vorgaenger.map(([mutation, datum, nummer, name, kanton, neue]) => ({
          mutation,
          datum,
          von: { nummer, name, kanton: kanton ?? undefined },
          zu: { nummer: neue, name: heute.get(neue)?.name, kanton: heute.get(neue)?.kanton },
        })),
      },
    },
  };
}
