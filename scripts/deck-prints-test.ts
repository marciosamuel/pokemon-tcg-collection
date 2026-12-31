// The print of each copy of a deck. Run: npx tsx scripts/deck-prints-test.ts
import { foldPrints, linePrints, linesOf, ownedPrints, printQty, printRows, swapPrints, withPrintQty } from '../src/features/decks/deckPrints';
import { mergeDeckImport } from '../src/features/decks/deckImport';
import { stampedCard } from '../src/features/cards/stamps';
import type { Card } from '../src/types';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const flat = (xs: { cardId: string; qty: number }[]) => xs.map((x) => `${x.qty} ${x.cardId}`).join(', ');

const grass = { id: 'g', name: 'Growing Grass Energy', setId: 'me03', number: '086', category: 'Energy' } as Card;
const plain = stampedCard(grass, 'Prize Pack Series Nine');
const foil = stampedCard(grass, 'Prize Pack Series Nine', 'holo');
const basic = { id: 'b', name: 'Basic Grass Energy', setId: 'mee', number: '001', category: 'Energy' } as Card;
const basicFoil = stampedCard(basic, 'Prize Pack Series Nine', 'holo');
const cards = Object.fromEntries([grass, plain, foil, basic, basicFoil].map((c) => [c.id, c]));
const have = (o: Record<string, number>) => ownedPrints(Object.entries(o).map(([id, qty]) => [id, { qty }] as [string, { qty: number }]), cards);
const none = have({});

eq('nothing owned: the card itself', flat(linePrints({ cardId: 'g', qty: 4 }, none)), '4 g');
const mine = have({ g: 1, 'g~pp9': 2, 'g~pp9f': 4 });
eq('the copies are the ones the person has, the plain first', flat(linePrints({ cardId: 'g', qty: 4 }, mine)), '1 g, 2 g~pp9, 1 g~pp9f');
eq('the chosen print comes before what is owned', flat(linePrints({ cardId: 'g', qty: 4, prints: { 'g~pp9f': 4 } }, mine)), '4 g~pp9f');
eq('a line that shrank keeps to its copies', flat(linePrints({ cardId: 'g', qty: 1, prints: { 'g~pp9f': 4 } }, mine)), '1 g~pp9f');
eq('basic Energy stays plain, whatever is marked', flat(linePrints({ cardId: 'b', qty: 9 }, have({ 'b~pp9f': 3 }))), '9 b');

const deck = [{ cardId: 'x', qty: 2 }, { cardId: 'g', qty: 3 }];
const more = withPrintQty(deck, 'g~pp9f', 1 + printQty({ cards: deck }, 'g~pp9f', mine), mine);
eq('one more of a print is one more of the card', [more[1].qty, flat(linePrints(more[1], mine))], [4, '1 g, 2 g~pp9, 1 g~pp9f']);
eq('taking the last copy out takes the line', withPrintQty([{ cardId: 'g', qty: 1 }], 'g', 0, none), []);
eq('the first copy may be a print', withPrintQty([], 'g~pp9', 1, none), [{ cardId: 'g', qty: 1, prints: { 'g~pp9': 1 } }]);

eq('a swap to a print of the same card keeps the count', swapPrints([{ cardId: 'g', qty: 4 }], 'g', 'g~pp9', 3, none), [{ cardId: 'g', qty: 4, prints: { g: 1, 'g~pp9': 3 } }]);
eq('a swap to another edition takes its place', swapPrints([{ cardId: 'a', qty: 1 }, { cardId: 'g', qty: 4 }, { cardId: 'z', qty: 1 }], 'g', 'n', 4, none).map((c) => [c.cardId, c.qty]), [['a', 1], ['n', 4], ['z', 1]]);
eq('part of a swap stays after the card', swapPrints([{ cardId: 'g', qty: 4 }, { cardId: 'z', qty: 1 }], 'g', 'n', 1, none).map((c) => [c.cardId, c.qty]), [['g', 3], ['n', 1], ['z', 1]]);
eq('a swap asked by the card reaches its other prints', swapPrints([{ cardId: 'g', qty: 4 }], 'g', 'n', 4, mine).map((c) => [c.cardId, c.qty]), [['n', 4]]);
eq('a swap to an edition of the deck adds up', swapPrints([{ cardId: 'n', qty: 1 }, { cardId: 'g', qty: 2 }], 'g~pp9f', 'n', 1, have({ 'g~pp9f': 2 })).map((c) => [c.cardId, c.qty]), [['n', 2], ['g', 1]]);

const rows = printRows({ cardId: 'g', qty: 4, prints: { g: 2, 'g~pp9f': 2 } }, have({ 'g~pp9f': 3 }), { avail: 3, taken: 0, trade: 0 });
eq('a copy of any print covers the card', rows.map((r) => [r.cardId, r.qty, r.avail]), [['g', 2, 1], ['g~pp9f', 2, 2]]);
eq('what another deck holds is told once', printRows({ cardId: 'g', qty: 4, prints: { g: 2, 'g~pp9f': 2 } }, none, { avail: 0, taken: 3, trade: 0 }).reduce((a, r) => a + r.taken, 0), 3);

eq('an imported print is a copy of its card', foldPrints([{ cardId: 'g', qty: 1 }, { cardId: 'g~pp9', qty: 2 }]), [{ cardId: 'g', qty: 3, prints: { 'g~pp9': 2 } }]);
eq('adding a list adds its prints', mergeDeckImport([{ cardId: 'g', qty: 1 }], [{ cardId: 'g~pp9', qty: 2 }], 'add'), [{ cardId: 'g', qty: 3, prints: { 'g~pp9': 2 } }]);
eq('a print of a card of the deck is not new', mergeDeckImport([{ cardId: 'g', qty: 1 }], [{ cardId: 'g~pp9', qty: 2 }], 'new'), [{ cardId: 'g', qty: 1 }]);
const unread = { ...grass, category: undefined };
eq('a card not read yet takes its kind from its print', linesOf({ cards: [{ cardId: 'g', qty: 2, prints: { 'g~pp9': 2 } }] }, { g: unread, 'g~pp9': plain }).map((x) => [x.card.id, x.card.category, x.qty]), [['g', 'Energy', 2]]);
if (failed) process.exit(1);
