import { ListsScreen } from '../features/binders/ListsScreen';
import { useScreenProps } from '../navigation';

export default function ListsRoute() {
  return <ListsScreen {...useScreenProps<'Lists'>()} />;
}
