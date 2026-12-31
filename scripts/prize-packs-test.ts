// Checks of the rows of a Prize Pack list, with a numbering typed wrong as the wiki has it.
// Run: npx tsx scripts/prize-packs-test.ts
import { prizeArt } from '../src/data/prizeArt';
import type { Card } from '../src/types';
import { withPrints } from '../src/features/cards/finishes';
import { isRowOf, prizeFinderOf } from '../src/data/prizePacks';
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
const find = prizeFinderOf([{ n: 10, entries: rows }], [{ id: 'me05', name: 'Pitch Black', cardCount: { total: 120, official: 84 } }]);
const voltaic = { id: 'me05-084', name: 'Voltaic Lightning Energy', setId: 'me05', setCode: 'PBL', number: '084', rarity: 'Rare', category: 'Energy' } as Card;
eq('a list has the Prize Pack prints beside the card', withPrints([voltaic], find).map((c) => c.id), ['me05-084', 'me05-084~reverse', 'me05-084~30anosr', 'me05-084~pp10', 'me05-084~pp10f']);
eq('a print is not reprinted again', withPrints(find(voltaic), find).length, 2);
eq('a card out of the series has none', find({ ...voltaic, number: '012' }), []);
// Reshiram of Series Nine: the footnote speaks of foil, the card is not.
const noted = setListEntries('{{Setlist/entry|[[Image:SetSymbolPhantasmal Flames.png|x18px|link=Phantasmal Flames (TCG)]] 017/094|I|{{TCG ID|Phantasmal Flames|Reshiram|17}}|Fire||Rare|Standard Set {{tt|*|Erroneously listed as Standard Set Foil on the official setlist.}}}}');
eq('a footnote about foil does not make the card foil', noted.map((r) => [r.n, r.name, r.foil]), [['017', 'Reshiram', false]]);
const colress = { ...voltaic, id: 'sv06.5-057', name: "Colress's Tenacity", setId: 'sv06.5', setCode: 'SFA', number: '057', rarity: 'Uncommon', category: 'Trainer' } as Card;
eq('a league promo stands beside its card', withPrints([colress]).map((c) => c.id), ['sv06.5-057', 'sv06.5-057~reverse', 'sv06.5-057~playpokmonr']);
eq('also when the card has no code of its expansion', withPrints([{ ...colress, setCode: 'SV06.5' }]).length, 3);
const art = (over: Partial<Card>, lang: string) => prizeArt({ stamp: 'Prize Pack Series Nine', setCode: 'POR', number: '086', ...over }, lang).map((u) => u.split('/').pop());
eq('an official picture goes by the place in the checklist', art({}, 'PT'), ['OP_Prize_SE9_PTBR_69.png', 'OP_Prize_SE9_EN_69.png']);
eq('the last card of the checklist is the 80th', art({ setCode: 'MEE', number: '008' }, 'EN'), ['OP_Prize_SE9_EN_80.png']);
eq('another series has no official picture', art({ stamp: 'Prize Pack Series Eight' }, 'PT'), []);
if (failed) process.exit(1);
