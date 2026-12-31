// Checks of the history the charts are drawn from.
// Run: npx tsx scripts/history-test.ts
import { dayOf, emptyHistory, MAX_POINTS, withDay, withPrice, withQuotes, type PricePoint } from '../src/features/insights/history';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const q = (brl: number, when: number, about = false) => ({ brl, at: when, about });

eq('local date', dayOf(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');

const one: PricePoint[] = [[at(1), 10]];
eq('first price', withPrice(undefined, q(10, at(1))), one);
eq('another day adds a price', withPrice(one, q(12, at(2))), [[at(1), 10], [at(2), 12]]);
eq('an estimate is marked', withPrice(one, q(12, at(2), true)), [[at(1), 10], [at(2), 12, 1]]);
eq('the same price adds nothing', withPrice(one, q(10, at(2))) === one, true);
eq('an older reading adds nothing', withPrice(one, q(9, at(1, 1))) === one, true);
eq('a day keeps its last price', withPrice([[at(1), 10], [at(2, 9), 12]], q(13, at(2, 18))), [[at(1), 10], [at(2, 18), 13]]);
eq('the first price stays on its day', withPrice(one, q(11, at(1, 18))), [[at(1), 10], [at(1, 18), 11]]);
let many: PricePoint[] = [];
for (let i = 1; i <= MAX_POINTS + 5; i++) many = withPrice(many, q(i, at(i)));
eq('the oldest prices leave', [many.length, many[0][1]], [MAX_POINTS, 6]);

const qty = (id: string) => ({ a: 2, b: 1 })[id] ?? 0;
const old = (id: string) => (id === 'n' ? at(9) : 0);
const h1 = withQuotes(emptyHistory(), [['a', q(10, at(1))], ['b', q(5, at(1), true)]], qty, old);
eq('a first price moves nothing', [h1.moved, h1.fixed], [0, 0]);
const h2 = withQuotes(h1, [['a', q(12.5, at(2))], ['b', q(9, at(2))], ['c', q(3, at(2))]], qty, old);
eq('the market counts every copy, an estimate apart', [h2.moved, h2.fixed], [5, 4]);
eq('the earlier history is left as it was', h1.prices.a.length, 1);
eq('nothing new, same history', withQuotes(h2, [['a', q(12.5, at(3))]], qty, old) === h2, true);
eq('a card not owned moves nothing', withQuotes(h2, [['c', q(30, at(3))]], qty, old).moved, 5);

const owned = [{ cardId: 'a', qty: 2 }, { cardId: 'x', qty: 3 }, { cardId: 'b', qty: 0 }];
const price = (id: string) => ({ a: 12.5, b: 9 })[id];
const d1 = withDay(h2, at(2), owned, price);
eq('the day', d1.days, [{ day: '2026-12-02', value: 25, copies: 5, priced: 2, moved: 5, fixed: 4, found: 0 }]);
eq('nothing changed, same history', withDay(d1, at(2, 20), owned, price) === d1, true);
eq('the day is brought up to date', withDay(d1, at(2, 20), [{ cardId: 'a', qty: 1 }], price).days.map((d) => d.value), [12.5]);
eq('the next day joins', withDay(d1, at(3), owned, price).days.length, 2);
eq('the clock went back', withDay(d1, at(1), owned, price) === d1, true);
const f = withQuotes(d1, [['x', q(4, at(3))], ['n', q(7, at(9))]], () => 3, old);
eq('the first price of a card that was there is not growth; of a new card it is', f.found, 12);
eq('when it began', d1.since, at(2));
eq('nothing to say of an empty start', withDay(emptyHistory(), at(1), [], price).days, []);

if (failed) process.exit(1);
