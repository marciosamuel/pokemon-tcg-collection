import type { Card, Owned } from '../../types';
import type { LigaFinish } from '../../lib/format';
import { anniversaryPrint } from './anniversary';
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

type Variants = NonNullable<Card['variants']>;

const ONLY_FOIL = ['double rare', 'ultra rare', 'illustration rare', 'special illustration rare', 'hyper rare', 'ace spec rare', 'shiny rare', 'shiny ultra rare', 'mega hyper rare', 'black white rare'];

/**
 * The finishes of a card of the Scarlet & Violet and Mega Evolution expansions, which follow the
 * rarity: Common and Uncommon come normal and reverse foil, Rare comes foil and reverse foil, and
 * the rarities above (ex, illustration rares, ACE SPEC) only foil. The card database is not always
 * right about these sets, so the rule goes first there.
 */
function byRarity(card: Pick<Card, 'setId' | 'rarity'>): Variants | undefined {
  if (!/^(sv|me)\d/i.test(card.setId) || !card.rarity) return undefined;
  const r = card.rarity.toLowerCase();
  if (r === 'common' || r === 'uncommon') return { normal: true, holo: false, reverse: true };
  if (r === 'rare') return { normal: false, holo: true, reverse: true };
  if (ONLY_FOIL.includes(r)) return { normal: false, holo: true, reverse: false };
  return undefined;
}

/** The finishes a card was printed in: by the rarity where it decides them, by the card database otherwise. */
export const variantsOf = (card: Card): Variants | undefined => byRarity(card) ?? card.variants;

/**
 * The finish a card goes by at Liga Pokémon, which keeps two prices, normal (N) and foil (F). A card
 * printed in two finishes takes one each: with no normal print, Liga's normal is the foil and its foil
 * is the reverse foil (said by a buyer on 2026-12-16; the page of a Rare showed only N and F), and its
 * stores mark that reverse either "Foil" or "Reverse Foil". A card printed in three has more than one
 * foil, which Liga only tells apart by a filter of its page: its foils are priced by hand (undefined),
 * as the same buyer asked.
 */
export function ligaFinish(card: Card): LigaFinish | undefined {
  // A Prize Pack is an edition of its own at the store, with a plain and a foil print at most.
  if (card.stamp) return card.foil ? 'foil' : onlyFoil({ ...card, origin: undefined }) ? 'only' : 'normal';
  const v = variantsOf(card);
  const kind = card.foil ?? (v && !v.normal && v.holo ? 'holo' : 'normal');
  if (!v) return kind;
  const printed = (['normal', 'holo', 'reverse'] as const).filter((k) => v[k]);
  if (printed.length === 3) return kind === 'normal' ? kind : undefined;
  if (printed.length === 1 && printed[0] === kind) return 'only';
  const slot = printed.indexOf(kind);
  return slot === 1 ? 'foil' : 'normal';
}

/** A card printed only in foil: its own id is the foil print. */
export const onlyFoil = (card: Card): boolean => {
  const v = variantsOf(card);
  return !card.origin && !!v && !v.normal && !!v.holo;
};

/**
 * The finishes a card came in besides the one its own id stands for. That one is the normal print
 * when there is one; a card printed only in foil (an ex, an illustration rare) stands for its foil.
 * Empty while the card was not read, or for a print that already is a finish or a stamp.
 */
export function extraFoils(card: Card): FoilKind[] {
  const v = variantsOf(card);
  if (!v || card.origin || card.db) return [];
  const out: FoilKind[] = [];
  if (v.normal && v.holo) out.push('holo');
  if (v.reverse) out.push('reverse');
  return out;
}

/**
 * The other finishes of a card, normal, foil and reverse foil, which share one page at the store.
 * None for a stamped print, a second reverse or a card of an Asian database.
 */
export function finishSiblings(card: Card, cards: Record<string, Card>): Card[] {
  const base = card.origin ? cards[card.origin] : card;
  if (!base || card.stamp || card.db) return [];
  return [base, ...extraFoils(base).map((k) => foilCard(base, k))].filter((c) => c.id !== card.id);
}

/** A stamp that names a second reverse foil pattern ("Reverse Friend Ball"), not a stamp printed on the card. */
export const isPatternStamp = (stamp?: string): boolean => !!stamp && /^reverse\b/i.test(stamp);

/**
 * The reverse foil of a card in its second pattern, under one id whatever the pattern is called,
 * so the print named in a list ("Reverse Friend Ball") is the one the app already shows.
 */
export function patternReverse(base: Card, pattern: string): Card {
  const origin = base.origin ?? base.id;
  return { ...base, id: `${origin}~reverse2`, origin, foil: 'reverse', stamp: pattern };
}

/**
 * Ascended Heroes prints every Pokémon that is not an ex in two reverse foils: one with the Energy
 * symbols and one with a Poké Ball pattern that changes with the Pokémon (Poké, Love, Friend, Quick
 * or Dusk Ball), or with the R of Team Rocket for their Pokémon. Trainers and Energy have one,
 * plain. (PokéBeach set guide, January 2026.) Which ball each Pokémon got is not in the app, so the
 * second one goes by a general name until a list names it.
 */
export function secondReverse(card: Card): Card | undefined {
  if (card.origin || card.db || card.setCode !== 'ASC' || card.category !== 'Pokemon' || !variantsOf(card)?.reverse) return undefined;
  return patternReverse(card, /^Team Rocket's /i.test(card.name) ? 'Reverse R' : 'Reverse Ball');
}

/** The prints of a card besides itself: its foil, its reverse foil and, where there is one, the second reverse. */
export function extraPrints(card: Card): Card[] {
  const second = secondReverse(card);
  return [...extraFoils(card).map((k) => foilCard(card, k)), ...(second ? [second] : [])];
}

/** Every print of each card, side by side: the card, then its foil and reverse foil. */
export function withFoils(cards: Card[]): Card[] {
  return cards.flatMap((c) => [c, ...extraPrints(c)]);
}

/** Every print of the expansion and, after them, the stamped ones, which never come in a booster: 30 years, from a deck, and Prize Pack, from the finder. */
export function withPrints(cards: Card[], prizes?: (card: Card) => Card[]): Card[] {
  return cards.flatMap((c) => {
    const stamped = anniversaryPrint(c);
    return [c, ...extraPrints(c), ...(stamped ? [stamped] : []), ...(prizes && !c.origin && !c.db ? prizes(c) : [])];
  });
}

/** "Reverse Friend Ball" -> "Reverse foil · Friend Ball"; the general names say what the pattern is. */
function patternLabel(stamp: string): string {
  const what = stamp.replace(/^reverse\s*/i, '').trim();
  return `${FOIL_LABELS.reverse} · ${/^ball$/i.test(what) ? 'padrão de bola' : /^r$/i.test(what) ? 'padrão R' : what}`;
}

/** What tells a print apart from its original card, for the line under it: "Foil", "Prize Pack 9". */
export function printLabel(card: Pick<Card, 'foil' | 'stamp'> & Partial<Pick<Card, 'setCode' | 'category' | 'origin'>>): string | undefined {
  if (isPatternStamp(card.stamp)) return patternLabel(card.stamp!);
  // The other reverse of a card that has two is the one with the Energy symbols.
  if (card.foil === 'reverse' && !card.stamp && card.origin && card.setCode === 'ASC' && card.category === 'Pokemon') return `${FOIL_LABELS.reverse} · padrão de Energia`;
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
    if (holo && base && !onlyFoil(base)) moves.push(['holo', holo]);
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
  isPatternStamp(card.stamp) ? patternLabel(card.stamp!) : [card.stamp, card.foil ? FOIL_LABELS[card.foil] : undefined].filter(Boolean).join(' · ') || undefined;
