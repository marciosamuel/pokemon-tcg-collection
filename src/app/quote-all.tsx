import { QuoteAllScreen } from '../features/quotes/QuoteAllScreen';
import { useScreenProps } from '../navigation';

export default function QuoteAllRoute() {
  return <QuoteAllScreen {...useScreenProps<'QuoteAll'>()} />;
}
