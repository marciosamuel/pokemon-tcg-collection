import { fetchCard } from '../../data/tcgdex';
import { useQuotes } from '../quotes/quotes';
import { useStore } from '../../store';
import type { Card } from '../../types';

/**
 * Cards that have a quote or a numbering kept but are in no part of the collection. Quotes are
 * written apart from the collection, so after a save of the collection was lost they are the only
 * trace of the cards that went with it.
 */
export function strayIds(): string[] {
  const { owned, states, decks } = useStore.getState();
  const { liga, prints } = useQuotes.getState();
  const mine = new Set<string>(Object.values(owned).map((o) => o.cardId));
  for (const [id, st] of Object.entries(states)) if (st.want > 0 || st.coming || st.lists.length) mine.add(id);
  for (const d of decks) for (const c of d.cards) mine.add(c.cardId);
  const at = (id: string) => liga[id]?.at ?? 0;
  return Array.from(new Set([...Object.keys(liga), ...Object.keys(prints)]))
    .filter((id) => !mine.has(id))
    // The last ones quoted first: those are the ones a lost save took.
    .sort((a, b) => at(b) - at(a));
}

/** The stray cards the app can show: the ones it still knows and the ones the card database gives back. */
export async function strayCards(): Promise<Card[]> {
  const known = useStore.getState().cards;
  const ids = strayIds();
  const out = new Map<string, Card>();
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++];
      if (known[id]) out.set(id, known[id]);
      // A stamped print or a card of an Asian database cannot be asked for by its id alone.
      else if (!id.includes('~')) await fetchCard(id).then(({ card }) => out.set(id, card), () => undefined);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const cards = ids.map((id) => out.get(id)).filter((c): c is Card => !!c);
  useStore.getState().upsertCards(cards);
  return cards;
}
