import type { Card } from '../../types';
import { ligaFinish } from '../cards/finishes';
import { stampSlug } from '../cards/stamps';

/**
 * The edition Liga Pokémon files a stamped print under: "PPPS3" for Prize Pack Series Three (seen in the
 * addresses of series 1 to 8; the later ones follow the pattern). Undefined for any other card.
 */
export const ligaEdition = (card: Pick<Card, 'stamp'>): string | undefined => {
  const n = card.stamp ? stampSlug(card.stamp).match(/^pp(\d+)$/)?.[1] : undefined;
  return n && `PPPS${n}`;
};

/** True when the app can read the price of the card by itself: other stamps, and a card with more than one foil, are priced by eye. */
export const readsAlone = (card: Card): boolean => !!ligaFinish(card) && (!card.stamp || !!ligaEdition(card));
