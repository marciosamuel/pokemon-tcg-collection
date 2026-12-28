import { DeckNeedsScreen } from '../features/decks/DeckNeedsScreen';
import { useScreenProps } from '../navigation';

export default function DeckNeedsRoute() {
  return <DeckNeedsScreen {...useScreenProps<'DeckNeeds'>()} />;
}
