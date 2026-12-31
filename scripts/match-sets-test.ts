// Checks of the expansions a typed text is about.
// Run: npx tsx scripts/match-sets-test.ts
import { matchSets } from '../src/features/search/matchSets';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const sets = [{ id: 'me05', name: 'Delta Reign' }, { id: 'me01', name: 'Mega Evolution' }, { id: 'xy12', name: 'Evolutions' }, { id: 'bw4', name: 'Next Destinies' }, { id: 'swsh1', name: 'Sword & Shield' }];
const pt: Record<string, string> = { me01: 'Megaevolução', xy12: 'Evoluções', swsh1: 'Espada e Escudo' };
const series = [{ id: 'me', name: 'Mega Evolution', sets: [sets[0], sets[1]] }, { id: 'bw', name: 'Black & White', sets: [sets[3]] }];
const find = (q: string) => matchSets(q, sets, (s) => pt[s.id] ?? s.name, series).map((s) => s.id);
eq('by the code on the card', find('dlr'), ['me05']);
eq('by the start of the name, then by the series', find('mega evolution'), ['me01', 'me05']);
eq('in Portuguese, without accents', find('evolucoes'), ['xy12']);
eq('from the start of a word only', [find('ext'), find('destin')], [[], ['bw4']]);
eq('by the second word, over the punctuation', find('shield'), ['swsh1']);
eq('by the series alone', find('black'), ['bw4']);
eq('one letter is about nothing', find('d'), []);
eq('the name of a card', find('umbreon'), []);

if (failed) process.exit(1);
