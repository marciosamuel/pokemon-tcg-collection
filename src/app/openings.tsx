import { OpeningsScreen } from '../features/openings/OpeningsScreen';
import { useScreenProps } from '../navigation';

export default function OpeningsRoute() {
  return <OpeningsScreen {...useScreenProps<'Openings'>()} />;
}
