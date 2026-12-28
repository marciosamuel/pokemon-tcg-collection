import type { Deck } from '../../types';
import { planSwaps } from './deckSwap';

/** One card of the decks added up: what they ask for together, against what the collection has. */
export type DeckNeed = {
  cardId: string;
  /** Copies all the decks list, added up. */
  need: number;
  /** Copies in the collection that can be counted on (the ones offered for trade or sale are out). */
  have: number;
  /** Copies offered for trade or sale. */
  trade: number;
  /** Copies covered by another print of the same card that no deck here asks for. */
  other: number;
  /** Copies still to get. */
  missing: number;
  decks: { id: string; name: string; qty: number }[];
  /** A basic Energy: never missing, whatever is marked. */
  endless?: boolean;
};

/**
 * Adds up what the decks ask for and takes what the collection has once, so that one copy never
 * covers two decks: two decks with 4 copies each of a card the person has 3 of miss 5.
 * It does not matter whether a deck is marked as built.
 */
export function deckNeeds(decks: Deck[], pool: Map<string, { qty: number; trade: number }>, endless: (cardId: string) => boolean = () => false): DeckNeed[] {
  const rows = new Map<string, DeckNeed>();
  for (const d of decks) {
    for (const c of d.cards) {
      if (c.qty <= 0) continue;
      let row = rows.get(c.cardId);
      if (!row) {
        const o = pool.get(c.cardId);
        const trade = o?.trade ?? 0;
        row = { cardId: c.cardId, need: 0, have: Math.max(0, (o?.qty ?? 0) - trade), trade, other: 0, missing: 0, decks: [], endless: endless(c.cardId) || undefined };
        rows.set(c.cardId, row);
      }
      row.need += c.qty;
      const mine = row.decks.find((x) => x.id === d.id);
      if (mine) mine.qty += c.qty;
      else row.decks.push({ id: d.id, name: d.name, qty: c.qty });
    }
  }
  for (const row of rows.values()) row.missing = row.endless ? 0 : Math.max(0, row.need - row.have);
  return Array.from(rows.values());
}

/**
 * Covers what is missing with other prints of the same card that the person has. `alts` lists, for
 * a card, the owned prints that play the same; only the copies of them that the decks added up do
 * not ask for are used, each one once.
 */
export function coverWithOtherPrints(rows: DeckNeed[], alts: Record<string, string[]>, pool: Map<string, { qty: number; trade: number }>): DeckNeed[] {
  const asked = new Map(rows.map((r) => [r.cardId, r.need]));
  const free = (id: string) => {
    const o = pool.get(id);
    return Math.max(0, (o?.qty ?? 0) - (o?.trade ?? 0) - (asked.get(id) ?? 0));
  };
  const swaps = planSwaps(rows.filter((r) => r.missing > 0).map((r) => ({ id: r.cardId, need: r.missing })), alts, free);
  if (!swaps.length) return rows;
  const covered = new Map<string, number>();
  for (const s of swaps) covered.set(s.from, (covered.get(s.from) ?? 0) + s.qty);
  return rows.map((r) => {
    const other = covered.get(r.cardId) ?? 0;
    return other ? { ...r, other, missing: r.missing - other } : r;
  });
}

/** The three numbers of the summary; basic Energy stays out of all of them. */
export function needTotals(rows: DeckNeed[]): { need: number; have: number; missing: number; cards: number } {
  const counted = rows.filter((r) => !r.endless);
  const need = counted.reduce((a, r) => a + r.need, 0);
  const missing = counted.reduce((a, r) => a + r.missing, 0);
  return { need, have: need - missing, missing, cards: counted.filter((r) => r.missing > 0).length };
}
