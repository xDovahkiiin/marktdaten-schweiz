import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const ablauf = readFileSync(new URL('../.github/workflows/lauf.yml', import.meta.url), 'utf8');
/** Der Text eines Jobs, vom Namen bis zum nächsten auf derselben Einrückung. */
const job = (name) => new RegExp(`^  ${name}:\\n(?:(?:    .*)?\\n)*`, 'm').exec(ablauf)[0];

test('Ablauf: Jede fremde Aktion steht mit ihrem Commit fest', () => {
  const aktionen = [...ablauf.matchAll(/uses: (.*)/g)].map(([, aktion]) => aktion);
  assert.equal(aktionen.length, 6);
  assert.deepEqual(aktionen.filter((aktion) => !/^[\w-]+\/[\w-]+@[0-9a-f]{40} # v\d/.test(aktion)), []);
});

test('Ablauf: Schreibrecht hat nur der schreibende Lauf', () => {
  assert.match(ablauf, /^permissions:\n {2}contents: read\n\n/m);
  assert.match(job('schreiben'), /permissions:\n {6}contents: write\n {6}actions: write\n/);
  assert.doesNotMatch(ablauf.replace(job('schreiben'), ''), /write/);
});

test('Ablauf: Auf einem Pull Request läuft er ohne zu schreiben, geschrieben wird nur auf main', () => {
  assert.match(job('trocken'), /if: github\.event_name == 'pull_request'\n/);
  assert.match(job('trocken'), /run: npm run trocken\n/);
  assert.match(job('schreiben'), /if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'\n/);
});

test('Ablauf: Er startet jeden Montag früh neben der vollen Stunde und von Hand', () => {
  const [, minute, stunde, rest] = /cron: '(\d+) (\d+) (.*)'/.exec(ablauf);
  assert.equal(rest, '* * 1');
  assert.ok(Number(stunde) < 6 && Number(minute) >= 10 && Number(minute) <= 50);
  assert.match(ablauf, /^ {2}workflow_dispatch:$/m);
});
