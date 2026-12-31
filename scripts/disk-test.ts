// Checks of the file storage of the collection with a fake disk: npx tsx scripts/disk-test.ts
import { slotStorage, type Disk } from '../src/store/disk';

const assert = (ok: boolean, what: string) => { if (!ok) { console.log('FAIL ' + what); process.exitCode = 1; } else console.log('ok ' + what); };
const files = new Map<string, string>();
let failWrites = false;
let cutNext = false;
const disk: Disk = {
  read: async (f) => files.get(f) ?? null,
  write: async (f, t) => {
    if (failWrites) throw new Error('disk full');
    if (cutNext) { cutNext = false; files.set(f, t.slice(0, Math.floor(t.length / 2))); throw new Error('killed'); }
    files.set(f, t);
  },
};
const errors: string[] = [];
const legacy = { getItem: async (n: string) => (n === 'store' ? '{"old":169}' : null) };
const mk = () => slotStorage(disk, legacy, (e) => errors.push(e.message), 5);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let s = mk();
  assert((await s.getItem('store')) === '{"old":169}', 'first run reads the old place');
  assert(JSON.stringify(await mk().getValue('store')) === '{"old":169}', 'also when it is asked already read as JSON');
  s.setItem('store', '{"n":1}'); s.setItem('store', '{"n":2}');
  await wait(20); await s.flush();
  assert(files.size === 1, 'two quick saves make one write');
  s = mk();
  assert((await s.getItem('store')) === '{"n":2}', 'reopening reads the file, not the old place');
  s.setItem('store', '{"n":3}'); await s.flush();
  s.setItem('store', '{"n":4}'); await s.flush();
  assert(files.size === 2, 'saves alternate between two slots');
  s = mk();
  assert((await s.getItem('store')) === '{"n":4}', 'the newest slot wins');
  // A save cut halfway leaves the other slot whole.
  cutNext = true; s.setItem('store', '{"n":5,"long":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}'); await s.flush();
  assert(errors.length === 1, 'a failed save is reported');
  let r = mk();
  assert((await r.getItem('store')) === '{"n":4}', 'after an interrupted save the last good state is read');
  assert(JSON.stringify(await r.getValue('store')) === '{"n":4}', 'and the same when it is asked already read as JSON');
  // The failed save is tried again with the next one.
  await s.getItem('other'); s.setItem('other', '{"q":1}'); await s.flush();
  r = mk();
  assert((await r.getItem('store'))!.startsWith('{"n":5'), 'the failed save goes through on the next flush');
  assert((await r.getItem('other')) === '{"q":1}', 'stores are kept apart');
  failWrites = true; s.setItem('store', '{"n":6}'); await s.flush();
  assert(errors.length === 2, 'a full disk is reported');
  failWrites = false; await s.flush();
  r = mk();
  assert((await r.getItem('store')) === '{"n":6}', 'and saved once there is room');
  assert(!!s.saved.store?.at, 'the time of the last save is kept');
  // Nothing is written before the saved state was read.
  files.clear();
  const early = mk();
  early.setItem('store', '{"empty":true}'); await early.flush();
  assert(files.size === 0, 'a save before the first read is dropped');
  assert((await early.getItem('store')) === '{"old":169}' && early.moved.has('store'), 'so the old place is still read, and marked as moved');
  early.setItem('store', '{"n":170}'); await early.flush();
  assert((await mk().getItem('store')) === '{"n":170}', 'and saves go through after it');
  // A value given as a function is only turned into text when the file is written.
  let calls = 0;
  const lazy = mk();
  await lazy.getItem('lazy');
  for (let i = 1; i <= 50; i++) lazy.setItem('lazy', () => { calls++; return `{"n":${i}}`; });
  await lazy.flush();
  assert(calls === 1 && (await mk().getItem('lazy')) === '{"n":50}', 'fifty quick changes are serialized once, and the last one is written');
  const broken = slotStorage(disk, { getItem: async () => { throw new Error('row too big'); } }, (e) => errors.push(e.message), 5);
  files.clear();
  const failed = await broken.getItem('store').then(() => false, () => true);
  broken.setItem('store', '{"empty":true}'); await broken.flush();
  assert(failed && files.size === 0 && errors.includes('row too big'), 'an unreadable old state is reported and never written over');
})();
