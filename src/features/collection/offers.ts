import { priceFor, useQuotes } from '../quotes/quotes';
import { useStore } from '../../store';

/**
 * Gives the quote of Liga Pokémon to the copies of a card offered for trade or sale that have no
 * price yet, each in its own condition when the page told the price of it. A price already typed is
 * never touched. Returns the last price set, or undefined when nothing was empty.
 */
export function fillEmptyPrices(cardId: string): number | undefined {
  const quote = useQuotes.getState().liga[cardId];
  if (!quote) return undefined;
  const store = useStore.getState();
  let filled: number | undefined;
  for (const o of Object.values(store.owned)) {
    if (o.cardId !== cardId || o.trade <= 0 || o.price) continue;
    const price = (quote.auto ? priceFor(quote, o.condition ?? 'NM').brl : undefined) ?? quote.brl;
    if (!price) continue;
    store.setOffer(cardId, o.lang, { price });
    filled = price;
  }
  return filled;
}
