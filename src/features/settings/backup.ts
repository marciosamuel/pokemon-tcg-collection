import { useQuotes, type LigaQuote } from '../quotes/quotes';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import JSZip from 'jszip';
import { initialData, keptCards, useStore, type PersistedData } from '../../store';
import { useOpenings } from '../openings/store';
import { useRecords } from '../insights/records';
import type { Money, Tournament } from '../insights/math';
import { useHistory } from '../insights/store';
import type { History } from '../insights/history';
import type { Opening } from '../../types';
import { cardCode } from '../../lib/format';

const BACKUP_VERSION = 1;

function collectionCsv(data: PersistedData): string {
  const rows = ['qty,name,set,number,lang,trade,want,lists,condition,price,finish,foil,reverse'];
  const listName = new Map(data.lists.map((l) => [l.id, l.name]));
  const seen = new Set<string>();
  const q = (s: string) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  for (const o of Object.values(data.owned)) {
    const c = data.cards[o.cardId];
    if (!c) continue;
    const st = data.states[o.cardId];
    const lists = (st?.lists ?? []).map((l) => listName.get(l) ?? l).join('|');
    rows.push([o.qty, q(c.name), c.setCode, c.number, o.lang, o.trade, seen.has(c.id) ? 0 : st?.want ?? 0, q(lists), o.condition ?? '', o.price ?? '', o.finish ?? '', o.foil ?? 0, o.reverse ?? 0].join(','));
    seen.add(c.id);
  }
  for (const [id, st] of Object.entries(data.states)) {
    if (seen.has(id)) continue;
    const c = data.cards[id];
    if (!c || (!st.want && !st.lists.length)) continue;
    const lists = st.lists.map((l) => listName.get(l) ?? l).join('|');
    rows.push([0, q(c.name), c.setCode, c.number, '', 0, st.want, q(lists), '', '', ''].join(','));
  }
  return rows.join('\n');
}

export async function exportBackupZip(): Promise<void> {
  const s = useStore.getState();
  const data: PersistedData = {
    cards: keptCards(s),
    owned: s.owned,
    states: s.states,
    lists: s.lists,
    decks: s.decks,
    settings: s.settings,
  };
  const zip = new JSZip();
  // Prices typed from Liga Pokémon are the person's own data; the ones read from MYP Cards are fetched again.
  const { liga: ligaQuotes, prints: ligaPrints, pages: ligaPages } = useQuotes.getState();
  const { openings } = useOpenings.getState();
  const history = useHistory.getState();
  const { money, tournaments } = useRecords.getState();
  zip.file('pokedeck-backup.json', JSON.stringify({ version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data, ligaQuotes, ligaPrints, ligaPages, openings, history, money, tournaments }));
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
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const file = new File(Paths.cache, `pokedeck-backup-${stamp}.zip`);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/zip', dialogTitle: 'Salvar backup do Pokédeck' });
}

/** Returns a summary string, or null if the user cancelled. */
export async function importBackupZip(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/zip', 'application/json', '*/*'] });
  if (picked.canceled || !picked.result) return null;
  const file = picked.result;
  let json: string;
  if (file.name.toLowerCase().endsWith('.json')) {
    json = await file.text();
  } else {
    const zip = await JSZip.loadAsync(await file.bytes());
    const entry = zip.file('pokedeck-backup.json');
    if (!entry) throw new Error('Esse ZIP não é um backup do Pokédeck.');
    json = await entry.async('string');
  }
  const parsed = JSON.parse(json) as { version: number; data: PersistedData; ligaQuotes?: Record<string, LigaQuote>; ligaPrints?: Record<string, string>; ligaPages?: Record<string, string>; openings?: Opening[]; history?: History; money?: Money[]; tournaments?: Tournament[] };
  if (!parsed?.data?.cards) throw new Error('Backup inválido.');
  const base = initialData();
  useStore.getState().replaceAll({ ...base, ...parsed.data, settings: { ...base.settings, ...parsed.data.settings } });
  if (parsed.ligaQuotes) useQuotes.setState({ liga: parsed.ligaQuotes });
  if (parsed.ligaPrints) useQuotes.setState({ prints: parsed.ligaPrints });
  if (parsed.ligaPages) useQuotes.setState({ pages: parsed.ligaPages });
  // A backup made before the openings existed leaves the ones on the phone as they are.
  if (parsed.openings) useOpenings.setState({ openings: parsed.openings });
  if (parsed.money) useRecords.setState({ money: parsed.money });
  if (parsed.tournaments) useRecords.setState({ tournaments: parsed.tournaments });
  // Set after the quotes, whose restored prices would count as news. Without one the history on the phone stays.
  if (parsed.history) useHistory.setState(parsed.history);
  const owned = Object.values(parsed.data.owned).reduce((a, o) => a + o.qty, 0);
  return `${owned} cartas, ${parsed.data.decks.length} decks e ${parsed.data.lists.length} listas restauradas.`;
}
