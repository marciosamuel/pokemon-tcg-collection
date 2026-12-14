import { useColorScheme } from 'react-native';
import { useStore } from '../store';

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  link: string;
  danger: string;
  success: string;
  warnBg: string;
  warnText: string;
  pattern: string;
  /** Two tones of a card, from its top left corner to its bottom right one. */
  card: string[];
  dark: boolean;
};

export const light: Palette = {
  bg: '#F3F5FB',
  surface: '#FFFFFF',
  surface2: '#E9EDF7',
  border: '#DFE4F0',
  text: '#0E1430',
  muted: '#56607F',
  primary: '#0E1430',
  onPrimary: '#FFFFFF',
  accent: '#FFD23F',
  onAccent: '#0A0F1F',
  link: '#2F5BFF',
  danger: '#D4283C',
  success: '#0B7A4E',
  warnBg: '#FFF0C2',
  warnText: '#6B4D00',
  pattern: 'rgba(14,20,48,0.05)',
  card: ['#FFFFFF', '#EDF1FB'],
  dark: false,
};

export const dark: Palette = {
  bg: '#0A0F1F',
  surface: '#131A2E',
  surface2: '#1B2440',
  border: '#26304F',
  text: '#F4F6FF',
  muted: '#9AA6C7',
  primary: '#FFD23F',
  onPrimary: '#0A0F1F',
  accent: '#FFD23F',
  onAccent: '#0A0F1F',
  link: '#8FB6FF',
  danger: '#FF7A8A',
  success: '#6FE0A8',
  warnBg: '#3A2E0E',
  warnText: '#FFE08A',
  pattern: 'rgba(255,255,255,0.06)',
  card: ['#1B2542', '#10172A'],
  dark: true,
};

/** Energy type colors, used for binder and deck covers. */
export const TYPE_COLORS: { key: string; label: string; color: string }[] = [
  { key: 'Grass', label: 'Planta', color: '#3FA65A' },
  { key: 'Fire', label: 'Fogo', color: '#F2603D' },
  { key: 'Water', label: 'Água', color: '#2E90E6' },
  { key: 'Lightning', label: 'Elétrico', color: '#F2B705' },
  { key: 'Psychic', label: 'Psíquico', color: '#8A54E0' },
  { key: 'Fighting', label: 'Luta', color: '#C96A32' },
  { key: 'Darkness', label: 'Escuridão', color: '#1F4E63' },
  { key: 'Metal', label: 'Metal', color: '#7E8CA0' },
  { key: 'Dragon', label: 'Dragão', color: '#B8922A' },
  { key: 'Fairy', label: 'Fada', color: '#E0528F' },
  { key: 'Colorless', label: 'Incolor', color: '#9C9589' },
];

export const EXTRA_COLORS = ['#FF5468', '#4C8DFF', '#19A7A0', '#5B46D6', '#0E1430', '#3C4566'];

export const typeColor = (type?: string) => TYPE_COLORS.find((t) => t.key === type)?.color;

/** Readable text color (white or navy) over a solid cover color. */
export function onColor(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0A0F1F' : '#FFFFFF';
}

/** Chip colors for built-in statuses, per theme: [bg, fg]. */
const chipColors: Record<string, { light: [string, string]; dark: [string, string] }> = {
  green: { light: ['#DDF6EA', '#0B6B45'], dark: ['#12352A', '#6FE0A8'] },
  blue: { light: ['#E3EBFF', '#2443B8'], dark: ['#1B2A55', '#9DBBFF'] },
  orange: { light: ['#FFE9D6', '#9A4A0B'], dark: ['#3A2614', '#F5B36E'] },
  pink: { light: ['#FFE1E6', '#B01E33'], dark: ['#3B1C24', '#FF8FA0'] },
  yellow: { light: ['#FFF0C2', '#6B4D00'], dark: ['#3A2E0E', '#FFD23F'] },
  gray: { light: ['#E9EDF7', '#3C4566'], dark: ['#1B2440', '#C3CBE3'] },
};

export function chip(color: string, p: Palette): { bg: string; fg: string } {
  const c = chipColors[color] ?? chipColors.gray;
  const [bg, fg] = p.dark ? c.dark : c.light;
  return { bg, fg };
}

export const HEADING = 'SpaceGrotesk_700Bold';

export function usePalette(): Palette {
  const scheme = useColorScheme();
  const pref = useStore((s) => s.settings.theme);
  const mode = pref === 'system' ? scheme ?? 'light' : pref;
  return mode === 'dark' ? dark : light;
}
