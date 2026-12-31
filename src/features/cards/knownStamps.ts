import type { Card } from '../../types';
import { ANNIVERSARY, LEAGUE, stampedCard } from './stamps';

/**
 * Cards of the Umbreon ex and Espeon ex 30th Celebration Battle Decks. The decks reprint cards of
 * several expansions in reverse foil with a Pikachu "30" stamp, keeping the set and number, and the
 * card database does not list those prints. (Bulbapedia, read on 2026-12-30: "All other cards
 * included in the deck are Reverse Holo with a 30th Anniversary stamp".) The two highlight cards of
 * each deck are left out, and so are the basic Energy, whose stamp the page does not make clear.
 */
const CELEBRATION: Record<string, number[]> = {
  '30C': [57, 114, 117, 118, 126, 127, 128],
  PBL: [59, 84],
  CRI: [11, 12, 13, 30],
  POR: [84],
  ASC: [183, 184, 196],
  PFL: [14, 45, 67, 68, 87],
  MEG: [88, 119, 125],
  BLK: [79, 84],
  WHT: [84],
  JTG: [146, 149],
};

/**
 * Reverse foils with the Play! Pokémon logo behind the text, given out at the leagues. No list has
 * them all: these are the ones seen in a photo or in the news (read on 2026-12-31). The others are
 * marked by hand on the page of the card. By the id of the expansion too, as the Prize Packs are: a
 * card read while the expansions did not answer has no code.
 */
const LEAGUES: Record<string, number[]> = { SFA: [57], 'sv06.5': [57], MEW: [16], 'sv03.5': [16] };

/** The prints of a card with a stamp the app knows of by itself, each in the finish it came in. */
export function knownStamps(card: Card): Card[] {
  if (card.origin || card.db || !/^\d+$/.test(card.number)) return [];
  const has = (list: Record<string, number[]>) => !!(list[card.setCode] ?? list[card.setId])?.includes(Number(card.number));
  return [...(has(CELEBRATION) ? [stampedCard(card, ANNIVERSARY, 'reverse')] : []), ...(has(LEAGUES) ? [stampedCard(card, LEAGUE, 'reverse')] : [])];
}
