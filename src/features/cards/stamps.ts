import type { Card } from '../../types';

/**
 * Stamped reprints: a card that came again in a promotional series (the Prize Packs of Play!
 * Pokémon) with the same picture, set and number plus a stamp. The card database does not list
 * them apart, but they are their own print to own, to trade and to price, so the app keeps each
 * one as a card of its own that points to the card it reproduces.
 */

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** The Pikachu "30" printed on the cards of the 30th Celebration decks. */
export const ANNIVERSARY = '30 anos';

/** The logo of organized play, faded behind the text of the cards given out at the leagues. */
export const LEAGUE = 'Play! Pokémon';

/** The stamps lists name in more than one way, under the one name the app keeps. */
export const stampName = (series: string): string => (/^(pok[eé]mon )?(30 anos|30th( (anniversary|celebration|stamp(ed)?))?)$/i.test(series.trim()) ? ANNIVERSARY : series.trim());

/**
 * True when the picture of the card already shows its stamp: the cards of 30th Celebration carry the
 * "30" in every print, so the picture of the expansion has it and the print without it does not exist.
 */
export const stampInPicture = (card: Partial<Pick<Card, 'setCode' | 'stamp'>>): boolean => card.setCode === '30C' && !!card.stamp && stampName(card.stamp) === ANNIVERSARY;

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

export const stampedId = (originId: string, series: string, foil?: Card['foil']) => `${originId}~${stampSlug(series)}${foil === 'reverse' ? 'r' : foil ? 'f' : ''}`;

/** The stamped print of a card: everything of the card, under its own id. The same stamp may come plain, foil and reverse foil, each a print apart. */
export function stampedCard(base: Card, series: string, foil?: Card['foil']): Card {
  const origin = base.origin ?? base.id;
  return { ...base, id: stampedId(origin, series, foil), origin, stamp: series, foil };
}

/** The card a foil or stamped print reproduces, which is the one a deck lists. */
export const plainPrint = (card: Card): Card => (card.origin ? { ...card, id: card.origin, origin: undefined, foil: undefined, stamp: undefined } : card);

/** Fresh data of the original card, kept under the identity of its stamped print. */
export const restamp = (fresh: Card, print: Pick<Card, 'id' | 'origin' | 'stamp' | 'foil'>): Card =>
  print.origin ? { ...fresh, id: print.id, origin: print.origin, stamp: print.stamp, foil: print.foil } : fresh;
