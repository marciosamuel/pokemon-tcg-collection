import type { Card } from '../types';
import { getCardDetail, normName, type CardDetail } from './tcgdex';

/** What makes two prints the same card to play with: same kind, HP, attacks and abilities. */
export const sameGame = (d: CardDetail) => [d.category, d.hp ?? '', (d.attacks ?? []).map((a) => a.name).join('|'), (d.abilities ?? []).map((a) => a.name).join('|')].join('#');

/** "Basic Darkness Energy" and "Darkness Energy" are the same energy. */
const playName = (c: Pick<Card, 'name' | 'category'>) => {
  const name = normName(c.name);
  return c.category === 'Energy' ? name.replace(/^basic/, '') : name;
};

/**
 * The cards of `pool` that are other prints of the same card to play with. Trainers and Energy go
 * by the name alone; a Pokémon also needs the same HP, attacks and abilities.
 */
export async function samePrints(card: Card, pool: Card[]): Promise<Card[]> {
  if (card.db) return [];
  const id = card.origin ?? card.id;
  const named = pool.filter((c) => !c.db && (c.origin ?? c.id) !== id && playName(c) === playName(card) && (!c.category || !card.category || c.category === card.category));
  if (!named.length) return [];
  if (card.category && card.category !== 'Pokemon') return named;
  const mine = await getCardDetail(id).catch(() => null);
  if (!mine) return [];
  if (mine.category !== 'Pokemon') return named;
  const same = await Promise.all(
    named.map((c) =>
      getCardDetail(c.origin ?? c.id)
        .then((d) => (sameGame(d) === sameGame(mine) ? c : null))
        .catch(() => null),
    ),
  );
  return same.filter((c): c is Card => !!c);
}
