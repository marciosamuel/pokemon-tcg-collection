import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { lazyStorage } from '../../store/storage';
import type { Money, Tournament } from './math';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

type Records = {
  /** What was spent and sold, as the person wrote it down. Openings and tournament entries keep their own cost. */
  money: Money[];
  tournaments: Tournament[];
  addMoney: (entries: Omit<Money, 'id'>[]) => void;
  /** Puts an entry, or a tournament, in the place of the one with its id. */
  setMoney: (entry: Money) => void;
  removeMoney: (id: string) => void;
  addTournament: (t: Omit<Tournament, 'id'>) => void;
  setTournament: (t: Tournament) => void;
  removeTournament: (id: string) => void;
  /** Undo of the two above: what was removed comes back as it was. */
  putBack: (what: { money?: Money; tournament?: Tournament }) => void;
};

export const useRecords = create<Records>()(
  persist(
    (set) => ({
      money: [],
      tournaments: [],
      addMoney: (entries) => set((s) => ({ money: [...s.money, ...entries.map((e) => ({ ...e, id: uid() }))] })),
      setMoney: (entry) => set((s) => ({ money: s.money.map((m) => (m.id === entry.id ? entry : m)) })),
      removeMoney: (id) => set((s) => ({ money: s.money.filter((m) => m.id !== id) })),
      addTournament: (t) => set((s) => ({ tournaments: [...s.tournaments, { ...t, id: uid() }] })),
      setTournament: (t) => set((s) => ({ tournaments: s.tournaments.map((x) => (x.id === t.id ? t : x)) })),
      removeTournament: (id) => set((s) => ({ tournaments: s.tournaments.filter((t) => t.id !== id) })),
      putBack: ({ money, tournament }) =>
        set((s) => ({
          money: money && !s.money.some((m) => m.id === money.id) ? [...s.money, money] : s.money,
          tournaments: tournament && !s.tournaments.some((t) => t.id === tournament.id) ? [...s.tournaments, tournament] : s.tournaments,
        })),
    }),
    {
      name: 'pokedeck-records-v1',
      storage: lazyStorage(),
      partialize: (s) => ({ money: s.money, tournaments: s.tournaments }) as Records,
    },
  ),
);
