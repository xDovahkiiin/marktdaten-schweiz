const FRIST_IN_MILLISEKUNDEN = 120_000;
const PAUSEN_IN_MILLISEKUNDEN = [5_000, 20_000];
/** «Zu viele Anfragen», die Schnittstelle der Tabellen des BFS begrenzt ihre Zahl je Zeitspanne. */
const ZU_VIELE_ANFRAGEN = 429;

const warte = (dauer) => new Promise((weiter) => setTimeout(weiter, dauer));

/**
 * Holt eine Adresse und gibt ihre Bytes zurück. Bleibt die Antwort aus,
 * meldet der Server einen eigenen Fehler oder zu viele Anfragen, folgen zwei
 * weitere Versuche.
 */
export async function hole(adresse, wahl = {}, { fetch: abruf = fetch, pausen = PAUSEN_IN_MILLISEKUNDEN } = {}) {
  for (let versuch = 0; ; versuch += 1) {
    let grund;
    try {
      // Ohne Sprache schickt Node «*», und eine Schnittstelle des BFS antwortet darauf mit dem Status 500.
      const headers = { 'Accept-Language': 'de', ...wahl.headers };
      const antwort = await abruf(adresse, { ...wahl, headers, signal: AbortSignal.timeout(FRIST_IN_MILLISEKUNDEN) });
      if (antwort.ok) {
        return new Uint8Array(await antwort.arrayBuffer());
      }
      grund = `Status ${antwort.status}`;
      if (antwort.status < 500 && antwort.status !== ZU_VIELE_ANFRAGEN) {
        throw Object.assign(new Error(`${grund} von ${new URL(adresse).host}`), { endgueltig: true });
      }
    } catch (fehler) {
      if (fehler.endgueltig) {
        throw fehler;
      }
      grund = fehler.name === 'TimeoutError' ? 'keine Antwort innert zwei Minuten' : (fehler.cause?.code ?? fehler.message);
    }
    if (versuch >= pausen.length) {
      throw new Error(`${grund} von ${new URL(adresse).host}`);
    }
    await warte(pausen[versuch]);
  }
}

const text = (bytes) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

export const holeText = async (...angaben) => text(await hole(...angaben));
export const holeJson = async (...angaben) => JSON.parse(await holeText(...angaben));
