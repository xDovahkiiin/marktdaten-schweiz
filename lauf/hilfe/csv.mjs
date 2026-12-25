/** Liest CSV mit Anführungszeichen. Leere Zeilen fallen weg. */
export function zeilenAusCsv(text, trenner) {
  const zeilen = [];
  let zeile = [];
  let feld = '';
  let inZeichen = false;
  const schliesseZeile = () => {
    zeile.push(feld);
    if (zeile.length > 1 || zeile[0] !== '') {
      zeilen.push(zeile);
    }
    zeile = [];
    feld = '';
  };
  const inhalt = text.replace(/^\uFEFF/, '');
  for (let stelle = 0; stelle < inhalt.length; stelle += 1) {
    const zeichen = inhalt[stelle];
    if (inZeichen) {
      if (zeichen === '"' && inhalt[stelle + 1] === '"') {
        feld += '"';
        stelle += 1;
      } else if (zeichen === '"') {
        inZeichen = false;
      } else {
        feld += zeichen;
      }
    } else if (zeichen === '"') {
      inZeichen = true;
    } else if (zeichen === trenner) {
      zeile.push(feld);
      feld = '';
    } else if (zeichen === '\n') {
      schliesseZeile();
    } else if (zeichen !== '\r') {
      feld += zeichen;
    }
  }
  schliesseZeile();
  return zeilen;
}

/** Zeilen als Objekte nach ihrem Kopf. Fehlt eine verlangte Spalte, ist die Antwort nicht in der erwarteten Form. */
export function objekteAusCsv(text, trenner, spalten) {
  const [kopf, ...zeilen] = zeilenAusCsv(text, trenner);
  for (const spalte of spalten) {
    if (kopf === undefined || !kopf.includes(spalte)) {
      throw new Error(`Die Spalte «${spalte}» fehlt`);
    }
  }
  const stellen = spalten.map((spalte) => [spalte, kopf.indexOf(spalte)]);
  return zeilen.map((zeile) => Object.fromEntries(stellen.map(([spalte, stelle]) => [spalte, zeile[stelle] ?? ''])));
}
