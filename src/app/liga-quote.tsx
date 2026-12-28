import { LigaQuoteScreen } from '../features/quotes/LigaQuoteScreen';
import { useScreenProps } from '../navigation';

export default function LigaQuoteRoute() {
  return <LigaQuoteScreen {...useScreenProps<'LigaQuote'>()} />;
}
