// Checks of the backup in Google Drive against a Drive made up here: npx tsx scripts/cloud-test.ts
import { driveClient, DriveError, type Copy } from '../src/features/cloud/drive';
import { readableDocs } from '../src/features/cloud/readable';
import type { PersistedData } from '../src/store';
import { spare, waitFor } from '../src/features/cloud/plan';

const eq = (what: string, a: unknown, b: unknown) => {
  const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
  if (x !== y) { console.log(`FAIL ${what}\n  got  ${x}\n  want ${y}`); process.exitCode = 1; } else console.log('ok ' + what);
};
type F = { id: string; name: string; mimeType: string; parents?: string[]; appProperties: Record<string, string>; createdTime: string; trashed: boolean; bytes?: Uint8Array };
const files: F[] = [];
let good = 'k1';
let tokens = ['k1'];
let down = false;
let full = false;
const calls: string[] = [];
const reply = (status: number, body: unknown, headers?: Record<string, string>) => new Response(body instanceof Uint8Array ? (body as unknown as BodyInit) : JSON.stringify(body), { status, headers });

const fake = (async (input: string, init: RequestInit = {}) => {
  const u = new URL(input);
  const method = init.method ?? 'GET';
  calls.push(`${method} ${u.pathname}`);
  if (down) throw new TypeError('Network request failed');
  if ((init.headers as Record<string, string>).Authorization !== `Bearer ${good}`) return reply(401, { error: { code: 401 } });
  const add = (meta: Partial<F>): F => {
    const f = { trashed: false, createdTime: new Date(Date.UTC(2027, 0, 1) + files.length * 1000).toISOString(), id: `f${files.length + 1}`, ...meta } as F;
    files.push(f);
    return f;
  };
  if (u.pathname === '/upload/drive/v3/files') return full ? reply(403, { error: { errors: [{ reason: 'storageQuotaExceeded' }] } }) : reply(200, {}, { location: `https://www.googleapis.com/session?meta=${encodeURIComponent(init.body as string)}` });
  if (u.pathname === '/session') return reply(200, { id: add({ ...JSON.parse(u.searchParams.get('meta')!), bytes: init.body as unknown as Uint8Array }).id });
  if (u.pathname === '/drive/v3/about') return reply(200, { user: { emailAddress: 'ash@example.com' } });
  if (u.pathname === '/drive/v3/files' && method === 'POST') return reply(200, { id: add(JSON.parse(init.body as string)).id });
  if (u.pathname === '/drive/v3/files') {
    const kind = u.searchParams.get('q')!.match(/value='([\w-]+)'/)![1];
    return reply(200, { files: files.filter((f) => !f.trashed && f.appProperties.pokedeck === kind).sort((a, b) => b.createdTime.localeCompare(a.createdTime)).map((f) => ({ ...f, size: String(f.bytes?.length ?? 0), bytes: undefined })) });
  }
  if (method === 'PATCH' && u.pathname.startsWith('/upload/')) { const f = files.find((x) => u.pathname.endsWith(`/${x.id}`))!; f.bytes = init.body as unknown as Uint8Array; return reply(200, { id: f.id }); }
  const f = files.find((x) => u.pathname === `/drive/v3/files/${x.id}`);
  if (!f) return reply(404, {});
  if (method === 'PATCH') { Object.assign(f, JSON.parse(init.body as string)); return reply(200, { id: f.id }); }
  return reply(200, f.bytes);
}) as unknown as typeof fetch;

const drive = driveClient({ fetch: fake, token: async () => tokens[0] ?? null, forget: async (t) => { tokens = tokens.filter((x) => x !== t); } });
const problem = async (work: Promise<unknown>) => work.then(() => 'none', (e) => (e instanceof DriveError ? e.problem : `not a DriveError: ${e}`));
const info = { cards: 312, decks: 6, binders: 3, phone: 'Moto', app: '3.2.0' };

const run = async () => {
  eq('the account is told', await drive.account(), 'ash@example.com');
  eq('an empty Drive has no copies', await drive.list(), []);
  const folder = await drive.folder();
  eq('the folder is made once', await drive.folder(), folder);
  const a = await drive.upload(folder, 'um.zip', new Uint8Array([1, 2, 3]), info);
  const b = await drive.upload(folder, 'dois.zip', new Uint8Array([4, 5]), { ...info, cards: 320 });
  eq('one folder is made, and both copies go in it', [files.filter((f) => f.mimeType.includes('folder')).length, files.slice(1).map((f) => f.parents)], [1, [['f1'], ['f1']]]);
  const copies = await drive.list();
  eq('the list has the newest first, with what each holds', copies.map((c) => [c.id, c.cards, c.decks, c.binders, c.phone, c.app, c.bytes]), [[b, 320, 6, 3, 'Moto', '3.2.0', 2], [a, 312, 6, 3, 'Moto', '3.2.0', 3]]);
  eq('a copy comes back as it went', Array.from(await drive.download(a)), [1, 2, 3]);
  await drive.discard(a);
  eq('a discarded copy goes to the bin, and leaves the list', [files.find((f) => f.id === a)!.trashed, (await drive.list()).map((c) => c.id)], [true, [b]]);

  await drive.write(folder, 'decks', 'decks.txt', 'um');
  await drive.write(folder, 'decks', 'decks.txt', 'dois');
  eq('a text is written over itself, in the folder, and is no copy to restore', [files.filter((f) => f.appProperties.pokedeck === 'text-decks').map((f) => [f.bytes, f.parents, f.mimeType]), (await drive.list()).length], [[['dois', ['f1'], 'text/plain']], 1]);

  good = 'k2'; tokens = ['k1', 'k2'];
  eq('a token that expired is forgotten and a new one is used', [(await drive.list()).length, tokens], [1, ['k2']]);
  good = 'k3'; tokens = ['x', 'y']; calls.length = 0;
  eq('two refused tokens ask the person to connect, with no more tries', [await problem(drive.list()), calls.length], ['auth', 2]);
  tokens = [];
  eq('so does having no token', await problem(drive.list()), 'auth');
  tokens = ['k3']; down = true;
  eq('no internet is told apart', await problem(drive.upload('f1', 'x.zip', new Uint8Array(1), info)), 'offline');
  down = false; full = true;
  eq('and a full Drive', await problem(drive.upload('f1', 'x.zip', new Uint8Array(1), info)), 'space');

  const MIN = 60_000, now = 1000 * MIN;
  const pace = { on: true, dirty: true };
  eq('off, or with nothing new, no copy is made', [waitFor({ ...pace, on: false }, now), waitFor({ ...pace, dirty: false }, now)], [undefined, undefined]);
  eq('the first copy is made right away', waitFor(pace, now), 0);
  eq('the next one waits half an hour, or five minutes when leaving', [waitFor({ ...pace, lastAt: now - 10 * MIN }, now), waitFor({ ...pace, lastAt: now - 10 * MIN }, now, true)], [20 * MIN, 0]);
  eq('one that failed waits five minutes', waitFor({ ...pace, lastAt: now - 90 * MIN, triedAt: now - 2 * MIN }, now, true), 3 * MIN);
  eq('a clock set back does not hold the copies', waitFor({ ...pace, lastAt: now + 9999 * MIN }, now), 0);

  const copy = (id: string, at: Date, cards = 10) => ({ ...info, id, at: at.getTime(), cards, bytes: 1 }) as Copy;
  const day = (d: number, h: number, cards?: number) => copy(`${d}-${h}`, new Date(2027, 0, d, h), cards);
  eq('a few copies all stay', spare([day(1, 9), day(1, 10), day(1, 11)]), []);
  eq('of one day, the last three stay', spare([1, 2, 3, 4, 5].map((h) => day(1, h))).map((c) => c.id), ['1-2', '1-1']);
  const month = Array.from({ length: 20 }, (_, i) => day(i + 1, 12, i === 1 ? 900 : 10));
  eq('of many days, the last seven and the one with the most cards stay', spare(month).length, 12);
  eq('the fullest copy is not among those that go', spare(month).some((c) => c.cards === 900), false);
  const years = Array.from({ length: 15 }, (_, i) => copy(`m${i}`, new Date(2027, i, 5), 10));
  eq('of many months, the last twelve stay', spare(years).map((c) => c.id), ['m2', 'm1', 'm0'].filter((id) => id !== 'm14'));

  const hon = { id: 'me05-068', name: 'Honchkrow', setId: 'me05', setCode: 'DLR', setName: 'Delta Reign', number: '068', category: 'Pokemon' };
  const cards = { 'me05-068': hon, 'me05-068~reverse': { ...hon, id: 'me05-068~reverse', origin: 'me05-068', foil: 'reverse' }, 'me05-007': { ...hon, id: 'me05-007', name: 'Murkrow', number: '007' }, 'mee-7': { ...hon, id: 'mee-7', name: 'Darkness Energy', setCode: 'MEE', setName: 'Energias', number: '7', category: 'Energy', energyType: 'Normal' } };
  const data = {
    cards,
    owned: { a: { cardId: 'me05-068', lang: 'PT', qty: 2, trade: 1, condition: 'NM', price: 5 }, b: { cardId: 'me05-068~reverse', lang: 'EN', qty: 1, trade: 0 } },
    states: { 'me05-068': { want: 0, lists: ['l'], addedAt: 1 }, 'me05-007': { want: 3, coming: 1, lists: ['l'], addedAt: 1 } },
    lists: [{ id: 'l', name: 'Dark', color: '#000', kind: 'custom', pockets: 9, columns: 3, sort: 'custom', order: ['me05-007', 'blank:1', 'me05-068'], temps: { 'me05-007': 'me05-068~reverse' } }],
    decks: [{ id: 'd', name: 'Corvos', built: true, cards: [{ cardId: 'me05-068', qty: 4 }, { cardId: 'mee-7', qty: 9 }], createdAt: 1, updatedAt: 1 }],
    settings: { player: { name: 'Ash', birth: '01/01/2000' } },
  } as unknown as PersistedData;
  const docs = readableDocs(data, { ligaQuotes: { 'me05-068': { brl: 2.4, at: 1 } } }, new Date(2027, 0, 1, 17, 5).getTime());
  const lines = (i: number) => docs[i].text.replace(/\u00a0/g, ' ').split('\n').filter(Boolean);
  eq('the collection as text', lines(0).filter((_, i) => i !== 3), ['# Coleção atual de Pokémon TCG (Pokedeck)', 'Atualizado em 01/01/2027 às 17:05 pelo app Pokédeck, que reescreve este arquivo. O que for mudado aqui se perde.', '3 cópias de 2 cartas. Valor das cartas com cotação da Liga Pokémon: R$ 4,80.', '## Na coleção', '### Delta Reign (DLR)', '2x Honchkrow DLR 068 · PT · R$ 2,40', `1x Honchkrow DLR 068 · Reverse foil · EN`, '## Lista de desejos (ainda não tem)', '### Delta Reign (DLR)', '3x Murkrow DLR 007', '## A caminho (compradas, não chegaram)', '### Delta Reign (DLR)', '1x Murkrow DLR 007', '## Para troca ou venda (já contadas na coleção)', '### Delta Reign (DLR)', '1x Honchkrow DLR 068 · PT · NM · pede R$ 5,00']);
  eq('the decks, with what is short of each card', lines(1).slice(3), ['## Corvos', '13 cartas, deck pronto.', '4 Honchkrow DLR 68 · tem 3 desta edição', '9 Darkness Energy MEE 7']);
  eq('the binders, pocket by pocket', lines(2).slice(3), ['## Dark', 'Bolsos: 3x3', '[ ] Murkrow DLR 007 (por enquanto: Honchkrow DLR 068 · Reverse foil)', '(vago)', '[x] Honchkrow DLR 068']);
  eq('nothing of who plays goes in the texts', docs.some((d) => /Ash|2000/.test(d.text)), false);
};
void run();
