// Checks that a list being imported tells "the database did not answer" from "there is no such card".
// Run: npx tsx scripts/resolve-test.ts
import { parseList } from '../src/features/import/parseList';
import { namesAgree } from '../src/features/import/nameCheck';
import { choose, resolveAll } from '../src/features/import/resolve';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

// A small database. XY and FCO are codes only the reading of every set finds; "xy1" and "g1" both have an Umbreon-EX.
const sets = [
  { id: 'me05', name: 'Delta Reign', code: 'DLR', cards: [['60', 'Inkay'], ['62', 'Sableye'], ['70', 'Alolan Meowth'], ['71', 'Magnetic Metal Energy']] },
  { id: 'xy1', name: 'XY', code: 'XY', cards: [['2', 'M Venusaur-EX']] },
  { id: 'xy10', name: 'Fates Collide', code: 'FCO', cards: [['55', 'Umbreon-EX']] },
  // As in the database: the side set has the code of the main one and numbers of its own from 1.
  { id: '30th', name: '30th Celebration', code: '30C', cards: [['020', 'Palkia'], ['023', 'Pikachu'], ['024', 'Pikachu'], ['31', 'Pikachu']] },
  { id: '30th-c', name: '30th Celebration: Classic Collection', code: '30C', cards: [['001', 'Pikachu'], ['022', 'Palkia'], ['023', 'M Gardevoir EX'], ['024', 'Shining Celebi']] },
  { id: 'g1', name: 'Another set', code: 'AAA', cards: [['55', 'Umbreon-EX']] },
];
const briefs = (s: (typeof sets)[number]) => s.cards.map(([n, name]) => ({ id: `${s.id}-${n}`, localId: n, name }));
const asked: string[] = [];
/** How many times each address (a piece of it) still fails, and how: 0 drops the connection, a number is the status. */
let faults: { at: string; times: number; status: number }[] = [];

globalThis.fetch = (async (input: string) => {
  const url = new URL(String(input));
  // In Portuguese the database has one name of its own; the other languages have nothing.
  if (!url.pathname.startsWith('/v2/en')) {
    const pt = url.pathname === '/v2/pt/sets/me05';
    return new Response(JSON.stringify(pt ? { id: 'me05', cards: [{ id: 'me05-70', localId: '70', name: 'Meowth de Alola' }] } : {}), { status: pt ? 200 : 404 });
  }
  const path = decodeURIComponent(url.pathname.replace('/v2/en', '') + url.search);
  asked.push(path);
  await new Promise((r) => setTimeout(r, 1));
  const fault = faults.find((f) => f.times > 0 && path.includes(f.at));
  if (fault) {
    fault.times--;
    if (!fault.status) throw new TypeError('Network request failed');
    return new Response('{}', { status: fault.status });
  }
  const one = path.match(/^\/sets\/([^/?]+)$/)?.[1];
  let body: unknown;
  if (path === '/sets') body = sets.map((s) => ({ id: s.id, name: s.name, cardCount: { total: 100, official: 100 } }));
  else if (path.startsWith('/series/')) body = { sets: [] };
  else if (one) {
    const s = sets.find((x) => x.id === one);
    body = s && { id: s.id, name: s.name, abbreviation: { official: s.code }, cards: briefs(s) };
  } else if (path.startsWith('/cards?')) {
    const q = (url.searchParams.get('name') ?? '').replace('like:', '').toLowerCase();
    body = sets.flatMap(briefs).filter((c) => c.name.toLowerCase().includes(q));
  }
  return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
}) as typeof fetch;

const find = async (text: string) => (await resolveAll(parseList(text).lines, undefined, [1, 1])).map((r) => (r.card ? `${r.card.id}${r.approximate ? '≈' : ''}` : r.noAnswer ? 'no answer' : 'not found'));

async function main() {
  // The set that holds the card never answers: the other print with the same name must not take its place.
  faults = [{ at: '/sets/xy10', times: 99, status: 0 }];
  eq('no answer is not another print', await find('1 Umbreon-EX FCO 55\n1 M Venusaur-EX XY 2'), ['no answer', 'xy1-2']);

  // The connection is back: the code that was not read is read again, in the same session.
  faults = [];
  eq('found once the set answers', await find('1 Umbreon-EX FCO 55'), ['xy10-55']);

  faults = [{ at: 'like:Sableye', times: 1, status: 503 }, { at: 'like:Inkay', times: 2, status: 0 }];
  const steps: string[] = [];
  const out = await resolveAll(parseList('1 Sableye\n1 Inkay\n1 Nobody').lines, (d, t) => steps.push(`${d}/${t}`), [1, 1]);
  eq('asked again after a failure', out.map((r) => r.card?.id ?? null), ['me05-62', 'me05-60', null]);
  eq('each line counts once in the progress', steps, ['1/3', '2/3', '3/3']);
  eq('a card that does not exist is not "no answer"', !!out[2].noAnswer, false);

  faults = [{ at: 'like:Sableye', times: 99, status: 429 }];
  asked.length = 0;
  eq('still no answer after every round', await find('1 Sableye\n(vago)'), ['no answer', 'not found']);
  eq('three rounds and no more', asked.filter((p) => p.includes('Sableye')).length, 3);

  faults = [{ at: 'like:Sableye', times: 99, status: 0 }];
  const temp = (await resolveAll(parseList('1 Inkay DLR 60 (por enquanto: Sableye)').lines, undefined, [1, 1]))[0];
  eq('a stand-in with no answer is marked, and its card stays', [temp.card?.id, temp.temp, temp.tempNoAnswer], ['me05-60', null, true]);

  faults = [{ at: 'like:Poké', times: 99, status: 0 }];
  eq('the accented question left without an answer', await find('1 Poke Ball'), ['no answer']);

  // The name and the code of a line are of different cards.
  faults = [];
  const lines = async (text: string) => resolveAll(parseList(text).lines, undefined, [1, 1]);
  const [swap, unknown] = await lines('2 Sableye DLR 60 (reverse)\n1 Nobody DLR 60');
  eq('a swapped name is told, with both cards', [swap.card?.id, swap.mismatch?.byCode.card.id, swap.mismatch?.byName?.card.id], ['me05-60~reverse', 'me05-60~reverse', 'me05-62~reverse']);
  eq('a name of no card leaves only the one of the code', [unknown.mismatch?.byCode.card.id, unknown.mismatch?.byName], ['me05-60', undefined]);
  const other = choose(swap, swap.mismatch!.byName!);
  eq('the choice takes the place of the card', [other.card?.id, other.origin?.id, other.line.qty], ['me05-62~reverse', 'me05-62', 2]);
  eq('left out', choose(swap, null).card, null);
  const fine = await lines('1 Meowth de Alola DLR 70\n1 Meowth DLR 70\n1 Magnetic M Energy DLR 71\n1 Energia M Magnética DLR 71\n1 Venusaur EX XY 2');
  eq('names that are only written another way', fine.map((r) => [r.card?.id, !!r.mismatch]), [['me05-70', false], ['me05-70', false], ['me05-71', false], ['me05-71', false], ['xy1-2', false]]);

  // 30th Celebration: "CC" is the Classic Collection, and a plain number is the main set, which here is seen last.
  const cards = await lines('1 Pikachu 30C 23\n1 Pikachu 30C 024\n1 Pikachu 30C 31\n1 Pikachu 30C CC1\n1 Shining Celebi 30C CC6\n1 Palkia 30C 20\n1 Palkia LV.X 30C CC12');
  eq('30C with and without CC', cards.map((r) => `${r.card?.id} ${r.card?.setCode} ${r.card?.number}${r.mismatch ? ' !' : ''}`), [
    '30th-023 30C 023', '30th-024 30C 024', '30th-31 30C 31', '30th-c-001 30C CC1', '30th-c-024 30C CC6', '30th-020 30C 020', '30th-c-022 30C CC12',
  ]);
  const [off] = await lines('1 Pikachu 30C 20');
  eq('the card of the name goes by its own number', [off.card?.id, off.mismatch?.byName?.card.id, off.mismatch?.byName?.card.number], ['30th-020', '30th-023', '023']);

  const pairs = (list: [string, string][]) => list.filter(([a, b]) => namesAgree(a, b)).map(([a]) => a);
  const same: [string, string][] = [
    ['Mega Malamar ex', 'Malamar ex'], ['M Venusaur-EX', 'Venusaur EX'], ['Honchkrow LV.X', 'Honchkrow'], ["Boss’s Orders (Ghetsis)", "Boss's Orders (Cyrus)"],
    ["Rocket's Honchkrow", "Team Rocket's Honchkrow"], ['Poke Ball', 'Poké Ball'], ['Ho Oh', 'Ho-Oh'], ['Basic Fire Energy', 'Fire Energy'], ['N', 'N'], ['ワニノコ', 'Totodile'],
  ];
  eq('same card', pairs(same).length, same.length);
  eq('different cards', pairs([['Totodile', 'Clauncher'], ['Mew', 'Mewtwo'], ['Latias', 'Latios'], ['Ultra Ball', 'Poké Ball'], ['Mega Absol ex', 'Mega Gengar ex'], ['Fire Energy', 'Water Energy'], ['Switch', 'Energy Switch'], ['N', 'Iono']]), []);

  process.exit(failed ? 1 : 0);
}
void main();
