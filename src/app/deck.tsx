import { DeckScreen } from '../features/decks/DeckScreen';
import { useScreenProps } from '../navigation';

export default function DeckRoute() {
  return <DeckScreen {...useScreenProps<'Deck'>()} />;
}
