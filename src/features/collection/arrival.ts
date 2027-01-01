import { langForDb } from '../../data/tcgdex';
import { useStore } from '../../store';
import type { Card, Lang } from '../../types';

/** Adds copies to the collection and gives back the way to undo it, with the wishes and purchases they answered. */
export function gain(cardId: string, lang: Lang, qty: number): () => void {
  const { cards, states, addOwned } = useStore.getState();
  const touched = [cardId, cards[cardId]?.origin].filter((id): id is string => !!id && !!states[id]);
  const before = Object.fromEntries(touched.map((id) => [id, { want: states[id].want, coming: states[id].coming }]));
  addOwned(cardId, lang, qty);
  return () => {
    useStore.getState().addOwned(cardId, lang, -qty);
    useStore.getState().putCounts(before);
  };
}

/** The copies of these cards that were on their way are here: all of them go to the collection. Returns the undo. */
export function arrive(cards: Card[], lang?: Lang): () => void {
  const { states, settings } = useStore.getState();
  const undo = cards.flatMap((c) => {
    const qty = states[c.id]?.coming ?? 0;
    return qty ? [gain(c.id, lang ?? langForDb(c.db) ?? settings.defaultLang, qty)] : [];
  });
  return () => [...undo].reverse().forEach((u) => u());
}
