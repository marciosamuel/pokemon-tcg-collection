import type { Card, Deck } from '../../types';

/**
 * The cards on the cover of a deck: the ones picked for it, when there are, and the Pokémon
 * the deck lists the most copies of. Two prints of the same Pokémon count as one.
 */
export function deckCoverCards(deck: Pick<Deck, 'cards' | 'coverCardId' | 'coverCardId2'>, cards: Record<string, Card>): Card[] {
  const picked = deck.coverCardId ? cards[deck.coverCardId] : undefined;
  const copies = new Map<string, { card: Card; qty: number; at: number }>();
  deck.cards.forEach((dc, at) => {
    const card = cards[dc.cardId];
    if (!card || card.category !== 'Pokemon') return;
    const seen = copies.get(card.name);
    if (seen) seen.qty += dc.qty;
    else copies.set(card.name, { card, qty: dc.qty, at });
  });
  // Most copies first; a tie keeps the order of the list.
  const main = Array.from(copies.values())
    .sort((a, b) => b.qty - a.qty || a.at - b.at)
    .map((x) => x.card);
  const second = deck.coverCardId2 ? cards[deck.coverCardId2] : undefined;
  let out = picked ? [picked, ...main.filter((c) => c.name !== picked.name)] : main;
  // A second card picked by hand goes after the first, whichever that is.
  if (second && out.length) out = [out[0].id === second.id ? out[1] ?? out[0] : out[0], second].filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i);
  else if (second) out = [second];
  // Before the kinds of the cards are known, the first card of the list stands for the deck.
  if (!out.length) {
    const first = cards[deck.cards[0]?.cardId ?? ''];
    if (first) out.push(first);
  }
  return out.slice(0, 2);
}
