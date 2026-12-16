import type { Finish, Owned } from '../types';

/**
 * The counts of one card in one language after `delta` copies of a finish come or go. Foil and
 * reverse copies are part of `qty`. Copies taken as "normal" beyond the normal ones come off the
 * reverse and then the foil ones, so the three never add up to more than `qty`.
 */
export function withCopies(prev: Pick<Owned, 'qty' | 'foil' | 'reverse'>, delta: number, finish: Finish = 'normal'): { qty: number; foil: number; reverse: number } {
  let qty = prev.qty;
  let foil = Math.min(prev.foil ?? 0, qty);
  let reverse = Math.min(prev.reverse ?? 0, qty - foil);
  if (finish === 'normal') {
    if (delta >= 0) qty += delta;
    else {
      let take = Math.min(-delta, qty);
      qty -= take;
      take -= Math.min(take, prev.qty - foil - reverse);
      const fromReverse = Math.min(take, reverse);
      reverse -= fromReverse;
      foil -= Math.min(take - fromReverse, foil);
    }
  } else {
    const cur = finish === 'foil' ? foil : reverse;
    const next = Math.max(0, cur + delta);
    qty += next - cur;
    if (finish === 'foil') foil = next;
    else reverse = next;
  }
  return { qty, foil, reverse };
}
