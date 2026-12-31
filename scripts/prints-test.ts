// Checks of the print marks a list line may carry: "(reverse)", "(foil)", "(selo: 1st Edition)".
// Run: npx tsx scripts/prints-test.ts
import type { Card } from '../src/types';
import { parseList } from '../src/features/import/parseList';
import { printOf } from '../src/features/import/resolve';
import { extraPrints, printLabel, withPrints } from '../src/features/cards/finishes';
import { stampInPicture } from '../src/features/cards/stamps';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const line = (text: string) => {
  const l = parseList(text).lines[0];
  return [l.name, l.code ?? '', l.number ?? '', l.total ?? '', l.finish ?? '', l.stamp ?? '', l.lang ?? '', l.have ?? ''].join('|');
};

eq('a plain line keeps no print', line('1 Totodile ASC 41'), 'Totodile|ASC|41|||||');
eq('reverse after a code', line('1 Totodile ASC 41 (reverse)'), 'Totodile|ASC|41||reverse|||');
eq('reverse foil in full', line('2 Totodile TEF 39 (Reverse Foil)'), 'Totodile|TEF|39||reverse|||');
eq('foil after a printed number', line('1 Totodile (18/25) (foil)'), 'Totodile||18|25|holo|||');
eq('stamp after a printed number', line('1 Totodile (80/111) (selo: 1st Edition)'), 'Totodile||80|111||1st Edition||');
eq('stamp and finish together', line('1 Feraligatr TEF 41 (selo: Prize Pack Series Five) (foil)'), 'Feraligatr|TEF|41||holo|Prize Pack Series Five||');
eq('print before the language', line('1 Totodile ASC 41 (reverse) PT'), 'Totodile|ASC|41||reverse||PT|');
eq('print after the language', line('1 Totodile ASC 41 PT (reverse)'), 'Totodile|ASC|41||reverse||PT|');
eq('checkbox with a print', line('[x] 1 Totodile ASC 41 (reverse)'), 'Totodile|ASC|41||reverse|||1');
eq('code in parentheses is not a print', line('1 Totodile (ASC 41)'), 'Totodile|ASC|41|||||');
eq('only a name with a print', line('Totodile (foil)'), 'Totodile||||holo|||');

const temp = parseList('1 Totodile ASC 41 (reverse) (por enquanto: Totodile TEF 39 (foil))').lines[0];
eq('the card of the pocket and its stand-in each keep their print', [temp.finish, temp.temp?.finish, temp.temp?.number], ['reverse', 'holo', '39']);

const file = parseList('# Fichário: Totodile\n# Bolsos: 3x3\n1 Totodile (80/111)\n1 Totodile (80/111) (selo: 1st Edition)\n(vago)');
eq('binder file with prints', [file.meta.binder, file.lines.length, file.skipped.length, file.lines[1].stamp], ['Totodile', 3, 0, '1st Edition']);

const base = { id: 'me02.5-041', name: 'Totodile', setId: 'me02.5', rarity: 'Common' } as Card;
const ex = { id: 'me01-003', name: 'Mega Venusaur ex', setId: 'me01', rarity: 'Double Rare' } as Card;
const ids = (c: Card) => [c.id, c.origin ?? '', c.foil ?? '', c.stamp ?? ''].join('|');
eq('no print is the card itself', printOf(base, {}) === base, true);
eq('reverse is a card of its own', ids(printOf(base, { finish: 'reverse' })), 'me02.5-041~reverse|me02.5-041|reverse|');
eq('foil is a card of its own', ids(printOf(base, { finish: 'holo' })), 'me02.5-041~holo|me02.5-041|holo|');
eq('foil of a card printed only in foil is the card', printOf(ex, { finish: 'holo' }) === ex, true);
eq('a stamp', ids(printOf(base, { stamp: '1st Edition' })), 'me02.5-041~1stedition|me02.5-041||1st Edition');
eq('a Prize Pack stamp in foil keeps the id the app already uses', ids(printOf(base, { stamp: 'Prize Pack Series Nine', finish: 'holo' })), 'me02.5-041~pp9f|me02.5-041|holo|Prize Pack Series Nine');
eq('a stamp in reverse foil', ids(printOf(base, { stamp: 'Friend Ball', finish: 'reverse' })), 'me02.5-041~friendballr|me02.5-041|reverse|Friend Ball');

// The 30 years stamp of the 30th Celebration decks: Voltaic Energy PBL 84 is still PBL 84.
const voltaic = { id: 'me05-084', name: 'Voltaic Lightning Energy', setId: 'me05', setCode: 'PBL', number: '084', rarity: 'Rare', category: 'Energy' } as Card;
const anniversary = withPrints([voltaic]).pop()!;
eq('the 30 years print sits beside its card', [ids(anniversary), printLabel(anniversary), anniversary.setCode, anniversary.number], ['me05-084~30anosr|me05-084|reverse|30 anos', '30 anos · Reverse foil', 'PBL', '084']);
eq('it never comes in a booster', extraPrints(voltaic).map((c) => c.id), ['me05-084~reverse']);
eq('a card out of the decks has no such print', withPrints([{ ...voltaic, id: 'me05-083', number: '083' }]).length, 2);
eq('a list may name the stamp in English', printOf(voltaic, { stamp: '30th Anniversary', finish: 'reverse' }).id, anniversary.id);
eq('the picture of a 30th Celebration card has the stamp, the others get it drawn', [stampInPicture({ setCode: '30C', stamp: '30 anos' }), stampInPicture(anniversary), stampInPicture({ setCode: '30C', stamp: 'Staff' }), stampInPicture({ setCode: '30C' })], [true, false, false, false]);

if (failed) { console.log(`${failed} failed`); process.exit(1); }
