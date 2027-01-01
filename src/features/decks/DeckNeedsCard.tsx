import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '../../navigation';
import { useStore } from '../../store';
import type { Deck } from '../../types';
import { Icon } from '../../ui/Icon';
import { usePalette } from '../../ui/theme';
import { Button, Muted } from '../../ui/ui';
import { count } from '../../lib/format';
import { needTotals, type DeckNeed } from './deckNeeds';
import { useNeedsActions } from './needsActions';

/** What is left to get for all the decks, with the two things to do about it one tap away. */
export function DeckNeedsCard({ rows, picked }: { rows: DeckNeed[]; picked: Deck[] }) {
  const p = usePalette();
  const nav = useNavigation();
  const total = useStore((s) => s.decks.length);
  const totals = needTotals(rows);
  const { ask, proxy } = useNeedsActions(rows);
  return (
    <View style={{ backgroundColor: p.surface, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 18 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Faltantes de todos os decks"
        onPress={() => nav.navigate('DeckNeeds')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1, padding: 12 })}
      >
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="list" size={18} color={p.link} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>Faltantes de todos os decks</Text>
          <Muted style={{ fontSize: 12 }}>
            {!picked.length
              ? 'Nenhum deck na soma. Toque para escolher.'
              : totals.missing
                ? `${totals.missing === 1 ? 'Falta 1 cópia' : `Faltam ${totals.missing} cópias`} de ${count(totals.cards, 'carta', 'cartas')} para ter ${picked.length === total ? 'todos' : `${picked.length} de ${total} decks`} ao mesmo tempo.${totals.coming ? ` Mais ${totals.coming} a caminho.` : ''}`
                : totals.coming
                  ? `Só falta chegar: ${count(totals.coming, 'cópia', 'cópias')} a caminho.`
                  : 'Você tem tudo que eles pedem ao mesmo tempo.'}
          </Muted>
        </View>
        <Icon name="chevron" size={18} color={p.muted} />
      </Pressable>
      {totals.missing ? (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingBottom: 12 }}>
          <Button small label="Pedir as cartas" icon="share" variant="accent" style={{ flex: 1 }} onPress={ask} />
          <Button small label="Imprimir proxy" icon="printer" variant="secondary" style={{ flex: 1 }} onPress={proxy} />
        </View>
      ) : null}
    </View>
  );
}
