import type { Owned, Settings, UserList } from '../../types';
import { typeColor } from '../../ui/colors';

/**
 * The trade binder fills itself: its cards are the ones with copies marked for trade or sale, so
 * marking a copy puts it there and a copy that leaves the trade pile leaves the binder.
 */
export const isTradeBinder = (list?: Pick<UserList, 'kind'>) => list?.kind === 'trade';

/** A binder whose cards are not picked by hand: a master set or the trade binder. */
export const isAutomatic = (list?: Pick<UserList, 'kind'>) => list?.kind === 'master' || list?.kind === 'trade';

/**
 * The trade binder is made once, on the first opening or with a backup from before it existed.
 * Deleted by the person, it stays deleted: the setting remembers it was made.
 */
export function withTradeBinder<T extends { lists: UserList[]; settings: Settings }>(data: T): T {
  if (data.settings.tradeBinder) return data;
  const made: UserList = { id: 'trade', name: 'Troca e venda', color: typeColor('Grass') ?? '#3FA65A', kind: 'trade', pockets: 12, columns: 4, sort: 'pokedex' };
  return { ...data, lists: data.lists.some(isTradeBinder) ? data.lists : [...data.lists, made], settings: { ...data.settings, tradeBinder: true } };
}

/** What is offered of one card, over every language: copies, the lowest price asked, and the total asked. */
export type Offer = { qty: number; price?: number; total: number; unpriced: number };

export function offersByCard(owned: Record<string, Owned>): Map<string, Offer> {
  const out = new Map<string, Offer>();
  for (const o of Object.values(owned)) {
    if (o.trade <= 0) continue;
    const cur = out.get(o.cardId) ?? { qty: 0, total: 0, unpriced: 0 };
    cur.qty += o.trade;
    if (o.price) {
      cur.price = cur.price === undefined ? o.price : Math.min(cur.price, o.price);
      cur.total += o.price * o.trade;
    } else cur.unpriced += o.trade;
    out.set(o.cardId, cur);
  }
  return out;
}

/** The collection after one offered copy was traded or sold: it leaves the trade pile and the collection. */
export function withoutOfferedCopy(owned: Record<string, Owned>, key: string): Record<string, Owned> {
  const prev = owned[key];
  if (!prev || prev.trade <= 0) return owned;
  const next = { ...owned };
  const qty = Math.max(0, prev.qty - 1);
  if (qty === 0) delete next[key];
  else next[key] = { ...prev, qty, trade: Math.min(prev.trade - 1, qty) };
  return next;
}
