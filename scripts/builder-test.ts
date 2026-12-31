// Checks of the filters of the deck builder.
// Run: npx tsx scripts/builder-test.ts
import { filterParams, noCardFilters } from '../src/features/cards/cardFilters';
import { builderFilters, capMineFirst, kindOf, toggleKind, toggleType } from '../src/features/decks/builderFilters';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const item = toggleKind(builderFilters, 'item');
eq('a kind is told from the filters', [kindOf(builderFilters), kindOf(item), kindOf({ ...item, trainers: ['item', 'tool'] })], [undefined, 'item', undefined]);
eq('a second tap lets the kind go', toggleKind(item, 'item'), builderFilters);
eq('one kind takes the place of the other', toggleKind(item, 'basic'), { ...builderFilters, energies: ['basic'] });
const water = toggleType(item, 'Water');
eq('a type takes the place of Item', [water.types, kindOf(water)], [['Water'], undefined]);
eq('Pokémon keeps the type', toggleKind(water, 'pokemon').types, ['Water']);
eq('Item drops what only a Pokémon passes', toggleKind({ ...water, stages: ['Basic'], ex: true }, 'item'), item);
eq('basic Energy is asked for without the mark', filterParams(toggleKind(builderFilters, 'basic')), 'category=Energy&energyType=not%3Aspecial');
eq('special Energy is asked for with it', filterParams(toggleKind(builderFilters, 'special')).includes('regulationMark'), true);
eq('no filter means no filter', filterParams(noCardFilters), '');
const list = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
eq('the owned cards are not cut, and the order stays', capMineFirst(list, 2, (id) => id === 'c').map((x) => x.id), ['a', 'c']);
eq('a short list stays as it is', capMineFirst(list, 4, () => false).length, 4);

if (failed) process.exit(1);
