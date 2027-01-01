import { useQuotes } from '../quotes/quotes';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { initialData, keptCards, useStore, type PersistedData } from '../../store';
import { useOpenings } from '../openings/store';
import { useRecords } from '../insights/records';
import { useHistory } from '../insights/store';
import { fileTime } from '../../lib/format';
import { packBackup, readBackup, type Backup, type BackupExtras } from './backupFile';

/** Everything on the phone that a backup keeps. */
export function phoneData(): { data: PersistedData; extras: BackupExtras } {
  const s = useStore.getState();
  const data: PersistedData = {
    cards: keptCards(s),
    owned: s.owned,
    states: s.states,
    lists: s.lists,
    decks: s.decks,
    settings: s.settings,
  };
  // Prices typed from Liga Pokémon are the person's own data; the ones read from MYP Cards are fetched again.
  const { liga: ligaQuotes, prints: ligaPrints, pages: ligaPages, conds: ligaConds } = useQuotes.getState();
  const { openings } = useOpenings.getState();
  const history = useHistory.getState();
  const { money, tournaments } = useRecords.getState();
  return { data, extras: { ligaQuotes, ligaPrints, ligaPages, ligaConds, openings, history, money, tournaments } };
}

export async function exportBackupZip(): Promise<void> {
  const { data, extras } = phoneData();
  const bytes = await packBackup(data, extras);
  const file = new File(Paths.cache, `pokedeck-backup-${fileTime()}.zip`);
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
  return applyBackup(await readBackup(await file.bytes(), () => file.text()));
}

/** Puts a backup in the place of what is on the phone. Returns a summary string. */
export function applyBackup(parsed: Backup): string {
  const base = initialData();
  useStore.getState().replaceAll({ ...base, ...parsed.data, settings: { ...base.settings, ...parsed.data.settings } });
  if (parsed.ligaQuotes) useQuotes.setState({ liga: parsed.ligaQuotes });
  if (parsed.ligaPrints) useQuotes.setState({ prints: parsed.ligaPrints });
  if (parsed.ligaPages) useQuotes.setState({ pages: parsed.ligaPages });
  if (parsed.ligaConds) useQuotes.setState({ conds: parsed.ligaConds });
  // A backup made before the openings existed leaves the ones on the phone as they are.
  if (parsed.openings) useOpenings.setState({ openings: parsed.openings });
  if (parsed.money) useRecords.setState({ money: parsed.money });
  if (parsed.tournaments) useRecords.setState({ tournaments: parsed.tournaments });
  // Set after the quotes, whose restored prices would count as news. Without one the history on the phone stays.
  if (parsed.history) useHistory.setState(parsed.history);
  const owned = Object.values(parsed.data.owned).reduce((a, o) => a + o.qty, 0);
  return `${owned} cartas, ${parsed.data.decks.length} decks e ${parsed.data.lists.length} listas restauradas.`;
}
