import { fetchCard, type CardDb } from '../api/tcgdex';
import { useStore } from '../store';
import type { Card } from '../types';

let running = false;
const queue = new Map<string, CardDb | undefined>();

/** Fetch full details (category, mark, dex, types) for cards missing them, in the background. */
export function ensureDetails(cards: Card[], onDone?: () => void) {
  for (const c of cards) if (!c.detailed) queue.set(c.id, c.db as CardDb | undefined);
  if (running) return;
  running = true;
  (async () => {
    const batch: Card[] = [];
    const workers = Array.from({ length: 6 }, async () => {
      while (queue.size) {
        const [id, db] = queue.entries().next().value as [string, CardDb | undefined];
        queue.delete(id);
        try {
          const { card } = await fetchCard(id, db);
          batch.push(card);
          if (batch.length >= 20) useStore.getState().upsertCards(batch.splice(0));
        } catch {
          // ignore single failures
        }
      }
    });
    await Promise.all(workers);
    if (batch.length) useStore.getState().upsertCards(batch);
    running = false;
    onDone?.();
  })();
}
