import type { Card, CardState } from '../../types';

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
