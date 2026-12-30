// Checks of the look a binder or deck file carries (color, cover, model, sleeves, page titles) and of the way back.
// Run: npx tsx scripts/listfile-test.ts
import type { Card, Deck, UserList } from '../src/types';
import { binderConfig, binderHeader, cardLine, configSummary, deckConfig, deckHeader, printMark } from '../src/features/import/listFile';
import { parseList } from '../src/features/import/parseList';
import { printOf } from '../src/features/import/resolve';
import { extraPrints, printLabel, secondReverse } from '../src/features/cards/finishes';
import { galleryImage, imageCandidates, ptcgioSet } from '../src/data/tcgdex';
import { pickTwin, twinCandidates } from '../src/data/twinImage';
import { pickImage, wikiTitles } from '../src/data/wikiImage';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const toto: Card = { id: 'me04-041', name: 'Totodile', setId: 'me04', setCode: 'ASC', number: '041', rarity: 'Common' };
const ex: Card = { id: 'me05-069', name: 'Mega Malamar ex', setId: 'me05', setCode: 'DLR', number: '069', rarity: 'Double rare' };

const file = [
  '# Fichário: Totodile e time dos sonhos',
  '# Bolsos: 3x3',
  '# Cor: #2f7fd8',
  '# Capa: Totodile ASC 41 (reverse)',
  '# Modelo: Vault X 9-Pocket Exo-Tec | #112233',
  '# Shield: Dragon Shield Perfect Fit',
  '# Um comentário solto: não é configuração',
  '',
  '# Página 1: Totodile, Neo e Expedition',
  '1 Totodile (80/111)',
  '(vago)',
  '# Página 2',
  '# Página 3: Croconaw',
  '1 Croconaw ASC 42',
].join('\n');
const { meta, lines } = parseList(file);
eq('the cards of the file are still read', lines.map((l) => l.blank ? 'vago' : l.name), ['Totodile', 'vago', 'Croconaw']);
eq('binder name and pockets', [meta.binder, meta.columns, meta.rows], ['Totodile e time dos sonhos', 3, 3]);
eq('color in capitals', meta.color, '#2F7FD8');
eq('cover is a card line with its print', [meta.cover?.name, meta.cover?.code, meta.cover?.number, meta.cover?.finish], ['Totodile', 'ASC', '41', 'reverse']);
eq('model with a color', meta.model, { name: 'Vault X 9-Pocket Exo-Tec', color: '#112233' });
eq('sleeves without a color', meta.sleeve, { name: 'Dragon Shield Perfect Fit' });
eq('page titles by position; a page without a title has none', meta.pages, { 0: 'Totodile, Neo e Expedition', 2: 'Croconaw' });
eq('summary of what the file brings', configSummary(meta), 'páginas de 3x3, cor, capa, modelo, shield e títulos de 2 páginas');

const prev: UserList = { id: 'a', name: 'x', color: '#000000', sleeve: { name: 'Old', color: '#D4283C' }, coverCardId: 'keep' };
eq('the patch of a binder keeps the color the sleeves had', binderConfig(meta, printOf(toto, { finish: 'reverse' }), prev), {
  columns: 3, pockets: 9, color: '#2F7FD8', coverCardId: 'me04-041~reverse', binder: { name: 'Vault X 9-Pocket Exo-Tec', color: '#112233' }, sleeve: { name: 'Dragon Shield Perfect Fit', color: '#D4283C' },
});
eq('a file that says nothing changes nothing', binderConfig(parseList('# Fichário: x\n1 Totodile ASC 41').meta, undefined, prev), {});
eq('a cover that was not found leaves the cover alone', 'coverCardId' in binderConfig(meta, null, prev), false);

const deckFile = '# Deck: Mega Malamar\n# Cor: #7A4A2B\n# Capa: Mega Malamar ex DLR 69\n# Capa 2: Totodile ASC 41\n# Estilo da capa: pokemon\n# Shield: Dragon Shield Matte | #0A0F1F\n# Deckbox: Ultimate Guard Boulder\n# Montado: não\n\nPokémon: 3\n3 Mega Malamar ex DLR 69';
const dm = parseList(deckFile).meta;
eq('deck config', deckConfig(dm, ex, toto), { color: '#7A4A2B', coverCardId: 'me05-069', coverCardId2: 'me04-041', coverStyle: 'pokemon', sleeve: { name: 'Dragon Shield Matte', color: '#0A0F1F' }, deckbox: { name: 'Ultimate Guard Boulder', color: '#0A0F1F' }, built: false });
eq('deck name', dm.deck, 'Mega Malamar');
eq('"Montado: sim"', parseList('# Deck: a\n# Montado: sim').meta.built, true);
eq('"Pronto: sim"', parseList('# Deck: a\n# Pronto: sim').meta.built, true);

// The way back: what the app writes, it reads the same.
eq('mark of a reverse', printMark(printOf(toto, { finish: 'reverse' })), ' (reverse)');
eq('mark of a stamp', printMark(printOf(toto, { stamp: '1st Edition' })), ' (selo: 1st Edition)');
eq('mark of a stamp in reverse', printMark(printOf(toto, { stamp: 'Reverse Friend Ball', finish: 'reverse' })), ' (selo: Reverse Friend Ball) (reverse)');
eq('a card printed only in foil has no mark', printMark(printOf(ex, { finish: 'holo' })), '');
for (const print of [{ finish: 'reverse' as const }, { finish: 'holo' as const }, { stamp: 'Prize Pack Series Nine' }, { stamp: 'Prize Pack Series Nine', finish: 'holo' as const }, { stamp: '1st Edition', finish: 'reverse' as const }]) {
  const card = printOf(toto, print);
  const back = parseList(cardLine(1, card)).lines[0];
  eq(`round trip of ${JSON.stringify(print)}`, printOf(toto, back).id, card.id);
}

const list: UserList = { id: 'b', name: 'Totodile', color: '#2F7FD8', columns: 3, pockets: 9, coverCardId: 'me04-041~reverse', binder: { name: 'Vault X', color: '#112233' } };
const cards = { 'me04-041~reverse': printOf(toto, { finish: 'reverse' }), 'me05-069': ex };
eq('binder header', binderHeader(list, cards), ['# Fichário: Totodile', '# Bolsos: 3x3', '# Cor: #2F7FD8', '# Capa: Totodile ASC 41 (reverse)', '# Modelo: Vault X | #112233']);
const back = parseList(binderHeader(list, cards).join('\n')).meta;
eq('binder header read back', binderConfig(back, cards['me04-041~reverse']), { columns: 3, pockets: 9, color: '#2F7FD8', coverCardId: 'me04-041~reverse', binder: { name: 'Vault X', color: '#112233' } });
const deck: Deck = { id: 'd', name: 'Malamar', color: '#7A4A2B', coverCardId: 'me05-069', coverStyle: 'pokemon', deckbox: { name: 'Boulder', color: '#D4283C' }, built: true, cards: [], createdAt: 0, updatedAt: 0 };
eq('deck header', deckHeader(deck, cards), ['# Deck: Malamar', '# Cor: #7A4A2B', '# Capa: Mega Malamar ex DLR 69', '# Estilo da capa: pokemon', '# Deckbox: Boulder | #D4283C', '# Pronto: sim']);

// Ascended Heroes: a Pokémon that is not an ex has two reverse foils, and a list names the second by its pattern.
const asc: Card = { ...toto, category: 'Pokemon' };
eq('prints of an Ascended Heroes Pokémon', extraPrints(asc).map((c) => `${c.id}|${printLabel(c)}`), ['me04-041~reverse|Reverse foil · padrão de Energia', 'me04-041~reverse2|Reverse foil · padrão de bola']);
eq('Team Rocket Pokémon get the R', secondReverse({ ...asc, name: "Team Rocket's Murkrow" })?.stamp, 'Reverse R');
eq('an ex has no second reverse', secondReverse({ ...ex, setCode: 'ASC', category: 'Pokemon' }), undefined);
eq('a Trainer has one reverse', extraPrints({ ...asc, category: 'Trainer' }).map((c) => c.id), ['me04-041~reverse']);
eq('another set has one reverse', extraPrints({ ...asc, setCode: 'DLR' }).map((c) => c.id), ['me04-041~reverse']);
const ball = printOf(asc, parseList('1 Totodile ASC 41 (selo: Reverse Friend Ball)').lines[0]);
eq('the pattern named in a list is the second reverse', [ball.id, ball.foil, printLabel(ball)], ['me04-041~reverse2', 'reverse', 'Reverse foil · Friend Ball']);
eq('and it is written back the same', cardLine(1, ball), '1 Totodile ASC 41 (selo: Reverse Friend Ball)');
eq('with "(reverse)" after it too', printOf(asc, parseList('1 Totodile ASC 41 (selo: Reverse Friend Ball) (reverse)').lines[0]).id, 'me04-041~reverse2');

// Pictures for the sets the card database has none of.
eq('McDonald\'s by the year of the set', imageCandidates({ setId: '2016xy', setName: "McDonald's Collection 2016", setCode: '', number: '5' }, 'high'), ['https://images.pokemontcg.io/mcd16/5_hires.png']);
eq('Trainer Gallery by the code of the set', imageCandidates({ setId: 'swsh11', setName: 'Lost Origin', setCode: 'LOR', number: 'TG04' }), ['https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/LOR/LOR_TG04_R_EN_SM.png', 'https://images.pokemontcg.io/swsh11tg/TG04.png']);
eq('Trainer Gallery by the id alone, large', imageCandidates({ setId: 'swsh9', setCode: '', number: 'TG10' }, 'high'), ['https://images.pokemontcg.io/swsh9tg/TG10_hires.png']);
eq('Galarian Gallery of Crown Zenith', galleryImage({ setCode: 'CRZ', number: 'GG1' }), 'https://images.pokemontcg.io/swsh12pt5gg/GG01.png');
eq('the picture of the database still comes first', imageCandidates({ image: 'https://assets.tcgdex.net/en/swsh/swsh11/TG19', setCode: 'LOR', number: 'TG19' })[0], 'https://assets.tcgdex.net/en/swsh/swsh11/TG19/low.webp');
eq('a gallery kept as a set of its own', imageCandidates({ setId: 'swsh9tg', setCode: 'BRS:TG', number: 'TG22' }, 'high'), ['https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/BRS/BRS_TG22_R_EN_LG.png', 'https://images.pokemontcg.io/swsh9tg/TG22_hires.png']);
eq('Galarian Gallery as a set of its own', imageCandidates({ setId: 'swsh12.5gg', setCode: 'CRZ:GG', number: 'GG16' }), ['https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/CRZ/CRZ_GG16_R_EN_SM.png', 'https://images.pokemontcg.io/swsh12pt5gg/GG16.png']);
eq('a gallery set by its id alone', [galleryImage({ setId: 'swsh12.5gg', setCode: 'SWSH12.5GG', number: 'GG16' }), galleryImage({ setId: 'swsh11tg', number: 'TG04' })], ['https://images.pokemontcg.io/swsh12pt5gg/GG16.png', 'https://images.pokemontcg.io/swsh11tg/TG04.png']);
eq('Team Magma vs Team Aqua is not Triumphant', imageCandidates({ image: 'https://assets.tcgdex.net/en/ex/ex4/93', setId: 'ex4', setName: 'Team Magma vs Team Aqua', setCode: 'TM', number: '093' }, 'low', 'webp', 'PT'), ['https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MA/MA_093_R_PT_SM.png', 'https://assets.tcgdex.net/pt/ex/ex4/93/low.webp', 'https://assets.tcgdex.net/pt-br/ex/ex4/93/low.webp', 'https://assets.tcgdex.net/en/ex/ex4/93/low.webp', 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MA/MA_093_R_EN_SM.png']);
eq('Triumphant keeps its code', imageCandidates({ setId: 'hgss4', setName: 'Triumphant', setCode: 'TM', number: '93' }), ['https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/TM/TM_093_R_EN_SM.png']);
{
  const d = (id: string, hp: number, image?: string) => ({ id, localId: '1', name: 'Totodile', category: 'Pokemon', hp, image, attacks: [{ name: 'Bite' }, { name: 'Shining Fang' }], set: { id: 's', name: 's' } }) as never;
  eq('twin candidates have a picture and are not the card', twinCandidates({ name: 'Totodile', id: 'tk-dp-m-8' }, [{ id: 'tk-dp-m-8', localId: '8', name: 'Totodile', image: 'x' }, { id: 'dp2-106', localId: '106', name: 'Totodile', image: 'https://a/dp2/106' }, { id: 'neo1-81', localId: '81', name: 'Totodile' }, { id: 'x-1', localId: '1', name: 'Dark Totodile', image: 'y' }]).map((b) => b.id), ['dp2-106']);
  eq('the twin plays the same', pickTwin(d('a', 50), [d('b', 60, 'https://a/b'), d('c', 50), d('e', 50, 'https://a/e')])?.id, 'e');
}
eq('no gallery outside those sets', [galleryImage({ setCode: 'DLR', number: 'TG04' }), galleryImage({ setCode: 'LOR', number: 'GG04' }), galleryImage({ setCode: 'LOR', number: '104' })], [undefined, undefined, undefined]);
eq('a list line with a gallery number', (({ name, code, number }) => [name, code, number])(parseList('1 Chandelure LOR TG04').lines[0]), ['Chandelure', 'LOR', 'TG04']);
eq('McDonald\'s by the id alone', ptcgioSet({ setId: '2021swsh' }), 'mcd21');
eq('EX Trainer Kit 2 Minun', ptcgioSet({ setId: 'tk-ex-m', setName: 'EX Trainer Kit 2 (Minun)' }), 'tk2b');
eq('an ordinary set has no extra folder', ptcgioSet({ setId: 'me05', setName: 'Delta Reign' }), undefined);
eq('wiki titles of a Trainer Kit card', wikiTitles({ name: 'Totodile', setName: 'HS Trainer Kit (Gyarados)', number: '01' }), ['Totodile (Gyarados Half Deck 1)', 'Totodile (HS Trainer Kit (Gyarados) 1)']);
eq('wiki titles of a McDonald\'s card', wikiTitles({ name: 'Totodile', setName: "McDonald's Collection 2021", number: '18' })[0], "Totodile (McDonald's Collection 2021 18)");
eq('wiki title of a promo', wikiTitles({ name: 'Feraligatr', setName: 'SVP Black Star Promos', setCode: 'SVP', number: '213' }), ['Feraligatr (SVP Promo 213)', 'Feraligatr (SVP Black Star Promos 213)']);
eq('wiki title of a promo numbered with letters', wikiTitles({ name: 'Pikachu', setName: 'SWSH Black Star Promos', number: 'SWSH020' })[0], 'Pikachu (SWSH Promo 20)');
eq('pictures to try for a promo', imageCandidates({ setId: 'svp', setName: 'SVP Black Star Promos', setCode: 'SVP', number: '213' }), ['https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/SVP/SVP_213_R_EN_SM.png', 'https://images.pokemontcg.io/svp/213.png']);
eq('no wiki title for an Asian card', wikiTitles({ name: 'x', setName: 'y', number: '1', db: 'ja' }), []);
eq('the wiki answer follows the redirect', pickImage(['Totodile (Gyarados Half Deck 1)'], { normalized: [], redirects: [{ from: 'Totodile (Gyarados Half Deck 1)', to: 'Totodile (HeartGold & SoulSilver 86)' }], pages: { 84598: { title: 'Totodile (HeartGold & SoulSilver 86)', thumbnail: { source: 'https://archives.bulbagarden.net/t.jpg' } } } }), 'https://archives.bulbagarden.net/t.jpg');
eq('a missing page gives nothing', pickImage(['A (B 1)'], { pages: { '-1': { title: 'A (B 1)' } } }), undefined);

// Only the color of an accessory: no name or model is needed.
const onlyColor = parseList('# Fichário: x\n# Modelo: #112233\n# Shield: #d4283c').meta;
eq('an accessory by its color alone', [onlyColor.model, onlyColor.sleeve], [{ name: '', color: '#112233' }, { name: '', color: '#D4283C' }]);
eq('the color changes and the name the binder had stays', binderConfig(onlyColor, undefined, prev).sleeve, { name: 'Old', color: '#D4283C' });
eq('written back as a color', binderHeader({ id: 'c', name: 'x', color: '#000000', sleeve: { name: '', color: '#D4283C' } }, {}), ['# Fichário: x', '# Bolsos: 3x3', '# Cor: #000000', '# Shield: #D4283C']);

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
