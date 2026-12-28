import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { TYPE_COLORS, onColor, usePalette } from '../../ui/theme';
import { mix } from '../../ui/Gradient';

// Original line glyphs inspired by the energy types (not the official symbols).
const GLYPHS: Record<string, React.ReactNode> = {
  Grass: <Path d="M5 19C5 9 11 5 19 5c0 8-4 14-14 14zM5 19l8-8" />,
  Fire: <Path d="M12 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9z" />,
  Water: <Path d="M12 3C8 9 6 12 6 15a6 6 0 0 0 12 0c0-3-2-6-6-12z" />,
  Lightning: <Path d="M13 2L5 14h6l-1 8 8-12h-6z" />,
  Psychic: (
    <>
      <Path d="M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7z" />
      <Circle cx={12} cy={12} r={2.5} />
    </>
  ),
  Fighting: <Path d="M12 3l2 5 5-2-2 5 5 1-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-1-2-5 5 2z" />,
  Darkness: <Path d="M17 14A7 7 0 1 1 10 5a5.5 5.5 0 0 0 7 9z" />,
  Metal: <Path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />,
  Dragon: <Path d="M4 7l8 6 8-6M4 13l8 6 8-6" />,
  Fairy: <Path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />,
  Colorless: <Path d="M12 4v16M5 8l14 8M19 8L5 16" />,
};

/**
 * The Pokémon types in one row, each in its color, the way a deck builder offers them: a tap filters
 * by the type, another tap lets it go. With `counts`, only the types that have cards are drawn.
 */
export function TypeBar({ active, onToggle, counts }: { active: string[]; onToggle: (type: string) => void; counts?: Record<string, number> }) {
  const p = usePalette();
  const types = counts ? TYPE_COLORS.filter((t) => counts[t.key] || active.includes(t.key)) : TYPE_COLORS;
  if (!types.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
      {types.map((t) => {
        const on = active.includes(t.key);
        // On the dark theme the deep colors (Darkness) are lifted, or the glyph sinks into the button.
        const line = p.dark ? mix(t.color, '#FFFFFF', 0.3) : t.color;
        const fg = on ? onColor(t.color) : line;
        const n = counts?.[t.key];
        return (
          <Pressable
            key={t.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Tipo ${t.label}`}
            hitSlop={3}
            onPress={() => onToggle(t.key)}
            style={({ pressed }) => ({
              height: 38,
              minWidth: 38,
              paddingHorizontal: n ? 10 : 0,
              borderRadius: 19,
              flexDirection: 'row',
              gap: 5,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? t.color : p.surface,
              borderWidth: 1.5,
              borderColor: on ? t.color : line,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <View style={{ width: 18, height: 18 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
                {GLYPHS[t.key]}
              </Svg>
            </View>
            {n ? <Text style={{ color: on ? fg : p.text, fontSize: 13, fontWeight: '700' }}>{n}</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
