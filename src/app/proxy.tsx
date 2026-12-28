import { ProxyScreen } from '../features/proxy/ProxyScreen';
import { useScreenProps } from '../navigation';

export default function ProxyRoute() {
  return <ProxyScreen {...useScreenProps<'Proxy'>({ title: '', items: [] })} />;
}
