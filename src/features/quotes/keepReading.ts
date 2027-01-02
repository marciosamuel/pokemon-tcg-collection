import { LANGS, type Card, type Condition, type Lang } from '../../types';
import { useStore } from '../../store';
import { finishSiblings, ligaFinish } from '../cards/finishes';
import { fillEmptyPrices } from '../collection/offers';
import { ligaPrintOf } from './liga';
import { logRead } from './quoteLog';
import { ligaSummary, priceFor, type LigaSummary, type PageData } from './ligaPage';
import type { LogEntry } from './quoteLogText';
import { useQuotes } from './quotes';

/** What a page of the store said, as it was read. */
export type LigaReading = { text: string; offers?: string[]; data?: PageData; /** The address it was read at. */ opened?: string };

/** The language of the copy a quote is for: the one of a copy the person has, else the usual one. */
export const copyLang = (cardId: string): Lang => {
  const { owned, settings } = useStore.getState();
  const mine = Object.values(owned).filter((o) => o.cardId === cardId && o.qty > 0);
  return LANGS.find((l) => mine.some((o) => o.lang === l)) ?? settings.defaultLang;
};

/** The condition a quote is for: near mint, whatever the copy, unless another was picked for the card. */
const copyCond = (cardId: string): Condition => useQuotes.getState().conds[cardId] ?? 'NM';

/** Keeps what was read from the page as the quote of a card. */
export function keepSummary(cardId: string, found: LigaSummary, cond: Condition = copyCond(cardId)): void {
  const { brl, cond: of } = priceFor(found, cond);
  useQuotes.getState().setLiga(cardId, brl, { auto: true, cond: of, byCond: found.byCond, lang: found.lang, about: found.about, min: found.min, avg: found.avg, max: found.max });
}

/**
 * The normal, foil and reverse foil of a card share one page of the store, so one visit prices them
 * all: this keeps the price of the other finishes the person has, wants or already quoted, or that
 * are in `also`. A price picked by hand stays, unless its card is in `also`. Returns the ones the
 * page had no price for, which another visit would not find either.
 */
export async function keepSiblings(card: Card, uri: string, reading: LigaReading, also: string[] = [], from?: LogEntry['from']): Promise<string[]> {
  const { cards, owned, states } = useStore.getState();
  const none: string[] = [];
  for (const sib of finishSiblings(card, cards)) {
    const { liga, pages } = useQuotes.getState();
    const quote = liga[sib.id];
    const queued = also.includes(sib.id);
    const cares = queued || !!quote || (states[sib.id]?.want ?? 0) > 0 || Object.values(owned).some((o) => o.cardId === sib.id && o.qty > 0);
    const finish = ligaFinish(sib);
    if (!cares || !finish || (quote && !quote.auto && !queued)) continue;
    // Its own page may be another one: kept by hand, or of another numbering.
    if ((pages[sib.id] ?? (await ligaPrintOf(sib)).page) !== uri) continue;
    const found = ligaSummary(reading.text, finish, { lang: copyLang(sib.id), offers: reading.offers, data: reading.data, prizePack: false });
    if (!found) {
      logRead(sib, false, reading.text, reading, { from, lang: copyLang(sib.id), uri });
      none.push(sib.id);
      continue;
    }
    keepSummary(sib.id, found);
    logRead(sib, true, reading.text, reading, { from, lang: copyLang(sib.id), uri });
    fillEmptyPrices(sib.id);
  }
  return none;
}
