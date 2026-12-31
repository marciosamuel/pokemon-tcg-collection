import { FlashList, type FlashListProps, type FlashListRef } from '@shopify/flash-list';
import React from 'react';
import { View } from 'react-native';
import type { Card } from '../types';
import { CardTile } from './ui';

export type CardGridRef<T> = FlashListRef<T>;

type Props<T> = Omit<FlashListProps<T>, 'renderItem' | 'numColumns'> & {
  columns: number;
  /** Space between the cells, across and down. */
  gap?: number;
  renderCell: (item: T, index: number) => React.ReactElement;
  listRef?: React.Ref<FlashListRef<T>>;
};

/**
 * A grid that only keeps the cells in sight and reuses them while it scrolls. Each cell is as
 * wide as the screen gave it (`useGridWidth`); the grid lines the cells up to the edges of their
 * columns, which leaves the same gap between them.
 */
export function CardGrid<T>({ columns, gap = 12, renderCell, listRef, ...rest }: Props<T>) {
  return (
    <FlashList
      ref={listRef}
      numColumns={columns}
      renderItem={({ item, index }) => {
        if (columns === 1) return <View style={{ paddingBottom: gap }}>{renderCell(item, index)}</View>;
        const col = index % columns;
        return <View style={{ alignItems: col === 0 ? 'flex-start' : col === columns - 1 ? 'flex-end' : 'center', paddingBottom: gap }}>{renderCell(item, index)}</View>;
      }}
      // Rows measured above the ones in sight would move the list under a fast scroll, over and over.
      maintainVisibleContentPosition={{ disabled: true }}
      {...rest}
    />
  );
}

type TileProps = React.ComponentProps<typeof CardTile>;

/**
 * A card of a grid that is only drawn again when what it shows changes. The screen hands over
 * one function for every card (see `useStable`), so a new render of the screen does not reach
 * the cells.
 */
export const CardCell = React.memo(function CardCell({
  onPressCard,
  onHoldCard,
  ...props
}: Omit<TileProps, 'onPress' | 'onLongPress'> & { onPressCard: (card: Card) => void; onHoldCard: (card: Card) => void }) {
  return <CardTile {...props} onPress={() => onPressCard(props.card)} onLongPress={() => onHoldCard(props.card)} />;
});
