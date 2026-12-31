import type { Card, CardState, Owned } from '../../types';
import type { LigaQuote } from './quotes';

/**
 * What the queue of quotes goes through: the owned cards with no quote, the owned cards whose quote
 * is old, the wanted cards, or the cards the decks still miss.
 */
export type QuoteScope = 'missing' | 'old' | 'want' | 'decks';
export const SCOPES: QuoteScope[] = ['missing', 'old', 'want', 'decks'];

/** A quote older than this is worth reading again. */
export const OLD_AFTER = 7 * 24 * 60 * 60 * 1000;

export type QueueInput = {
  cards: Record<string, Card>;
  owned: Record<string, Owned>;
  states: Record<string, CardState>;
  liga: Record<string, LigaQuote | undefined>;
  /** Pages of the store kept by hand, by card id. */
  pages: Record<string, string>;
  /** Cards the decks miss. */
  lacking: string[];
  now: number;
  /** Whether the app can read the price of the card by itself. */
  alone: (card: Card) => boolean;
};

/**
 * True when the app may read an old quote again by itself. A price picked by hand is only replaced
 * when its page was kept, which is what the person kept it for; a card the
 * app cannot read alone is always picked by eye.
 */
const renewable = (card: Card, q: LigaQuote, { pages, alone }: QueueInput) => alone(card) && (!!q.auto || !!pages[card.id]);

/** The cards of a scope that need a reading: with no quote first, then from the oldest quote on. */
export function quoteQueue(scope: QuoteScope, input: QueueInput): Card[] {
  const { cards, owned, states, liga, lacking, now } = input;
  const mine = () => Object.values(owned).filter((o) => o.qty > 0).map((o) => o.cardId);
  const ids = scope === 'want' ? Object.keys(states).filter((id) => states[id].want > 0) : scope === 'decks' ? lacking : mine();
  const old = (c: Card) => {
    const q = liga[c.id];
    return !!q && now - q.at > OLD_AFTER && renewable(c, q, input);
  };
  return Array.from(new Set(ids))
    .map((id) => cards[id])
    .filter((c): c is Card => !!c && (scope === 'missing' ? !liga[c.id] : scope === 'old' ? old(c) : !liga[c.id] || old(c)))
    .sort((a, b) => (liga[a.id]?.at ?? 0) - (liga[b.id]?.at ?? 0) || (states[a.id]?.addedAt ?? 0) - (states[b.id]?.addedAt ?? 0));
}

/** How often the app quotes by itself, how many cards at a time, and how long it leaves alone a card that had no price. */
export const AUTO_EVERY = 12 * 60 * 60 * 1000;
export const AUTO_MANY = 60;
const TRY_AGAIN = 7 * 24 * 60 * 60 * 1000;

/**
 * The cards the app quotes by itself: the owned and the wanted ones it can read alone, first the ones
 * with no quote, then the ones whose quote is old, from the most valuable down.
 */
export function autoQueue(input: QueueInput, tried: Record<string, number>): Card[] {
  const { liga, now, alone } = input;
  const all = [...quoteQueue('missing', input), ...quoteQueue('old', input), ...quoteQueue('want', input)];
  return Array.from(new Set(all))
    .filter((c) => alone(c) && !(now - (tried[c.id] ?? 0) < TRY_AGAIN))
    .sort((a, b) => Number(!!liga[a.id]) - Number(!!liga[b.id]) || (liga[b.id]?.brl ?? 0) - (liga[a.id]?.brl ?? 0))
    .slice(0, AUTO_MANY);
}
