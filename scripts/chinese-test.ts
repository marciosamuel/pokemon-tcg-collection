// Checks of the search by the code of a simplified Chinese set ("csv4 125").
// Run: npx tsx scripts/chinese-test.ts
import { chineseQuery } from '../src/data/chineseSets';
import { setListEntries } from '../src/data/wiki';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const read = (text: string) => {
  const q = chineseQuery(text);
  return q ? [q.code, q.number, q.total ?? ''].join('|') : '';
};

eq('without the final C', read('csv4 125'), 'CSV4|125|129');
eq('as printed', read('CSV4C 125/129'), 'CSV4|125|129');
eq('with a dash', read('csv4c-125'), 'CSV4|125|129');
eq('with a space in the code', read('csv 4c 125'), 'CSV4|125|129');
eq('half numbers', read('CSV9.5C 018'), 'CSV9.5|018|208');
eq('half of a double set', read('CS5aC 012/127'), 'CS5A|012|127');
eq('a set the app does not know yet', read('csv12 7'), 'CSV12|7|');
eq('collection 151', read('151C 25'), '151|25|151');
for (const other of ['DLR 69', 'SV9 001', '125/129', 'Umbreon', 'CEC 12', '30C CC9', 'csv4', 'CES 5']) eq(`"${other}" is not Chinese`, read(other), '');

// Rows as the wiki writes them.
const rows = setListEntries("{{setlist/entry|125/129|G|{{TCG ID|Bonus Round|Boss's Orders|125}}|Supporter||U}}\n{{setlist/entry|130/129|G|{{TCG ID|Bonus Round|Bramblin|130}}|Grass||AR}}");
eq('rows of a set list', rows.map((r) => [r.n, r.t, r.name, r.rarity, r.mark].join('|')), ["125|129|Boss's Orders|U|G", '130|129|Bramblin|AR|G']);

if (failed) { console.log(`${failed} failed`); process.exit(1); }
