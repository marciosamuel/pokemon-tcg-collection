import type { Deck } from '../../types';

/**
 * A ready deck is the one put together on the table: its cards are held by it and its list is
 * locked until it goes back to testing. A deck being tested holds nothing and can be changed.
 */
export const isReady = (deck: Pick<Deck, 'built'>): boolean => deck.built === true;

/**
 * What one deck can count on for one card: `avail` copies out of the `owned` ones, after the
 * `trade` copies offered for trade or sale and the `taken` ones held by the `others` ready decks.
 */
export type DeckUse = { avail: number; owned: number; trade: number; taken: number; others: { name: string; qty: number }[]; /** A basic Energy: never missing, whatever is marked. */ endless?: boolean };

type Pool = Map<string, { qty: number; trade: number }>;

/**
 * Shares the owned copies among the decks. Copies offered for trade or sale are on their way out,
 * so no deck counts on them. Ready decks take what is left in the order they were created, so two
 * ready decks that need 2 copies each only come out complete with 4. A deck being tested reserves
 * nothing: it counts on every copy the ready decks do not hold, and so do the other tested decks.
 */
export function deckUsage(decks: Deck[], owned: Pool, endless: (cardId: string) => boolean = () => false): Map<string, Map<string, DeckUse>> {
  const out = new Map<string, Map<string, DeckUse>>();
  const ready = decks.filter(isReady).sort((a, b) => a.createdAt - b.createdAt);
  const holders = (cardId: string, but?: string) =>
    ready
      .filter((x) => x.id !== but)
      .map((x) => ({ name: x.name, qty: x.cards.find((y) => y.cardId === cardId)?.qty ?? 0 }))
      .filter((x) => x.qty > 0);
  const left = new Map<string, number>();
  for (const d of ready) {
    const use = new Map<string, DeckUse>();
    for (const c of d.cards) {
      const o = owned.get(c.cardId);
      const have = o?.qty ?? 0;
      const trade = o?.trade ?? 0;
      if (endless(c.cardId)) {
        use.set(c.cardId, { avail: c.qty, owned: have, trade, taken: 0, others: [], endless: true });
        continue;
      }
      const pool = Math.max(0, have - trade);
      const free = left.get(c.cardId) ?? pool;
      const avail = Math.min(c.qty, free);
      left.set(c.cardId, free - avail);
      use.set(c.cardId, { avail, owned: have, trade, taken: pool - free, others: holders(c.cardId, d.id) });
    }
    out.set(d.id, use);
  }
  for (const d of decks.filter((x) => !isReady(x))) {
    const use = new Map<string, DeckUse>();
    for (const c of d.cards) {
      const o = owned.get(c.cardId);
      const have = o?.qty ?? 0;
      const trade = o?.trade ?? 0;
      if (endless(c.cardId)) {
        use.set(c.cardId, { avail: c.qty, owned: have, trade, taken: 0, others: [], endless: true });
        continue;
      }
      const pool = Math.max(0, have - trade);
      const others = holders(c.cardId);
      const taken = Math.min(pool, others.reduce((a, x) => a + x.qty, 0));
      use.set(c.cardId, { avail: pool - taken, owned: have, trade, taken, others });
    }
    out.set(d.id, use);
  }
  return out;
}

/** Copies of one card the decks list: held by ready decks, and asked for by decks being tested. */
export type DeckCount = { ready: number; test: number };

/**
 * For every card in a deck, how many copies are in use. Ready decks add up, since each holds its
 * own copies. Decks being tested share the cards, so the count is the most that one of them asks for.
 */
export function deckCounts(decks: Deck[]): Map<string, DeckCount> {
  const out = new Map<string, DeckCount>();
  for (const d of decks) {
    const ready = isReady(d);
    for (const c of d.cards) {
      if (c.qty <= 0) continue;
      const cur = out.get(c.cardId) ?? { ready: 0, test: 0 };
      out.set(c.cardId, ready ? { ...cur, ready: cur.ready + c.qty } : { ...cur, test: Math.max(cur.test, c.qty) });
    }
  }
  return out;
}

/** The decks as they are listed: favorites first, then the ones changed last. */
export function sortDecks<T extends Pick<Deck, 'favorite' | 'updatedAt'>>(decks: T[]): T[] {
  return [...decks].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || b.updatedAt - a.updatedAt);
}
