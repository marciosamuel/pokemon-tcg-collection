import type { Opening, OpeningBoosters, OpeningKind } from '../../types';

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
  /** What the priced cards add up to, in reais, and how much of it is of the promos. */
  value: number;
  promoValue: number;
  /** Different cards with a quote. */
  priced: number;
  /** Value less what was paid; undefined while the person did not say what was paid. */
  balance?: number;
  /** The card worth the most, with its price. */
  best?: { cardId: string; brl: number };
};

export function openingTotals(opening: Pick<Opening, 'pulls' | 'cost'>, liga: Record<string, { brl: number } | undefined>): OpeningTotals {
  const t: OpeningTotals = { copies: 0, cards: 0, value: 0, promoValue: 0, priced: 0 };
  // The same card can come as the promo and out of a booster: two entries, one different card.
  const met = new Set<string>();
  for (const pull of opening.pulls) {
    if (pull.qty <= 0) continue;
    t.copies += pull.qty;
    const first = !met.has(pull.cardId);
    met.add(pull.cardId);
    if (first) t.cards++;
    const price = pullPrice(pull.cardId, liga);
    if (!price) continue;
    if (first) t.priced++;
    t.value += price * pull.qty;
    if (pull.promo) t.promoValue += price * pull.qty;
    if (!t.best || price > t.best.brl) t.best = { cardId: pull.cardId, brl: price };
  }
  t.value = round(t.value);
  t.promoValue = round(t.promoValue);
  if (opening.cost) t.balance = round(t.value - opening.cost);
  return t;
}

/**
 * The copies of a card in the pulls after `delta` more (or fewer) of it; a card at zero leaves the list.
 * The copies that came as the promo of the product are counted apart from the ones out of the boosters.
 */
export function pullsAfter(pulls: Opening['pulls'], cardId: string, delta: number, promo = false): Opening['pulls'] {
  const same = (x: Opening['pulls'][number]) => x.cardId === cardId && !!x.promo === promo;
  const had = pulls.find(same)?.qty ?? 0;
  const qty = Math.max(0, had + delta);
  if (!had) return qty ? [...pulls, { cardId, qty, ...(promo ? { promo } : null) }] : pulls;
  return qty ? pulls.map((x) => (same(x) ? { ...x, qty } : x)) : pulls.filter((x) => !same(x));
}

/** Copies by card, of the promos only, of the boosters only, or of both. */
export function copiesOf(pulls: Opening['pulls'], from: 'promo' | 'boosters' | 'all' = 'all'): Map<string, number> {
  const copies = new Map<string, number>();
  for (const x of pulls) {
    if (from !== 'all' && !!x.promo !== (from === 'promo')) continue;
    copies.set(x.cardId, (copies.get(x.cardId) ?? 0) + x.qty);
  }
  return copies;
}

/** The boosters of an opening by expansion. One made before the app kept them so has the single expansion it was left on. */
export const boostersOf = (o: Pick<Opening, 'boosters' | 'setId' | 'setName' | 'packs'>): OpeningBoosters[] =>
  o.boosters ?? (o.setId ? [{ setId: o.setId, setName: o.setName ?? o.setId, packs: o.packs }] : []);

/** What changes in an opening when its boosters do: the total follows them, and the expansion being looked at is one of them. */
export function withBoosters(boosters: OpeningBoosters[], lookAt?: string): Pick<Opening, 'boosters' | 'packs' | 'setId' | 'setName'> {
  const at = boosters.find((b) => b.setId === lookAt) ?? boosters[0];
  return { boosters, packs: boosters.reduce((a, b) => a + b.packs, 0), setId: at?.setId, setName: at?.setName };
}

/** Products that bring a promo card beside the boosters; a loose booster and a case of them do not. */
export const bringsPromo = (kind: OpeningKind) => kind !== 'booster' && kind !== 'display';

/** The expansions of an opening in one line: "Mega Evolution + Delta Reign". */
export const expansionsLabel = (o: Parameters<typeof boostersOf>[0]) => boostersOf(o).map((b) => b.setName).join(' + ');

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
