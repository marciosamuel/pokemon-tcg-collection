import type { Owned, UserList } from '../../types';

/**
 * The trade binder fills itself: its cards are the ones with copies marked for trade or sale, so
 * marking a copy puts it there and a copy that leaves the trade pile leaves the binder.
 */
export const isTradeBinder = (list?: Pick<UserList, 'kind'>) => list?.kind === 'trade';

/** A binder whose cards are not picked by hand: a master set or the trade binder. */
export const isAutomatic = (list?: Pick<UserList, 'kind'>) => list?.kind === 'master' || list?.kind === 'trade';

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
