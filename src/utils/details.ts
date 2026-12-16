import { fetchCard, type CardDb } from '../api/tcgdex';
import { restamp } from './stamps';
import { useStore } from '../store';
import type { Card } from '../types';

let running = false;
const queue = new Map<string, Card>();

const waiting: (() => void)[] = [];

/** Give up reading cards nobody is waiting for any more (the list they were in is gone). */
export function skipDetails(ids: Iterable<string>) {
  for (const id of ids) queue.delete(id);
}

/** Cards saved before the app kept the energy of the attacks have their details read once more. */
export const lacksCosts = (c: Card): boolean => !c.detailed || (c.category === 'Pokemon' && !c.costs);

/**
 * Fetch full details (category, mark, dex, types, attack costs) for cards missing them, in the
 * background. With `costs`, a card whose details are known but not the energy of its attacks is read too.
 */
export function ensureDetails(cards: Card[], onDone?: () => void, costs = false) {
  for (const c of cards) if (costs ? lacksCosts(c) : !c.detailed) queue.set(c.id, c);
  if (onDone) waiting.push(onDone);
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
    for (const done of waiting.splice(0)) done();
  })();
}
