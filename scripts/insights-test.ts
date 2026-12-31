// Checks of the sums behind the charts and of the spreadsheet.
// Run: npx tsx scripts/insights-test.ts
import JSZip from 'jszip';
import { allMoney, balance, byDeck, byFoe, byKind, byMonth, daysFrom, fmtDay, movers, parseDay, scoreAll, shift, spareCopies, topShare, worstFoe, type Money, type Tournament } from '../src/features/insights/math';
import type { ValuePoint } from '../src/features/insights/history';
import { xlsx } from '../src/features/insights/xlsx';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const at = (day: number, month = 12) => new Date(2026, month - 1, day, 12).getTime();
const day = (d: string, value: number, more: Partial<ValuePoint> = {}): ValuePoint => ({ day: d, value, copies: 1, priced: 1, moved: 0, fixed: 0, found: 0, ...more });

const money: Money[] = [
  { id: '1', side: 'spent', kind: 'cards', amount: 372.61, at: at(9) },
  { id: '2', side: 'spent', kind: 'shipping', amount: 118, at: at(9) },
  { id: '3', side: 'sold', kind: 'cards', amount: 40, at: at(12) },
  { id: '4', side: 'spent', kind: 'cards', amount: 100, at: at(20, 11) },
];
const t: Tournament[] = [
  { id: 'a', at: at(13), deckId: 'h', deckName: 'Honchkrow', entry: 15, rounds: [{ foe: 'Mega Lucario ex', result: 'win' }, { foe: 'mega lucario  ex', result: 'win' }, { foe: 'Dhelmise', result: 'win' }, { foe: 'Slowking', result: 'tie' }, { foe: 'Dragapult ex', result: 'loss' }] },
  { id: 'b', at: at(22), deckName: 'Malamar', rounds: [{ foe: 'Dragapult ex', result: 'loss' }, { foe: 'Dragapult ex', result: 'loss' }, { foe: '', result: 'win' }] },
];
const all = allMoney(money, [{ id: 'o', cost: 30, at: at(15), setName: 'Delta Reign' }, { id: 'p', at: at(16) }], t);
eq('boosters and entries count as spent, the newest first', all.map((m) => m.id), ['opening:o', 'tournament:a', '3', '1', '2', '4']);
eq('months, the empty ones too', byMonth(all, at(31), 3).map((m) => [m.label, m.amount]), [['out', 0], ['nov', 100], ['dez', 535.61]]);
eq('kinds, the largest first', byKind(all).map((k) => [k.key, k.amount]), [['cards', 472.61], ['shipping', 118], ['booster', 30], ['entry', 15]]);

const h = { since: at(1), days: [day('2026-12-01', 1000), day('2026-12-31', 1300, { found: 50, moved: 80 })] };
eq('result leaves out older money and first prices of old cards', balance(h, all), { since: new Date(2026, 11, 1).getTime(), spent: 535.61, sold: 40, grew: 250, result: -245.61 });
eq('no result without history', balance({ since: 0, days: [] }, all), undefined);
eq('why it changed', shift(h.days), { total: 300, market: 80, fixed: 50, cards: 170 });
eq('one day tells no change', shift([h.days[0]]), undefined);
const days = [day('2026-12-01', 1), day('2026-12-10', 2), day('2026-12-20', 3)];
eq('the line starts at the last value known', daysFrom(days, '2026-12-15').map((d) => d.value), [2, 3]);
eq('from an exact day', daysFrom(days, '2026-12-10').map((d) => d.value), [2, 3]);
eq('from before the history', daysFrom(days, '2026-01-01').length, 3);
eq('nothing since', daysFrom(days, '2026-12-25').map((d) => d.value), [3]);

eq('all matches', scoreAll(t), { name: '', win: 4, tie: 1, loss: 3, total: 8, rate: 0.5 });
eq('decks, by their name now', byDeck(t, [{ id: 'h', name: "Rocket's Honchkrow" }]).map((s) => [s.name, s.win, s.tie, s.loss]), [["Rocket's Honchkrow", 3, 1, 1], ['Malamar', 1, 0, 2]]);
eq('foes, one name whatever the spelling', byFoe(t).map((s) => [s.name.toLowerCase(), s.total]), [['dragapult ex', 3], ['mega lucario ex', 2], ['slowking', 1], ['dhelmise', 1]]);
eq('the foe that wins the most', worstFoe(byFoe(t))?.name, 'Dragapult ex');
eq('too few matches name nobody', worstFoe(byFoe(t.slice(0, 1))), undefined);

eq('movers', movers({ a: [[at(1), 10], [at(20), 14]], b: [[at(1), 30], [at(5), 20], [at(20), 19]], c: [[at(1), 5], [at(20), 50, 1]], d: [[at(1), 1], [at(2), 9]], e: [[at(1), 1], [at(20), 99]] }, new Set(['a', 'b', 'c', 'd']), at(10)), [{ cardId: 'a', from: 10, to: 14 }, { cardId: 'b', from: 20, to: 19 }]);
eq('share of the top cards', topShare([50, 30, 20], 1), 0.5);
eq('share of nothing', topShare([]), 0);
eq('spare: past four in a deck', spareCopies(6, 1, 2, false), 1);
eq('spare: a ready pair of decks holds more than four', spareCopies(8, 0, 7, false), 1);
eq('spare: nowhere', spareCopies(2, 0, 0, false), 2);
eq('spare: in a binder', spareCopies(2, 0, 0, true), 0);

eq('a date', fmtDay(parseDay('9/12/2026', 0)!), '09/12/2026');
eq('a date of this year', fmtDay(parseDay('09/12', at(31))!), '09/12/2026');
eq('no such day', parseDay('31/02/2026', 0), undefined);
eq('not a date', parseDay('ontem', 0), undefined);

void (async () => {
  const bytes = await xlsx([{ name: 'Gastos', rows: [['Quando', 'Valor'], ['=1+1 & <b>', 12.5]] }, { name: 'Vazia', rows: [] }]);
  const zip = await JSZip.loadAsync(bytes);
  const s = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
  eq('numbers are numbers', s.includes('<c r="B2"><v>12.5</v></c>'), true);
  eq('text is text', s.includes('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1 &amp; &lt;b&gt;</t></is></c>'), true);
  const out = process.argv[2];
  if (out) (await import('node:fs')).writeFileSync(out, bytes);
  if (failed) process.exit(1);
})();
