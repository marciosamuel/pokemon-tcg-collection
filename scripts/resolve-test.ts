// Checks that a list being imported tells "the database did not answer" from "there is no such card".
// Run: npx tsx scripts/resolve-test.ts
import { parseList } from '../src/features/import/parseList';
import { resolveAll } from '../src/features/import/resolve';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

// A small database. XY and FCO are codes only the reading of every set finds; "xy1" and "g1" both have an Umbreon-EX.
const sets = [
  { id: 'me05', name: 'Delta Reign', code: 'DLR', cards: [['60', 'Inkay'], ['62', 'Sableye']] },
  { id: 'xy1', name: 'XY', code: 'XY', cards: [['2', 'M Venusaur-EX']] },
  { id: 'xy10', name: 'Fates Collide', code: 'FCO', cards: [['55', 'Umbreon-EX']] },
  { id: 'g1', name: 'Another set', code: 'AAA', cards: [['55', 'Umbreon-EX']] },
];
const briefs = (s: (typeof sets)[number]) => s.cards.map(([n, name]) => ({ id: `${s.id}-${n}`, localId: n, name }));
const asked: string[] = [];
/** How many times each address (a piece of it) still fails, and how: 0 drops the connection, a number is the status. */
let faults: { at: string; times: number; status: number }[] = [];

globalThis.fetch = (async (input: string) => {
  const url = new URL(String(input));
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

  process.exit(failed ? 1 : 0);
}
void main();
