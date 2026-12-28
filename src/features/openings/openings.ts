import type { Opening } from '../../types';

/**
 * What an opening gave back. A card is worth the price the person kept from Liga Pokémon, and
 * only that: a card without a quote adds nothing and is counted apart, so the total never passes
 * for complete while cards are left to quote.
 */

const round = (v: number) => Math.round(v * 100) / 100;

/** The price one copy of a card goes by: the quote the person kept from Liga Pokémon. */
export const pullPrice = (cardId: string, liga: Record<string, { brl: number } | undefined>): number | undefined => liga[cardId]?.brl || undefined;

export type OpeningTotals = {
  /** Copies that came out, and how many different cards. */
  copies: number;
  cards: number;
  /** What the priced cards add up to, in reais. */
  value: number;
  /** Different cards with a quote. */
  priced: number;
  /** Value less what was paid; undefined while the person did not say what was paid. */
  balance?: number;
  /** The card worth the most, with its price. */
  best?: { cardId: string; brl: number };
};

export function openingTotals(opening: Pick<Opening, 'pulls' | 'cost'>, liga: Record<string, { brl: number } | undefined>): OpeningTotals {
  const t: OpeningTotals = { copies: 0, cards: 0, value: 0, priced: 0 };
  for (const pull of opening.pulls) {
    if (pull.qty <= 0) continue;
    t.copies += pull.qty;
    t.cards++;
    const price = pullPrice(pull.cardId, liga);
    if (!price) continue;
    t.priced++;
    t.value += price * pull.qty;
    if (!t.best || price > t.best.brl) t.best = { cardId: pull.cardId, brl: price };
  }
  t.value = round(t.value);
  if (opening.cost) t.balance = round(t.value - opening.cost);
  return t;
}

/** The copies of a card in the pulls after `delta` more (or fewer) of it; a card at zero leaves the list. */
export function pullsAfter(pulls: Opening['pulls'], cardId: string, delta: number): Opening['pulls'] {
  const had = pulls.find((x) => x.cardId === cardId)?.qty ?? 0;
  const qty = Math.max(0, had + delta);
  if (!had) return qty ? [...pulls, { cardId, qty }] : pulls;
  return qty ? pulls.map((x) => (x.cardId === cardId ? { ...x, qty } : x)) : pulls.filter((x) => x.cardId !== cardId);
}

/** "12,50" or "R$ 12.50" as typed by the person, in reais; undefined when it is not a price. */
export function parseBRL(text: string): number | undefined {
  const clean = text.replace(/[^\d.,]/g, '');
  if (!clean) return undefined;
  // The last comma or dot followed by one or two digits is the decimal mark; the others group thousands.
  const m = clean.match(/^(.*?)[.,](\d{1,2})$/);
  const whole = (m ? m[1] : clean).replace(/[.,]/g, '');
  const v = Number(`${whole || '0'}.${m ? m[2] : '0'}`);
  return Number.isFinite(v) && v > 0 ? round(v) : undefined;
}
