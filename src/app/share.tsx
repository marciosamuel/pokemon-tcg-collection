import { ShareScreen } from '../features/share/ShareScreen';
import { useScreenProps } from '../navigation';

export default function ShareRoute() {
  return <ShareScreen {...useScreenProps<'Share'>({ kind: 'want', title: '', items: [] })} />;
}
