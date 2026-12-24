import type { Condition } from '../types';
import { pagePrices, type LigaFinish, type PageFinish, type PagePrice } from './format';

export type LigaSummary = { min: number; avg?: number; max?: number; byCond: Partial<Record<Condition, number>> };

/**
 * What a card page of Liga Pokémon says about prices: the range it states (the price named "menor"
 * or "mínimo", with "médio" and "maior") and the lowest offer of each condition in its list of stores.
 * Null when the page has neither, which is when the person has to pick the price by eye.
 */
export function ligaSummary(text: string, finish: LigaFinish = 'normal'): LigaSummary | null {
  const card = cardPage(text, finish);
  if (card !== undefined) return card;
  if (finish === 'foil') finish = 'holo';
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

const money = (s: string) => parseFloat(s.replace(/\./g, '').replace(',', '.'));
const PRICE = /R\$\s*([\d.]+,\d{2})/g;
const COND_LINE = /^\s*(NM|SP|MP|HP|M|D)\s*$/m;
/** The letter of each finish in the range of a card page ("N", "F"); the one of reverse foil is a guess. */
const RANGE_NAMES = ['Menor', 'Médio', 'Maior'];
const RANGE_LABELS: Record<string, PageFinish> = { N: 'normal', F: 'holo', R: 'reverse', RF: 'reverse', RH: 'reverse', RV: 'reverse' };

/**
 * The prices of the card page of Liga Pokémon as it was in December 2026 (text a buyer copied from
 * the app): under "Preço Médio" a line per finish, a letter ("N", "F") then the lowest, average and
 * highest price; then one block per store offer ending in "Comprar", with the condition on a line of
 * its own, "Foil" or "Reverse Foil" when the copy is, and its price (the old and the new one on a
 * sale: the new one counts). Many offers show their price as a picture, so their text has none and
 * they are left out. Undefined when the text is not of this page.
 */
export function cardPagePrices(text: string): PagePrice[] | undefined {
  const start = text.search(/Pre[çc]o M[ée]dio/i);
  // The offers come after "Lojas Vendendo"; each one from its "#006" line up to its "Comprar".
  const list = text.search(/Lojas Vendendo/i);
  const blocks = text
    .slice(Math.max(0, list))
    .split(/^\s*Comprar\s*$/m)
    .slice(0, -1)
    .map((b) => b.slice(Math.max(0, b.search(/^\s*#\S+\s*$(?![\s\S]*^\s*#\S+\s*$)/m))));
  if (start < 0 && !blocks.length) return undefined;
  const out: PagePrice[] = [];
  if (start >= 0) {
    const end = text.slice(start).search(/Vendas nos|Marketplace|Lojas Vendendo/i);
    const lines = text.slice(start, end < 0 ? undefined : start + end).split('\n').map((l) => l.trim());
    lines.forEach((line, i) => {
      const finish = RANGE_LABELS[line];
      if (!finish) return;
      lines.slice(i + 1, i + 4).forEach((l, j) => {
        const value = l.match(/^R\$\s*([\d.]+,\d{2})$/)?.[1];
        if (value) out.push({ label: RANGE_NAMES[j], finish, value: money(value) });
      });
    });
  }
  for (const block of blocks) {
    const price = [...block.matchAll(PRICE)].pop()?.[1];
    const value = price ? money(price) : 0;
    if (!(value > 0)) continue;
    const cond = block.match(COND_LINE)?.[1] as Condition | undefined;
    const finish: PageFinish = /reverse/i.test(block) ? 'reverse' : /\b(foil|holo)\b/i.test(block) ? 'holo' : 'normal';
    out.push({ cond, finish, value });
  }
  return out;
}

/** A price of the finish asked for. "foil" takes the foil range and every foil offer, reverse or not. */
const isOf = (x: PagePrice, finish: LigaFinish) =>
  finish === 'foil' ? (x.label ? x.finish === 'holo' : x.finish !== 'normal') : x.finish === finish;

/**
 * The prices a page shows for one finish: on a card page only that finish, on another page, or with
 * no finish (a card with more than one foil), all of them.
 */
export function pricesFor(text: string, finish: LigaFinish | undefined): PagePrice[] {
  const card = cardPagePrices(text);
  return card ? (finish ? card.filter((x) => isOf(x, finish)) : card) : pagePrices(text, 200);
}

/** ligaSummary of a card page; null when it has no price of this finish, undefined when it is no card page. */
function cardPage(text: string, finish: LigaFinish): LigaSummary | null | undefined {
  const all = cardPagePrices(text);
  if (!all) return undefined;
  // Offers of a foil with a pattern (Poké Ball, Master Ball): the card has more than one foil, which
  // only a filter of the page tells apart, so its foils are priced by hand.
  if (finish !== 'normal' && /(pok[eé]|master)\s*ball/i.test(text.slice(Math.max(0, text.search(/Lojas Vendendo/i))))) return null;
  const mine = all.filter((x) => isOf(x, finish));
  const named = (label: string) => mine.find((x) => x.label === label)?.value;
  const offers = mine.filter((x) => !x.label);
  const byCond: Partial<Record<Condition, number>> = {};
  for (const x of offers) if (x.cond && !(byCond[x.cond]! <= x.value)) byCond[x.cond] = x.value;
  const min = named('Menor') ?? (offers.length ? Math.min(...offers.map((x) => x.value)) : undefined);
  if (!min) return null;
  return named('Menor') ? { min, avg: named('Médio'), max: named('Maior'), byCond } : { min, byCond };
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

/**
 * The address to keep for a card priced by hand on `url`: a page of one card at Liga Pokémon. A
 * search lists many cards, so its lowest price is not the one of this card and it is not kept.
 */
export const ligaPageToKeep = (url?: string): string | undefined => {
  const m = url?.trim().match(/^https:\/\/(?:[\w-]+\.)?ligapokemon\.com\.br\/[^\s]*$/i);
  if (!m || /view=cards(\/|%2F)search/i.test(m[0]) || !/view=cards(\/|%2F)card\b/i.test(m[0])) return undefined;
  return m[0];
};

/** True when two addresses of the store name the same page, whatever the encoding of the name. */
export const sameLigaPage = (a?: string, b?: string): boolean => {
  if (!a || !b) return false;
  const norm = (u: string) => {
    try {
      return decodeURIComponent(u.replace(/\+/g, ' ')).replace(/#.*$/, '').replace(/^https:\/\/(www\.)?/i, '').toLowerCase();
    } catch {
      return u.toLowerCase();
    }
  };
  return norm(a) === norm(b);
};
