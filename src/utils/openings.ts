import type { Pricing } from '../api/tcgdex';
import type { Card, Opening } from '../types';

/**
 * What an opening gave back. A card is worth the price the person kept from Liga Pokémon; a card
 * without one goes by the price from abroad turned into reais, which is only an estimate; a card
 * with neither counts as nothing.
 */

export type Rates = { USD: number; EUR: number };
export type PriceSource = 'liga' | 'outside';
export type PullPrice = { brl: number; source: PriceSource };

/** The price from abroad of one finish of a card, in reais: TCGplayer's market price, or Cardmarket's trend. */
export function outsideBrl(pricing: Pricing | undefined, rates: Rates | null | undefined, kind: 'normal' | 'holo' | 'reverse'): number | undefined {
  if (!pricing || !rates) return undefined;
  const fits = (variant: string) => (kind === 'reverse' ? /reverse/i.test(variant) : kind === 'holo' ? /holo/i.test(variant) && !/reverse/i.test(variant) : !/holo/i.test(variant));
  const tp = pricing.tcgplayer as Record<string, unknown> | undefined;
  if (tp) {
    const rate = ((tp.unit as string) || 'USD') === 'EUR' ? rates.EUR : rates.USD;
    for (const [variant, v] of Object.entries(tp)) {
      if (!v || typeof v !== 'object' || !fits(variant)) continue;
      const o = v as Record<string, number>;
      const price = o.marketPrice ?? o.midPrice ?? o.lowPrice;
      if (price > 0) return round(price * rate);
    }
  }
  const cm = pricing.cardmarket as Record<string, unknown> | undefined;
  if (cm) {
    const rate = ((cm.unit as string) || 'EUR') === 'USD' ? rates.USD : rates.EUR;
    // Cardmarket keeps the reverse foil of a card under "-holo".
    const at = (k: string) => (kind === 'reverse' ? cm[`${k}-holo`] : cm[k]) as number | undefined;
    const price = at('trend') ?? at('avg') ?? at('low');
    if (price && price > 0) return round(price * rate);
  }
  return undefined;
}

const round = (v: number) => Math.round(v * 100) / 100;

/** The finish the prices from abroad know a card by. */
export const priceKind = (card: Pick<Card, 'foil'>, onlyFoil: boolean): 'normal' | 'holo' | 'reverse' => card.foil ?? (onlyFoil ? 'holo' : 'normal');

/** The price one copy of a card goes by: the quote from Liga first, the estimate from abroad after it. */
export function pullPrice(cardId: string, liga: Record<string, { brl: number } | undefined>, outside: Record<string, { brl: number } | undefined>): PullPrice | undefined {
  const quote = liga[cardId]?.brl;
  if (quote) return { brl: quote, source: 'liga' };
  const guess = outside[cardId]?.brl;
  return guess ? { brl: guess, source: 'outside' } : undefined;
}

export type OpeningTotals = {
  /** Copies that came out, and how many different cards. */
  copies: number;
  cards: number;
  /** What the priced cards add up to, in reais. */
  value: number;
  /** Different cards with a price, and how many of them only have the estimate from abroad. */
  priced: number;
  estimated: number;
  /** Value less what was paid; undefined while the person did not say what was paid. */
  balance?: number;
  /** The card worth the most, with its price. */
  best?: { cardId: string; brl: number };
};

export function openingTotals(opening: Pick<Opening, 'pulls' | 'cost'>, liga: Record<string, { brl: number } | undefined>, outside: Record<string, { brl: number } | undefined>): OpeningTotals {
  const t: OpeningTotals = { copies: 0, cards: 0, value: 0, priced: 0, estimated: 0 };
  for (const pull of opening.pulls) {
    if (pull.qty <= 0) continue;
    t.copies += pull.qty;
    t.cards++;
    const price = pullPrice(pull.cardId, liga, outside);
    if (!price) continue;
    t.priced++;
    if (price.source === 'outside') t.estimated++;
    t.value += price.brl * pull.qty;
    if (!t.best || price.brl > t.best.brl) t.best = { cardId: pull.cardId, brl: price.brl };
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
