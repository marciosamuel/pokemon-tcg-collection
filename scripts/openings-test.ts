// Checks of what an opening gave back.
// Run: npx tsx scripts/openings-test.ts
import { boostersOf, copiesOf, openingTotals, parseBRL, pullPrice, pullsAfter, withBoosters } from '../src/features/openings/openings';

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
  { copies: 6, cards: 3, value: 24.5, promoValue: 0, priced: 2, best: { cardId: 'a', brl: 10 }, balance: -5.5 },
);
eq('cards without a quote add nothing', openingTotals({ pulls, cost: 30 }, {}), { copies: 6, cards: 3, value: 0, promoValue: 0, priced: 0, balance: -30 });
eq('no balance without what was paid', openingTotals({ pulls }, {}).balance, undefined);

eq('first copy joins the pulls', pullsAfter([], 'a', 1), [{ cardId: 'a', qty: 1 }]);
eq('one more', pullsAfter([{ cardId: 'a', qty: 1 }], 'a', 1), [{ cardId: 'a', qty: 2 }]);
eq('the last copy takes the card out', pullsAfter([{ cardId: 'a', qty: 1 }], 'a', -1), []);
eq('nothing to take', pullsAfter([], 'a', -1), []);

const box = pullsAfter(pullsAfter([], 'a', 1, true), 'a', 2);
eq('the promo is counted apart from the same card out of a booster', box, [{ cardId: 'a', qty: 1, promo: true }, { cardId: 'a', qty: 2 }]);
eq('taking the promo leaves the boosters alone', pullsAfter(box, 'a', -1, true), [{ cardId: 'a', qty: 2 }]);
eq('copies by where they came from', [copiesOf(box).get('a'), copiesOf(box, 'promo').get('a'), copiesOf(box, 'boosters').get('a')], [3, 1, 2]);
eq('one different card, with the value of the promo apart', openingTotals({ pulls: box }, { a: { brl: 10 } }), { copies: 3, cards: 1, value: 30, promoValue: 10, priced: 1, best: { cardId: 'a', brl: 10 } });

const mixed = [{ setId: 'me01', setName: 'Mega Evolution', packs: 3 }, { setId: 'me02', setName: 'Phantasmal Flames', packs: 5 }];
eq('the total follows the boosters of each expansion', withBoosters(mixed, 'me02'), { boosters: mixed, packs: 8, setId: 'me02', setName: 'Phantasmal Flames' });
eq('the expansion taken out is no longer the one looked at', withBoosters(mixed.slice(0, 1), 'me02').setId, 'me01');
eq('a box with no boosters told yet', withBoosters([]).packs, 0);
eq('an opening from before has the expansion it was left on', boostersOf({ setId: 'me05', setName: 'Delta Reign', packs: 6 }), [{ setId: 'me05', setName: 'Delta Reign', packs: 6 }]);

eq('comma as decimal mark', parseBRL('24,90'), 24.9);
eq('with the currency sign', parseBRL('R$ 1.299,00'), 1299);
eq('dot as decimal mark', parseBRL('24.9'), 24.9);
eq('whole number', parseBRL('180'), 180);
eq('thousands without cents', parseBRL('1.299'), 1299);
eq('nothing typed', parseBRL(''), undefined);

process.exit(failed ? 1 : 0);
