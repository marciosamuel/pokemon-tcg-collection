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

type Series = { n: number; entries: Entry[] };

let lists: Promise<Series[]> | null = null;

/** The lists of every series that has one, newest first. Read once while the app is open, unless a page fails. */
function seriesLists(): Promise<Series[]> {
  if (lists) return lists;
  let failed = false;
  const reading = Promise.all(
    WORDS.map((_, i) =>
      entriesOf(page(i + 1))
        .catch(() => {
          failed = true;
          return [] as Entry[];
        })
        .then((entries) => ({ n: i + 1, entries })),
    ),
  ).then((all) => {
    if (failed) lists = null;
    return all.filter((x) => x.entries.length > 0).reverse();
  });
  lists = reading;
  return reading;
}

/** The series the wiki has a list for, newest first, as expansions to open. */
export async function listPrizePacks(): Promise<SetBrief[]> {
  return (await seriesLists()).map((x) => ({ id: prizeSetId(x.n), name: `Prize Pack ${x.n}`, cardCount: { total: x.entries.length, official: x.entries.length } }));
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

/** Whether a row of a series is this card: by the expansion and the number, or by the numbering and the name in a row without expansion. */
export function isRowOf(e: Entry, card: Pick<Card, 'name' | 'number'>, set: { name: string; official: number }): boolean {
  if (!sameNumber(e.n, card.number)) return false;
  return e.set ? plain(e.set) === plain(set.name) : Number(e.t) === set.official && plain(e.name) === plain(card.name);
}

export type PrizeFinder = (card: Card) => Card[];

const cell = (number: string) => (/^\d+$/.test(number) ? String(Number(number)) : number.toUpperCase());

/**
 * Finds the Prize Pack prints of any card without waiting, over lists already read. The rows are
 * filed by number first, so a screen full of cards does not go through every series for each one.
 */
export function prizeFinderOf(series: Series[], sets: SetBrief[]): PrizeFinder {
  const byNumber = new Map<string, { n: number; e: Entry }[]>();
  for (const { n, entries } of series)
    for (const e of entries) {
      const at = byNumber.get(cell(e.n));
      if (at) at.push({ n, e });
      else byNumber.set(cell(e.n), [{ n, e }]);
    }
  const setOf = new Map(sets.map((s) => [s.id, s]));
  return (card) => {
    const rows = byNumber.get(cell(card.number));
    const set = setOf.get(card.setId);
    const official = set?.cardCount?.official;
    if (!rows || !set || !official || card.db) return [];
    const mine = rows.filter((r) => isRowOf(r.e, card, { name: set.name, official }));
    const out: Card[] = [];
    for (const n of new Set(mine.map((r) => r.n)))
      for (const foil of [false, true]) if (mine.some((r) => r.n === n && !!r.e.foil === foil)) out.push(stampedCard(card, prizeSeries(n), foil ? 'holo' : undefined));
    return out;
  };
}

/** The finder over the lists of the wiki, once they and the expansions were read. */
export async function prizeFinder(): Promise<PrizeFinder> {
  const [series, sets] = await Promise.all([seriesLists(), listSets()]);
  return prizeFinderOf(series, sets);
}

/** The Prize Pack prints of a card. A series may print the same card plain and foil, each a print of its own. */
export const prizePrintsOf = async (card: Card): Promise<Card[]> => (await prizeFinder())(card);
