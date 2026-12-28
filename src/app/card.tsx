import { CardScreen } from '../features/cards/CardScreen';
import { useScreenProps } from '../navigation';

export default function CardRoute() {
  return <CardScreen {...useScreenProps<'Card'>()} />;
}
