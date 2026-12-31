import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Serie } from '../../data/tcgdex';
import { HEADING, usePalette } from '../../ui/theme';
import { count } from '../../lib/format';
import { SurfaceGradient } from '../../ui/Gradient';
import { Icon } from '../../ui/Icon';

/** Row for one series of expansions: its logo, its name, how many expansions it has and how many have cards of the collection. */
export function SerieTile({ serie, name, started, onPress, width }: { serie: Serie; name: string; started: number; onPress: () => void; /** Set in a grid: the logo goes on top of the name. */ width?: number }) {
  const p = usePalette();
  const [failed, setFailed] = useState(false);
  // A series without a logo of its own borrows the one of its newest expansion.
  const logo = serie.logo ?? serie.sets.find((s) => s.logo)?.logo;
  if (width)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        accessibilityLabel={`Abrir a série ${name}`}
        style={({ pressed }) => ({ width, backgroundColor: p.surface, borderWidth: 1, borderColor: started ? p.link : p.border, borderRadius: 18, overflow: 'hidden', opacity: pressed ? 0.8 : 1 })}
      >
        <View style={{ height: 84, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
          {logo && !failed ? (
            <Image source={`${logo}.webp`} style={{ width: width - 28, height: 60 }} contentFit="contain" cachePolicy="disk" transition={150} onError={() => setFailed(true)} />
          ) : (
            <Text style={{ fontFamily: HEADING, fontSize: 24, color: p.muted }}>{(serie.id || name).slice(0, 4).toUpperCase()}</Text>
          )}
        </View>
        <View style={{ padding: 12, gap: 4 }}>
          <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 14, color: p.text, minHeight: 36 }}>
            {name}
          </Text>
          <Text numberOfLines={2} style={{ fontSize: 11, color: p.muted }}>
            {count(serie.sets.length, 'expansão', 'expansões')}
            {started ? ` · você tem de ${started}` : ''}
          </Text>
        </View>
      </Pressable>
    );
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      accessibilityLabel={`Abrir a série ${name}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: p.surface, borderWidth: 1, borderColor: started ? p.link : p.border, borderRadius: 18, padding: 12, overflow: 'hidden', opacity: pressed ? 0.8 : 1 })}
    >
      <SurfaceGradient />
      <View style={{ width: 104, height: 60, borderRadius: 12, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {logo && !failed ? (
          <Image source={`${logo}.webp`} style={{ width: 88, height: 46 }} contentFit="contain" cachePolicy="disk" transition={150} onError={() => setFailed(true)} />
        ) : (
          <Text style={{ fontFamily: HEADING, fontSize: 18, color: p.muted }}>{(serie.id || name).slice(0, 4).toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 16, color: p.text }}>
          {name}
        </Text>
        <Text style={{ fontSize: 12, color: p.muted }}>
          {count(serie.sets.length, 'expansão', 'expansões')}
          {started ? ` · você tem cartas de ${started}` : ''}
        </Text>
      </View>
      <Icon name="chevron" size={18} color={p.muted} />
    </Pressable>
  );
}
