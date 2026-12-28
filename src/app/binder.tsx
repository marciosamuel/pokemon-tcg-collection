import { BinderScreen } from '../features/binders/BinderScreen';
import { useScreenProps } from '../navigation';

export default function BinderRoute() {
  return <BinderScreen {...useScreenProps<'Binder'>()} />;
}
