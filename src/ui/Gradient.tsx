import React from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { deep, usePalette } from './theme';

/** A color moved toward another by `t` (0 keeps it, 1 gives the other). */
export function mix(hex: string, to: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.replace('#', '').slice(i, i + 2), 16);
  const out = [0, 2, 4].map((i) => Math.round(ch(hex, i) + (ch(to, i) - ch(hex, i)) * t));
  return `#${out.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

let seq = 0;

/**
 * Tallest wash that is painted, in layout points. On Android react-native-svg paints into a bitmap
 * as large as its view, and the system closes the app when asked to draw one over 100 MB: a card
 * holding a list of two hundred rows gets there. Past this height the parent keeps its plain color.
 */
const MAX_HEIGHT = 900;

/**
 * Wash of color that fills its parent, from the top left corner to the bottom right one, with a
 * soft light in the top right corner. Covers, banners and cards use it; the pattern of energy
 * glyphs is kept for the background of the screens.
 */
export const Gradient = React.memo(function Gradient({ colors, glow = 0 }: { colors: string[]; glow?: number }) {
  const id = React.useMemo(() => `wash-${seq++}`, []);
  const [tall, setTall] = React.useState(false);
  // On Android the drawing keeps the size it was first made with: a parent that grew is drawn again.
  const size = React.useRef('');
  const [drawn, setDrawn] = React.useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setTall(height > MAX_HEIGHT);
    const now = `${Math.round(width)}x${Math.round(height)}`;
    if (size.current && size.current !== now) setDrawn((n) => n + 1);
    size.current = now;
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {tall ? null : <Wash key={drawn} id={id} colors={colors} glow={glow} />}
    </View>
  );
});

function Wash({ id, colors, glow }: { id: string; colors: string[]; glow: number }) {
  return (
    // The cap holds from the first frame on, before the height of the parent is known.
    <View style={{ height: '100%', maxHeight: MAX_HEIGHT }}>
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
}

/** The wash of a cover or a banner in one color: lighter where the light falls, deeper at the far corner. */
export function ColorGradient({ color }: { color: string }) {
  const colors = React.useMemo(() => {
    const base = deep(color);
    return [mix(base, '#FFFFFF', 0.08), base, mix(base, '#000000', 0.3)];
  }, [color]);
  return <Gradient colors={colors} glow={0.16} />;
}

/** The quiet wash of a card of the app, in the colors of the theme. */
export function SurfaceGradient() {
  const p = usePalette();
  return <Gradient colors={p.card} />;
}
