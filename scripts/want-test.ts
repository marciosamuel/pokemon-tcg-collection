// Checks of the wanted count when a copy arrives.
// Run: npx tsx scripts/want-test.ts
import type { CardState } from '../src/types';
import { afterGain, savedAfterBuying, wantAfterGain } from '../src/features/collection/want';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const st = (want: number): CardState => ({ want, lists: [], addedAt: 0 });
const cards = { a: {}, 'a~holo': { origin: 'a' } };
const wants = (s: Record<string, CardState>) => Object.fromEntries(Object.entries(s).map(([id, v]) => [id, v.want]));

eq('one copy gained takes one from the wanted two', wants(wantAfterGain({ a: st(2) }, cards, 'a', 1)), { a: 1 });
eq('never below zero', wants(wantAfterGain({ a: st(1) }, cards, 'a', 3)), { a: 0 });
eq('a copy that leaves does not bring the want back', wants(wantAfterGain({ a: st(1) }, cards, 'a', -1)), { a: 1 });
eq('nothing wanted, nothing changes', wants(wantAfterGain({ a: st(0) }, cards, 'a', 1)), { a: 0 });
eq('a foil copy answers the card it is a print of', wants(wantAfterGain({ a: st(2), 'a~holo': st(0) }, cards, 'a~holo', 1)), { a: 1, 'a~holo': 0 });
eq('a wanted foil is answered first', wants(wantAfterGain({ a: st(2), 'a~holo': st(1) }, cards, 'a~holo', 1)), { a: 2, 'a~holo': 0 });
eq('a normal copy does not answer a wanted foil', wants(wantAfterGain({ a: st(0), 'a~holo': st(1) }, cards, 'a', 1)), { a: 0, 'a~holo': 1 });

// Copies bought and on their way.
const way = (want: number, coming: number): CardState => ({ ...st(want), coming });
const both = (s: Record<string, CardState>) => Object.fromEntries(Object.entries(s).map(([id, v]) => [id, [v.want, v.coming ?? 0]]));
eq('a copy that arrives is one of those bought, and the wish stays', both(afterGain({ a: way(2, 2) }, cards, 'a', 1)), { a: [2, 1] });
eq('copies past the ones bought answer the wish', both(afterGain({ a: way(2, 1) }, cards, 'a', 2)), { a: [1, 0] });
eq('a copy that leaves does not go back on its way', both(afterGain({ a: way(1, 1) }, cards, 'a', -1)), { a: [1, 1] });
eq('another print does not stand for the one bought', both(afterGain({ a: way(0, 1), 'a~holo': st(0) }, cards, 'a~holo', 1)), { a: [0, 1], 'a~holo': [0, 0] });
eq('what was bought leaves the lists kept to ask for cards', savedAfterBuying({ decks: [{ cardId: 'a', qty: 3 }, { cardId: 'b', qty: 1 }], 'deck:x': [{ cardId: 'a', qty: 1 }] }, 'a', 2), { decks: [{ cardId: 'a', qty: 1 }, { cardId: 'b', qty: 1 }], 'deck:x': [] });

process.exit(failed ? 1 : 0);
