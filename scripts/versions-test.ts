// Checks of the prints of one card put together.
// Run: npx tsx scripts/versions-test.ts
import { byNumber, cardFromDetail } from '../src/data/tcgdex';
import { faceOf, groupVersions, playKey, unreadTwins } from '../src/features/cards/versions';
import type { Card } from '../src/types';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const card = (id: string, name: string, more: Partial<Card> = {}): Card => ({ id, name, setId: id.split('-')[0], setCode: id.split('-')[0], number: id.split('-')[1], ...more });
const mon = (id: string, moves: string, hp = 70) => card(id, 'Pikachu', { category: 'Pokemon', hp, moves });
const first = (_: string, prints: Card[]) => prints[0];
const ids = (cards: Card[]) => groupVersions(cards, first).map((g) => g.prints.map((c) => c.id));

eq('the same text is one card, another text is another', ids([mon('a-1', 'thunder 50'), mon('b-1', 'thunder 50'), mon('c-1', 'thunder 30'), mon('d-1', 'thunder 50', 60)]), [['a-1', 'b-1'], ['c-1'], ['d-1']]);
eq('a Trainer goes by its name', ids([card('a-2', 'Ultra Ball', { category: 'Trainer' }), card('b-2', 'Ultra Ball', { category: 'Trainer' }), card('b-3', 'Nest Ball', { category: 'Trainer' })]), [['a-2', 'b-2'], ['b-3']]);
eq('basic Energy under both names', ids([card('a-4', 'Darkness Energy', { category: 'Energy' }), card('b-4', 'Basic Darkness Energy', { category: 'Energy' })]), [['a-4', 'b-4']]);
eq('an unread print goes with its own expansion only', ids([mon('a-1', 'thunder 50'), card('a-9', 'Pikachu'), card('b-9', 'Pikachu')]), [['a-1', 'a-9'], ['b-9']]);
eq('cards of an Asian database stand alone', ids([card('x-1', 'ピカチュウ', { db: 'ja' }), card('x-2', 'ピカチュウ', { db: 'ja' })]), [['x-1'], ['x-2']]);
eq('a foil print goes with its card', ids([mon('a-1', 'thunder 50'), { ...mon('a-1', 'thunder 50'), id: 'a-1~reverse', origin: 'a-1', foil: 'reverse' }]), [['a-1', 'a-1~reverse']]);
eq('only the unread cards that share a name are read', unreadTwins([mon('a-1', 'x'), card('b-9', 'Pikachu'), card('b-8', 'Raichu')]).map((c) => c.id), ['b-9']);
const prints = [mon('a-1', 'x'), mon('b-1', 'x'), mon('c-1', 'x')];
const n = (o: Record<string, number>) => (id: string) => o[id] ?? 0;
eq('the first print when there is nothing to choose by', faceOf(prints, undefined, n({}), n({})).id, 'a-1');
eq('the print there are most copies of', faceOf(prints, undefined, n({}), n({ 'b-1': 1, 'c-1': 3 })).id, 'c-1');
eq('the print in the deck comes before', faceOf(prints, undefined, n({ 'b-1': 1 }), n({ 'c-1': 3 })).id, 'b-1');
eq('the one picked by hand comes first', faceOf(prints, 'a-1', n({ 'b-1': 1 }), n({ 'c-1': 3 })).id, 'a-1');
const read = (damage: string | number) => playKey(cardFromDetail({ id: 'a-1', localId: '1', name: 'Pikachu', category: 'Pokemon', hp: 70, attacks: [{ name: 'Thunder', damage }], set: { id: 'a', name: 'A' } }, 'A'));
eq('the damage reads the same however it is written', read('50+') === read(50), true);
eq('another damage is another card', read(50) === read(60), false);

eq('many prints of a name in one expansion wait to be read', ids(Array.from({ length: 5 }, (_, i) => card(`c-${i}`, 'Pikachu'))).length, 5);
eq('the numbers of a set in order', ['TG02', '10', '2', '100', '10a', 'TG01'].sort(byNumber), ['2', '10', '10a', '100', 'TG01', 'TG02']);

if (failed) process.exit(1);
