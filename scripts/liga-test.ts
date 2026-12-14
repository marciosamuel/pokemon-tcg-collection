// Checks of the names Liga Pokémon is asked for and of the numberings kept per card.
// Run: npx tsx scripts/liga-test.ts
import type { Owned } from '../src/types';
import { isEnergySet, isPromoSet, ligaName, ligaNumber, ligaShoppingList } from '../src/utils/format';
import { strayPrints } from '../src/utils/prints';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

eq('a set card goes by its number and the size of the set', ligaName({ name: 'Murkrow', number: '093' }, 128), 'Murkrow (093/128)');
eq('a promo has no size', ligaName({ name: 'Zarude', number: '088' }, 130, true), 'Zarude (088/∞)');
eq('a promo without a size in the database', ligaName({ name: 'Eevee', number: '118' }, undefined, true), 'Eevee (118/∞)');
eq('an old promo with letters in the number has no exact name', ligaName({ name: 'Radiant Eevee', number: 'SWSH230' }, undefined, true), undefined);
eq('no size, no exact name', ligaName({ name: 'Murkrow', number: '093' }), undefined);
eq('promo sets by name', [isPromoSet({ id: 'x', name: 'MEP Black Star Promos' }), isPromoSet({ id: 'svp' }), isPromoSet({ id: 'me01', name: 'Mega Evolution' }), isPromoSet(undefined)], [true, true, false, false]);
eq(
  'shopping list',
  ligaShoppingList([
    { qty: 2, name: 'Mew VMAX', number: '114', official: 264 },
    { qty: 1, name: 'Zarude', number: '088', official: 130, promo: true },
    { qty: 1, name: 'Mew', number: 'GG10' },
    { qty: 30, name: 'Basic Water Energy', number: '011', official: 16, energies: true },
  ]),
  [
    '2 Mew-VMAX (114/264) [qualidade=nm][idioma=pten]',
    '1 Zarude (088/∞) [qualidade=nm][idioma=pten]',
    '1 Mew [qualidade=nm][idioma=pten]',
    '30 Water Energy (30th Celebration) (MEE011/008) [qualidade=nm][idioma=pten]',
  ].join('\n'),
);
eq('an energy of the first design of the energy set', ligaName({ name: 'Basic Water Energy', number: '003' }, 16, false, true), 'Water Energy (Mega Evolution) (MEE003/008)');
eq('a basic energy of another set loses only the "Basic"', ligaName({ name: 'Basic Grass Energy', number: '001' }, 8), 'Grass Energy (001/008)');
eq('a special energy keeps its name', ligaName({ name: 'Bubbly Water Energy', number: '132' }, 103), 'Bubbly Water Energy (132/103)');
eq('the energy set by id and by name', [isEnergySet({ id: 'mee' }), isEnergySet({ id: 'x', name: 'Mega Evolution Energies' }), isEnergySet({ id: 'me01', name: 'Mega Evolution' }), isEnergySet(undefined)], [true, true, false, false]);
eq('the number the store files an energy under', [ligaNumber('011', true), ligaNumber('011'), ligaNumber('GG10', true)], ['MEE011', '011', 'GG10']);

const own = (cardId: string, lang: string, qty = 1) => ({ cardId, lang, qty, trade: 0 }) as unknown as Owned;
const owned = { a: own('murkrow-30c', 'PT'), b: own('murkrow-pfl', 'PT'), c: own('iron-leaves', 'ZH'), d: own('gone', 'ZH', 0), e: own('both', 'PT'), f: own('both', 'JP') };
eq(
  'a numbering leaves the cards it is not of',
  strayPrints({ 'murkrow-30c': '123/124', 'murkrow-pfl': '123/124', 'rocket-murkrow': '123/124', 'iron-leaves': '018/208', wanted: '070/208', gone: '001/100', both: '002/100' }, owned).sort(),
  // 'gone' and 'wanted' are not in the collection and share their numbering with no card: they keep it.
  ['murkrow-30c', 'murkrow-pfl', 'rocket-murkrow'],
);
eq('nothing kept, nothing to take off', strayPrints({}, owned), []);

if (failed) process.exit(1);
