// Checks of the names Liga Pokémon is asked for and of the numberings kept per card.
// Run: npx tsx scripts/liga-test.ts
import type { Card, CardState, Owned } from '../src/types';
import { isEnergySet, isPromoSet, ligaName, ligaNumber, ligaShoppingList } from '../src/lib/format';
import { databaseEnergyName, energiesNamed, energyNameIn, ligaEnergyName } from '../src/lib/energyNames';
import { strayPrints } from '../src/features/cards/prints';
import { readFileSync } from 'node:fs';
import { dataPrices, isExact, isHumanCheck, listedPage, type PageData, ligaPageToKeep, ligaSummary, offerLang, otherCard, priceFor, pricesFor, quoteNote, sameLigaPage } from '../src/features/quotes/ligaPage';
import { ligaEdition, readsAlone , otherPadding, prizeNumbering } from '../src/features/quotes/edition';
import { finishSiblings, foilCard, ligaFinish } from '../src/features/cards/finishes';
import { AUTO_MANY, autoQueue, quoteQueue, type QuoteScope } from '../src/features/quotes/queue';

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
eq('the type of a special energy is a letter', ligaName({ name: 'Bubbly Water Energy', number: '132' }, 103), 'Bubbly W Energy (132/103)');
eq(
  'energies as the store writes them in English',
  ['Magnetic Metal Energy', 'Voltaic Lightning Energy', 'Nitro Fire Energy', 'Spiky Energy', 'Double Colorless Energy', 'Dark Metal Energy', "Team Rocket's Energy", 'Metal Energy', 'Energy Switch'].map(ligaEnergyName),
  ['Magnetic M Energy', 'Voltaic L Energy', 'Nitro Fire Energy', 'Spike Energy', 'Double Colorless Energy', 'Dark Metal Energy', "Team Rocket's Energy", 'Metal Energy', 'Energy Switch'],
);
eq(
  'energies as the store writes them in Portuguese',
  ['Magnetic Metal Energy', 'Basic Metal Energy', 'Shadowy Darkness Energy', 'Voltaic Lightning Energy', 'Nitro Fire Energy', 'Spiky Energy', 'Energy Switch', 'Murkrow'].map((n) => energyNameIn('PT', n)),
  ['Energia M Magnética', 'Energia de Metal', 'Energia E Sombria', 'Energia E Voltaica', 'Energia F Nitro', 'Energia Espinhosa', undefined, undefined],
);
eq('another language keeps the name of the database', energyNameIn('ES', 'Magnetic Metal Energy'), undefined);
eq(
  'names of the store back to the ones of the database',
  ['Magnetic M Energy', 'Energia M Magnética', 'Energia E Voltaica', 'Nitro F Energy', 'energia de raio', 'Spike Energy', 'Unit Energy LPM', 'Basic Water Energy', 'Murkrow'].map(databaseEnergyName),
  ['Magnetic Metal Energy', 'Magnetic Metal Energy', 'Voltaic Lightning Energy', 'Nitro Fire Energy', 'Lightning Energy', 'Spiky Energy', 'Unit Energy LPM', 'Basic Water Energy', 'Murkrow'],
);
eq('an energy typed by its name at the store', energiesNamed('energia m magnetica').map(databaseEnergyName), ['Magnetic Metal Energy']);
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

// The offers of a card page: condition and finish written in each row.
const page = 'Menor R$ 1,00 Médio R$ 3,00 Maior R$ 20,00 Lojas Loja A NM Português 2 unid. R$ 2,50 Loja B SP Português 1 unid. R$ 1,00 Loja C NM Português Foil 1 unid. R$ 9,00 Loja D NM Inglês Reverse Foil 3 unid. R$ 4,00 Loja E SP Português Foil 1 unid. R$ 7,00';
eq('normal copies leave the foil ones out', ligaSummary(page), { min: 1, byCond: { NM: 2.5, SP: 1 } });
eq('foil copies', ligaSummary(page, 'holo'), { min: 7, byCond: { NM: 9, SP: 7 } });
eq('reverse foil copies', ligaSummary(page, 'reverse'), { min: 4, byCond: { NM: 4 } });
const plainPage = 'Menor R$ 1,90 Médio R$ 3,10 Maior R$ 9,90 Lojas Toca do Corvo SP 2 unid. R$ 1,90 Covil Sombrio NM 1 unid. R$ 2,40';
eq('a page that names no finish is of the card', ligaSummary(plainPage), { min: 1.9, avg: 3.1, max: 9.9, byCond: { SP: 1.9, NM: 2.4 } });
eq('a reverse foil is not read from such a page', ligaSummary(plainPage, 'reverse'), null);
// The card page as it was in December 2026: a range per finish, then offers ending in "Comprar",
// most of them with the price drawn as a picture (no price in the text).
const offer = (cond: string, finish: string, prices: string[]) =>
  `R\n#006\nEquilíbrio Perfeito\n${cond}\n${finish ? `${finish}\n` : ''}${prices.length ? prices.map((x) => `R$ ${x}\n`).join('') : 'R$\n \n \n'}de\n \nComprar\n`;
const cardPage =
  'Serperior (006/088)\nNM\nLISTA\nDE COMPRAS\nPreço Médio\nVer Mais\nN\nR$ 0,22\nR$ 0,45\nR$ 3,00\nF\nR$ 0,20\nR$ 0,94\nR$ 3,00\n' +
  'Vendas nos Últimos 3 meses\nVer Mais\nR$ 0,20\nR$ 0,76\nR$ 4,90\nMarketplace\nFiltros\nLojas Vendendo\n' +
  offer('NM', 'Foil', []) + offer('NM', '', ['0,26', '0,22']) + offer('NM', 'Reverse Foil', []) + offer('NM', 'Foil', ['0,30', '0,26']) +
  offer('SP', '', ['0,15']) + offer('NM', 'Foil', ['0,35', '0,32']) + 'VER MAIS\nINSTITUCIONAL\n';
eq('card page, normal copies', ligaSummary(cardPage), { min: 0.22, avg: 0.45, max: 3, byCond: { NM: 0.22, SP: 0.15 } });
eq('card page, foil copies', ligaSummary(cardPage, 'holo'), { min: 0.2, avg: 0.94, max: 3, byCond: { NM: 0.26 } });
eq('card page, any foil copy (the reverse of a card with no normal print)', ligaSummary(cardPage + offer('NM', 'Reverse Foil', ['0,18'])), { min: 0.22, avg: 0.45, max: 3, byCond: { NM: 0.22, SP: 0.15 } });
eq('card page, foil slot takes reverse offers too', ligaSummary(cardPage + offer('NM', 'Reverse Foil', ['0,18']), 'foil'), { min: 0.2, avg: 0.94, max: 3, byCond: { NM: 0.18 } });
eq('a page with Poké Ball foils leaves foils by hand', ligaSummary(cardPage + offer('NM', 'Poké Ball Foil', []), 'foil'), null);
eq('and still reads the normal print', ligaSummary(cardPage + offer('NM', 'Poké Ball Foil', [])), { min: 0.22, avg: 0.45, max: 3, byCond: { NM: 0.22, SP: 0.15 } });
eq('card page without a reverse foil price', ligaSummary(cardPage, 'reverse'), null);
eq('card page: only the prices of the finish', pricesFor(cardPage, 'holo').map((x) => `${x.label ?? x.cond} ${x.value}`), ['Menor 0.2', 'Médio 0.94', 'Maior 3', 'NM 0.26', 'NM 0.32']);
eq('the price of the condition asked for', priceFor({ byCond: { NM: 2.4, SP: 1.9 }, min: 1.9 }, 'NM'), { brl: 2.4, cond: 'NM' });
eq('with no offer in it, a better condition', priceFor({ byCond: { M: 5, SP: 1.9 }, min: 1.9 }, 'NM'), { brl: 5, cond: 'M' });
eq('only worse conditions: the lowest of the page', priceFor({ byCond: { SP: 1.9 }, min: 1.9 }, 'NM'), { brl: 1.9, cond: undefined });

// The page of Bronzong PBL 064 as a buyer copied it on 2026-12-28: ranges "N" and "RF", sixteen
// near mint offers from the lowest price up, thirteen of them with the price as a picture.
const bronzong = readFileSync(new URL('./fixtures/liga-bronzong-pbl-064.txt', import.meta.url), 'utf8');
eq('real page, normal copy', ligaSummary(bronzong), { min: 0.05, avg: 0.51, max: 2, byCond: { NM: 0.11 } });
eq('real page, the reverse foil goes by the "RF" range', ligaSummary(bronzong, 'foil'), { min: 0.19, avg: 1.08, max: 4.9, byCond: {} });
eq('real page, the same asked as reverse', ligaSummary(bronzong, 'reverse'), { min: 0.19, avg: 1.08, max: 4.9, byCond: {} });
eq('real page, prices to pick by hand leave the estimates out', pricesFor(bronzong, 'normal').map((x) => `${x.label ?? x.cond} ${x.value}`), ['Menor 0.05', 'Médio 0.51', 'Maior 2', 'NM 0.11', 'NM 0.14', 'NM 0.16']);
eq('real page, prices of the reverse foil to pick by hand', pricesFor(bronzong, 'foil').map((x) => `${x.label} ${x.value}`), ['Menor 0.19', 'Médio 1.08', 'Maior 4.9']);

// The language of each offer comes apart from the text, one entry per offer.
eq('language by the title of the flag', [offerLang('Loja X | Português | img:/img/flags/br.png'), offerLang('Inglês'), offerLang('Italiano | class:flag it')], ['PT', 'EN', 'IT']);
eq('language by the code of the flag', [offerLang('img:/arquivos/img/flags/us.png'), offerLang('class:flag flag-br'), offerLang('img:/lojas/brasil-it.png'), offerLang('class:lang-jp')], ['EN', 'PT', undefined, 'JP']);
eq('no language, or two, is no language', [offerLang('Loja X | img:/logo.png'), offerLang('Português | Inglês'), offerLang('')], [undefined, undefined, undefined]);
// Offers 1 to 3 in Italian, the written 0,11 in English, the rest in Portuguese.
const flags = bronzong.split(/^Comprar$/m).slice(0, -1).map((_, i) => (i < 3 ? 'Italiano' : i === 3 ? 'Inglês' : 'Português'));
eq('only offers in the language of the copy', ligaSummary(bronzong, 'normal', { lang: 'PT', offers: flags }), { min: 0.05, avg: 0.51, max: 2, byCond: { NM: 0.14 }, lang: 'PT' });
eq('an offer with its price in a picture costs at most the next written one', ligaSummary(bronzong, 'normal', { lang: 'IT', offers: flags }), { min: 0.05, avg: 0.51, max: 2, byCond: { NM: 0.11 }, lang: 'IT', about: ['NM'] });
eq('no offer in the language: no price by condition', ligaSummary(bronzong, 'normal', { lang: 'JP', offers: flags }), { min: 0.05, avg: 0.51, max: 2, byCond: {}, lang: 'JP' });
eq('entries that do not match the offers are left aside', ligaSummary(bronzong, 'normal', { lang: 'PT', offers: flags.slice(1) }), { min: 0.05, avg: 0.51, max: 2, byCond: { NM: 0.11 } });
eq('note: exact offer', quoteNote({ cond: 'NM', lang: 'PT', byCond: { NM: 0.14 } }, 'NM'), 'Menor preço NM em português na Liga Pokémon');
eq('note: estimate', quoteNote({ cond: 'NM', lang: 'IT', about: ['NM'], byCond: { NM: 0.11 } }, 'NM'), 'Menor preço NM em italiano na Liga Pokémon · aproximado, o anúncio mostra o preço em imagem');
eq('note: better condition', quoteNote({ cond: 'SP', byCond: { SP: 1.9 } }, 'HP'), 'Sem anúncio HP na Liga · menor preço SP, estado melhor');
eq('note: no offer in the language', quoteNote({ lang: 'JP', byCond: {} }, 'NM'), 'Sem anúncio NM em japonês na Liga · menor preço em qualquer estado e idioma');
eq('note: a page with no offers read', quoteNote({ byCond: {} }, 'NM'), 'Menor preço na Liga Pokémon, em qualquer estado');

// The page priced on by hand is kept only when it is the page of one card at the store.
const cardUrl = 'https://www.ligapokemon.com.br/?view=cards/card&card=Iron%20Leaves%20ex%20(018%2F208)&ed=CSV9.5C&num=018';
eq('a card page is kept', ligaPageToKeep(cardUrl), cardUrl);
eq('a search is not kept', ligaPageToKeep('https://www.ligapokemon.com.br/?view=cards/search&card=018%2F208'), undefined);
eq('the front page is not kept', ligaPageToKeep('https://www.ligapokemon.com.br/'), undefined);
eq('another site is not kept', ligaPageToKeep('https://example.com/?view=cards/card&card=x'), undefined);
eq('nothing is not kept', ligaPageToKeep(undefined), undefined);
eq('same page, other encoding', sameLigaPage('https://www.ligapokemon.com.br/?view=cards/card&card=Pikachu+ex+(057/191)&num=057', 'https://www.ligapokemon.com.br/?view=cards/card&card=Pikachu%20ex%20(057%2F191)&num=057'), true);
eq('another edition is another page', sameLigaPage(cardUrl, cardUrl.replace('CSV9.5C', 'SV8a')), false);

// The title of a page tells which card it is of.
eq('the page of the card asked for', otherCard(bronzong, 'Bronzong (064/084)'), undefined);
eq('a page of another card', otherCard(bronzong, 'Bronzong (065/084)'), 'Bronzong (064/084)');
eq('same number and name, another size of the set', otherCard(bronzong, 'Bronzong (064/090)'), undefined);
eq('same number, another card of another set', otherCard(bronzong, 'Murkrow (064/128)'), 'Bronzong (064/084)');
eq('a name in Portuguese with the same numbering', otherCard('Talento do Lauro (139/131)\nPreço Médio\n', "Larry's Skill (139/131)"), undefined);
eq('a number with the letter a Prize Pack gives it', [otherCard('Magcargo do Ethan (036b/90)\nPreço Médio\n', "Ethan's Magcargo (036/90)"), otherCard('Conkeldurr (049a/90)\nPreço Médio\n', "Ethan's Magcargo (036/90)")], [undefined, 'Conkeldurr (049a/90)']);
eq('a promo and an energy', [otherCard('Zarude (88/∞)\nPreço Médio', 'Zarude (088/∞)'), otherCard('Water Energy (Mega Evolution) (MEE003/008)\nPreço Médio', 'Water Energy (Mega Evolution) (MEE003/008)')], [undefined, undefined]);
eq('a page that does not tell, or nothing to compare', [otherCard('Preço Médio\nN', 'Zarude (088/∞)'), otherCard(bronzong), otherCard('Just a moment...', 'Zarude (088/∞)')], [undefined, undefined, undefined]);

// What the queue goes through.
const DAY = 24 * 60 * 60 * 1000;
const now = 100 * DAY;
const mk = (id: string, more: object = {}) => ({ id, name: id, number: '1', setId: 'sv1', setCode: 'SVI', ...more }) as unknown as Card;
const deck = Object.fromEntries([mk('none'), mk('older'), mk('old'), mk('new'), mk('hand'), mk('linked'), mk('stamped', { stamp: 'Prize Pack' }), mk('want'), mk('lack')].map((c) => [c.id, c]));
const input = {
  cards: deck,
  owned: Object.fromEntries(['none', 'older', 'old', 'new', 'hand', 'linked', 'stamped'].map((id) => [id, own(id, 'PT')])),
  states: { want: { want: 1 }, new: { want: 1 } } as unknown as Record<string, CardState>,
  liga: { older: { brl: 1, at: now - 30 * DAY, auto: true }, old: { brl: 1, at: now - 8 * DAY, auto: true }, new: { brl: 1, at: now - DAY, auto: true }, hand: { brl: 1, at: now - 30 * DAY }, linked: { brl: 1, at: now - 20 * DAY }, stamped: { brl: 1, at: now - 30 * DAY, auto: true } },
  pages: { linked: 'https://x' },
  lacking: ['lack', 'old', 'new', 'gone'],
  now,
  alone: (c: Card) => !c.stamp,
};
const queued = (scope: QuoteScope) => quoteQueue(scope, input).map((c) => c.id);
eq('queue: owned with no quote', queued('missing'), ['none']);
eq('queue: old quotes, oldest first, a price picked by hand only with its page', queued('old'), ['older', 'linked', 'old']);
eq('queue: wanted', queued('want'), ['want']);
eq('queue: missing from the decks', queued('decks'), ['lack', 'old']);

// What the app quotes by itself: no quote first, then the old ones from the most valuable down.
const rich = { ...input, liga: { ...input.liga, old: { brl: 50, at: now - 8 * DAY, auto: true } } };
eq('by itself: missing, then old by value', autoQueue(rich, {}).map((c) => c.id), ['none', 'want', 'old', 'older', 'linked']);
eq('by itself: a card tried this week waits', autoQueue(rich, { none: now - DAY, want: now - 8 * DAY }).map((c) => c.id), ['want', 'old', 'older', 'linked']);
const many = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`m${i}`, mk(`m${i}`)]));
eq('by itself: a few at a time', autoQueue({ ...input, cards: many, owned: Object.fromEntries(Object.keys(many).map((id) => [id, own(id, 'PT')])) }, {}).length, AUTO_MANY);

// The finishes that share a page.
const common = mk('c', { rarity: 'Common' });
const all = { c: common };
eq('the reverse goes with the normal, both ways', [finishSiblings(common, all).map((c) => c.id), finishSiblings(foilCard(common, 'reverse'), all).map((c) => c.id)], [['c~reverse'], ['c']]);
eq('a stamped print goes alone', finishSiblings({ ...common, id: 's', origin: 'c', stamp: 'Prize Pack' }, all), []);

// Prize Pack prints: an edition of the store with its own page.
const prize = (series: string, more: object = {}) => mk('p', { stamp: series, origin: 'c', rarity: 'Common', ...more });
eq('the edition of a Prize Pack', [ligaEdition(prize('Prize Pack Series Three')), ligaEdition(prize('Prize Pack Series Ten')), ligaEdition(prize('30 anos')), ligaEdition(common)], ['PPPS3', 'PPPS10', undefined, undefined]);
const numbered = (series: string, number: string) => prizeNumbering(prize(series, { number }) as never);
eq('a Prize Pack is numbered by the size of its series', [numbered('Prize Pack Series Eight', '036'), numbered('Prize Pack Series Three', '79'), numbered('Prize Pack Series Six', '114'), numbered('Prize Pack Series Fifteen', '1')], ['(036/90)', '(079/163)', '(114/094)', undefined]);
const magcargo = "https://www.ligapokemon.com.br/?view=cards/card&card=Ethan's%20Magcargo%20(036%2F90)&num=036&ed=PPPS8";
eq('the size written the other way', [otherPadding(magcargo), otherPadding(magcargo.replace('90', '094')), otherPadding(magcargo.replace('90', '163')), otherPadding(magcargo.replace('PPPS8', 'DRI'))], [magcargo.replace('90', '090'), magcargo.replace('90', '94'), undefined, undefined]);
eq('its finish: plain, foil, and a card only printed in foil', [ligaFinish(prize('Prize Pack Series Three')), ligaFinish(prize('Prize Pack Series Three', { foil: 'holo' })), ligaFinish(prize('Prize Pack Series Three', { rarity: 'Double rare' }))], ['normal', 'foil-holo', 'only']);
eq('what the app reads alone', [readsAlone(common), readsAlone(prize('Prize Pack Series Three')), readsAlone(prize('30 anos'))], [true, true, false]);
const prizePage = `Play! Pokémon Prize Pack Series Three\n${cardPage}`;
eq('a Prize Pack is not priced by the regular page', ligaSummary(cardPage, 'normal', { prizePack: true }), null);
eq('and is by its own', ligaSummary(prizePage, 'normal', { prizePack: true })?.byCond, { NM: 0.22, SP: 0.15 });
const mixed = cardPage + offer('NM', '', ['0,10']).replace('Equilíbrio Perfeito', 'Play! Pokémon Prize Pack Series Three');
eq('stamped offers stay out of the regular card', ligaSummary(mixed, 'normal', { prizePack: false })?.byCond, { NM: 0.22, SP: 0.15 });

// A card of one finish is filed as normal or as foil.
const onlyFoilPage = 'Mew ex (232/091)\nPreço Médio\nF\nR$ 90,00\nR$ 99,00\nR$ 120,00\nLojas Vendendo\n' + offer('SP', 'Foil', ['80,00']) + offer('NM', 'Foil', ['95,00']);
eq('an ex filed as foil', ligaSummary(onlyFoilPage, 'only'), { min: 90, avg: 99, max: 120, byCond: { NM: 95, SP: 80 } });
eq('and one filed as normal keeps the foil offers out', ligaSummary(cardPage, 'only')?.byCond, { NM: 0.22, SP: 0.15 });
eq('exact or about', [isExact({ auto: true, cond: 'NM' }), isExact({ auto: true, cond: 'NM', about: ['NM'] }), isExact({ auto: true }), isExact({})], [true, false, false, true]);
eq(
  'the check of the store',
  [
    'www.ligapokemon.com.br\nPerforming security verification\nThis website uses a security service to protect against malicious bots. This page is displayed while the website verifies you are not a bot.',
    'Executando verificação de segurança\nEsta página é exibida enquanto o site verifica se você não é um bot.',
    'Just a moment...',
    cardPage,
    onlyFoilPage,
  ].map(isHumanCheck),
  [true, true, true, false, false],
);

// Real pages of 2026-12-31. The ranges are the ones their scripts list; the page itself shows only "N" and "F".
const sprigatito = readFileSync(new URL('./fixtures/liga-sprigatito-svi-013.txt', import.meta.url), 'utf8');
const langs = { '2': 'Inglês', '8': 'Português' };
const names = { '0': 'Normal', '2': 'Foil', '3': 'Reverse Foil', '7': 'Promo' };
const at = (x: string, q: number, v: number, l = 8, more: Partial<PageData['stock'][number]> = {}) => ({ x, q, v, l, ...more });
const sprigatitoData: PageData = {
  code: 'SV1', num: '013', names, langs,
  price: { '0': { p: '0.16', m: '1.12', g: '7.10' }, '3': { p: '0.75', m: '3.78', g: '7.00' }, '2': { p: '6.90', m: '9.98', g: '14.99' }, '7': { p: '10.00', m: '10.62', g: '14.99' } },
  stock: [at('0', 2, 0.16), at('0', 3, 0), at('0', 2, 0.43), at('3', 3, 0), at('0', 2, 0.95), at('3', 2, 0, 2), at('3', 2, 0), at('3', 2, 2.5), at('2', 2, 6.9), at('7', 2, 10)],
};
eq('the reverse foil goes by its own range, not by the one of the plain foil', ligaSummary(sprigatito, 'foil', { lang: 'PT', data: sprigatitoData }), { min: 0.75, avg: 3.78, max: 7, byCond: { NM: 2.5, SP: 0.75 }, lang: 'PT' });
eq('without the script, the page only has the other foil', ligaSummary(sprigatito, 'foil')?.min, 6.9);
eq('near mint in the language of the copy', ligaSummary(sprigatito, 'foil', { lang: 'EN', data: sprigatitoData })?.byCond, { NM: 2.5 });
eq('the normal print', ligaSummary(sprigatito, 'normal', { lang: 'PT', data: sprigatitoData })?.byCond, { NM: 0.16, SP: 0.43 });
eq('a graded copy and other extras are left out', dataPrices({ ...sprigatitoData, stock: [at('0', 2, 5, 8, { g: 1 }), at('7', 2, 10), at('0', 2, 12, 8, { s: 2 })] }).filter((x) => !x.label), []);
eq('no price is guessed from a list out of order', dataPrices({ ...sprigatitoData, stock: [at('0', 2, 5), at('0', 2, 0), at('0', 2, 1)] }).filter((x) => !x.label).map((x) => x.value), [5, 1]);
eq('a card with a Poké Ball foil keeps its foils by hand', ligaSummary(sprigatito, 'foil', { data: { ...sprigatitoData, names: { ...names, '7': 'Poke Ball Foil' } } }), null);
eq('a plain foil goes by its own range', ligaSummary(sprigatito, 'foil-holo', { data: sprigatitoData })?.min, 6.9);
const lileep: PageData = { ...sprigatitoData, price: { '0': { p: '45.00', m: '45.00', g: '45.00' }, '2': { p: '24.90', m: '40.34', g: '59.99' } }, stock: [at('2', 3, 24.9), at('2', 2, 31.41), at('2', 2, 40), at('0', 2, 45)] };
eq('a card only in foil does not go by one offer filed as normal', ligaSummary(sprigatito, 'only', { lang: 'PT', data: lileep })?.byCond, { NM: 31.41, SP: 24.9 });
eq('and one most stores file as normal goes by it', ligaSummary(sprigatito, 'only', { lang: 'PT', data: { ...lileep, stock: [at('0', 2, 45), at('0', 2, 46), at('2', 2, 50)] } })?.byCond, { NM: 45 });
eq('to pick by hand, each price says its print', [...new Set(pricesFor(sprigatito, undefined, undefined, sprigatitoData).map((x) => x.finish))], ['normal', 'holo', 'reverse']);

const weedle = readFileSync(new URL('./fixtures/liga-list-weedle-001.txt', import.meta.url), 'utf8');
const card = 'https://www.ligapokemon.com.br/?view=cards/card&card=Weedle%20(001%2F086)&num=001';
const link = (ed: string, name: string) => ({ u: `https://www.ligapokemon.com.br/?view=cards/card&card=Weedle%20(001%2F086)&ed=${ed}&num=001`, t: `Weedle\n(001/086)\n${name}\nR$ 1,00` });
const both = [link('HRT', 'Holon Research Tower'), link('CRI', 'Chaos Rising')];
const chaos = { name: 'Chaos Rising', code: 'CRI' };
eq('the edition of the card in a list with two', listedPage(weedle, both, card, 'Weedle (001/086)', chaos), both[1].u);
eq('a list whose addresses were not read goes by the code', listedPage(weedle, [], card, 'Weedle (001/086)', chaos), `${card}&ed=CRI`);
eq('an edition that is not in the list is not guessed', listedPage(weedle, both, card, 'Weedle (001/086)', { name: 'Perfect Order', code: 'POR' }), undefined);
eq('another card of the list is not taken', listedPage(weedle, both, card, 'Kakuna (002/086)', chaos), undefined);
eq('the page of a card is no list', listedPage(sprigatito, both, card, 'Weedle (001/086)', chaos), undefined);

if (failed) process.exit(1);
