import type { Card, Deck, DeckCard } from '../../types';
import { isBasicEnergy } from '../cards/cardFilters';
import { plainPrint } from '../cards/stamps';

/**
 * Which print each copy of a deck is. A line of a deck is a card, and every rule and count (four
 * copies, what is missing, the lists that leave the app) goes by it. `prints` says how many of its
 * copies are a foil, reverse foil or stamped print, so the deck shows the cards as they are. The
 * copies nobody chose a print for are shown as the ones the person has.
 */

/** The card a print is of, by its id: "por-086~pp9f" -> "por-086". */
export const baseId = (id: string): string => id.split('~')[0];

/** Copies the person has of each print of a card, the card itself included. */
export type OwnedPrints = Map<string, Map<string, number>>;

/** Normal basic Energy is never counted, so its copies are always shown as the plain card. */
export function ownedPrints(idx: Iterable<[string, { qty: number }]>, cards: Record<string, Card>): OwnedPrints {
  const out: OwnedPrints = new Map();
  for (const [id, { qty }] of idx) {
    const base = baseId(id);
    if (qty <= 0 || !cards[id] || isBasicEnergy(cards[base]) || isBasicEnergy(cards[id].origin ? plainPrint(cards[id]) : cards[id])) continue;
    const of = out.get(base) ?? new Map<string, number>();
    of.set(id, (of.get(id) ?? 0) + qty);
    out.set(base, of);
  }
  return out;
}

/** The copies of one line of a deck by print, the plain card first. They always add up to the line. */
export function linePrints(line: DeckCard, owned: OwnedPrints): { cardId: string; qty: number }[] {
  const out = new Map<string, number>([[line.cardId, 0]]);
  let left = line.qty;
  const take = (id: string, n: number) => {
    const qty = Math.min(left, n);
    if (qty <= 0) return;
    out.set(id, (out.get(id) ?? 0) + qty);
    left -= qty;
  };
  for (const [id, n] of Object.entries(line.prints ?? {})) take(id, n);
  const mine = owned.get(line.cardId);
  if (mine) {
    const free = (id: string) => (mine.get(id) ?? 0) - (out.get(id) ?? 0);
    take(line.cardId, free(line.cardId));
    for (const id of [...mine.keys()].sort()) if (id !== line.cardId) take(id, free(id));
  }
  take(line.cardId, left);
  return [...out].filter(([, qty]) => qty > 0).map(([cardId, qty]) => ({ cardId, qty }));
}

/** Every print of a deck with its copies, in the order of its lines. */
export const deckPrints = (deck: Pick<Deck, 'cards'>, owned: OwnedPrints) => deck.cards.flatMap((line) => linePrints(line, owned));

/** Copies of one print in a deck. */
export const printQty = (deck: Pick<Deck, 'cards'>, id: string, owned: OwnedPrints): number => {
  const line = deck.cards.find((c) => c.cardId === baseId(id));
  return line ? (linePrints(line, owned).find((x) => x.cardId === id)?.qty ?? 0) : 0;
};

/** Lines that name a print (an imported list) become the line of its card with that print, and lines of one card add up. */
export function foldPrints(lines: DeckCard[]): DeckCard[] {
  const out = new Map<string, DeckCard>();
  for (const l of lines) {
    const cardId = baseId(l.cardId);
    const prints = l.cardId === cardId ? l.prints : { [l.cardId]: l.qty };
    const was = out.get(cardId);
    const all: Record<string, number> = { ...was?.prints };
    for (const [id, n] of Object.entries(prints ?? {})) all[id] = (all[id] ?? 0) + n;
    out.set(cardId, { cardId, qty: (was?.qty ?? 0) + l.qty, ...(Object.keys(all).length ? { prints: all } : null) });
  }
  return [...out.values()];
}

/** The lines with `qty` copies of one print. The other copies of the card stay the prints they were shown as. */
export function withPrintQty(cards: DeckCard[], id: string, qty: number, owned: OwnedPrints): DeckCard[] {
  const lines = foldPrints(cards);
  const base = baseId(id);
  const line = lines.find((c) => c.cardId === base);
  const prints = new Map((line ? linePrints(line, owned) : []).map((x) => [x.cardId, x.qty]));
  prints.set(id, Math.max(0, qty));
  const kept = [...prints].filter(([, n]) => n > 0);
  const next: DeckCard = { cardId: base, qty: kept.reduce((a, [, n]) => a + n, 0), prints: Object.fromEntries(kept) };
  return (line ? lines.map((c) => (c === line ? next : c)) : [...lines, next]).filter((c) => c.qty > 0);
}

/** The lines after `qty` copies of one print give their place to another, of the same card or of another edition. */
export function swapPrints(cards: DeckCard[], from: string, to: string, qty: number, owned: OwnedPrints): DeckCard[] {
  const lines = foldPrints(cards);
  const line = lines.find((c) => c.cardId === baseId(from));
  if (!line || from === to || qty <= 0) return cards;
  const shown = linePrints(line, owned);
  // Asked by the card, its other prints fill in for the copies the plain one does not have.
  const order = [...shown.filter((x) => x.cardId === from), ...(from === line.cardId ? shown.filter((x) => x.cardId !== from) : [])];
  let left = qty;
  let next = lines;
  for (const x of order) {
    const n = x.cardId === to ? 0 : Math.min(left, x.qty);
    if (!n) continue;
    left -= n;
    next = withPrintQty(next, x.cardId, x.qty - n, owned);
  }
  const moved = qty - left;
  if (!moved) return cards;
  next = withPrintQty(next, to, printQty({ cards: next }, to, owned) + moved, owned);
  // A card new to the deck takes the place of the one it stands in for.
  const place = lines.indexOf(line);
  const fresh = next.find((c) => c.cardId === baseId(to))!;
  if (lines.some((c) => c.cardId === fresh.cardId)) return next;
  const rest = next.filter((c) => c !== fresh);
  const at = rest.some((c) => c.cardId === line.cardId) ? place + 1 : place;
  return [...rest.slice(0, at), fresh, ...rest.slice(at)];
}

/** What a deck can count on for one print of a line: its share of what the line has, as `DeckUse` tells it. */
export type PrintRow = { cardId: string; line: string; qty: number; avail: number; taken: number; trade: number };

/**
 * The prints of a line with the copies the deck can count on shared among them. What is missing goes
 * by the card, so a copy of any print covers it: each print takes its own copies first, then the rest.
 */
export function printRows(line: DeckCard, owned: OwnedPrints, use: { avail: number; taken: number; trade: number } | undefined): PrintRow[] {
  const mine = owned.get(line.cardId);
  let left = Math.min(line.qty, use?.avail ?? 0);
  const rows = linePrints(line, owned).map((x) => {
    const avail = Math.min(x.qty, left, mine?.get(x.cardId) ?? 0);
    left -= avail;
    return { ...x, line: line.cardId, avail, taken: 0, trade: 0 };
  });
  for (const r of rows) {
    const more = Math.min(r.qty - r.avail, left);
    r.avail += more;
    left -= more;
  }
  // The copies another deck holds and the ones offered explain what is missing, each of them once.
  let taken = use?.taken ?? 0;
  let trade = use?.trade ?? 0;
  const short = rows.filter((r) => r.avail < r.qty);
  short.forEach((r, i) => {
    const last = i === short.length - 1;
    r.taken = last ? taken : Math.min(taken, r.qty - r.avail);
    taken -= r.taken;
    r.trade = last ? trade : Math.min(trade, r.qty - r.avail - r.taken);
    trade -= r.trade;
  });
  return rows;
}

export type DeckLine = { card: Card; qty: number };

/**
 * The cards of a deck whatever their print. A card that was not read yet, and so has no kind, borrows
 * what is known of a print of it: the deck screen reads the prints it shows.
 */
export function linesOf(deck: Pick<Deck, 'cards'>, cards: Record<string, Card>): DeckLine[] {
  return deck.cards.flatMap((line) => {
    const card = cards[line.cardId];
    if (card?.category) return [{ card, qty: line.qty }];
    const print = Object.keys(line.prints ?? {})
      .map((id) => cards[id])
      .find((c) => c?.category);
    const known = print ? (print.origin ? plainPrint(print) : print) : card;
    return known ? [{ card: known, qty: line.qty }] : [];
  });
}
