import type { Card } from '../../types';
import { ANNIVERSARY, stampedCard } from './stamps';

/**
 * Cards of the Umbreon ex and Espeon ex 30th Celebration Battle Decks. The decks reprint cards of
 * several expansions in reverse foil with a Pikachu "30" stamp, keeping the set and number, and the
 * card database does not list those prints. (Bulbapedia, read on 2026-12-30: "All other cards
 * included in the deck are Reverse Holo with a 30th Anniversary stamp".) The two highlight cards of
 * each deck are left out, and so are the basic Energy, whose stamp the page does not make clear.
 */
const STAMPED: Record<string, number[]> = {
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

/** The print of a card with the 30 years stamp, when one of the decks has it. */
export function anniversaryPrint(card: Card): Card | undefined {
  if (card.origin || card.db || !/^\d+$/.test(card.number)) return undefined;
  return STAMPED[card.setCode]?.includes(Number(card.number)) ? stampedCard(card, ANNIVERSARY, 'reverse') : undefined;
}
