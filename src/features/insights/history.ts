/**
 * What the charts are drawn from: the prices each card had, and what the collection was worth on
 * each day. Plain data and arithmetic, checked by `npm test`; the store is in ./store.
 */

/** A price read at Liga Pokémon: when, how much in BRL, and 1 when it was an estimate ("≈"). */
export type PricePoint = [at: number, brl: number, about?: 1];

/** The collection on one day, as it was the last time the app looked. */
export type ValuePoint = {
  /** Local date, "2026-12-31". */
  day: string;
  /** What the copies with a price add up to, in BRL. */
  value: number;
  /** Copies owned, and how many of them have a price. */
  copies: number;
  priced: number;
  /** Running totals of `History.moved`, `History.fixed` and `History.found` on that day. */
  moved: number;
  fixed: number;
  found: number;
};

export type History = {
  /** When the history began; 0 while it did not. */
  since: number;
  prices: Record<string, PricePoint[]>;
  days: ValuePoint[];
  /** How much the market moved the value of the copies owned, since the history began. */
  moved: number;
  /** The same, for changes with an estimate on either side: they may be a better reading and not the market. */
  fixed: number;
  /**
   * Value of the cards that were in the collection before the history and got their first price
   * after it: the total grows by it, but the collection did not.
   */
  found: number;
};

export type Quote = { brl: number; at: number; about: boolean };

/** Prices kept for one card; the oldest leave first. */
export const MAX_POINTS = 60;

const round = (v: number) => Math.round(v * 100) / 100;

export const emptyHistory = (): History => ({ since: 0, prices: {}, days: [], moved: 0, fixed: 0, found: 0 });

/** The date on the phone's own calendar. */
export function dayOf(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * The prices of a card after one more reading. A day keeps its last price, and a reading that
 * found the same price adds nothing. The same list comes back when there is nothing to add.
 */
export function withPrice(points: PricePoint[] | undefined, q: Quote): PricePoint[] {
  const had = points ?? [];
  const last = had[had.length - 1];
  // Older than what is known: a quote that came back with a backup.
  if (last && q.at <= last[0]) return had;
  if (last && last[1] === q.brl && !!last[2] === q.about) return had;
  const point: PricePoint = q.about ? [q.at, q.brl, 1] : [q.at, q.brl];
  // The first price stays even when a second one comes on the same day, or its change would be lost.
  const sameDay = had.length > 1 && dayOf(last[0]) === dayOf(q.at);
  return [...(sameDay ? had.slice(0, -1) : had), point].slice(-MAX_POINTS);
}

/**
 * The history after new readings. `qty` says how many copies of a card are owned and `addedAt` when
 * the card came into the collection. The same object comes back when nothing changed.
 */
export function withQuotes(h: History, quotes: [cardId: string, q: Quote][], qty: (cardId: string) => number, addedAt: (cardId: string) => number): History {
  let prices = h.prices;
  let { moved, fixed, found } = h;
  for (const [id, q] of quotes) {
    const had = h.prices[id];
    const next = withPrice(had, q);
    if (next === had || !next.length) continue;
    if (prices === h.prices) prices = { ...prices };
    prices[id] = next;
    const last = had?.[had.length - 1];
    if (!last) {
      if (h.since && addedAt(id) < h.since) found += q.brl * qty(id);
      continue;
    }
    const change = (q.brl - last[1]) * qty(id);
    if (last[2] || q.about) fixed += change;
    else moved += change;
  }
  return prices === h.prices ? h : { ...h, prices, moved: round(moved), fixed: round(fixed), found: round(found) };
}

/** The history with the collection as it is now under today's date. */
export function withDay(h: History, at: number, owned: { cardId: string; qty: number }[], price: (cardId: string) => number | undefined): History {
  let value = 0;
  let copies = 0;
  let priced = 0;
  for (const o of owned) {
    if (o.qty <= 0) continue;
    copies += o.qty;
    const brl = price(o.cardId);
    if (!brl) continue;
    priced += o.qty;
    value += brl * o.qty;
  }
  const last = h.days[h.days.length - 1];
  // An empty collection on the first day says nothing yet.
  if (!copies && !last) return h;
  const point: ValuePoint = { day: dayOf(at), value: round(value), copies, priced, moved: h.moved, fixed: h.fixed, found: h.found };
  if (last && last.day === point.day) {
    const same = (Object.keys(point) as (keyof ValuePoint)[]).every((k) => point[k] === last[k]);
    return same ? h : { ...h, days: [...h.days.slice(0, -1), point] };
  }
  // The clock of the phone went back: the days stay in order.
  if (last && last.day > point.day) return h;
  return { ...h, since: h.since || at, days: [...h.days, point] };
}
