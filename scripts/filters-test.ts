// Checks of the card filters: `npx tsx scripts/filters-test.ts`.
import type { Card } from '../src/types';
import { filterParams, inStandard, isEx, isMega, noCardFilters, passes } from '../src/utils/cardFilters';

let failed = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const base = { setId: 'me05', setCode: 'DLR', number: '1' };
const brief: Card = { ...base, id: 'a', name: 'Hydreigon ex' };
const hydreigon: Card = { ...brief, category: 'Pokemon', types: ['Dragon'], stage: 'Stage2', costs: ['Psychic', 'Darkness'], regulationMark: 'J', detailed: true };
const old: Card = { ...hydreigon, costs: undefined };
const ball: Card = { ...base, id: 'b', name: 'Ultra Ball', category: 'Trainer', regulationMark: 'J', detailed: true };
const energy: Card = { ...base, id: 'c', name: 'Basic Water Energy', category: 'Energy', energyType: 'Normal', detailed: true };
const special: Card = { ...base, id: 'd', name: 'Double Colorless Energy', category: 'Energy', energyType: 'Special', detailed: true };
const f = (patch: Partial<typeof noCardFilters>) => ({ ...noCardFilters, ...patch });

check('mega by name', [isMega('Mega Absol ex'), isMega('M Charizard-EX'), isMega('Meganium'), isMega('Yanmega')], [true, true, false, false]);
check('ex by name', [isEx('Umbreon ex'), isEx('Mewtwo-EX'), isEx('Exeggutor'), isEx('Alolan Exeggutor')], [true, true, false, false]);
check('a line of a list is not judged by type', passes(brief, f({ types: ['Dragon'] })), undefined);
check('but its name already says it is not Mega', passes(brief, f({ types: ['Dragon'], mega: true })), false);
check('type', [passes(hydreigon, f({ types: ['Dragon'] })), passes(hydreigon, f({ types: ['Water'] }))], [true, false]);
check('one of several types is enough', passes(hydreigon, f({ types: ['Water', 'Dragon'] })), true);
check('stage', [passes(hydreigon, f({ stages: ['Stage2'] })), passes(hydreigon, f({ stages: ['Basic', 'Stage1'] })), passes({ ...hydreigon, stage: 'Stage 2' }, f({ stages: ['Stage2'] }))], [true, false, true]);
check('energy of the attacks', [passes(hydreigon, f({ costs: ['Psychic'] })), passes(hydreigon, f({ costs: ['Water'] }))], [true, false]);
check('a card saved without its attack costs is read again', passes(old, f({ costs: ['Psychic'] })), undefined);
check('a Trainer never passes a Pokémon filter', [passes(ball, f({ types: ['Dragon'] })), passes(ball, f({ costs: ['Psychic'] })), passes(ball, f({ ex: true }))], [false, false, false]);
check('kind of card', [passes(ball, f({ categories: ['Trainer'] })), passes(ball, f({ categories: ['Pokemon', 'Energy'] }))], [true, false]);
check('Standard', [inStandard(hydreigon), inStandard({ ...hydreigon, regulationMark: 'D' }), inStandard({ ...hydreigon, regulationMark: undefined }), inStandard(energy), inStandard(special)], [true, false, false, true, false]);
check('Standard as a filter', [passes(hydreigon, f({ standard: true })), passes({ ...hydreigon, regulationMark: 'D' }, f({ standard: true })), passes(brief, f({ standard: true }))], [true, false, undefined]);
check('all together', passes(hydreigon, f({ categories: ['Pokemon'], types: ['Dragon'], costs: ['Darkness'], stages: ['Stage2'], ex: true, standard: true })), true);
check('no filter for the database', filterParams(noCardFilters), '');
check('filters for the database', filterParams(f({ types: ['Water', 'Fire'], stages: ['Stage2'] })), 'category=Pokemon&types=Water%7CFire&stage=Stage2');
check('the energy of the attacks only says "Pokémon"', filterParams(f({ costs: ['Water'] })), 'category=Pokemon');
check('Mega as a rough cut of the name', filterParams(f({ mega: true, ex: true })), 'category=Pokemon&name=mega');
check('with a name typed, the name is left alone', filterParams(f({ ex: true, categories: ['Pokemon'] }), true), 'category=Pokemon');
check('Standard by the marks', filterParams(f({ standard: true })).startsWith('regulationMark=H%7C'), true);
if (failed) process.exit(1);
