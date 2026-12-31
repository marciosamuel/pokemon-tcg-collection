import { useColorScheme } from 'react-native';
import { useStore } from '../store';
import { dark, light, type Palette } from './colors';

export * from './colors';

/** Titles and numbers. `DISPLAY` is the heavier cut, for the name of a screen and the largest number on it. */
export const HEADING = 'Rubik_700Bold';
export const DISPLAY = 'Rubik_800ExtraBold';

export function usePalette(): Palette {
  const scheme = useColorScheme();
  const pref = useStore((s) => s.settings.theme);
  const mode = pref === 'system' ? scheme ?? 'light' : pref;
  return mode === 'dark' ? dark : light;
}
