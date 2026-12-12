import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Card } from '../types';
import { listSets, normNumber, type Pricing } from './tcgdex';

/**
 * Prices in reais. No Brazilian store has a public API, so the quote comes from the public search
 * page of MYP Cards, read the way a browser reads it: one page per card name, never in parallel.
 * When MYP does not list the card, the international price is converted with the rate of the day.
 */

const MYP = 'https://mypcards.com';
const HOUR = 60 * 60 * 1000;

export type MypProduct = {
  id: string;
  url: string;
  /** Text of the tile, tags removed: title, set code, stock and price. */
  text: string;
  number?: string;
  total?: string;
  price?: number;
  units?: number;
};

export type Quote = {
  /** Lowest asking price, in reais. */
  brl: number;
  units?: number;
  url: string;
  /** True when the tile also names the set of the card, not just its number. */
  exact: boolean;
  at: number;
};

type QuoteEntry = { at: number; quote: Quote | null };

type QuoteState = {
  /** Last answer for each card id; a null quote means the store does not list the card. */
  byCard: Record<string, QuoteEntry>;
  /** Price the person saw at Liga Pokémon and kept, by card id. */
  liga: Record<string, { brl: number; at: number }>;
  put: (cardId: string, quote: Quote | null) => void;
  setLiga: (cardId: string, brl?: number) => void;
};

/** The price a card goes by: the one kept from Liga Pokémon, or else the lowest one at MYP Cards. */
export function bestQuote(s: Pick<QuoteState, 'byCard' | 'liga'>, cardId: string): { brl: number; source: 'liga' | 'myp' } | undefined {
  const liga = s.liga[cardId];
  if (liga) return { brl: liga.brl, source: 'liga' };
  const myp = s.byCard[cardId]?.quote;
  return myp ? { brl: myp.brl, source: 'myp' } : undefined;
}

export const useQuotes = create<QuoteState>()(
  persist(
    (set) => ({
      byCard: {},
      liga: {},
      put: (cardId, quote) => set((s) => ({ byCard: { ...s.byCard, [cardId]: { at: Date.now(), quote } } })),
      setLiga: (cardId, brl) =>
        set((s) => {
          const liga = { ...s.liga };
          if (brl) liga[cardId] = { brl, at: Date.now() };
          else delete liga[cardId];
          return { liga };
        }),
    }),
    { name: 'pokedeck-quotes-v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()] ?? m,
  );
const textOf = (html: string) =>
  decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Products of a MYP search page. The page is cut at each link to a product page; what follows the
 * first link of a product, up to the first link of the next one, is its tile.
 */
export function parseMyp(html: string): MypProduct[] {
  const marks: { id: string; url: string; at: number }[] = [];
  for (const m of html.matchAll(/href="((?:https?:\/\/(?:www\.)?mypcards\.com)?\/pokemon\/produto\/(\d+)\/[^"#?]*)"/g)) {
    // The cut starts at the tag that holds the link, so its own attributes stay in the tile.
    const open = html.lastIndexOf('<', m.index);
    marks.push({ id: m[2], url: m[1].startsWith('http') ? m[1] : MYP + m[1], at: open < 0 ? m.index : open });
  }
  const out = new Map<string, MypProduct>();
  for (let i = 0; i < marks.length; ) {
    let j = i;
    while (j < marks.length && marks[j].id === marks[i].id) j++;
    const end = j < marks.length ? marks[j].at : Math.min(html.length, marks[j - 1].at + 4000);
    const text = textOf(html.slice(marks[i].at, end));
    const num = text.match(/\(\s*([A-Za-z]{0,5}\d{1,3}[a-z]?)\s*\/\s*([A-Za-z]{0,3}\d{1,3})\s*\)/) ?? text.match(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/);
    const price = text.match(/R\$\s*([\d.]+,\d{2})/);
    const units = text.match(/(\d+)\s*un\b/i);
    const product: MypProduct = {
      id: marks[i].id,
      url: marks[i].url,
      text,
      number: num?.[1],
      total: num?.[2],
      price: price ? parseFloat(price[1].replace(/\./g, '').replace(',', '.')) : undefined,
      units: units ? parseInt(units[1], 10) : undefined,
    };
    const seen = out.get(product.id);
    // The same product may show twice on a page; the tile with a price is the one that counts.
    if (!seen || (seen.price === undefined && product.price !== undefined)) out.set(product.id, product);
    i = j;
  }
  return Array.from(out.values());
}

/** The cheapest tile that is this very print: same number, same set size and, when one says so, same set code. */
export function pickQuote(products: MypProduct[], card: Pick<Card, 'number' | 'setCode'>, official?: number): Quote | null {
  const n = normNumber(card.number);
  const same = products.filter(
    (p) => p.price !== undefined && p.number !== undefined && normNumber(p.number) === n && (!official || !p.total || parseInt(p.total, 10) === official),
  );
  if (!same.length) return null;
  const code = card.setCode.replace(/[^A-Za-z0-9]/g, '');
  const named = code ? same.filter((p) => new RegExp(`(^|[^A-Za-z0-9])${code}($|[^A-Za-z0-9])`).test(p.text)) : [];
  // Without the set size to tell prints apart, a number alone is not enough.
  if (!named.length && !official) return null;
  const pool = named.length ? named : same;
  const best = pool.reduce((a, b) => (b.price! < a.price! ? b : a));
  return { brl: best.price!, units: best.units, url: best.url, exact: named.length > 0, at: Date.now() };
}

const searchUrl = (name: string, page = 1) => `${MYP}/pokemon?ProdutoSearch%5Bquery%5D=${encodeURIComponent(name)}${page > 1 ? `&page=${page}` : ''}`;

// Requests to the store go one at a time, with a pause between them.
let line: Promise<unknown> = Promise.resolve();
let lastAt = 0;
function polite<T>(job: () => Promise<T>): Promise<T> {
  const run = line.then(async () => {
    const wait = lastAt + 1200 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      return await job();
    } finally {
      lastAt = Date.now();
    }
  });
  line = run.catch(() => undefined);
  return run;
}

const pages = new Map<string, { at: number; products: MypProduct[]; done: boolean; next: number }>();

/** What the last search got, to report a card the app could not price: address, tiles read and the start of the page. */
let lastSearch = { url: '', tiles: [] as string[], page: '' };
export const mypReport = () =>
  [`Busca: ${lastSearch.url}`, `Produtos lidos: ${lastSearch.tiles.length}`, ...lastSearch.tiles.slice(0, 6).map((t) => `- ${t.slice(0, 160)}`), lastSearch.tiles.length ? '' : `Início da página: ${lastSearch.page}`]
    .filter(Boolean)
    .join('\n');

async function officialCount(card: Pick<Card, 'setId' | 'db'>): Promise<number | undefined> {
  if (card.db) return undefined;
  return listSets()
    .then((sets) => sets.find((s) => s.id === card.setId)?.cardCount?.official)
    .catch(() => undefined);
}

/**
 * Price of one card at MYP Cards. Reads the search pages of its name until the print shows up
 * (five pages at most) and keeps the answer; `force` asks again even when the answer is recent.
 */
export async function mypQuote(card: Card, force = false): Promise<Quote | null> {
  if (card.db) return null;
  const known = useQuotes.getState().byCard[card.id];
  if (!force && known && Date.now() - known.at < (known.quote ? 24 : 12) * HOUR) return known.quote;
  const official = await officialCount(card);
  const key = card.name.toLowerCase();
  let cache = pages.get(key);
  if (!cache || force || Date.now() - cache.at > HOUR) {
    cache = { at: Date.now(), products: [], done: false, next: 1 };
    pages.set(key, cache);
  }
  const state = cache;
  let quote = pickQuote(state.products, card, official);
  while (!quote?.exact && !state.done && state.next <= 5) {
    const page = state.next;
    const html = await polite(async () => {
      const res = await fetch(searchUrl(card.name, page), { headers: { Accept: 'text/html' } });
      if (!res.ok) throw new Error(`MYP Cards respondeu ${res.status}`);
      return res.text();
    });
    const found = parseMyp(html);
    const fresh = found.filter((p) => !state.products.some((q) => q.id === p.id));
    if (page === 1) lastSearch = { url: searchUrl(card.name), tiles: found.map((p) => p.text), page: found.length ? '' : textOf(html).slice(0, 1200) };
    state.products.push(...fresh);
    state.next = page + 1;
    // A short page, or one with nothing new, is the end of the list.
    if (!fresh.length || found.length < 20) state.done = true;
    quote = pickQuote(state.products, card, official);
  }
  useQuotes.getState().put(card.id, quote);
  return quote;
}

// ---- International prices in reais ----

type Rates = { USD: number; EUR: number; at: number };
let rates: Rates | null = null;

/** Reais per dollar and per euro, from the European Central Bank through Frankfurter. Kept for half a day. */
export async function brlRates(): Promise<Rates | null> {
  if (rates && Date.now() - rates.at < 12 * HOUR) return rates;
  try {
    const raw = await AsyncStorage.getItem('pokedeck-rates');
    const saved = raw ? (JSON.parse(raw) as Rates) : null;
    if (saved && Date.now() - saved.at < 12 * HOUR) return (rates = saved);
    const one = async (from: string) => {
      const res = await fetch(`https://api.frankfurter.dev/v2/rate/${from}/brl`);
      if (!res.ok) throw new Error(`câmbio ${res.status}`);
      return ((await res.json()) as { rate: number }).rate;
    };
    const [USD, EUR] = await Promise.all([one('usd'), one('eur')]);
    if (!(USD > 0) || !(EUR > 0)) return saved;
    rates = { USD, EUR, at: Date.now() };
    AsyncStorage.setItem('pokedeck-rates', JSON.stringify(rates)).catch(() => undefined);
    return rates;
  } catch {
    return rates;
  }
}

/** The international market price of a card, in its own currency: TCGplayer first, Cardmarket second. */
export function marketPrice(pricing?: Pricing): { value: number; unit: 'USD' | 'EUR' } | undefined {
  const tp = pricing?.tcgplayer as Record<string, unknown> | undefined;
  for (const v of Object.values(tp ?? {})) {
    if (!v || typeof v !== 'object') continue;
    const o = v as Record<string, number>;
    const price = o.marketPrice ?? o.midPrice ?? o.lowPrice;
    if (price > 0) return { value: price, unit: 'USD' };
  }
  const cm = pricing?.cardmarket;
  const trend = cm?.trend ?? cm?.avg ?? cm?.low;
  return trend && trend > 0 ? { value: trend, unit: 'EUR' } : undefined;
}

// ---- Whole collection ----

type Sweep = { running: boolean; done: number; total: number; failed: number };
export const useSweep = create<Sweep>(() => ({ running: false, done: 0, total: 0, failed: 0 }));
let stop = false;

/** Quotes every card given, one after the other. A second call while it runs does nothing. */
export async function quoteAll(cards: Card[]) {
  if (useSweep.getState().running) return;
  const todo = cards.filter((c) => !c.db);
  stop = false;
  useSweep.setState({ running: true, done: 0, total: todo.length, failed: 0 });
  for (const card of todo) {
    if (stop) break;
    try {
      await mypQuote(card);
    } catch {
      useSweep.setState((s) => ({ failed: s.failed + 1 }));
      // The store is not answering: going on would only repeat the failure.
      if (useSweep.getState().failed >= 3 && useSweep.getState().done < 3) break;
    }
    useSweep.setState((s) => ({ done: s.done + 1 }));
  }
  useSweep.setState({ running: false });
}

export const stopQuotes = () => {
  stop = true;
};
