import type { Card, Owned } from '../types';
import { stampShort } from './stamps';

/**
 * Foil (holo) and reverse foil prints. As in TCG Live, each one is a card of its own: owned,
 * priced and traded apart from the normal print. The card database lists one card with the
 * finishes it came in, so the app keeps the extra finishes as cards that point to it, the way it
 * keeps stamped prints.
 */
export type FoilKind = NonNullable<Card['foil']>;

export const FOIL_LABELS: Record<FoilKind, string> = { holo: 'Foil', reverse: 'Reverse foil' };

export const foilId = (originId: string, kind: FoilKind) => `${originId}~${kind}`;

/** The print of a card in one finish: everything of the card, under its own id. */
export function foilCard(base: Card, kind: FoilKind): Card {
  const origin = base.origin ?? base.id;
  return { ...base, id: foilId(origin, kind), origin, foil: kind, stamp: undefined };
}

/**
 * The finishes a card came in besides the one its own id stands for. That one is the normal print
 * when there is one; a card printed only in foil (an ex, an illustration rare) stands for its foil.
 * Empty while the card was not read, or for a print that already is a finish or a stamp.
 */
export function extraFoils(card: Card): FoilKind[] {
  const v = card.variants;
  if (!v || card.origin || card.db) return [];
  const out: FoilKind[] = [];
  if (v.normal && v.holo) out.push('holo');
  if (v.reverse) out.push('reverse');
  return out;
}

/** Every print of each card, side by side: the card, then its foil and reverse foil. */
export function withFoils(cards: Card[]): Card[] {
  return cards.flatMap((c) => [c, ...extraFoils(c).map((k) => foilCard(c, k))]);
}

/** What tells a print apart from its original card, for the line under it: "Foil", "Prize Pack 9". */
export function printLabel(card: Pick<Card, 'foil' | 'stamp'>): string | undefined {
  const parts = [card.stamp ? stampShort(card.stamp) : undefined, card.foil ? FOIL_LABELS[card.foil] : undefined].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

/**
 * Copies that version 1.32 counted as foil or reverse foil inside the copies of a card go to the
 * card of that finish. A card printed only in foil keeps its foil copies: its own id is that print.
 */
export function splitFoilCopies(owned: Record<string, Owned>, cards: Record<string, Card>): { owned: Record<string, Owned>; cards: Card[] } | null {
  const next: Record<string, Owned> = { ...owned };
  const made: Card[] = [];
  let changed = false;
  for (const [key, o] of Object.entries(owned)) {
    const holo = o.foil ?? 0;
    const reverse = o.reverse ?? 0;
    if (!holo && !reverse) continue;
    changed = true;
    const base = cards[o.cardId];
    const moves: [FoilKind, number][] = [];
    if (holo && base && !(base.variants && !base.variants.normal)) moves.push(['holo', holo]);
    if (reverse && base) moves.push(['reverse', reverse]);
    let qty = o.qty;
    for (const [kind, n] of moves) {
      const print = foilCard(base!, kind);
      const k = `${print.id}|${o.lang}`;
      const prev = next[k] ?? { cardId: print.id, lang: o.lang, qty: 0, trade: 0 };
      next[k] = { ...prev, qty: prev.qty + n };
      made.push(print);
      qty -= n;
    }
    const { foil: _f, reverse: _r, ...rest } = o;
    qty = Math.max(0, qty);
    if (qty === 0 && !rest.trade) delete next[key];
    else next[key] = { ...rest, qty, trade: Math.min(rest.trade, qty) };
  }
  return changed ? { owned: next, cards: made } : null;
}

/** The same, in full, for lists and exports: "Reverse foil", "Prize Pack Series Nine". */
export const printName = (card: Pick<Card, 'foil' | 'stamp'>): string | undefined =>
  [card.stamp, card.foil ? FOIL_LABELS[card.foil] : undefined].filter(Boolean).join(' · ') || undefined;
