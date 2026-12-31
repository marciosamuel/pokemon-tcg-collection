import type { Copy } from './drive';

const MIN = 60_000;
/** How long the collection has to be left alone before a copy is made of it. */
export const QUIET = MIN;
/** The least time between two copies with the app open, and when the person leaves it. */
const GAP = 30 * MIN;
const GAP_LEAVING = 5 * MIN;

export type Pace = { on: boolean; dirty: boolean; lastAt?: number; triedAt?: number };

/** How long until the next copy may be made: 0 is now, undefined is never (nothing to copy). */
export function waitFor(p: Pace, now: number, leaving = false): number | undefined {
  if (!p.on || !p.dirty) return undefined;
  const from = (at: number | undefined, gap: number) => (at === undefined || at > now ? 0 : Math.max(0, at + gap - now));
  // One that failed is tried again sooner than a new one is made.
  return Math.max(from(p.lastAt, leaving ? GAP_LEAVING : GAP), from(p.triedAt, GAP_LEAVING));
}

const dayOf = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const monthOf = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}`;
};

/**
 * The copies that may go: all but the last three, the last one of each of the last seven days and
 * twelve months that have one, and the one with the most cards, so that a collection erased by
 * mistake is still there however many copies are made after it.
 */
export function spare(copies: Copy[]): Copy[] {
  const sorted = [...copies].sort((a, b) => b.at - a.at);
  const keep = new Set(sorted.slice(0, 3));
  const lastOfEach = (key: (at: number) => string, max: number) => {
    const seen = new Set<string>();
    for (const c of sorted) {
      const k = key(c.at);
      if (seen.has(k)) continue;
      if (seen.size === max) break;
      seen.add(k);
      keep.add(c);
    }
  };
  lastOfEach(dayOf, 7);
  lastOfEach(monthOf, 12);
  const biggest = sorted.reduce<Copy | undefined>((a, b) => (!a || b.cards > a.cards ? b : a), undefined);
  if (biggest) keep.add(biggest);
  return sorted.filter((c) => !keep.has(c));
}
