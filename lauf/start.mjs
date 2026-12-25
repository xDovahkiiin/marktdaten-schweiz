/**
 * Startet den Lauf mit den Quellen im Netz. Endet mit einem Fehler, sobald eine
 * Quelle ausfällt oder durchfällt. Mit `--ohne-schreiben` bleibt jede Datei, wie
 * sie ist.
 */
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { heute as heutigerTag } from './hilfe/tage.mjs';
import { laufe, quellenImNetz } from './lauf.mjs';

const heute = heutigerTag();
const { bericht, bestanden } = await laufe({
  ordner: fileURLToPath(new URL('..', import.meta.url)),
  heute,
  quellen: quellenImNetz(heute),
  ohneSchreiben: process.argv.includes('--ohne-schreiben'),
});
process.stdout.write(bericht);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, bericht);
}
process.exitCode = bestanden ? 0 : 1;
