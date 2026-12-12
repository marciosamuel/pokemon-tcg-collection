import { fetchCard, type CardDb } from '../api/tcgdex';
import { restamp } from './stamps';
import { useStore } from '../store';
import type { Card } from '../types';

let running = false;
const queue = new Map<string, Card>();

/** Fetch full details (category, mark, dex, types) for cards missing them, in the background. */
export function ensureDetails(cards: Card[], onDone?: () => void) {
  for (const c of cards) if (!c.detailed) queue.set(c.id, c);
  if (running) return;
  running = true;
  (async () => {
    const batch: Card[] = [];
    const workers = Array.from({ length: 6 }, async () => {
      while (queue.size) {
        const [id, known] = queue.entries().next().value as [string, Card];
        queue.delete(id);
        try {
          // A stamped print has the data of the card it reproduces.
          const { card } = await fetchCard(known.origin ?? id, known.db as CardDb | undefined);
          batch.push(restamp(card, known));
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
