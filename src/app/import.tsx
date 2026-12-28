import { ImportScreen } from '../features/import/ImportScreen';
import { useScreenProps } from '../navigation';

export default function ImportRoute() {
  return <ImportScreen {...useScreenProps<'Import'>()} />;
}
