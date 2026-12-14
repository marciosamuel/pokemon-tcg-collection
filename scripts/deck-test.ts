// Checks of the swaps a deck is offered: other prints the person has of the cards it misses.
// Run: npx tsx scripts/deck-test.ts
import type { Deck } from '../src/types';
import { freeCopies, planSwaps } from '../src/utils/deckSwap';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const deck = (id: string, cards: [string, number][], built?: boolean): Deck => ({ id, name: id, built, cards: cards.map(([cardId, qty]) => ({ cardId, qty })), createdAt: 0, updatedAt: 0 });
const owned = new Map([
  ['zorua-dlr', { qty: 4, trade: 1 }],
  ['ball-dlr', { qty: 2, trade: 0 }],
]);
const decks = [deck('mine', [['zorua-meg', 2], ['ball-dlr', 1]]), deck('other', [['zorua-dlr', 1]]), deck('loose', [['zorua-dlr', 4]], false)];

eq('copies for trade and in another built deck are not free', freeCopies('zorua-dlr', 'mine', decks, owned), 2);
eq('what the deck itself lists is not free either', freeCopies('ball-dlr', 'mine', decks, owned), 1);
eq('a deck that is not built still counts its own cards', freeCopies('zorua-dlr', 'loose', decks, owned), 0);
eq('a card the person does not have', freeCopies('zorua-meg', 'mine', decks, owned), 0);

const free = (left: Record<string, number>) => (id: string) => left[id] ?? 0;
eq('the missing copies go to the print the person has', planSwaps([{ id: 'a', need: 2 }], { a: ['b'] }, free({ b: 3 })), [{ from: 'a', to: 'b', qty: 2 }]);
eq('only as many as are free', planSwaps([{ id: 'a', need: 3 }], { a: ['b'] }, free({ b: 1 })), [{ from: 'a', to: 'b', qty: 1 }]);
eq('two prints fill one missing card', planSwaps([{ id: 'a', need: 3 }], { a: ['b', 'c'] }, free({ b: 1, c: 4 })), [{ from: 'a', to: 'b', qty: 1 }, { from: 'a', to: 'c', qty: 2 }]);
eq('a free copy is given once', planSwaps([{ id: 'a', need: 2 }, { id: 'd', need: 2 }], { a: ['b'], d: ['b'] }, free({ b: 3 })), [{ from: 'a', to: 'b', qty: 2 }, { from: 'd', to: 'b', qty: 1 }]);
eq('nothing to offer', planSwaps([{ id: 'a', need: 2 }], { a: ['b'] }, free({})), []);
eq('no other print known', planSwaps([{ id: 'a', need: 2 }], {}, free({ b: 3 })), []);

if (failed) process.exit(1);
