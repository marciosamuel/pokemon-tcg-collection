// Checks of what an opening gave back.
// Run: npx tsx scripts/openings-test.ts
import { openingTotals, outsideBrl, parseBRL, pullPrice, pullsAfter } from '../src/utils/openings';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const rates = { USD: 5, EUR: 6 };
const pricing = { tcgplayer: { unit: 'USD', normal: { marketPrice: 2 }, reverseHolofoil: { marketPrice: 3 }, holofoil: { midPrice: 10 } }, cardmarket: { unit: 'EUR', trend: 1, 'trend-holo': 4 } };
eq('normal print by the market price of TCGplayer', outsideBrl(pricing, rates, 'normal'), 10);
eq('reverse foil by its own price', outsideBrl(pricing, rates, 'reverse'), 15);
eq('foil by its own price', outsideBrl(pricing, rates, 'holo'), 50);
eq('Cardmarket when TCGplayer has no price', outsideBrl({ cardmarket: { unit: 'EUR', trend: 1.5 } }, rates, 'normal'), 9);
eq('Cardmarket keeps the reverse foil under -holo', outsideBrl({ cardmarket: { unit: 'EUR', trend: 1, 'trend-holo': 4 } }, rates, 'reverse'), 24);
eq('no rate, no price', outsideBrl(pricing, null, 'normal'), undefined);
eq('no price for the finish', outsideBrl({ tcgplayer: { unit: 'USD', normal: { marketPrice: 2 } } }, rates, 'holo'), undefined);

eq('the quote from Liga goes first', pullPrice('a', { a: { brl: 7 } }, { a: { brl: 3 } }), { brl: 7, source: 'liga' });
eq('the estimate from abroad after it', pullPrice('a', {}, { a: { brl: 3 } }), { brl: 3, source: 'outside' });
eq('neither', pullPrice('a', {}, {}), undefined);

const pulls = [{ cardId: 'a', qty: 2 }, { cardId: 'b', qty: 1 }, { cardId: 'c', qty: 3 }];
eq(
  'value, balance and best card',
  openingTotals({ pulls, cost: 30 }, { a: { brl: 10 } }, { b: { brl: 4.5 } }),
  { copies: 6, cards: 3, value: 24.5, priced: 2, estimated: 1, best: { cardId: 'a', brl: 10 }, balance: -5.5 },
);
eq('no balance without what was paid', openingTotals({ pulls }, {}, {}).balance, undefined);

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
