// Checks of the swaps a deck is offered: other prints the person has of the cards it misses.
// Run: npx tsx scripts/deck-test.ts
import type { Deck } from '../src/types';
import type { Card } from '../src/types';
import { copiesOfName, deckTotal, fitsCopyLimit } from '../src/features/decks/deckRules';
import { coverWithComing, coverWithOtherPrints, deckNeeds, needTotals } from '../src/features/decks/deckNeeds';
import { deckImportSummary, mergeDeckImport } from '../src/features/decks/deckImport';
import { deckCounts, deckUsage, isReady, sortDecks } from '../src/features/decks/deckState';
import { freeCopies, planComing, planSwaps } from '../src/features/decks/deckSwap';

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
const decks = [deck('mine', [['zorua-meg', 2], ['ball-dlr', 1]], true), deck('other', [['zorua-dlr', 1]], true), deck('loose', [['zorua-dlr', 4]])];

eq('copies for trade and in another ready deck are not free', freeCopies('zorua-dlr', 'mine', decks, owned), 2);
eq('what the deck itself lists is not free either', freeCopies('ball-dlr', 'mine', decks, owned), 1);
eq('a deck in testing still counts its own cards', freeCopies('zorua-dlr', 'loose', decks, owned), 0);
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

// What all the decks ask for, added up, against the collection.
const have = new Map([
  ['zorua-dlr', { qty: 4, trade: 1 }],
  ['ball-dlr', { qty: 2, trade: 0 }],
  ['ball-meg', { qty: 3, trade: 0 }],
  ['dark', { qty: 0, trade: 0 }],
]);
const sum = [deck('a', [['zorua-dlr', 2], ['ball-dlr', 4], ['dark', 9]], true), deck('b', [['zorua-dlr', 3], ['ball-dlr', 2], ['boss', 1]], false)];
const needs = deckNeeds(sum, have, (id) => id === 'dark');
const pick = (rows: typeof needs, id: string) => {
  const r = rows.find((x) => x.cardId === id)!;
  return [r.need, r.have, r.other, r.missing];
};
eq('decks add up and a copy counts once, ready or in testing', pick(needs, 'zorua-dlr'), [5, 3, 0, 2]);
eq('a card nobody has', pick(needs, 'boss'), [1, 0, 0, 1]);
eq('basic Energy is never missing', pick(needs, 'dark'), [9, 0, 0, 0]);
eq('which decks ask for the card', needs.find((r) => r.cardId === 'ball-dlr')!.decks, [{ id: 'a', name: 'a', qty: 4 }, { id: 'b', name: 'b', qty: 2 }]);
const covered = coverWithOtherPrints(needs, { 'ball-dlr': ['ball-meg'], boss: ['ball-meg'] }, have);
eq('another print the person has covers what is missing', pick(covered, 'ball-dlr'), [6, 2, 3, 1]);
eq('and each of its copies is used once', pick(covered, 'boss'), [1, 0, 0, 1]);
const both = deckNeeds([deck('a', [['ball-dlr', 4]]), deck('b', [['ball-meg', 4]])], have);
eq('a print the decks ask for themselves covers nothing else', pick(coverWithOtherPrints(both, { 'ball-dlr': ['ball-meg'], 'ball-meg': ['ball-dlr'] }, have), 'ball-dlr'), [4, 2, 0, 2]);
eq('totals leave basic Energy out', needTotals(covered), { need: 12, have: 8, missing: 4, coming: 0, cards: 3 });
const bought = coverWithComing(covered, new Map([['zorua-dlr', 1], ['zorua-meg', 5]]), { 'zorua-dlr': ['zorua-meg'] });
const zorua = bought.find((r) => r.cardId === 'zorua-dlr')!;
eq('what was bought is not missing, in this print or another', [zorua.coming, zorua.missing], [2, 0]);
eq('bought copies are neither missing nor in the collection', needTotals(bought), { need: 12, have: 8, missing: 2, coming: 2, cards: 2 });
eq('a bought copy covers its own card before another print', Array.from(planComing([{ id: 'a', need: 1 }, { id: 'b', need: 1 }], new Map([['b', 1]]), { a: ['b'] })), [['b', 1]]);

// A list imported into a deck that has cards.
const cur = [{ cardId: 'inkay', qty: 4 }, { cardId: 'ball', qty: 2 }];
const list = [{ cardId: 'ball', qty: 4 }, { cardId: 'boss', qty: 1 }, { cardId: 'boss', qty: 1 }];
eq('replace: the deck becomes the list', mergeDeckImport(cur, list, 'replace'), [{ cardId: 'ball', qty: 4 }, { cardId: 'boss', qty: 2 }]);
eq('new: only cards the deck does not have come in', mergeDeckImport(cur, list, 'new'), [{ cardId: 'inkay', qty: 4 }, { cardId: 'ball', qty: 2 }, { cardId: 'boss', qty: 2 }]);
eq('add: copies go on top of what is there', mergeDeckImport(cur, list, 'add'), [{ cardId: 'inkay', qty: 4 }, { cardId: 'ball', qty: 6 }, { cardId: 'boss', qty: 2 }]);
eq('the deck given is not changed', cur, [{ cardId: 'inkay', qty: 4 }, { cardId: 'ball', qty: 2 }]);
eq('what the import changes', deckImportSummary(cur, list, 'new'), { newCards: 1, newCopies: 2, knownCards: 1, knownCopies: 4, removedCards: 1, total: 8 });
eq('total after a replace', deckImportSummary(cur, list, 'replace').total, 6);

// Ready decks hold their cards; decks in testing share what is left.
const at = (id: string, createdAt: number, cards: [string, number][], built?: boolean): Deck => ({ ...deck(id, cards, built), createdAt });
const table = [at('r1', 1, [['zorua-dlr', 2], ['dark', 8]], true), at('r2', 2, [['zorua-dlr', 2]], true), at('t1', 3, [['zorua-dlr', 3], ['ball-dlr', 2]]), at('t2', 4, [['ball-dlr', 1], ['zorua-dlr', 1]], false)];
const use = deckUsage(table, owned, (id) => id === 'dark');
const u = (d: string, c: string) => { const x = use.get(d)!.get(c)!; return [x.avail, x.taken, x.others.map((o) => `${o.name}:${o.qty}`).join(',')]; };
eq('the first ready deck takes its copies', u('r1', 'zorua-dlr'), [2, 0, 'r2:2']);
eq('the next ready deck gets what is left after trade', u('r2', 'zorua-dlr'), [1, 2, 'r1:2']);
eq('a deck in testing does not count copies held by ready decks', u('t1', 'zorua-dlr'), [0, 3, 'r1:2,r2:2']);
eq('decks in testing share the free copies', [u('t1', 'ball-dlr'), u('t2', 'ball-dlr')], [[2, 0, ''], [2, 0, '']]);
eq('basic Energy is never missing in a deck', use.get('r1')!.get('dark')!.avail, 8);
eq('a deck is in testing until marked ready', [isReady(deck('x', [])), isReady(deck('x', [], false)), isReady(deck('x', [], true))], [false, false, true]);
const marks = deckCounts(table);
eq('in use: ready decks add up, tested ones show the most one asks for', [marks.get('zorua-dlr'), marks.get('ball-dlr')], [{ ready: 4, test: 3 }, { ready: 0, test: 2 }]);
eq('a card in no deck has no mark', marks.get('boss'), undefined);

eq('favorite decks come first, then the ones changed last', sortDecks([{ id: 'a', updatedAt: 3 }, { id: 'b', updatedAt: 1, favorite: true }, { id: 'c', updatedAt: 5 }, { id: 'd', updatedAt: 2, favorite: true }]).map((d) => d.id), ['d', 'b', 'c', 'a']);

if (failed) process.exit(1);
