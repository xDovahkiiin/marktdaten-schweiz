import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hole } from '../lauf/hilfe/abruf.mjs';
import * as einwohner from '../lauf/quellen/einwohner.mjs';
import * as leerwohnungen from '../lauf/quellen/leerwohnungen.mjs';
import * as leitzins from '../lauf/quellen/leitzins.mjs';
import * as verzeichnis from '../lauf/quellen/verzeichnis.mjs';

/** Ein Netz, das der Reihe nach mit diesen Status antwortet und festhält, wonach gefragt wurde. */
function netz(...status) {
  const anfragen = [];
  return {
    anfragen,
    fetch: async (adresse, wahl) => {
      anfragen.push({ adresse, wahl });
      return new Response('ja', { status: status[anfragen.length - 1] });
    },
  };
}

test('Abruf: Jede Anfrage nennt eine Sprache, sonst antwortet eine Schnittstelle des BFS mit einem Fehler', async () => {
  const { fetch, anfragen } = netz(200);
  await hole('https://beispiel.ch/a', { headers: { Accept: 'text/csv' } }, { fetch, pausen: [] });
  assert.deepEqual(anfragen[0].wahl.headers, { 'Accept-Language': 'de', Accept: 'text/csv' });
});

test('Abruf: Bei einem Fehler des Servers und bei zu vielen Anfragen folgen weitere Versuche', async () => {
  const { fetch, anfragen } = netz(503, 429, 200);
  assert.equal(new TextDecoder().decode(await hole('https://beispiel.ch/a', {}, { fetch, pausen: [0, 0] })), 'ja');
  assert.equal(anfragen.length, 3);
});

test('Abruf: Nach dem dritten Fehler fällt die Quelle aus, mit Status und Server', async () => {
  const { fetch, anfragen } = netz(500, 502, 503);
  await assert.rejects(hole('https://beispiel.ch/a', {}, { fetch, pausen: [0, 0] }), /^Error: Status 503 von beispiel.ch$/);
  assert.equal(anfragen.length, 3);
});

test('Abruf: Eine Adresse, die es nicht gibt, wird nicht nochmals versucht', async () => {
  const { fetch, anfragen } = netz(404, 200);
  await assert.rejects(hole('https://beispiel.ch/a', {}, { fetch, pausen: [0] }), /^Error: Status 404 von beispiel.ch$/);
  assert.equal(anfragen.length, 1);
});

test('Abruf: Ohne Antwort nennt der Fehler den Grund aus dem Netz', async () => {
  const fetch = async () => {
    throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } });
  };
  await assert.rejects(hole('https://beispiel.ch/a', {}, { fetch, pausen: [] }), /^Error: ECONNRESET von beispiel.ch$/);
});

test('Tabellen des BFS: Abgefragt werden alle Gebiete und Jahre, von jedem weiteren Merkmal der erste Wert', async () => {
  const anfragen = [];
  await einwohner.rufeAb(async (adresse, wahl) => {
    anfragen.push({ adresse, wahl });
    return {
      variables: [
        { code: 'Jahr', values: ['2024', '2025'] },
        { code: 'Kanton (-) / Bezirk (>>) / Gemeinde (......)', values: ['8100', 'ZH'] },
        { code: 'Alter', values: ['-99999', '0', '1'] },
      ],
    };
  });
  assert.equal(anfragen[0].adresse, 'https://www.pxweb.bfs.admin.ch/api/v1/de/px-x-0102010000_101/px-x-0102010000_101.px');
  assert.deepEqual(JSON.parse(anfragen[1].wahl.body), {
    query: [
      { code: 'Jahr', selection: { filter: 'all', values: ['*'] } },
      { code: 'Kanton (-) / Bezirk (>>) / Gemeinde (......)', selection: { filter: 'all', values: ['*'] } },
      { code: 'Alter', selection: { filter: 'item', values: ['-99999'] } },
    ],
    response: { format: 'json-stat2' },
  });
  assert.equal(anfragen[2].adresse, 'https://dam-api.bfs.admin.ch/hub/api/dam/assets?language=de&orderNr=px-x-0102010000_101');
});

test('Leitzins: Abgefragt wird die Datei der SNB mit den aktuellen Zinssätzen', async () => {
  const anfragen = [];
  await leitzins.rufeAb(async (adresse) => void anfragen.push(adresse));
  assert.deepEqual(anfragen, ['https://www.snb.ch/public/rates/interestRates.xlsx']);
});

test('Leerwohnungen: Abgefragt wird ab dem Jahr 2002 als CSV', async () => {
  const anfragen = [];
  const merke = async (adresse, wahl) => void anfragen.push({ adresse, wahl });
  await leerwohnungen.rufeAb(merke, merke);
  assert.equal(anfragen[0].adresse, 'https://disseminate.stats.swiss/rest/data/CH1.LWZ,DF_LWZ_1,1.1.0/._T._T..A?startPeriod=2002');
  assert.equal(anfragen[0].wahl.headers.Accept, 'application/vnd.sdmx.data+csv');
});

test('Verzeichnis: Abgefragt wird der Stand am Tag des Laufs und jede Mutation seit 2002', async () => {
  const anfragen = [];
  await verzeichnis.rufeAb('2026-12-28', async (adresse) => void anfragen.push(adresse));
  assert.deepEqual(anfragen, [
    'https://www.agvchapp.bfs.admin.ch/api/communes/snapshot?date=28-12-2026',
    'https://www.agvchapp.bfs.admin.ch/api/communes/mutations?includeTerritoryExchange=false&startPeriod=01-01-2002&endPeriod=28-12-2026',
  ]);
});
