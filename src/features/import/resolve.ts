import {
  NoAnswerError,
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
import { isTranslatedName, namesAgree } from './nameCheck';
import { stampName, stampedCard } from '../cards/stamps';

/** A card a line may mean, with the card it is a finish or a stamp of. */
export type Candidate = { card: Card; origin?: Card };

export type Resolved = { line: ParsedLine; card: Card | null; approximate: boolean; /** The database did not answer for this line (or for its stand-in): it may exist, and is worth asking again. */ noAnswer?: boolean; tempNoAnswer?: boolean; /** The card the print of the line is a finish or a stamp of. */ origin?: Card; /** The stand-in named on the line, when it was found. */ temp?: Card | null; /** The name of the line and its code are of different cards. The one of the code is in `card` until the person chooses. */ mismatch?: { byCode: Candidate; byName?: Candidate } };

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

/** For a `catch`: an error of the database counts as nothing found, but no answer goes on as an error. */
const orElse = <T,>(value: T) => (e: unknown): T => {
  if (e instanceof NoAnswerError) throw e;
  return value;
};

/** Finds the card of a line. Throws a NoAnswerError when the database did not answer, instead of guessing. */
export async function resolveLine(line: ParsedLine): Promise<Resolved> {
  const found = await findLine(line);
  if (!found.card) return found;
  const print = (card: Card): Candidate => {
    const printed = printOf(card, line);
    return printed === card ? { card } : { card: printed, origin: card };
  };
  const { mismatch } = found;
  return {
    ...found,
    ...print(found.card),
    ...(mismatch ? { mismatch: { byCode: print(mismatch.byCode.card), ...(mismatch.byName ? { byName: print(mismatch.byName.card) } : null) } } : null),
  };
}

/** The line with the card the person chose for it; null leaves the line out. */
export const choose = (r: Resolved, choice: Candidate | null): Resolved => ({ ...r, card: choice?.card ?? null, origin: choice?.origin });

/** Checks the card found by the code against the name of the line, and looks for the card of that name when they differ. */
async function checkName(line: ParsedLine, name: string, card: Card): Promise<Resolved['mismatch']> {
  if (namesAgree(name, card.name)) return undefined;
  const named = (await searchByName(name).catch(() => [])).filter((b) => normName(b.name) === normName(name));
  // A wrong digit is the likely slip, so a card of the same set goes before the newest one.
  const same = named.find((b) => setIdFromCardId(b.id) === card.setId) ?? named[0];
  if (!same && (await isTranslatedName(line.name, card))) return undefined;
  return { byCode: { card }, ...(same ? { byName: { card: await cardFromBrief(same) } } : null) };
}

async function findLine(line: ParsedLine): Promise<Resolved> {
  if (line.blank) return { line, card: null, approximate: false };
  const name = cleanName(line.name);
  if (line.code && line.number && line.code !== 'ENERGY') {
    const card = await findByCode(line.code, line.number).catch(orElse(null));
    if (card) {
      const mismatch = await checkName(line, name, card);
      return { line, card, approximate: false, ...(mismatch ? { mismatch } : null) };
    }
  }
  // Fall back to a name search.
  let briefs = await searchByName(name).catch(orElse([]));
  const exact = briefs.filter((b) => normName(b.name) === normName(name));
  if (exact.length) briefs = exact;
  if (!briefs.length) return { line, card: null, approximate: false };

  if (line.number) {
    const n = normNumber(line.number);
    let candidates = briefs.filter((b) => normNumber(b.localId) === n);
    if (line.total && candidates.length > 1) {
      const sets = await setsWithOfficialCount(parseInt(line.total, 10)).catch(orElse([]));
      const ids = new Set(sets.map((s) => s.id));
      const narrowed = candidates.filter((b) => ids.has(setIdFromCardId(b.id)));
      if (narrowed.length) candidates = narrowed;
    }
    if (candidates.length) return { line, card: await cardFromBrief(candidates[0]), approximate: candidates.length > 1 };
  }
  return { line, card: await cardFromBrief(briefs[0]), approximate: true };
}

/** Waits before each new round of the lines that had no answer, in ms. */
const RETRY_WAITS = [1000, 3000];

async function attempt(line: ParsedLine): Promise<Resolved> {
  let r: Resolved;
  try {
    r = await resolveLine(line);
  } catch (e) {
    return { line, card: null, approximate: false, ...(e instanceof NoAnswerError ? { noAnswer: true } : null) };
  }
  if (!line.temp || !r.card) return r;
  try {
    return { ...r, temp: (await resolveLine(line.temp)).card };
  } catch (e) {
    return { ...r, temp: null, ...(e instanceof NoAnswerError ? { tempNoAnswer: true } : null) };
  }
}

/** True when asking again may change the result of the line. */
export const unanswered = (r: Resolved): boolean => !!(r.noAnswer || r.tempNoAnswer);

/**
 * Finds the cards of a list, four lines at a time. The lines the database did not answer for are
 * asked again together at the end, twice, so a connection that is really gone costs a few seconds
 * and not a few seconds per line. The ones still without an answer come back marked.
 */
export async function resolveAll(
  lines: ParsedLine[],
  onProgress?: (done: number, total: number) => void,
  waits: number[] = RETRY_WAITS,
): Promise<Resolved[]> {
  const out: Resolved[] = new Array(lines.length);
  let done = 0;
  let pending = lines.map((_, i) => i);
  for (let round = 0; pending.length; round++) {
    const last = round >= waits.length;
    const failed: number[] = [];
    const queue = [...pending];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
          out[i] = await attempt(lines[i]);
          if (unanswered(out[i]) && !last) failed.push(i);
          else onProgress?.(++done, lines.length);
        }
      }),
    );
    pending = failed;
    if (pending.length) await new Promise((next) => setTimeout(next, waits[round]));
  }
  return out;
}
