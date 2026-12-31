import { priceFor } from './ligaPage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { lazyStorage } from '../../store/storage';
import type { Condition, Lang } from '../../types';
import { cacheSet } from '../../data/cache';

/**
 * Prices in reais. No Brazilian store offers its prices to an app, so the quote of a card is the
 * price the person picks or types on the page of Liga Pokémon (see LigaQuoteScreen). The prices
 * from abroad that come with the card are converted with the rate of the day.
 */

const HOUR = 60 * 60 * 1000;

/**
 * `auto`: read by the app from the page; otherwise picked by the person. `cond`: the condition `brl`
 * is for, when the page told. What was read stays with it, so another condition can be priced
 * without loading the page again: `byCond` (lowest offer of each condition), `min`, `avg` and `max`
 * (the range the page states for every condition together).
 */
export type LigaQuote = {
  brl: number;
  at: number;
  auto?: boolean;
  cond?: Condition;
  byCond?: Partial<Record<Condition, number>>;
  /** Language of the offers in `byCond`, when the page told it; without it the language was not checked. */
  lang?: Lang;
  /** Conditions whose price is an estimate: the offer shows its price as a picture. */
  about?: Condition[];
  min?: number;
  avg?: number;
  max?: number;
};
type Read = Pick<LigaQuote, 'auto' | 'cond' | 'byCond' | 'lang' | 'about' | 'min' | 'avg' | 'max'>;

type QuoteState = {
  /** Price the person saw at Liga Pokémon and kept, by card id, with the time it was kept. */
  liga: Record<string, LigaQuote>;
  setLiga: (cardId: string, brl?: number, extra?: Read) => void;
  /** Condition the person wants the quote for, by card id, when it is not the one of the copy offered. */
  conds: Record<string, Condition>;
  setCond: (cardId: string, cond: Condition) => void;
  /** Prices a quote read by the app again for another condition, from what the page had. */
  reprice: (cardId: string, cond: Condition) => void;
  /**
   * Numbering printed on the person's own copy ("018/208"), by card id, when it is not the one of the
   * card in the app: a Chinese or Japanese print kept as the international card. Liga lists each print apart.
   */
  prints: Record<string, string>;
  setPrint: (cardId: string, print?: string) => void;
  /**
   * Address of the page the person priced the card on by hand, by card id, when it is not the one the
   * app builds from the name and the numbering. Later readings of the price load this page instead.
   */
  pages: Record<string, string>;
  /** When a card was last read without finding a price, so the app does not insist on it by itself. */
  tried: Record<string, number>;
  setTried: (cardId: string) => void;
  /** When the app last finished quoting by itself. */
  autoAt?: number;
  setAutoAt: (at: number) => void;
  setPage: (cardId: string, url?: string) => void;
};

export const useQuotes = create<QuoteState>()(
  persist(
    (set) => ({
      liga: {},
      setLiga: (cardId, brl, extra) =>
        set((s) => {
          const liga = { ...s.liga };
          if (brl) liga[cardId] = { brl, at: Date.now(), ...extra };
          else delete liga[cardId];
          return { liga };
        }),
      conds: {},
      setCond: (cardId, cond) => set((s) => ({ conds: { ...s.conds, [cardId]: cond } })),
      reprice: (cardId, cond) =>
        set((s) => {
          const q = s.liga[cardId];
          if (!q?.auto) return s;
          const { brl = q.brl, cond: next } = priceFor(q, cond);
          if (brl === q.brl && next === q.cond) return s;
          return { liga: { ...s.liga, [cardId]: { ...q, brl, cond: next } } };
        }),
      prints: {},
      setPrint: (cardId, print) =>
        set((s) => {
          const prints = { ...s.prints };
          if (print) prints[cardId] = print;
          else delete prints[cardId];
          return { prints };
        }),
      pages: {},
      tried: {},
      setTried: (cardId) => set((s) => ({ tried: { ...s.tried, [cardId]: Date.now() } })),
      setAutoAt: (autoAt) => set({ autoAt }),
      setPage: (cardId, url) =>
        set((s) => {
          if (s.pages[cardId] === url) return s;
          const pages = { ...s.pages };
          if (url) pages[cardId] = url;
          else delete pages[cardId];
          return { pages };
        }),
    }),
    {
      name: 'pokedeck-quotes-v1',
      storage: lazyStorage(),
      // Only the quotes are kept; what earlier versions stored about other stores is dropped.
      partialize: (s) => ({ liga: s.liga, prints: s.prints, conds: s.conds, pages: s.pages, tried: s.tried, autoAt: s.autoAt }),
    },
  ),
);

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
    void cacheSet('pokedeck-rates', JSON.stringify(rates));
    return rates;
  } catch {
    return rates;
  }
}

export { isExact, ligaPageToKeep, priceFor, quoteNote, sameLigaPage } from './ligaPage';
