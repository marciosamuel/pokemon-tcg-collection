import { fetchCard, type CardDb } from '../../data/tcgdex';
import { restamp } from './stamps';
import { useStore } from '../../store';
import type { Card } from '../../types';
import { knowsPlay } from './cardFilters';

let running = false;
const queue = new Map<string, Card>();

const waiting: (() => void)[] = [];

/** Give up reading cards nobody is waiting for any more (the list they were in is gone). */
export function skipDetails(ids: Iterable<string>) {
  for (const id of ids) queue.delete(id);
}

/** Cards saved before the app kept how a Pokémon plays have their details read once more. */
export const lacksPlay = (c: Card): boolean => !c.detailed || (c.category === 'Pokemon' && (!knowsPlay(c) || c.moves === undefined));

/**
 * Fetch full details (category, mark, dex, types, attack costs) for cards missing them, in the
 * background. With `play`, a card whose details are known but not how it plays (attack costs, Ability, retreat,
 * weakness, HP) is read too.
 */
export function ensureDetails(cards: Card[], onDone?: () => void, play = false) {
  // Cards read before the app kept their finishes are read once more for them.
  for (const c of cards) if ((play ? lacksPlay(c) : !c.detailed) || (!c.db && !c.origin && !c.variants)) queue.set(c.id, c);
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
