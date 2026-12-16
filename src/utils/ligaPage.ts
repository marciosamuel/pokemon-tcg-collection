import type { Condition } from '../types';
import { pagePrices, type PageFinish } from './format';

export type LigaSummary = { min: number; avg?: number; max?: number; byCond: Partial<Record<Condition, number>> };

/**
 * What a card page of Liga Pokémon says about prices: the range it states (the price named "menor"
 * or "mínimo", with "médio" and "maior") and the lowest offer of each condition in its list of stores.
 * Null when the page has neither, which is when the person has to pick the price by eye.
 */
export function ligaSummary(text: string, finish: PageFinish = 'normal'): LigaSummary | null {
  const prices = pagePrices(text, 200);
  const named = (re: RegExp) => prices.find((x) => x.label && re.test(x.label))?.value;
  const offers = prices.filter((x) => !x.label);
  // When the stores say which copies are foil, only the offers of the finish asked for count, and the
  // range of the page, which mixes them, is left aside. When none says, the page is of one finish:
  // fine for the card itself, while its reverse foil is picked by eye.
  const split = offers.some((x) => x.finish && x.finish !== 'normal');
  if (!split && finish === 'reverse') return null;
  const mine = split ? offers.filter((x) => x.finish === finish) : offers;
  const byCond: Partial<Record<Condition, number>> = {};
  for (const x of mine) if (x.cond && !(byCond[x.cond]! <= x.value)) byCond[x.cond] = x.value;
  const lowest = mine.length ? Math.min(...mine.map((x) => x.value)) : undefined;
  const min = split ? lowest : named(/^(menor|m[íi]nimo)$/i) ?? lowest;
  if (!min) return null;
  return split ? { min, byCond } : { min, avg: named(/^m[ée]dio$/i), max: named(/^(maior|m[áa]ximo)$/i), byCond };
}

const ORDER: Condition[] = ['M', 'NM', 'SP', 'MP', 'HP', 'D'];

/**
 * The price for a copy in one condition: the lowest offer in it; when there is none, the lowest offer
 * in a better condition (a near mint copy is not sold for the price of a played one); only then the
 * lowest of the page. `cond` says which condition the price is of.
 */
export function priceFor(q: { byCond?: Partial<Record<Condition, number>>; min?: number; brl?: number }, cond: Condition): { brl?: number; cond?: Condition } {
  const exact = q.byCond?.[cond];
  if (exact) return { brl: exact, cond };
  const better = ORDER.slice(0, ORDER.indexOf(cond))
    .map((c) => [c, q.byCond?.[c]] as const)
    .filter((x): x is readonly [Condition, number] => !!x[1])
    .sort((a, b) => a[1] - b[1])[0];
  if (better) return { brl: better[1], cond: better[0] };
  return { brl: q.min ?? q.brl, cond: undefined };
}
