import React from 'react';
import { View } from 'react-native';
import { Icon } from './Icon';
import { usePalette } from './theme';

const SIZE = 58;
const BAND = 6;
const INK = '#0B1024';

/** The search tab: a ball with the magnifier in its button, which turns yellow while the tab is open. Plain views, no SVG. */
export function PokeBall({ active }: { active: boolean }) {
  const p = usePalette();
  return (
    // The ring in the color of the bar cuts the ball out of it.
    <View style={{ width: SIZE + 8, height: SIZE + 8, borderRadius: SIZE, backgroundColor: p.bar, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: 'hidden', borderWidth: 3, borderColor: INK, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: SIZE / 2 - 3, backgroundColor: '#E6394A' }} />
        <View style={{ position: 'absolute', top: (SIZE - BAND) / 2 - 3, left: 0, right: 0, height: BAND, backgroundColor: INK }} />
        <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: INK, backgroundColor: active ? '#FFD23F' : '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="search" size={15} color={INK} />
        </View>
      </View>
    </View>
  );
}
