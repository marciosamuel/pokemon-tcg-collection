import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { SetBrief } from '../../data/tcgdex';
import { count } from '../../lib/format';
import { Icon } from '../../ui/Icon';
import { HEADING, usePalette } from '../../ui/theme';

/** The expansions that answer to what was typed, in one row over the cards that do. */
export function SetHits({ sets, nameOf, ownedIn, onOpen }: { sets: SetBrief[]; nameOf: (set: SetBrief) => string; ownedIn: (setId: string) => number; onOpen: (set: SetBrief) => void }) {
  const p = usePalette();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
      {sets.map((set) => {
        const total = set.cardCount?.total ?? 0;
        const owned = ownedIn(set.id);
        return (
          <Pressable
            key={set.id}
            accessibilityRole="button"
            accessibilityLabel={`Abrir a expansão ${nameOf(set)}`}
            onPress={() => onOpen(set)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, maxWidth: 260, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: p.border, backgroundColor: pressed ? p.surface2 : p.surface })}
          >
            <Icon name="package" size={18} color={p.link} />
            <View style={{ flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: HEADING, fontSize: 14, color: p.text }}>
                {nameOf(set)}
              </Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: p.muted }}>
                {total ? (owned ? `${owned} de ${total} na coleção` : count(total, 'carta', 'cartas')) : 'Expansão'}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
