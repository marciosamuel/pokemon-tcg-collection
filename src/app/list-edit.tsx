import { ListEditScreen } from '../features/binders/ListsScreen';
import { useScreenProps } from '../navigation';

export default function ListEditRoute() {
  return <ListEditScreen {...useScreenProps<'ListEdit'>()} />;
}
