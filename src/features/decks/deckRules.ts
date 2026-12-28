import type { Card, Deck } from '../../types';
import { isBasicEnergy } from '../cards/cardFilters';

export const DECK_SIZE = 60;
/** Copies of cards with one name a deck can hold. Basic Energy has no limit. */
export const COPY_LIMIT = 4;

const nameKey = (name: string) => name.trim().toLowerCase();

/** Copies in the deck of every print that carries the name of `card`. */
export function copiesOfName(deck: Deck, cards: Record<string, Card>, card: Card): number {
  const key = nameKey(card.name);
  return deck.cards.reduce((sum, c) => {
    const other = c.cardId === card.id ? card : cards[c.cardId];
    return other && nameKey(other.name) === key ? sum + c.qty : sum;
  }, 0);
}

/** Whether one more copy of `card` fits the rule of four copies per name. */
export function fitsCopyLimit(deck: Deck, cards: Record<string, Card>, card: Card): boolean {
  return isBasicEnergy(card) || copiesOfName(deck, cards, card) < COPY_LIMIT;
}

export const deckTotal = (deck: Deck) => deck.cards.reduce((sum, c) => sum + c.qty, 0);
