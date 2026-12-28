import { SettingsScreen } from '../features/settings/SettingsScreen';
import { useScreenProps } from '../navigation';

export default function SettingsRoute() {
  return <SettingsScreen {...useScreenProps<'Settings'>()} />;
}
