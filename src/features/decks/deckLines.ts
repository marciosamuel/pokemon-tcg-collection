import type { Card, Deck } from '../../types';
import { fetchCard, type CardDb } from '../../data/tcgdex';
import { useStore } from '../../store';
import { restamp } from '../cards/stamps';
import { linesOf, type DeckLine } from './deckPrints';

/**
 * The cards of a deck as a list for the game needs them: each with its kind known, or an Item would
 * be written among the Pokémon. A card picked from a list comes with name and number only, so the
 * ones not read yet are read first. `unread` counts the ones that could not be.
 */
export async function readDeckLines(deck: Pick<Deck, 'cards'>, wait = 8000): Promise<{ lines: DeckLine[]; unread: number }> {
  const need = linesOf(deck, useStore.getState().cards).filter((x) => !x.card.category);
  if (need.length) {
    const read = Promise.all(
      need.map(({ card }) =>
        fetchCard(card.origin ?? card.id, card.db as CardDb | undefined)
          .then((r): Card | null => restamp(r.card, card))
          .catch(() => null),
      ),
    ).then((found) => useStore.getState().upsertCards(found.filter((c): c is Card => !!c)));
    await Promise.race([read, new Promise((done) => setTimeout(done, wait))]);
  }
  const lines = linesOf(deck, useStore.getState().cards);
  return { lines, unread: lines.filter((x) => !x.card.category).length };
}

/** What to say after the list was copied. */
export const copiedNote = (unread: number): string =>
  unread ? `Lista copiada, mas não foi possível ler ${unread === 1 ? '1 carta' : `${unread} cartas`}: confira a seção ${unread === 1 ? 'dela' : 'delas'} antes de importar.` : 'Lista copiada. Cole em Importar no TCG Live.';
