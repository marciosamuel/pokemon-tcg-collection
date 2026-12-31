import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useGridWidth } from '../hooks';
import { useStore } from '../store';
import type { Layout } from '../types';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { HEADING, usePalette } from './theme';
import { Chip, H2, Muted } from './ui';

/** Up to four: with five, Android could not draw a fast scroll in time and the screen stayed empty. */
export const COLUMN_CHOICES = [2, 3, 4] as const;
const MOST = 4;
const DEFAULT_COLUMNS = 3;

/** The space between the cards of a grid: tighter as more of them share the row. */
const gapFor = (columns: number) => (columns > 3 ? 8 : 12);

/**
 * How many cards go in a row, one choice for every grid of cards of the app, and the width that
 * leaves for each. Two in a row of decks, binders and expansions stay as they are.
 */
export function useCardColumns(padding = 20): { columns: number; gap: number; width: number; setColumns: (n: number) => void } {
  const columns = Math.min(MOST, useStore((s) => s.settings.cardColumns) ?? DEFAULT_COLUMNS);
  const gap = gapFor(columns);
  const width = useGridWidth(columns, padding, gap);
  return { columns, gap, width, setColumns: (n) => useStore.getState().setSettings({ cardColumns: n }) };
}

/** The button of a list of cards that opens how to see it: a list, or a grid with 2 to 4 cards in a row. */
export function ViewOptions({ layout, onLayout }: { layout: Layout; onLayout: (l: Layout) => void }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const { columns, setColumns } = useCardColumns();
  // A choice closes the panel, so what it did is seen at once.
  const choose = (l: Layout) => {
    setOpen(false);
    onLayout(l);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Como ver as cartas"
        accessibilityValue={{ text: layout === 'list' ? 'Lista' : `Grade de ${columns}` }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ minWidth: 44, height: 44, borderRadius: 22, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: p.surface, opacity: pressed ? 0.7 : 1 })}
      >
        <Icon name={layout === 'list' ? 'list' : 'grid'} size={18} color={p.text} />
        {layout === 'grid' ? <Text style={{ fontFamily: HEADING, fontSize: 14, color: p.text }}>{columns}</Text> : null}
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <View style={{ gap: 14, paddingHorizontal: 8, paddingBottom: 8 }}>
          <H2>Como ver as cartas</H2>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Grade" accessibilityLabel="Ver em grade" active={layout === 'grid'} onPress={() => choose('grid')} />
            <Chip label="Lista" accessibilityLabel="Ver em lista" active={layout === 'list'} onPress={() => choose('list')} />
          </View>
          <Muted style={{ fontWeight: '600' }}>Cartas por linha na grade</Muted>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {COLUMN_CHOICES.map((n) => {
              const on = layout === 'grid' && n === columns;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${n} cartas por linha`}
                  onPress={() => {
                    setColumns(n);
                    choose('grid');
                  }}
                  style={{ flex: 1, height: 74, borderRadius: 18, backgroundColor: on ? p.accent : p.surface2, alignItems: 'center', justifyContent: 'center', gap: 8 }}
                >
                  <View style={{ flexDirection: 'row', gap: 3 }}>
                    {Array.from({ length: n }, (_, i) => (
                      <View key={i} style={{ width: Math.floor(42 / n) - 2, height: 18, borderRadius: 2, backgroundColor: on ? p.onAccent : p.muted }} />
                    ))}
                  </View>
                  <Text style={{ fontFamily: HEADING, fontSize: 16, color: on ? p.onAccent : p.text }}>{n}</Text>
                </Pressable>
              );
            })}
          </View>
          <Muted style={{ fontSize: 12 }}>O número de cartas por linha vale para todas as telas de cartas.</Muted>
        </View>
      </Sheet>
    </>
  );
}
