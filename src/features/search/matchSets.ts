import { CODE_NAMES, normalizeCode } from '../../data/setCodes';
import type { Serie, SetBrief } from '../../data/tcgdex';
import { fold } from '../../lib/text';

/**
 * The expansions a typed text is about: by the code printed on their cards ("DLR"), by their name in
 * English or in the language of the screen, and by the name of their series. The best match comes
 * first; a text of one letter is about nothing.
 */
export function matchSets(query: string, sets: SetBrief[], nameOf: (set: SetBrief) => string, series: Serie[] = [], serieName: (serie: Serie) => string = (s) => s.name, max = 12): SetBrief[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const coded = new Set((CODE_NAMES[normalizeCode(query)] ?? []).map(fold));
  const inSerie = new Set(q.length < 3 ? [] : series.filter((s) => s.id && [s.name, serieName(s)].some((n) => fold(n).includes(q))).flatMap((s) => s.sets.map((x) => x.id)));
  const rank = (set: SetBrief): number => {
    const names = [fold(set.name), fold(nameOf(set))];
    if (coded.has(names[0])) return 0;
    if (names.includes(q)) return 1;
    if (names.some((n) => n.startsWith(q))) return 2;
    // Inside a name, only from the start of a word: "ex" is not about "Next Destinies".
    if (names.some((n) => ` ${n.replace(/[^\p{L}\p{N}]+/gu, ' ')}`.includes(` ${q}`))) return 3;
    return inSerie.has(set.id) ? 4 : 9;
  };
  // The sort is stable, so sets that match alike stay in the order they came in, the newest first.
  return sets
    .map((set) => ({ set, r: rank(set) }))
    .filter((x) => x.r < 9)
    .sort((a, b) => a.r - b.r)
    .slice(0, max)
    .map((x) => x.set);
}
