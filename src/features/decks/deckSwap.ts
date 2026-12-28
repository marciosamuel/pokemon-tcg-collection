import { isReady } from './deckState';
import type { Deck } from '../../types';

/** `qty` copies of the card `from` of a deck give their place to the print `to`. */
export type Swap = { from: string; to: string; qty: number };

/**
 * Copies of a card that no deck counts on, seen from one deck: what the collection has, less what
 * is offered for trade or sale, less what the ready decks and this deck itself already list.
 */
export function freeCopies(cardId: string, deckId: string, decks: Deck[], owned: Map<string, { qty: number; trade: number }>): number {
  const o = owned.get(cardId);
  const listed = decks.reduce((a, d) => a + (isReady(d) || d.id === deckId ? (d.cards.find((c) => c.cardId === cardId)?.qty ?? 0) : 0), 0);
  return Math.max(0, (o?.qty ?? 0) - (o?.trade ?? 0) - listed);
}

/**
 * The swaps that fill what a deck misses with other prints the person has. `alts` lists, for each
 * missing card, the prints that play the same; a free copy is given to one missing card only.
 */
export function planSwaps(missing: { id: string; need: number }[], alts: Record<string, string[]>, free: (id: string) => number): Swap[] {
  const left = new Map<string, number>();
  const out: Swap[] = [];
  for (const m of missing) {
    let need = m.need;
    for (const to of alts[m.id] ?? []) {
      if (need <= 0) break;
      const have = left.get(to) ?? free(to);
      const qty = Math.min(need, have);
      if (qty <= 0) continue;
      left.set(to, have - qty);
      need -= qty;
      out.push({ from: m.id, to, qty });
    }
  }
  return out;
}
