/**
 * Probe: Antwortet jede Quelle einem Läufer von GitHub?
 *
 * Schreibt je Quelle nur Status, Grösse und Zahl der Zeilen ins Protokoll und
 * keinen Wert. Endet mit einem Fehler, sobald eine Quelle nicht antwortet.
 */

const PXWEB = 'https://www.pxweb.bfs.admin.ch/api/v1/de';

/** Eine Abfrage bei PxWeb, der erste Wert je Merkmal ausser Gebiet und Jahr. */
async function abfrageVonPxweb(tabelle) {
  const adresse = `${PXWEB}/${tabelle}/${tabelle}.px`;
  const antwort = await fetch(adresse, { signal: AbortSignal.timeout(60_000) });
  if (!antwort.ok) {
    throw new Error(`Beschrieb der Tabelle, Status ${antwort.status}`);
  }
  const { variables } = await antwort.json();
  const query = variables.map((merkmal) =>
    /Gemeinde|Jahr/.test(merkmal.code)
      ? { code: merkmal.code, selection: { filter: 'all', values: ['*'] } }
      : { code: merkmal.code, selection: { filter: 'item', values: [merkmal.values[0]] } },
  );
  return {
    adresse,
    wahl: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, response: { format: 'json-stat2' } }),
    },
  };
}

const QUELLEN = [
  ['SNB, Festhypothek zehn Jahre', async () => ({ adresse: 'https://data.snb.ch/api/cube/zikrepro/data/csv/de?dimSel=D0(05Q),D1(10)&fromDate=2007-12' })],
  ['SNB, Bundesobligation', async () => ({ adresse: 'https://www.snb.ch/public/rates/interestRates.xlsx' })],
  ['BWO, Referenzzinssatz', async () => ({ adresse: 'https://www.bwo.admin.ch/de/entwicklung-referenzzinssatz-und-durchschnittszinssatz' })],
  [
    'BFS, Leerwohnungen',
    async () => ({
      adresse: 'https://disseminate.stats.swiss/rest/data/CH1.LWZ,DF_LWZ_1,1.1.0/._T._T..A?startPeriod=2002',
      // Ohne Sprache schickt Node «*», und die Schnittstelle antwortet darauf mit dem Status 500.
      wahl: { headers: { Accept: 'application/vnd.sdmx.data+csv', 'Accept-Language': 'de' } },
    }),
  ],
  ['BFS, Einwohner', () => abfrageVonPxweb('px-x-0102010000_101')],
  ['BFS, neu erstellte Wohnungen', () => abfrageVonPxweb('px-x-0904030000_105')],
  ['BFS, Gemeindeverzeichnis', async () => ({ adresse: 'https://www.agvchapp.bfs.admin.ch/api/communes/snapshot?date=01-01-2026' })],
  [
    'BFS, Mutationen',
    async () => ({ adresse: 'https://www.agvchapp.bfs.admin.ch/api/communes/mutations?includeTerritoryExchange=false&startPeriod=01-01-2010&endPeriod=01-01-2026' }),
  ],
];

let abgewiesen = 0;
for (const [name, abfrage] of QUELLEN) {
  const beginn = Date.now();
  try {
    const { adresse, wahl } = await abfrage();
    const antwort = await fetch(adresse, { ...wahl, signal: AbortSignal.timeout(120_000) });
    const bytes = new Uint8Array(await antwort.arrayBuffer());
    let zeilen = 0;
    for (const byte of bytes) {
      zeilen += byte === 10 ? 1 : 0;
    }
    console.log(`${name}: Status ${antwort.status}, ${bytes.length} Bytes, ${zeilen} Zeilen, ${Date.now() - beginn} ms`);
    abgewiesen += antwort.ok ? 0 : 1;
  } catch (fehler) {
    abgewiesen += 1;
    console.log(`${name}: keine Antwort, ${fehler instanceof Error ? `${fehler.message} ${fehler.cause ?? ''}` : String(fehler)}`);
  }
}
console.log(abgewiesen === 0 ? 'Jede Quelle antwortet.' : `${abgewiesen} Quellen antworten nicht.`);
process.exitCode = abgewiesen === 0 ? 0 : 1;
