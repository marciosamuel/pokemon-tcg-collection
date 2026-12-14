import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { usePalette } from '../theme';

/** A color moved toward another by `t` (0 keeps it, 1 gives the other). */
export function mix(hex: string, to: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.replace('#', '').slice(i, i + 2), 16);
  const out = [0, 2, 4].map((i) => Math.round(ch(hex, i) + (ch(to, i) - ch(hex, i)) * t));
  return `#${out.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

let seq = 0;

/**
 * Wash of color that fills its parent, from the top left corner to the bottom right one, with a
 * soft light in the top right corner. Covers, banners and cards use it; the pattern of energy
 * glyphs is kept for the background of the screens.
 */
export const Gradient = React.memo(function Gradient({ colors, glow = 0 }: { colors: string[]; glow?: number }) {
  const id = React.useMemo(() => `wash-${seq++}`, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            {colors.map((c, i) => (
              <Stop key={i} offset={colors.length > 1 ? i / (colors.length - 1) : 0} stopColor={c} />
            ))}
          </LinearGradient>
          <RadialGradient id={`${id}-glow`} cx="88%" cy="0%" r="75%">
            <Stop offset={0} stopColor="#FFFFFF" stopOpacity={glow} />
            <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
        {glow > 0 ? <Rect width="100%" height="100%" fill={`url(#${id}-glow)`} /> : null}
      </Svg>
    </View>
  );
});

/** The wash of a cover or a banner in one color: lighter where the light falls, deeper at the far corner. */
export function ColorGradient({ color }: { color: string }) {
  const colors = React.useMemo(() => [mix(color, '#FFFFFF', 0.16), color, mix(color, '#000000', 0.3)], [color]);
  return <Gradient colors={colors} glow={0.22} />;
}

/** The quiet wash of a card of the app, in the colors of the theme. */
export function SurfaceGradient() {
  const p = usePalette();
  return <Gradient colors={p.card} />;
}
