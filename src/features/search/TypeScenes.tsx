import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useGridWidth } from '../../hooks';
import { Scene } from '../../ui/Scene';
import { sceneOf } from '../../ui/scenes';
import { HEADING, TYPE_COLORS } from '../../ui/theme';

/** The types as the places they live in, three to a row: a tap looks for the Pokémon of that type. */
export function TypeScenes({ onPick }: { onPick: (type: string) => void }) {
  const width = useGridWidth(3, 20, 8);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {/* Fairy left the game in 2020, so its tile gives way; the filter still has it. */}
      {TYPE_COLORS.filter((t) => t.key !== 'Fairy' && t.key !== 'Colorless').map((t) => (
        <Pressable
          key={t.key}
          accessibilityRole="button"
          accessibilityLabel={`Tipo ${t.label}`}
          onPress={() => onPick(t.key)}
          style={({ pressed }) => ({ width, height: 74, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 10, backgroundColor: t.color, opacity: pressed ? 0.8 : 1 })}
        >
          <Scene scene={sceneOf(undefined, t.key)!} scrim />
          <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 14, color: '#FFFFFF' }}>
            {t.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
