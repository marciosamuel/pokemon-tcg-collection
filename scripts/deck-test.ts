// Checks of the swaps a deck is offered: other prints the person has of the cards it misses.
// Run: npx tsx scripts/deck-test.ts
import type { Deck } from '../src/types';
import type { Card } from '../src/types';
import { copiesOfName, deckTotal, fitsCopyLimit } from '../src/utils/deckRules';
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

// The rule of four copies of a name, counted over every print of it.
const card = (id: string, name: string, extra: Partial<Card> = {}): Card => ({ id, name, setId: 'x', setCode: 'X', number: '1', ...extra }) as Card;
const book: Record<string, Card> = {
  'zorua-meg': card('zorua-meg', 'Zorua', { category: 'Pokemon' }),
  'zorua-dlr': card('zorua-dlr', 'Zorua', { category: 'Pokemon' }),
  'ball-dlr': card('ball-dlr', 'Ultra Ball', { category: 'Trainer' }),
  dark: card('dark', 'Darkness Energy', { category: 'Energy' }),
  special: card('special', 'Prism Energy', { category: 'Energy', energyType: 'Special' } as Partial<Card>),
};
const full = deck('full', [['zorua-meg', 3], ['zorua-dlr', 1], ['ball-dlr', 3], ['dark', 9], ['special', 4]]);
eq('copies of a name over two prints', copiesOfName(full, book, book['zorua-dlr']), 4);
eq('a fifth copy of the name does not fit', fitsCopyLimit(full, book, book['zorua-meg']), false);
eq('a print not in the deck yet counts the others', fitsCopyLimit(full, book, card('zorua-new', 'Zorua')), false);
eq('a fourth copy fits', fitsCopyLimit(full, book, book['ball-dlr']), true);
eq('basic Energy has no limit', fitsCopyLimit(full, book, book.dark), true);
eq('special Energy follows the rule', fitsCopyLimit(full, book, book.special), false);
eq('cards in the deck', deckTotal(full), 20);

if (failed) process.exit(1);
