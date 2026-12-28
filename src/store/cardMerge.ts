import type { Card } from '../types';

/** True when every field `next` brings is already in `prev` with the same value. */
export function addsNothing(prev: Card, next: Card): boolean {
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined) continue;
    const old = (prev as Record<string, unknown>)[k];
    if (k === 'detailed' ? !!v && !old : old !== v && (typeof v !== 'object' || JSON.stringify(old) !== JSON.stringify(v))) return false;
  }
  return true;
}
