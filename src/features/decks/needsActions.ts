import { useNavigation } from '../../navigation';
import { useStore } from '../../store';
import type { DeckNeed } from './deckNeeds';

/** Under this key the share screen keeps the list as the person changed it. */
export const NEEDS_SAVE_KEY = 'decks';

/** Asking for the copies all the decks miss, and printing them as proxies. */
export function useNeedsActions(rows: DeckNeed[]): { ask: () => void; proxy: () => void } {
  const nav = useNavigation();
  const items = () => {
    const { cards } = useStore.getState();
    return rows.filter((r) => r.missing > 0 && cards[r.cardId]).map((r) => ({ cardId: r.cardId, qty: r.missing }));
  };
  return {
    ask: () => nav.navigate('Share', { saveKey: NEEDS_SAVE_KEY, kind: 'want', title: 'Faltam para os meus decks', items: items() }),
    proxy: () => nav.navigate('Proxy', { title: 'Proxy das faltantes dos decks', items: items() }),
  };
}
