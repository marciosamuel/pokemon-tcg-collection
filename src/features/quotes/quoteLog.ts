import * as Clipboard from 'expo-clipboard';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { lazyStorage } from '../../store/storage';
import type { Card } from '../../types';
import { toast } from '../../ui/Dialog';
import { cardCode } from '../../lib/format';
import { currentVersion } from '../../lib/updater';
import { ligaFinish, printLabel } from '../cards/finishes';
import { addEntry, logText, pageExcerpt, pageFacts, whyNot, type LogEntry } from './quoteLogText';
import type { LigaReading } from './keepReading';
import type { Edition } from './ligaPage';
import { useQuotes } from './quotes';

/**
 * The last attempts to price a card at Liga Pokémon and how each one ended, for the person to copy
 * and paste in the chat when a price is missing or wrong. It stays on the phone, out of the backups.
 */
export const useQuoteLog = create<{ entries: LogEntry[]; add: (e: LogEntry) => void }>()(
  persist((set) => ({ entries: [], add: (e) => set((s) => ({ entries: addEntry(s.entries, e) })) }), {
    name: 'pokedeck-quotelog-v1',
    storage: lazyStorage(),
    partialize: (s) => ({ entries: s.entries }),
    // An attempt made before the file was read stays on top of what it had.
    merge: (saved, now) => ({ ...now, entries: [...now.entries, ...((saved as { entries?: LogEntry[] } | undefined)?.entries ?? [])] }),
  }),
);

type About = Pick<LogEntry, 'from' | 'lang' | 'uri'>;

const base = (card: Card, about: About): Omit<LogEntry, 'result'> => ({
  at: Date.now(),
  card: [card.name, cardCode(card), printLabel(card)].filter(Boolean).join(' '),
  finish: ligaFinish(card),
  want: useQuotes.getState().conds[card.id] ?? 'NM',
  ...about,
});

/** Keeps an attempt that ended before any page was opened, or by hand. */
export const logPlain = (card: Card, result: LogEntry['result'], about: About & Pick<LogEntry, 'brl' | 'cond'>): void =>
  useQuoteLog.getState().add({ ...base(card, about), result });

/** Keeps what came of a page: the quote of the card, already stored, when `found`, or why there is none. */
export function logRead(card: Card, found: boolean, seen: string, reading: LigaReading | undefined, about: About & { uri: string; label?: string; edition?: Edition; prizePack?: boolean }): void {
  const { label, edition, prizePack, ...rest } = about;
  const entry = { ...base(card, rest), opened: reading?.opened === about.uri ? undefined : reading?.opened, facts: pageFacts(reading?.data) };
  const q = useQuotes.getState().liga[card.id];
  if (found && q) return useQuoteLog.getState().add({ ...entry, result: 'ok', brl: q.brl, cond: q.cond, priceLang: q.lang, about: !!q.cond && !!q.about?.includes(q.cond) });
  useQuoteLog.getState().add({ ...entry, ...whyNot(seen, reading, { uri: about.uri, label, edition, prizePack }), excerpt: pageExcerpt(reading?.text ?? seen) });
}

/** Copies the log, ready to paste in the chat. */
export async function copyQuoteLog(): Promise<void> {
  const { entries } = useQuoteLog.getState();
  if (!entries.length) return toast('O log está vazio. Cote uma carta na Liga e volte aqui.');
  await Clipboard.setStringAsync(logText(entries, currentVersion()));
  toast('Log da cotação copiado. Cole na conversa.', true);
}
