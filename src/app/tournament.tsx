import { TournamentScreen } from '../features/decks/TournamentScreen';
import { useScreenProps } from '../navigation';

export default function TournamentRoute() {
  return <TournamentScreen {...useScreenProps<'Tournament'>()} />;
}
