import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Lang, Opening, OpeningKind } from '../../types';
import { pullsAfter, withBoosters } from './openings';
import { lazyStorage } from '../../store/storage';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

type OpeningsState = {
  /** Every opening the person kept, in the order they were made. */
  openings: Opening[];
  start: (o: { kind?: OpeningKind; setId?: string; setName?: string; lang: Lang }) => string;
  update: (id: string, patch: Partial<Omit<Opening, 'id' | 'pulls'>>) => void;
  /** `delta` copies of a card into (or out of) an opening; `promo` for the ones that came with the product. */
  pull: (id: string, cardId: string, delta: number, promo?: boolean) => void;
  remove: (id: string) => void;
};

export const useOpenings = create<OpeningsState>()(
  persist(
    (set) => ({
      openings: [],
      start: (o) => {
        const id = uid();
        set((s) => ({ openings: [...s.openings, { id, kind: o.kind ?? 'booster', ...withBoosters(o.setId ? [{ setId: o.setId, setName: o.setName ?? o.setId, packs: 1 }] : []), lang: o.lang, at: Date.now(), pulls: [] }] }));
        return id;
      },
      update: (id, patch) => set((s) => ({ openings: s.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
      pull: (id, cardId, delta, promo) => set((s) => ({ openings: s.openings.map((o) => (o.id === id ? { ...o, pulls: pullsAfter(o.pulls, cardId, delta, promo) } : o)) })),
      remove: (id) => set((s) => ({ openings: s.openings.filter((o) => o.id !== id) })),
    }),
    {
      name: 'pokedeck-openings-v1',
      storage: lazyStorage(),
      partialize: (s) => ({ openings: s.openings }),
    },
  ),
);
