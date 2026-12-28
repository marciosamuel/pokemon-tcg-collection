// Checks of the names Liga Pokémon is asked for and of the numberings kept per card.
// Run: npx tsx scripts/liga-test.ts
import type { Owned } from '../src/types';
import { isEnergySet, isPromoSet, ligaName, ligaNumber, ligaShoppingList } from '../src/lib/format';
import { strayPrints } from '../src/features/cards/prints';
import { readFileSync } from 'node:fs';
import { ligaPageToKeep, ligaSummary, offerLang, priceFor, pricesFor, quoteNote, sameLigaPage } from '../src/features/quotes/ligaPage';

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

if (failed) process.exit(1);
