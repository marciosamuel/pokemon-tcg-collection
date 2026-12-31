import { ComingScreen } from '../features/collection/ComingScreen';
import { useScreenProps } from '../navigation';

export default function ComingRoute() {
  return <ComingScreen {...useScreenProps<'Coming'>()} />;
}
