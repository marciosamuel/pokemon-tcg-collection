import {
  cardFromBrief,
  findByCode,
  normName,
  normNumber,
  searchByName,
  setIdFromCardId,
  setsWithOfficialCount,
} from '../../data/tcgdex';
import { databaseEnergyName } from '../../lib/energyNames';
import type { Card } from '../../types';
import { foilCard, isPatternStamp, onlyFoil, patternReverse, secondReverse } from '../cards/finishes';
import type { ParsedLine } from './parseList';
import { stampName, stampedCard } from '../cards/stamps';

export type Resolved = { line: ParsedLine; card: Card | null; approximate: boolean; /** The card the print of the line is a finish or a stamp of. */ origin?: Card; /** The stand-in named on the line, when it was found. */ temp?: Card | null };

const BASIC_ENERGY: Record<string, string> = {
  G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal', Y: 'Fairy',
};

/** "Basic {D} Energy" -> "Basic Darkness Energy", and an Energy named as at Liga Pokémon -> its name in the database. */
function cleanName(name: string): string {
  return databaseEnergyName(name.replace(/\{([GRWLPFDMY])\}/g, (_, t: string) => BASIC_ENERGY[t] ?? t).trim());
}

/**
 * The print a line names after its card: "(reverse)", "(foil)", "(selo: 1st Edition)". Each is a card
 * of its own that points to the card found. Foil of a card printed only in foil is the card itself.
 */
export function printOf(card: Card, line: Pick<ParsedLine, 'finish' | 'stamp'>): Card {
  // "(selo: Reverse Friend Ball)" on a card printed in two reverse foils is its second reverse, by the name of its pattern.
  if (isPatternStamp(line.stamp) && secondReverse(card)) return patternReverse(card, line.stamp!);
  if (line.stamp) return stampedCard(card, stampName(line.stamp), line.finish);
  if (!line.finish || (line.finish === 'holo' && onlyFoil(card))) return card;
  return foilCard(card, line.finish);
}

export async function resolveLine(line: ParsedLine): Promise<Resolved> {
  const found = await findLine(line);
  if (!found.card) return found;
  const card = printOf(found.card, line);
  return card === found.card ? found : { ...found, card, origin: found.card };
}

async function findLine(line: ParsedLine): Promise<Resolved> {
  if (line.blank) return { line, card: null, approximate: false };
  const name = cleanName(line.name);
  if (line.code && line.number && line.code !== 'ENERGY') {
    const card = await findByCode(line.code, line.number).catch(() => null);
    if (card) return { line, card, approximate: false };
  }
  // Fall back to a name search.
  let briefs = await searchByName(name).catch(() => []);
  const exact = briefs.filter((b) => normName(b.name) === normName(name));
  if (exact.length) briefs = exact;
  if (!briefs.length) return { line, card: null, approximate: false };

  if (line.number) {
    const n = normNumber(line.number);
    let candidates = briefs.filter((b) => normNumber(b.localId) === n);
    if (line.total && candidates.length > 1) {
      const sets = await setsWithOfficialCount(parseInt(line.total, 10)).catch(() => []);
      const ids = new Set(sets.map((s) => s.id));
      const narrowed = candidates.filter((b) => ids.has(setIdFromCardId(b.id)));
      if (narrowed.length) candidates = narrowed;
    }
    if (candidates.length) return { line, card: await cardFromBrief(candidates[0]), approximate: candidates.length > 1 };
  }
  return { line, card: await cardFromBrief(briefs[0]), approximate: true };
}

export async function resolveAll(
  lines: ParsedLine[],
  onProgress?: (done: number, total: number) => void,
): Promise<Resolved[]> {
  const out: Resolved[] = new Array(lines.length);
  let next = 0;
  let done = 0;
  const workers = Array.from({ length: 4 }, async () => {
    while (next < lines.length) {
      const i = next++;
      try {
        out[i] = await resolveLine(lines[i]);
        const temp = lines[i].temp;
        if (temp && out[i].card) out[i].temp = await resolveLine(temp).then((r) => r.card, () => null);
      } catch {
        out[i] = { line: lines[i], card: null, approximate: false };
      }
      done++;
      onProgress?.(done, lines.length);
    }
  });
  await Promise.all(workers);
  return out;
}
