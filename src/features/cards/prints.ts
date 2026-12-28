import type { Owned } from '../../types';

/** Languages whose prints carry a numbering of their own, different from the international card. */
const OWN_NUMBERING = new Set(['ZH', 'JP', 'KO', 'OUTRO']);

/**
 * Cards holding a numbering that is not theirs. Up to 1.26.1 the numbering of one search stayed on
 * every card opened after it, so the stores were asked for the wrong print. A numbering is of one
 * copy in a language that numbers its own prints: it stays on a card the person has in such a
 * language, and leaves a card held only in other languages or one that shares it with another card.
 */
export function strayPrints(prints: Record<string, string>, owned: Record<string, Owned>): string[] {
  const langs = new Map<string, Set<string>>();
  for (const o of Object.values(owned)) {
    if (o.qty <= 0) continue;
    if (!langs.has(o.cardId)) langs.set(o.cardId, new Set());
    langs.get(o.cardId)!.add(o.lang);
  }
  const shared = new Map<string, number>();
  for (const p of Object.values(prints)) shared.set(p, (shared.get(p) ?? 0) + 1);
  return Object.keys(prints).filter((id) => {
    const mine = langs.get(id);
    if (mine && [...mine].some((l) => OWN_NUMBERING.has(l))) return false;
    return !!mine || (shared.get(prints[id]) ?? 0) > 1;
  });
}
