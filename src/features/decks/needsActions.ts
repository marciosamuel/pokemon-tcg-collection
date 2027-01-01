import * as Clipboard from 'expo-clipboard';
import { Linking } from 'react-native';
import { LIGA_LIST_URL } from '../../lib/format';
import { useNavigation } from '../../navigation';
import { useStore } from '../../store';
import { toast } from '../../ui/Dialog';
import { listLiga } from '../collection/exportList';
import type { DeckNeed } from './deckNeeds';

/** Under this key the share screen keeps the list as the person changed it. */
export const NEEDS_SAVE_KEY = 'decks';

/** Asking for the copies all the decks miss, buying them at Liga Pokémon, and printing them as proxies. */
export function useNeedsActions(rows: DeckNeed[]): { ask: () => void; buy: () => Promise<void>; proxy: () => void } {
  const nav = useNavigation();
  const items = (qty: (r: DeckNeed) => number) => {
    const { cards } = useStore.getState();
    return rows.filter((r) => qty(r) > 0 && cards[r.cardId]).map((r) => ({ cardId: r.cardId, qty: qty(r) }));
  };
  return {
    ask: () => nav.navigate('Share', { saveKey: NEEDS_SAVE_KEY, kind: 'want', title: 'Faltam para os meus decks', items: items((r) => r.missing) }),
    // The store has no address that takes the list filled in: it is copied, and its page opens to paste it.
    buy: async () => {
      const { cards } = useStore.getState();
      await Clipboard.setStringAsync(await listLiga(items((r) => r.missing).map((i) => ({ card: cards[i.cardId], qty: i.qty }))));
      toast('Lista copiada. Cole na Compra por Lista da Liga.', true);
      await Linking.openURL(LIGA_LIST_URL).catch(() => toast('Lista copiada, mas a página da Liga não abriu.', true));
    },
    // A bought card still has to be played with a proxy until it arrives.
    proxy: () => nav.navigate('Proxy', { title: 'Proxy das faltantes dos decks', items: items((r) => r.missing + r.coming) }),
  };
}
