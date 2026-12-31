import { AppState } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useStore } from '../../store';
import { flushStorage, lazyStorage } from '../../store/storage';
import { isExact, useQuotes, type LigaQuote } from '../quotes/quotes';
import { emptyHistory, withDay, withQuotes, type History, type Quote } from './history';

export const useHistory = create<History>()(
  persist(emptyHistory, {
    name: 'pokedeck-history-v1',
    storage: lazyStorage(),
  }),
);

const change = (fn: (h: History) => History) => {
  const h = useHistory.getState();
  const next = fn(h);
  if (next !== h) useHistory.setState(next);
};

const reading = (q: LigaQuote): Quote => ({ brl: q.brl, at: q.at, about: !isExact(q) });

function copiesOf(cardId: string): number {
  let n = 0;
  for (const o of Object.values(useStore.getState().owned)) if (o.cardId === cardId) n += o.qty;
  return n;
}

const addedAt = (cardId: string): number => useStore.getState().states[cardId]?.addedAt ?? 0;

/** Writes down what the collection is worth today. */
function keepDay() {
  const { liga } = useQuotes.getState();
  change((h) => withDay(h, Date.now(), Object.values(useStore.getState().owned), (id) => liga[id]?.brl));
}

/**
 * Follows the quotes and the collection from now on, once all of them were read from the phone.
 * Returns the way to stop.
 */
export function keepHistory(): () => void {
  const stores = [useStore, useQuotes, useHistory];
  const offs: (() => void)[] = [];
  let started = false;
  const start = () => {
    if (started || !stores.every((s) => s.persist.hasHydrated())) return;
    started = true;
    // The quotes there already are the first price of their cards.
    change((h) => withQuotes(h, Object.entries(useQuotes.getState().liga).map(([id, q]) => [id, reading(q)]), copiesOf, addedAt));
    keepDay();
    offs.push(
      useQuotes.subscribe((s, before) => {
        if (s.liga === before.liga) return;
        const read: [string, Quote][] = [];
        for (const [id, q] of Object.entries(s.liga)) {
          // The same reading priced for another condition keeps its time: the market did not move.
          if (q !== before.liga[id] && q.at !== before.liga[id]?.at) read.push([id, reading(q)]);
        }
        if (read.length) change((h) => withQuotes(h, read, copiesOf, addedAt));
      }),
    );
    const sub = AppState.addEventListener('change', (state) => {
      keepDay();
      // Android may end the app at any time after it leaves the screen.
      if (state !== 'active') void flushStorage();
    });
    offs.push(() => sub.remove());
  };
  offs.push(...stores.map((s) => s.persist.onFinishHydration(start)));
  start();
  return () => offs.forEach((off) => off());
}
