import type { Card } from '../../types';

/**
 * Stamped reprints: a card that came again in a promotional series (the Prize Packs of Play!
 * Pokémon) with the same picture, set and number plus a stamp. The card database does not list
 * them apart, but they are their own print to own, to trade and to price, so the app keeps each
 * one as a card of its own that points to the card it reproduces.
 */

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** "Prize Pack Series Nine" -> "pp9": the short mark of a series in a card id. */
export function stampSlug(series: string): string {
  const word = series.trim().split(/\s+/).pop()?.toLowerCase() ?? '';
  const n = /^\d+$/.test(word) ? Number(word) : WORDS.indexOf(word);
  if (/prize pack/i.test(series) && n > 0) return `pp${n}`;
  return series.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** "Prize Pack Series Nine" -> "Prize Pack 9", for the places with little room. */
export function stampShort(series: string): string {
  const slug = stampSlug(series);
  return /^pp\d+$/.test(slug) ? `Prize Pack ${slug.slice(2)}` : series;
}

export const stampedId = (originId: string, series: string, foil = false) => `${originId}~${stampSlug(series)}${foil ? 'f' : ''}`;

/** The stamped print of a card: everything of the card, under its own id. A Prize Pack prints some cards both plain and foil. */
export function stampedCard(base: Card, series: string, foil = false): Card {
  const origin = base.origin ?? base.id;
  return { ...base, id: stampedId(origin, series, foil), origin, stamp: series, foil: foil ? 'holo' : undefined };
}

/** Fresh data of the original card, kept under the identity of its stamped print. */
export const restamp = (fresh: Card, print: Pick<Card, 'id' | 'origin' | 'stamp' | 'foil'>): Card =>
  print.origin ? { ...fresh, id: print.id, origin: print.origin, stamp: print.stamp, foil: print.foil } : fresh;
