import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

// Original line glyphs inspired by the energy types (not the official symbols).
const GLYPHS: Record<string, React.ReactNode> = {
  bolt: <Path d="M13 2L5 14h6l-1 8 8-12h-6z" />,
  drop: <Path d="M12 3C8 9 6 12 6 15a6 6 0 0 0 12 0c0-3-2-6-6-12z" />,
  flame: <Path d="M12 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9z" />,
  leaf: <Path d="M5 19C5 9 11 5 19 5c0 8-4 14-14 14zM5 19l8-8" />,
  moon: <Path d="M17 14A7 7 0 1 1 10 5a5.5 5.5 0 0 0 7 9z" />,
  star: <Path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />,
  eye: (
    <>
      <Path d="M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7z" />
      <Circle cx={12} cy={12} r={2.5} />
    </>
  ),
  hex: <Path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />,
};

const PLACE: [string, number, number, number][] = [
  ['bolt', 8, 10, -12],
  ['drop', 70, 4, 10],
  ['flame', 128, 22, -8],
  ['leaf', 36, 58, 14],
  ['moon', 98, 66, -10],
  ['star', 150, 84, 0],
  ['eye', 6, 112, 6],
  ['hex', 64, 122, -14],
  ['bolt', 124, 132, 12],
];

let seq = 0;

/** Tiled energy-glyph pattern that fills its parent. `color` should include alpha. */
export const EnergyPattern = React.memo(function EnergyPattern({ color }: { color: string }) {
  const id = React.useMemo(() => `energy-${seq++}`, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={184} height={168} patternUnits="userSpaceOnUse">
            <G fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
              {PLACE.map(([name, x, y, r], i) => (
                <G key={i} transform={`translate(${x} ${y}) rotate(${r} 12 12)`}>
                  {GLYPHS[name]}
                </G>
              ))}
            </G>
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
});
