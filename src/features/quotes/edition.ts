import type { Card } from '../../types';
import { ligaFinish } from '../cards/finishes';
import { stampSlug } from '../cards/stamps';

const prizeNumberOf = (card: Pick<Card, 'stamp'>) => (card.stamp ? stampSlug(card.stamp).match(/^pp(\d+)$/)?.[1] : undefined);

/**
 * The size Liga Pokémon writes after the number of a card of each Prize Pack. The number is the one
 * printed on the card, but the size is the one of the series and not of the expansion: Ethan's Magcargo,
 * 036/182 in Destined Rivals, is "(036/90)" in Series Eight. Seen in the addresses of series 1 to 8 on
 * 2027-01-02; 9 and 10 follow from the number of cards in them, as in 8.
 */
const PRIZE_SIZES: Record<string, string> = { 1: '170', 2: '154', 3: '163', 4: '086', 5: '086', 6: '094', 7: '096', 8: '90', 9: '80', 10: '85' };

/** "(036/90)": the numbering of a Prize Pack print at the store. Undefined for a series whose size is not known. */
export const prizeNumbering = (card: Pick<Card, 'stamp' | 'number'>): string | undefined => {
  const size = PRIZE_SIZES[prizeNumberOf(card) ?? ''];
  return size && /^\d+$/.test(card.number) ? `(${card.number.padStart(3, '0')}/${size})` : undefined;
};

/**
 * The same address with the size written the other way ("/90", "/090"), to try when the store finds
 * nothing: older Prize Packs have three digits and the eighth has two. Undefined for any other page.
 */
export const otherPadding = (uri: string): string | undefined => {
  if (!/[?&]ed=PPPS\d+/.test(uri)) return undefined;
  const to = uri.replace(/%2F(0?)(\d\d)\)/i, (_, zero: string, size: string) => `%2F${zero ? '' : '0'}${size})`);
  return to === uri ? undefined : to;
};

/**
 * The edition Liga Pokémon files a stamped print under: "PPPS3" for Prize Pack Series Three (seen in the
 * addresses of series 1 to 8; the later ones follow the pattern). Undefined for any other card.
 */
export const ligaEdition = (card: Pick<Card, 'stamp'>): string | undefined => {
  const n = prizeNumberOf(card);
  return n && `PPPS${n}`;
};

/** True when the app can read the price of the card by itself: other stamps, and a card with more than one foil, are priced by eye. */
export const readsAlone = (card: Card): boolean => !!ligaFinish(card) && (!card.stamp || !!ligaEdition(card));
