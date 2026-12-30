// Checks of the filter of the share screen: `npx tsx scripts/share-test.ts`.
import type { Card, CardState, Deck, UserList } from '../src/types';
import { noCardFilters } from '../src/features/cards/cardFilters';
import { noShareFilter, shareChoices, shareTest, speciesName, type ShareFilter } from '../src/features/share/shareFilter';

let failed = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const names = ['Mega Feraligatr ex', 'Dark Feraligatr', 'Feraligatr δ', "Rocket's Honchkrow", 'M Charizard-EX', 'Alolan Exeggutor V', 'Umbreon VMAX', 'Meganium', 'Exeggutor', 'Totodile'];
check('one Pokémon under its many names', names.map(speciesName), ['Feraligatr', 'Feraligatr', 'Feraligatr', 'Honchkrow', 'Charizard', 'Exeggutor', 'Umbreon', 'Meganium', 'Exeggutor', 'Totodile']);

const card = (id: string, name: string, more: Partial<Card> = {}): Card => ({ id, name, setId: 's1', setCode: 'AAA', number: '1', category: 'Pokemon', types: ['Water'], detailed: true, ...more });
const toto = card('t', 'Totodile');
const mega = card('m', 'Mega Feraligatr ex', { setId: 's2', setCode: 'BBB' });
const megaFoil = { ...mega, id: 'm+foil', origin: 'm', foil: 'holo' as const };
const otherToto = card('t2', 'Totodile', { setId: 's2', setCode: 'BBB' });
const ball = card('b', 'Ultra Ball', { category: 'Trainer', types: undefined });
const ball2 = { ...ball, id: 'b2', setId: 's2', setCode: 'BBB' };
const unread = card('u', 'Umbreon', { category: undefined, types: undefined, detailed: undefined });
const list = [toto, mega, megaFoil, otherToto, ball, ball2, unread];
const cards = Object.fromEntries(list.map((c) => [c.id, c]));
const st = (lists: string[]): CardState => ({ want: 1, lists, addedAt: 0 });
const states = { t: st(['fav']), m: st(['fav']), b: st([]) };
const decks = [{ id: 'd1', name: 'Gatr', cards: [{ cardId: 'm', qty: 2 }, { cardId: 'b', qty: 4 }] }, { id: 'd2', name: 'Vazio', cards: [] }] as unknown as Deck[];
const lists: UserList[] = [{ id: 'fav', name: 'Favoritos', color: '#fff' }, { id: 'ms', name: 'Master', color: '#fff', kind: 'master', setId: 's2' }];
const places = { decks, lists, states, cards };
const go = (f: Partial<ShareFilter>) => {
  const test = shareTest({ ...noShareFilter, ...f }, places);
  return list.filter((c) => test(c) === true).map((c) => c.id);
};

check('no filter lets everything go', go({}).length, list.length);
check('a deck: its card in any finish, and any print of its Trainers', go({ decks: ['d1'] }), ['m', 'm+foil', 'b', 'b2']);
check('a binder, with the finishes of its cards', go({ lists: ['fav'] }), ['t', 'm', 'm+foil']);
check('a master set is its expansion', go({ lists: ['ms'] }), ['m', 'm+foil', 't2', 'b2']);
check('deck or binder: any of them will do', go({ decks: ['d1'], lists: ['fav'] }), ['t', 'm', 'm+foil', 'b', 'b2']);
check('Pokémon', go({ pokemon: ['totodile'] }), ['t', 't2']);
check('groups narrow each other', go({ pokemon: ['totodile'], sets: ['s1'] }), ['t']);
check('type, leaving Trainers out', go({ card: { ...noCardFilters, types: ['Water'] } }), ['t', 'm', 'm+foil', 't2']);
check('a card not read yet is not decided', shareTest({ ...noShareFilter, pokemon: ['umbreon'] }, places)(unread), undefined);
const choices = shareChoices(list, places);
check('only decks with a card of the list are offered', choices.decks.map((c) => [c.label, c.count]), [['Gatr', 4]]);
check('Pokémon offered, most cards first', choices.pokemon.map((c) => [c.label, c.count]), [['Feraligatr', 2], ['Totodile', 2]]);

process.exit(failed ? 1 : 0);
