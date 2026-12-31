// Checks that what the app exports as a backup is read back whole, and that the JSON inside it is too.
// Run: npx tsx scripts/backup-test.ts
import JSZip from 'jszip';
import type { PersistedData } from '../src/store';
import { packBackup, readBackup, type BackupExtras } from '../src/features/settings/backupFile';
import { energyWords } from '../src/features/cards/energyWords';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const refused = (bytes: Uint8Array) => readBackup(bytes, async () => new TextDecoder().decode(bytes)).then(() => 'read', (e: Error) => e.message);
const enc = (s: string) => new TextEncoder().encode(s);

const data = {
  cards: { 'me05-084': { id: 'me05-084', name: 'Voltaic Lightning Energy', setId: 'me05', setCode: 'PBL', number: '084' }, 'x-1': { id: 'x-1', name: 'Poção "Máxima", 毒', setId: 'x', setCode: 'X', number: '1' } },
  owned: { 'me05-084|PT': { cardId: 'me05-084', lang: 'PT', qty: 3, trade: 1, condition: 'NM', price: 2.5 } },
  states: { 'me05-084': { want: 2, lists: ['dark'], addedAt: 1 }, 'x-1': { want: 1, lists: [], addedAt: 2 } },
  lists: [{ id: 'dark', name: 'Dark', color: '#1F4E63', kind: 'custom', pockets: 12, columns: 4, sort: 'pokedex' }],
  decks: [{ id: 'd1', name: 'Deck / teste ção', cards: [{ cardId: 'me05-084', qty: 4 }] }],
  settings: { theme: 'light', defaultLang: 'PT' },
} as unknown as PersistedData;
const extras = { ligaQuotes: { 'me05-084': { brl: 2.4 } }, ligaPrints: { 'x-1': '001/100' }, ligaPages: { 'x-1': 'https://example.com' }, ligaConds: { 'x-1': 'SP' }, openings: [{ id: 'o1' }], history: { since: 1, prices: { 'x-1': [[1, 2.4]] }, days: [], moved: 0, fixed: 0, found: 0 }, money: [{ id: 'm1', side: 'spent', kind: 'cards', amount: 10, at: 1 }], tournaments: [{ id: 't1', at: 1, deckName: 'Honchkrow', rounds: [] }] } as unknown as BackupExtras;

const run = async () => {
  const zip = await packBackup(data, extras);
  const back = await readBackup(zip, () => Promise.reject(new Error('a ZIP is not read as text')));
  eq('the exported ZIP brings the whole collection back', back.data, data);
  eq('and the quotes, the numberings, the links, the conditions, the openings, the history, the money and the tournaments', [back.ligaQuotes, back.ligaPrints, back.ligaPages, back.ligaConds, back.openings, back.history, back.money, back.tournaments], [extras.ligaQuotes, extras.ligaPrints, extras.ligaPages, extras.ligaConds, extras.openings, extras.history, extras.money, extras.tournaments]);
  const json = await (await JSZip.loadAsync(zip)).file('pokedeck-backup.json')!.async('string');
  eq('the JSON taken out of the ZIP is read, whatever the file is called', (await readBackup(enc(json), async () => json)).data, data);
  eq('also with a byte order mark', (await readBackup(enc(json), async () => `\uFEFF${json}`)).data, data);
  const other = new JSZip();
  other.file('a.txt', 'a');
  eq('another ZIP is refused', await refused(await other.generateAsync({ type: 'uint8array' })), 'Esse ZIP não é um backup do Pokédeck.');
  eq('another file is refused in words', await refused(enc('qty,name')), 'Esse arquivo não é um backup do Pokédeck. Escolha o .zip que o app exportou.');

  eq('an Energy symbol in English', energyWords('This card provides {L} Energy.'), 'This card provides Lightning Energy.');
  eq('an Energy symbol in Portuguese', energyWords('Esta carta fornece Energia {L}.'), 'Esta carta fornece Energia Elétrico.');
  eq('an unknown symbol stays', energyWords('{X}'), '{X}');
  process.exit(failed ? 1 : 0);
};
void run();
