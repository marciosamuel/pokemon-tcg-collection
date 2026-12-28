import type { DeckCard } from '../../types';

/**
 * How an imported list lands in a deck that already has cards:
 * - 'replace': the deck becomes the list;
 * - 'new': only the cards the deck does not list yet come in, the ones it has keep their count;
 * - 'add': every copy of the list comes in on top of what the deck has.
 */
export type DeckImportMode = 'replace' | 'new' | 'add';

/** The same card on more than one line of a list counts once, with the copies added up. */
export const sumLines = (lines: DeckCard[]): DeckCard[] => {
  const agg = new Map<string, number>();
  for (const l of lines) agg.set(l.cardId, (agg.get(l.cardId) ?? 0) + l.qty);
  return Array.from(agg, ([cardId, qty]) => ({ cardId, qty }));
};

/** The cards of the deck after the import. Cards the deck had keep their place; new ones go after them. */
export const mergeDeckImport = (current: DeckCard[], incoming: DeckCard[], mode: DeckImportMode): DeckCard[] => {
  const list = sumLines(incoming);
  if (mode === 'replace') return list;
  const inDeck = new Set(current.map((c) => c.cardId));
  const extra = new Map(list.map((c) => [c.cardId, c.qty]));
  const kept = current.map((c) => (mode === 'add' && extra.has(c.cardId) ? { ...c, qty: c.qty + extra.get(c.cardId)! } : c));
  return [...kept, ...list.filter((c) => !inDeck.has(c.cardId))];
};

/** What the import changes, in copies, for the text shown before it is applied. */
export const deckImportSummary = (current: DeckCard[], incoming: DeckCard[], mode: DeckImportMode) => {
  const list = sumLines(incoming);
  const inDeck = new Set(current.map((c) => c.cardId));
  const copies = (cs: DeckCard[]) => cs.reduce((a, c) => a + c.qty, 0);
  const fresh = list.filter((c) => !inDeck.has(c.cardId));
  const known = list.filter((c) => inDeck.has(c.cardId));
  const inList = new Set(list.map((c) => c.cardId));
  return {
    /** Cards of the list the deck does not have, and their copies. */
    newCards: fresh.length,
    newCopies: copies(fresh),
    /** Cards of the list the deck already has, and the copies the list gives them. */
    knownCards: known.length,
    knownCopies: copies(known),
    /** Cards that leave the deck when it becomes the list. */
    removedCards: current.filter((c) => !inList.has(c.cardId)).length,
    total: copies(mergeDeckImport(current, incoming, mode)),
  };
};
