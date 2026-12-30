import type { Card } from '../types';
import { stampSlug, stampedCard } from '../features/cards/stamps';
import { cardFromBrief, getSet, listSets, type SetBrief } from './tcgdex';
import { entriesOf, type Entry } from './wiki';

/**
 * Play! Pokémon Prize Packs as collections of their own, one per series, from the lists of the
 * wiki. Each card of a series is the stamped print of the card it reproduces, so it is owned and
 * priced apart and plays in a deck as that card.
 */

const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];

export const PRIZE_SERIE = 'prizepack';
export const prizeSetId = (n: number) => `${PRIZE_SERIE}-${n}`;
export const prizeNumber = (setId: string): number | undefined => {
  const m = setId.match(/^prizepack-(\d+)$/);
  return m ? Number(m[1]) : undefined;
};
/** The name a stamp of the series goes by, the same the card page offers: "Prize Pack Series Nine". */
export const prizeSeries = (n: number) => `Prize Pack Series ${WORDS[n - 1] ?? n}`;
const page = (n: number) => `Play! Pokémon ${prizeSeries(n)} (TCG)`;
/** The mark of a series in the id of its prints: "~pp9", and "~pp9f" for the foil ones ("~pp9r" for one marked by hand as reverse). */
export const inPrizeSeries = (cardId: string, n: number) => new RegExp(`~${stampSlug(prizeSeries(n))}[fr]?$`).test(cardId);

let known: Promise<SetBrief[]> | null = null;

/** The series the wiki has a list for, newest first, as expansions to open. */
export function listPrizePacks(): Promise<SetBrief[]> {
  known ??= Promise.all(
    WORDS.map((_, i) =>
      entriesOf(page(i + 1))
        .then((e) => ({ n: i + 1, size: e.length }))
        .catch(() => ({ n: i + 1, size: 0 })),
    ),
  )
    .then((found) =>
      found
        .filter((x) => x.size > 0)
        .reverse()
        .map((x) => ({ id: prizeSetId(x.n), name: `Prize Pack ${x.n}`, cardCount: { total: x.size, official: x.size } })),
    )
    .catch(() => {
      known = null;
      return [];
    });
  return known;
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const sameNumber = (a: string, b: string) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? Number(a) === Number(b) : a.toUpperCase() === b.toUpperCase());

/** The cards of one series, in the order of the wiki, each as its stamped print. Rows whose expansion the database does not know are left out. */
export async function prizePackCards(n: number): Promise<{ cards: Card[]; missed: number }> {
  const entries = await entriesOf(page(n));
  const sets = await listSets();
  const bySet = new Map<string, Entry[]>();
  for (const e of entries) if (e.set) bySet.set(e.set, [...(bySet.get(e.set) ?? []), e]);
  const found = new Map<Entry, Card>();
  await Promise.all(
    Array.from(bySet.entries()).map(async ([name, rows]) => {
      const set = sets.find((s) => plain(s.name) === plain(name));
      if (!set) return;
      const detail = await getSet(set.id).catch(() => null);
      if (!detail) return;
      for (const e of rows) {
        const brief = detail.cards.find((c) => sameNumber(c.localId, e.n));
        if (brief) found.set(e, stampedCard(await cardFromBrief(brief, detail.name), prizeSeries(n), e.foil ? 'holo' : undefined));
      }
    }),
  );
  const cards: Card[] = [];
  for (const e of entries) {
    const c = found.get(e);
    if (c && !cards.some((x) => x.id === c.id)) cards.push(c);
  }
  return { cards, missed: entries.filter((e) => !found.has(e)).length };
}
