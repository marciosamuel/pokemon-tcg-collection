import JSZip from 'jszip';
import type { PersistedData } from '../../store';
import type { Condition, Opening } from '../../types';
import { cardCode } from '../../lib/format';
import type { Money, Tournament } from '../insights/math';
import type { History } from '../insights/history';
import type { LigaQuote } from '../quotes/quotes';

const BACKUP_VERSION = 1;

/** What a backup keeps besides the collection itself. Older backups may lack any of these. */
export type BackupExtras = { ligaQuotes?: Record<string, LigaQuote>; ligaPrints?: Record<string, string>; ligaPages?: Record<string, string>; ligaConds?: Record<string, Condition>; openings?: Opening[]; history?: History; money?: Money[]; tournaments?: Tournament[] };
export type Backup = { version: number; data: PersistedData } & BackupExtras;

function collectionCsv(data: PersistedData): string {
  const rows = ['qty,name,set,number,lang,trade,want,lists,condition,price,finish,foil,reverse,coming'];
  const listName = new Map(data.lists.map((l) => [l.id, l.name]));
  const seen = new Set<string>();
  const q = (s: string) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  for (const o of Object.values(data.owned)) {
    const c = data.cards[o.cardId];
    if (!c) continue;
    const st = data.states[o.cardId];
    const lists = (st?.lists ?? []).map((l) => listName.get(l) ?? l).join('|');
    const first = !seen.has(c.id);
    rows.push([o.qty, q(c.name), c.setCode, c.number, o.lang, o.trade, first ? st?.want ?? 0 : 0, q(lists), o.condition ?? '', o.price ?? '', o.finish ?? '', o.foil ?? 0, o.reverse ?? 0, first ? st?.coming ?? 0 : 0].join(','));
    seen.add(c.id);
  }
  for (const [id, st] of Object.entries(data.states)) {
    if (seen.has(id)) continue;
    const c = data.cards[id];
    if (!c || (!st.want && !st.coming && !st.lists.length)) continue;
    const lists = st.lists.map((l) => listName.get(l) ?? l).join('|');
    rows.push([0, q(c.name), c.setCode, c.number, '', 0, st.want, q(lists), '', '', '', 0, 0, st.coming ?? 0].join(','));
  }
  return rows.join('\n');
}

/** The ZIP of a backup: everything in one JSON, and the collection and the decks as files other apps read. `small` takes longer to make and is for sending over the internet. */
export async function packBackup(data: PersistedData, extras: BackupExtras, small = false): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('pokedeck-backup.json', JSON.stringify({ version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data, ...extras }));
  zip.file('colecao.csv', collectionCsv(data));
  const decks = zip.folder('decks')!;
  for (const d of data.decks) {
    const lines = d.cards
      .map((dc) => {
        const c = data.cards[dc.cardId];
        return c ? `${dc.qty} ${c.name} ${cardCode(c)}` : null;
      })
      .filter(Boolean)
      .join('\n');
    decks.file(`${d.name.replace(/[^\w\- ]+/g, '_')}.txt`, lines);
  }
  return zip.generateAsync({ type: 'uint8array', compression: small ? 'DEFLATE' : 'STORE' });
}

/** Every ZIP starts with "PK". The name of the file is not to be trusted: Android may give an id in place of it. */
const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

/** Reads a backup, be it the ZIP the app exports or only the JSON that is inside it. */
export async function readBackup(bytes: Uint8Array, text: () => Promise<string>): Promise<Backup> {
  let json: string;
  if (isZip(bytes)) {
    const entry = (await JSZip.loadAsync(bytes)).file('pokedeck-backup.json');
    if (!entry) throw new Error('Esse ZIP não é um backup do Pokédeck.');
    json = await entry.async('string');
  } else {
    json = await text();
  }
  let parsed: Backup | null = null;
  try {
    parsed = JSON.parse(json.replace(/^\uFEFF/, '')) as Backup;
  } catch {
    // Said below: it is not a backup.
  }
  if (!parsed?.data?.cards) throw new Error('Esse arquivo não é um backup do Pokédeck. Escolha o .zip que o app exportou.');
  return parsed;
}
