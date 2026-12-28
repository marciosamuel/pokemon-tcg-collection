// Checks of what an opening gave back.
// Run: npx tsx scripts/openings-test.ts
import { openingTotals, parseBRL, pullPrice, pullsAfter } from '../src/features/openings/openings';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

eq('the quote from Liga', pullPrice('a', { a: { brl: 7 } }), 7);
eq('no quote, no price', pullPrice('a', {}), undefined);

const pulls = [{ cardId: 'a', qty: 2 }, { cardId: 'b', qty: 1 }, { cardId: 'c', qty: 3 }];
eq(
  'value, balance and best card',
  openingTotals({ pulls, cost: 30 }, { a: { brl: 10 }, b: { brl: 4.5 } }),
  { copies: 6, cards: 3, value: 24.5, priced: 2, best: { cardId: 'a', brl: 10 }, balance: -5.5 },
);
eq('cards without a quote add nothing', openingTotals({ pulls, cost: 30 }, {}), { copies: 6, cards: 3, value: 0, priced: 0, balance: -30 });
eq('no balance without what was paid', openingTotals({ pulls }, {}).balance, undefined);

eq('first copy joins the pulls', pullsAfter([], 'a', 1), [{ cardId: 'a', qty: 1 }]);
eq('one more', pullsAfter([{ cardId: 'a', qty: 1 }], 'a', 1), [{ cardId: 'a', qty: 2 }]);
eq('the last copy takes the card out', pullsAfter([{ cardId: 'a', qty: 1 }], 'a', -1), []);
eq('nothing to take', pullsAfter([], 'a', -1), []);

eq('comma as decimal mark', parseBRL('24,90'), 24.9);
eq('with the currency sign', parseBRL('R$ 1.299,00'), 1299);
eq('dot as decimal mark', parseBRL('24.9'), 24.9);
eq('whole number', parseBRL('180'), 180);
eq('thousands without cents', parseBRL('1.299'), 1299);
eq('nothing typed', parseBRL(''), undefined);

process.exit(failed ? 1 : 0);
