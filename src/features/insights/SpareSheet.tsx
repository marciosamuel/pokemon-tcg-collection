import React from 'react';
import { Text, View } from 'react-native';
import { fmtBRL } from '../../lib/format';
import { ownedKey, useStore } from '../../store';
import type { Card, Owned } from '../../types';
import { toastUndo } from '../../ui/Dialog';
import { Sheet } from '../../ui/Sheet';
import { usePalette } from '../../ui/theme';
import { Button, H2, Muted } from '../../ui/ui';
import { useLocalNames } from '../../data/local';
import { cardCode } from '../../lib/format';

export type Spare = { card: Card; qty: number; price?: number };

const SHOWN = 40;

/** Takes the spare copies of each card out of its rows, one per language, as copies for trade. */
function offered(owned: Record<string, Owned>, spares: Spare[]): Record<string, Owned> {
  const out = { ...owned };
  const rows = new Map<string, Owned[]>();
  for (const o of Object.values(owned)) rows.set(o.cardId, [...(rows.get(o.cardId) ?? []), o]);
  for (const s of spares) {
    let left = s.qty;
    for (const o of rows.get(s.card.id) ?? []) {
      const n = Math.min(left, o.qty - o.trade);
      if (n <= 0) continue;
      left -= n;
      out[ownedKey(o.cardId, o.lang)] = { ...o, trade: o.trade + n };
    }
  }
  return out;
}

/** The copies nothing is waiting for, and the way to offer all of them at once. */
export function SpareSheet({ spares, onClose }: { spares: Spare[]; onClose: () => void }) {
  const p = usePalette();
  const local = useLocalNames();
  const copies = spares.reduce((a, s) => a + s.qty, 0);
  const offer = () => {
    const before = useStore.getState().owned;
    useStore.setState({ owned: offered(before, spares) });
    const after = useStore.getState().owned;
    // Undo only puts back what was there if nothing changed the collection since.
    toastUndo(`${copies} cópias para troca`, () => useStore.getState().owned === after && useStore.setState({ owned: before }));
    onClose();
  };
  return (
    <Sheet visible onClose={onClose}>
      <View style={{ gap: 12, paddingHorizontal: 8 }}>
        <H2>Cópias que sobram</H2>
        <Muted>Passam das 4 que um deck usa, ou são de cartas fora de todo deck e fichário. As que já estão para troca não entram.</Muted>
        <Button label={`Colocar ${copies} para troca`} icon="repeat" variant="accent" onPress={offer} />
        <View>
          {spares.slice(0, SHOWN).map((s, i) => (
            <View key={s.card.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: p.border }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: p.text, fontSize: 15, fontWeight: '600' }}>{`${s.qty}x ${local.name(s.card)}`}</Text>
                <Muted>{cardCode(s.card)}</Muted>
              </View>
              <Text style={{ color: s.price ? p.text : p.muted, fontSize: 14, fontWeight: '600' }}>{s.price ? fmtBRL(s.price * s.qty) : 'sem preço'}</Text>
            </View>
          ))}
        </View>
        {spares.length > SHOWN ? <Muted>{`E mais ${spares.length - SHOWN} cartas de menor valor.`}</Muted> : null}
      </View>
    </Sheet>
  );
}
