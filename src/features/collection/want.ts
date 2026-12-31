import type { Card, CardState, Settings } from '../../types';

/**
 * A copy that arrives is one copy less to look for: the wanted count of the card drops by the
 * copies gained, never below zero. A foil or stamped print is a card of its own, so when that
 * print is not wanted itself, the copy counts for the card it is a print of. The other way
 * around does not hold: a normal copy does not answer a foil that is wanted.
 */
export function wantAfterGain(
  states: Record<string, CardState>,
  cards: Record<string, Pick<Card, 'origin'>>,
  cardId: string,
  gained: number,
): Record<string, CardState> {
  if (gained <= 0) return states;
  const origin = cards[cardId]?.origin;
  const target = (states[cardId]?.want ?? 0) > 0 ? cardId : origin && (states[origin]?.want ?? 0) > 0 ? origin : undefined;
  if (!target) return states;
  const st = states[target];
  return { ...states, [target]: { ...st, want: Math.max(0, st.want - gained) } };
}

/**
 * A copy that enters the collection is taken for one that was on its way, if there is any: that one
 * already left the wanted count when it was bought. Only the copies past those answer the wish.
 */
export function afterGain(
  states: Record<string, CardState>,
  cards: Record<string, Pick<Card, 'origin'>>,
  cardId: string,
  gained: number,
): Record<string, CardState> {
  const coming = states[cardId]?.coming ?? 0;
  const arrived = Math.min(coming, Math.max(0, gained));
  const next = arrived ? { ...states, [cardId]: { ...states[cardId], coming: coming - arrived } } : states;
  return wantAfterGain(next, cards, cardId, gained - arrived);
}

/** Copies bought leave the lists kept to ask for cards, or the same list would buy them again. */
export function savedAfterBuying(saved: Settings['shareSaved'], cardId: string, bought: number): Settings['shareSaved'] {
  if (!saved || bought <= 0) return saved;
  return Object.fromEntries(
    Object.entries(saved).map(([key, items]) => {
      let left = bought;
      const kept = items.flatMap((it) => {
        if (it.cardId !== cardId || !left) return [it];
        const take = Math.min(left, it.qty);
        left -= take;
        return it.qty > take ? [{ ...it, qty: it.qty - take }] : [];
      });
      return [key, kept];
    }),
  );
}
