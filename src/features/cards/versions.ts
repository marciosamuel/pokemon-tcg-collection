import type { Card } from '../../types';
import { normName } from '../../data/tcgdex';

/** "Basic Darkness Energy" and "Darkness Energy" are the same energy. */
export const playName = (c: Pick<Card, 'name' | 'category'>): string => {
  const name = normName(c.name);
  return c.category === 'Energy' ? name.replace(/^basic/, '') : name;
};

/**
 * What two prints of the same card to play with share. Trainers and Energy go by the name; a Pokémon
 * also needs the same HP, Abilities and attacks, since many different ones carry the same name.
 * Undefined while the card was not read, or for a card of an Asian database, whose texts do not compare.
 */
export function playKey(card: Card): string | undefined {
  if (card.db || !card.category) return undefined;
  if (card.category !== 'Pokemon') return `n:${playName(card)}`;
  return card.moves === undefined ? undefined : `p:${playName(card)}#${card.hp ?? ''}#${card.moves}`;
}

/** An expansion with more prints of a name than this has different cards under it (the Pikachu of 30th Celebration). */
const SAME_SET = 4;

export type Version = {
  key: string;
  /** The print shown for all of them. */
  face: Card;
  /** Every print of the list, the face included, in the order of the list. */
  prints: Card[];
};

/**
 * The cards of a list with the prints of the same card together, each group where its first print
 * was. A card not read yet goes with the prints of its name in the same expansion, which are nearly
 * always the same card in another art, and stands alone otherwise until it is read.
 */
export function groupVersions(cards: Card[], pick: (key: string, prints: Card[]) => Card, keyOf: (card: Card) => string | undefined = playKey): Version[] {
  const near = new Map<string, string>();
  const crowd = new Map<string, number>();
  const place = (c: Card) => `${c.db ?? ''}|${c.setId}|${playName({ name: c.name, category: c.category })}`;
  for (const c of cards) {
    const key = keyOf(c);
    if (key && !near.has(place(c))) near.set(place(c), key);
    if (!c.origin) crowd.set(place(c), (crowd.get(place(c)) ?? 0) + 1);
  }
  const groups = new Map<string, Card[]>();
  for (const c of cards) {
    const key = c.db ? `id:${c.id}` : keyOf(c) ?? (crowd.get(place(c))! > SAME_SET ? `id:${c.origin ?? c.id}` : near.get(place(c)) ?? `u:${place(c)}`);
    const group = groups.get(key);
    if (group) group.push(c);
    else groups.set(key, [c]);
  }
  return [...groups].map(([key, prints]) => ({ key, prints, face: pick(key, prints) }));
}

/** Cards that must be read before the list can be grouped for sure: the ones that share a name with another. */
export function unreadTwins(cards: Card[]): Card[] {
  const count = new Map<string, number>();
  for (const c of cards) count.set(playName(c), (count.get(playName(c)) ?? 0) + 1);
  return cards.filter((c) => !c.db && !c.origin && !playKey(c) && count.get(playName(c))! > 1);
}

/** The print that stands for a group: the one picked by hand, then the one in the deck, then the one there are most copies of. */
export function faceOf(prints: Card[], chosen: string | undefined, inDeck: (id: string) => number, owned: (id: string) => number): Card {
  const by = prints.find((c) => c.id === chosen);
  if (by) return by;
  const most = (n: (id: string) => number) => prints.reduce<Card | undefined>((best, c) => (n(c.id) > (best ? n(best.id) : 0) ? c : best), undefined);
  return most(inDeck) ?? most(owned) ?? prints[0];
}
