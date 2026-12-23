import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Lang, Opening, OpeningKind } from '../types';
import { pullsAfter } from '../utils/openings';
import { appStorage } from './storage';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

type OpeningsState = {
  /** Every opening the person kept, in the order they were made. */
  openings: Opening[];
  /**
   * The price from abroad of a card that came out of an opening, in reais, with the time it was
   * read. It stands in for the cards that have no quote from Liga Pokémon.
   */
  outside: Record<string, { brl: number; at: number }>;
  start: (o: { kind?: OpeningKind; setId?: string; setName?: string; lang: Lang }) => string;
  update: (id: string, patch: Partial<Omit<Opening, 'id' | 'pulls'>>) => void;
  /** `delta` copies of a card into (or out of) an opening. */
  pull: (id: string, cardId: string, delta: number) => void;
  remove: (id: string) => void;
  setOutside: (prices: Record<string, number>) => void;
};

export const useOpenings = create<OpeningsState>()(
  persist(
    (set) => ({
      openings: [],
      outside: {},
      start: (o) => {
        const id = uid();
        set((s) => ({ openings: [...s.openings, { id, kind: o.kind ?? 'booster', setId: o.setId, setName: o.setName, packs: 1, lang: o.lang, at: Date.now(), pulls: [] }] }));
        return id;
      },
      update: (id, patch) => set((s) => ({ openings: s.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
      pull: (id, cardId, delta) => set((s) => ({ openings: s.openings.map((o) => (o.id === id ? { ...o, pulls: pullsAfter(o.pulls, cardId, delta) } : o)) })),
      remove: (id) => set((s) => ({ openings: s.openings.filter((o) => o.id !== id) })),
      setOutside: (prices) =>
        set((s) => {
          const outside = { ...s.outside };
          const at = Date.now();
          for (const [cardId, brl] of Object.entries(prices)) outside[cardId] = { brl, at };
          return { outside };
        }),
    }),
    {
      name: 'pokedeck-openings-v1',
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ openings: s.openings, outside: s.outside }),
    },
  ),
);
