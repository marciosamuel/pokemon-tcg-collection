import {
  cardFromBrief,
  findByCode,
  normName,
  normNumber,
  searchByName,
  setIdFromCardId,
  setsWithOfficialCount,
} from '../api/tcgdex';
import type { Card } from '../types';
import type { ParsedLine } from './parseList';

export type Resolved = { line: ParsedLine; card: Card | null; approximate: boolean; /** The stand-in named on the line, when it was found. */ temp?: Card | null };

const BASIC_ENERGY: Record<string, string> = {
  G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal', Y: 'Fairy',
};

/** "Basic {D} Energy" -> "Basic Darkness Energy" */
function cleanName(name: string): string {
  return name.replace(/\{([GRWLPFDMY])\}/g, (_, t: string) => BASIC_ENERGY[t] ?? t).trim();
}

export async function resolveLine(line: ParsedLine): Promise<Resolved> {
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
