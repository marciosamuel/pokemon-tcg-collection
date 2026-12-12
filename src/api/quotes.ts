import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Prices in reais. No Brazilian store offers its prices to an app, so the quote of a card is the
 * price the person picks or types on the page of Liga Pokémon (see LigaQuoteScreen). The prices
 * from abroad that come with the card are converted with the rate of the day.
 */

const HOUR = 60 * 60 * 1000;

export type LigaQuote = { brl: number; at: number };

type QuoteState = {
  /** Price the person saw at Liga Pokémon and kept, by card id, with the time it was kept. */
  liga: Record<string, LigaQuote>;
  setLiga: (cardId: string, brl?: number) => void;
};

export const useQuotes = create<QuoteState>()(
  persist(
    (set) => ({
      liga: {},
      setLiga: (cardId, brl) =>
        set((s) => {
          const liga = { ...s.liga };
          if (brl) liga[cardId] = { brl, at: Date.now() };
          else delete liga[cardId];
          return { liga };
        }),
    }),
    {
      name: 'pokedeck-quotes-v1',
      storage: createJSONStorage(() => AsyncStorage),
      // Only the quotes are kept; what earlier versions stored about other stores is dropped.
      partialize: (s) => ({ liga: s.liga }),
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
    AsyncStorage.setItem('pokedeck-rates', JSON.stringify(rates)).catch(() => undefined);
    return rates;
  } catch {
    return rates;
  }
}
