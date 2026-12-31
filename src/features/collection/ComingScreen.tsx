import React, { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localName, useLocalNames } from '../../data/local';
import { useOwnedIndex } from '../../hooks';
import { cardCode, count } from '../../lib/format';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import type { Card } from '../../types';
import { alert, menu, toastUndo } from '../../ui/Dialog';
import { tick } from '../../ui/haptics';
import { MARKS, TERMS } from '../../ui/terms';
import { usePalette } from '../../ui/theme';
import { Button, CardImage, Empty, IconButton, Muted, Screen, Title } from '../../ui/ui';
import { CardPicker } from '../cards/CardPicker';
import { printLabel } from '../cards/finishes';
import { cardQuickMenu } from '../cards/quickMenu';
import { langForDb } from '../../data/tcgdex';
import { arrive, gain } from './arrival';

/** Everything that was bought and did not arrive yet; one tap takes a card that arrived to the collection. */
export function ComingScreen({ navigation }: StackProps<'Coming'>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const states = useStore((s) => s.states);
  const cards = useStore((s) => s.cards);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const idx = useOwnedIndex();
  const local = useLocalNames();
  const [adding, setAdding] = useState(false);

  const rows = useMemo(
    () =>
      Object.entries(states)
        .flatMap(([id, st]) => (st.coming && cards[id] ? [{ card: cards[id], qty: st.coming }] : []))
        .sort((a, b) => local.name(a.card).localeCompare(local.name(b.card)) || a.card.setCode.localeCompare(b.card.setCode)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [states, cards, local.names],
  );
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const around = rows.map((r) => r.card.id);

  // The row of a card that arrived leaves, and the next one takes its place under the finger.
  const last = useRef(0);
  const got = (card: Card, qty: number) => {
    const undo = gain(card.id, langForDb(card.db) ?? defaultLang, qty);
    last.current = Date.now();
    tick();
    toastUndo(`${localName(card)}: ${qty === 1 ? '1 cópia foi' : `${qty} cópias foram`} para a coleção`, undo);
  };
  const arrived = ({ card, qty }: { card: Card; qty: number }) => {
    if (Date.now() - last.current < 700) return;
    if (qty === 1) return got(card, 1);
    menu(`Quantas de ${localName(card)} chegaram?`, [
      { text: `As ${qty}`, icon: 'check', onPress: () => got(card, qty) },
      { text: 'Só 1', icon: 'plus', onPress: () => got(card, 1) },
    ]);
  };
  const allArrived = () =>
    alert('Chegaram todas?', `${total === 1 ? '1 cópia vai' : `${total} cópias vão`} para a coleção como ${defaultLang}.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Chegaram todas',
        onPress: () => toastUndo(`${total === 1 ? '1 cópia foi' : `${total} cópias foram`} para a coleção`, arrive(rows.map((r) => r.card))),
      },
    ]);
  const add = (card: Card) => {
    const s = useStore.getState();
    s.upsertCards([card]);
    s.setComing(card.id, (s.states[card.id]?.coming ?? 0) + 1);
    tick();
  };

  return (
    <Screen>
      <FlatList
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60 }}
        data={rows}
        keyExtractor={(r) => r.card.id}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
              <View style={{ flex: 1 }}>
                <Title>Cartas a caminho</Title>
                <Muted>{total ? `${count(total, 'cópia comprada', 'cópias compradas')} que ainda não ${total === 1 ? 'chegou' : 'chegaram'}.` : 'O que você comprou e ainda não chegou.'}</Muted>
              </View>
            </View>
            {rows.length > 1 ? <Button label="Chegaram todas" icon="check" variant="accent" onPress={allArrived} /> : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button small label="Adicionar carta" icon="plus" variant="secondary" style={{ flex: 1 }} onPress={() => setAdding(true)} />
              <Button small label="Importar compra" icon="download" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('Import', { target: 'coming' })} />
            </View>
          </View>
        }
        ListEmptyComponent={
          <Empty icon={MARKS.coming} title="Nenhuma carta a caminho" text="Quando comprar uma carta, marque aqui, na página dela ou segurando a carta. Ela sai da lista de desejos e do que falta nos decks, para você não comprar de novo." />
        }
        renderItem={({ item: r }) => {
          const owned = idx.get(r.card.id)?.qty ?? 0;
          const open = () => navigation.navigate('Card', { cardId: r.card.id, around });
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderRadius: 18, paddingRight: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${local.name(r.card)}, ${r.qty} a caminho`}
                onPress={open}
                onLongPress={() => cardQuickMenu(r.card, open)}
                delayLongPress={350}
                style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, opacity: pressed ? 0.7 : 1 })}
              >
                <CardImage card={r.card} label="" style={{ width: 44, borderRadius: 4 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text numberOfLines={1} style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
                    {`${r.qty}x ${local.name(r.card)}`}
                  </Text>
                  <Muted style={{ fontSize: 12 }}>{[cardCode(r.card), printLabel(r.card)].filter(Boolean).join(' · ')}</Muted>
                  {owned ? <Muted style={{ fontSize: 12 }}>{`${TERMS.have}: ${owned}`}</Muted> : null}
                </View>
              </Pressable>
              <Button small label="Chegou" icon="check" accessibilityLabel={`${local.name(r.card)}: chegou`} onPress={() => arrived(r)} />
            </View>
          );
        }}
      />
      <CardPicker visible={adding} hint="Toque na carta que você comprou. Cada toque soma uma cópia." owned={(c) => idx.get(c.id)?.qty ?? 0} mark={(c) => (states[c.id]?.coming ? `${states[c.id].coming} a caminho` : undefined)} onPick={add} onClose={() => setAdding(false)} />
    </Screen>
  );
}
