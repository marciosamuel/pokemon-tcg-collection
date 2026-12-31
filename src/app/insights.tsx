import { InsightsScreen } from '../features/insights/InsightsScreen';
import { useScreenProps } from '../navigation';

export default function InsightsRoute() {
  return <InsightsScreen {...useScreenProps<'Insights'>()} />;
}
