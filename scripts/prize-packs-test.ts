// Checks of the rows of a Prize Pack list, with a numbering typed wrong as the wiki has it.
// Run: npx tsx scripts/prize-packs-test.ts
import { isRowOf } from '../src/data/prizePacks';
import { setListEntries } from '../src/data/wiki';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const symbol = '[[Image:SetSymbolPitch Black.png|x18px|link=Pitch Black (TCG)]]';
const rows = setListEntries(
  [
    `{{Setlist/entry|${symbol} 083/084|J|{{TCG ID|Pitch Black|Shadowy D Energy|83}}|Darkness|E|Rare|Standard Set}}`,
    `{{Setlist/entry|${symbol} 083/084|J|{{TCG ID|Pitch Black|Voltaic L Energy|84}}|Lightning|E|Rare|Standard Set}}`,
    `{{Setlist/entry|${symbol} 083/084|J|[[Voltaic L Energy (Pitch Black 84)|Voltaic L Energy]]|Lightning|E|Rare|Standard Set Foil}}`,
    // A link to the page of another expansion says nothing about the number here.
    `{{Setlist/entry|${symbol} 070/084|J|{{TCG ID|Delta Reign|Ultra Ball|64}}|Item||Common|Standard Set}}`,
  ].join('\n'),
);
eq('the number comes from the link of the same expansion', rows.map((r) => r.n), ['083', '084', '084', '070']);
const set = { name: 'Pitch Black', official: 84 };
const of = (name: string, number: string) => rows.filter((r) => isRowOf(r, { name, number }, set)).map((r) => `${r.name}${r.foil ? ' foil' : ''}`);
eq('Shadowy Energy has only its own prints', of('Shadowy Darkness Energy', '083'), ['Shadowy D Energy']);
eq('Voltaic Energy has its two prints', of('Voltaic Lightning Energy', '084'), ['Voltaic L Energy', 'Voltaic L Energy foil']);
eq('the same number of another expansion is not it', rows.filter((r) => isRowOf(r, { name: 'Buneary', number: '083' }, { name: 'Phantasmal Flames', official: 94 })).length, 0);
eq('a row without expansion goes by the numbering and the name', isRowOf({ n: '018', t: '084', name: 'Absol' }, { name: 'Absol', number: '18' }, set), true);
if (failed) process.exit(1);
