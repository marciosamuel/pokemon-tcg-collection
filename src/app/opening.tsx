import { OpeningScreen } from '../features/openings/OpeningScreen';
import { useScreenProps } from '../navigation';

export default function OpeningRoute() {
  return <OpeningScreen {...useScreenProps<'Opening'>()} />;
}
