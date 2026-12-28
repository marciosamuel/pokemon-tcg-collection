// Checks of the card filters: `npx tsx scripts/filters-test.ts`.
import type { Card } from '../src/types';
import { filterParams, inStandard, isBasicEnergy, isEx, isMega, noCardFilters, passes, rarityOf, readsCards } from '../src/features/cards/cardFilters';
import { extraFoils, foilCard, ligaFinish, onlyFoil, splitFoilCopies, withFoils } from '../src/features/cards/finishes';

let failed = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const base = { setId: 'me05', setCode: 'DLR', number: '1' };
const brief: Card = { ...base, id: 'a', name: 'Hydreigon ex' };
const hydreigon: Card = { ...brief, category: 'Pokemon', types: ['Dragon'], stage: 'Stage2', costs: ['Psychic', 'Darkness'], ability: false, retreat: 3, weak: ['Fighting'], hp: 160, regulationMark: 'J', detailed: true };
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
const umbreon: Card = { ...base, id: 'u', name: 'Umbreon', category: 'Pokemon', types: ['Darkness'], stage: 'Stage1', costs: ['Darkness'], ability: true, retreat: 0, weak: ['Grass'], hp: 110, rarity: 'Illustration rare', detailed: true };
const heavy: Card = { ...hydreigon, retreat: 5, rarity: 'Double rare' };
const before: Card = { ...hydreigon, retreat: undefined };
check('a card saved without how it plays is read again', [passes(before, f({ ability: 'with' })), passes(before, f({ retreats: [3] })), passes(before, f({ costs: ['Psychic'] }))], [undefined, undefined, undefined]);
check('ability', [passes(umbreon, f({ ability: 'with' })), passes(umbreon, f({ ability: 'without' })), passes(heavy, f({ ability: 'without' }))], [true, false, true]);
check('retreat, with "4 or more"', [passes(umbreon, f({ retreats: [0] })), passes(umbreon, f({ retreats: [1, 2] })), passes(heavy, f({ retreats: [4] })), passes(heavy, f({ retreats: [3] }))], [true, false, true, false]);
check('weakness', [passes(heavy, f({ weak: ['Fighting'] })), passes(umbreon, f({ weak: ['Fighting'] }))], [true, false]);
check('HP ranges', [passes(umbreon, f({ hp: ['mid'] })), passes(umbreon, f({ hp: ['low', 'top'] })), passes(heavy, f({ hp: ['high'] }))], [true, false, true]);
check('rarity by group', [rarityOf('Special illustration rare'), rarityOf('Illustration Rare'), rarityOf('Mega Hyper Rare'), rarityOf('Uncommon'), rarityOf('Common'), rarityOf('Rare Holo'), rarityOf('ACE SPEC Rare'), rarityOf('Shiny Ultra Rare'), rarityOf(undefined)], ['special', 'illustration', 'hyper', 'uncommon', 'common', 'rare', 'ace', 'shiny', undefined]);
check('rarity as a filter', [passes(umbreon, f({ rarities: ['illustration'] })), passes(umbreon, f({ rarities: ['special', 'double'] })), passes(brief, f({ rarities: ['double'] }))], [true, false, undefined]);
const boss: Card = { ...ball, id: 'e', name: "Boss's Orders", trainerType: 'Supporter' };
const tool: Card = { ...ball, id: 'g', name: "Hero's Cape", trainerType: 'Tool' };
check('kind of Trainer', [passes(boss, f({ trainers: ['supporter'] })), passes(boss, f({ trainers: ['item', 'tool'] })), passes(tool, f({ trainers: ['tool'] })), passes(hydreigon, f({ trainers: ['item'] }))], [true, false, true, false]);
check('kind of Energy', [passes(energy, f({ energies: ['basic'] })), passes(special, f({ energies: ['basic'] })), passes(special, f({ energies: ['special'] })), passes(ball, f({ energies: ['basic'] }))], [true, false, true, false]);
check('which filters wait for the card', [readsCards(f({ types: ['Water'], trainers: ['item'] })), readsCards(f({ ability: 'with' })), readsCards(f({ rarities: ['rare'] })), readsCards(f({ retreats: [0] }))], [false, true, true, true]);
check('rough cuts for the database', filterParams(f({ ability: 'with', hp: ['high'], rarities: ['illustration', 'special'] })), 'category=Pokemon&rarity=illustration%20rare%7Cspecial%20illustration&abilities=notnull%3A&hp=gte%3A121');
check('retreat and weakness are not asked to the database', filterParams(f({ retreats: [2], weak: ['Fire'], ability: 'without' })), 'category=Pokemon');
check('Trainer and Energy kinds for the database', [filterParams(f({ trainers: ['item', 'tool'] })), filterParams(f({ energies: ['basic'] })), filterParams(f({ energies: ['basic', 'special'] })), filterParams(f({ hp: ['low'] }))], ['category=Trainer&trainerType=item%7Ctool', 'category=Energy&energyType=not%3Aspecial', 'category=Energy', 'category=Pokemon&hp=lte%3A70']);
check('basic Energy is never counted', [isBasicEnergy(energy), isBasicEnergy({ name: 'Darkness Energy' }), isBasicEnergy(special), isBasicEnergy({ name: 'Bubbly Water Energy', category: 'Energy', energyType: 'Special' }), isBasicEnergy(hydreigon), isBasicEnergy(undefined)], [true, true, false, false, false, false]);
// Foil and reverse foil prints are cards of their own.
const inkay = { id: 'me01-10', name: 'Inkay', setId: 'me01', setCode: 'MEG', number: '10', variants: { normal: true, holo: false, reverse: true } } as Card;
const exOnly = { id: 'me01-20', name: 'Mega Malamar ex', setId: 'me01', setCode: 'MEG', number: '20', variants: { normal: false, holo: true, reverse: false } } as Card;
const all3 = { ...inkay, id: 'me01-30', variants: { normal: true, holo: true, reverse: true } } as Card;
check('finishes beside the card', [extraFoils(inkay), extraFoils(exOnly), extraFoils(all3), extraFoils({ ...inkay, variants: undefined })], [['reverse'], [], ['holo', 'reverse'], []]);
check('a list with every print', withFoils([inkay, exOnly]).map((c) => c.id), ['me01-10', 'me01-10~reverse', 'me01-20']);
check('the print points to its card', [foilCard(inkay, 'reverse').origin, foilCard(inkay, 'reverse').foil, extraFoils(foilCard(inkay, 'reverse'))], ['me01-10', 'reverse', []]);
const moved = splitFoilCopies(
  { 'me01-10|PT': { cardId: 'me01-10', lang: 'PT', qty: 3, foil: 0, reverse: 1, trade: 2 }, 'me01-20|EN': { cardId: 'me01-20', lang: 'EN', qty: 1, foil: 1, trade: 0 }, 'me01-30|PT': { cardId: 'me01-30', lang: 'PT', qty: 2, foil: 2, trade: 0 } },
  { 'me01-10': inkay, 'me01-20': exOnly, 'me01-30': all3 },
);
check('foil copies of 1.32 go to the card of their finish', moved && Object.values(moved.owned).map((o) => `${o.cardId} ${o.lang} ${o.qty} ${o.trade}${o.foil || o.reverse ? ' left' : ''}`).sort(), ['me01-10 PT 2 2', 'me01-10~reverse PT 1 0', 'me01-20 EN 1 0', 'me01-30~holo PT 2 0']);
check('nothing to move', splitFoilCopies({ 'a|PT': { cardId: 'a', lang: 'PT', qty: 2, trade: 0 } }, {}), null);
check('basic Energy in foil is counted', isBasicEnergy(foilCard(energy as Card, 'holo')), false);

// Scarlet & Violet and Mega Evolution go by the rarity, whatever the database says.
const rare = { id: 'me03-5', name: 'Serperior', setId: 'me03', setCode: 'POR', number: '5', rarity: 'Rare', variants: { normal: true, holo: false, reverse: true } } as Card;
check('a Rare of Mega Evolution is foil and reverse foil', [extraFoils(rare), onlyFoil(rare)], [['reverse'], true]);
check('an Uncommon is normal and reverse foil', extraFoils({ ...rare, rarity: 'Uncommon' }), ['reverse']);
check('a Double Rare is only foil', [extraFoils({ ...rare, rarity: 'Double rare' }), onlyFoil({ ...rare, rarity: 'Double rare' })], [[], true]);
// Liga keeps normal and foil prices: with no normal print, its normal is the foil and its foil the reverse.
check('Liga finish of a Rare', [ligaFinish(rare), ligaFinish(foilCard(rare, 'reverse'))], ['normal', 'foil']);
check('Liga finish of a Double Rare', ligaFinish({ ...rare, rarity: 'Double rare' }), 'normal');
check('Liga finish of a Common', [ligaFinish({ ...rare, rarity: 'Common' }), ligaFinish(foilCard({ ...rare, rarity: 'Common' }, 'reverse'))], ['normal', 'foil']);
check('Liga finish with three prints', [ligaFinish({ ...rare, setId: 'swsh3', variants: { normal: true, holo: true, reverse: true } }), ligaFinish(foilCard({ ...rare, setId: 'swsh3', variants: { normal: true, holo: true, reverse: true } }, 'reverse'))], ['normal', undefined]);
check('older sets go by the database', extraFoils({ ...rare, setId: 'swsh3' }), ['reverse']);

if (failed) process.exit(1);
