import { useColorScheme } from 'react-native';
import { useStore } from '../store';
import { dark, light, type Palette } from './colors';

export * from './colors';

export const HEADING = 'SpaceGrotesk_700Bold';

export function usePalette(): Palette {
  const scheme = useColorScheme();
  const pref = useStore((s) => s.settings.theme);
  const mode = pref === 'system' ? scheme ?? 'light' : pref;
  return mode === 'dark' ? dark : light;
}
