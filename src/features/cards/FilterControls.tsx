import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Icon } from '../../ui/Icon';
import { inkOn, usePalette } from '../../ui/theme';

/** The button that opens the filters, the same in every screen, with how many are on. */
export function FilterButton({ count, label = 'Filtrar', onPress }: { count: number; label?: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={count ? { text: `${count} ligados` } : undefined}
      onPress={onPress}
      style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, backgroundColor: count ? p.accent : p.surface, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <Icon name="filter" size={18} color={count ? p.onAccent : p.text} />
      {count ? (
        <View style={{ position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: p.text, alignItems: 'center', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 11, fontWeight: '800', color: p.bg }}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export type ActiveFilter = { key: string; label: string; dot?: string; onRemove: () => void };

/** What is on: a tap takes one off, and the first pill takes all. Nothing is drawn while nothing is on. */
export function ActiveFilterChips({ items, onClear }: { items: ActiveFilter[]; onClear: () => void }) {
  const p = usePalette();
  if (!items.length) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Limpar os filtros" onPress={onClear} hitSlop={6} style={({ pressed }) => ({ minHeight: 36, borderRadius: 18, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: p.accent, opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: p.onAccent }}>Limpar</Text>
      </Pressable>
      {items.map((f) => {
        const fg = f.dot ? inkOn(f.dot) : p.text;
        return (
          <Pressable
            key={f.key}
            accessibilityRole="button"
            accessibilityLabel={`Remover o filtro ${f.label}`}
            onPress={f.onRemove}
            hitSlop={6}
            style={({ pressed }) => ({ minHeight: 36, borderRadius: 18, paddingLeft: 14, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: f.dot ?? p.surface2, opacity: pressed ? 0.7 : 1 })}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: fg }}>{f.label}</Text>
            <Icon name="close" size={14} color={fg} />
          </Pressable>
        );
      })}
    </>
  );
}

/** The same pills in a row of their own under the search. */
export function ActiveFilters(props: { items: ActiveFilter[]; onClear: () => void }) {
  if (!props.items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
      <ActiveFilterChips {...props} />
    </ScrollView>
  );
}
