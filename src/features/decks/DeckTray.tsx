import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Keyboard, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalNames } from '../../data/local';
import { onColor } from '../../ui/theme';
import type { Card, Category, Deck } from '../../types';
import { DECK_SIZE } from './deckRules';
import { ColorGradient } from '../../ui/Gradient';
import { CardImage } from '../../ui/ui';

const ORDER: Category[] = ['Pokemon', 'Trainer', 'Energy'];
const SHORT: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Treinador', Energy: 'Energia' };

/**
 * The deck being built, kept in sight under the search the way a deck builder shows it: how many
 * cards it has, how they split, and its cards in a row. A tap on a card of the row takes one copy out.
 */
export function DeckTray({
  deck,
  cards,
  color,
  onRemove,
  onOpen,
  onDone,
}: {
  deck: Deck;
  cards: Record<string, Card>;
  color: string;
  onRemove: (card: Card, left: number) => void;
  onOpen: (card: Card) => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const local = useLocalNames();
  const fg = onColor(color);
  // While the keyboard is up the screen is short, so the row of cards gives its room to the search.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const rows = useMemo(
    () =>
      deck.cards
        .map((c) => ({ card: cards[c.cardId], qty: c.qty }))
        .filter((r): r is { card: Card; qty: number } => !!r.card)
        .sort((a, b) => ORDER.indexOf(a.card.category ?? 'Pokemon') - ORDER.indexOf(b.card.category ?? 'Pokemon') || a.card.name.localeCompare(b.card.name)),
    [deck.cards, cards],
  );
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const split = ORDER.map((cat) => ({ cat, n: rows.reduce((a, r) => a + ((r.card.category ?? 'Pokemon') === cat ? r.qty : 0), 0) })).filter((x) => x.n > 0);
  return (
    <View style={{ borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden', backgroundColor: color, paddingTop: 10, paddingBottom: insets.bottom + 10, gap: 8 }}>
      <ColorGradient color={color} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: fg, fontSize: 15, fontWeight: '800' }}>
            {deck.name} · {total} de {DECK_SIZE}
          </Text>
          <Text numberOfLines={1} style={{ color: fg, fontSize: 12, opacity: 0.85 }}>
            {split.length ? split.map((x) => `${SHORT[x.cat]} ${x.n}`).join(' · ') : 'Toque numa carta da busca para pôr no deck.'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar ao deck"
          onPress={onDone}
          hitSlop={6}
          style={({ pressed }) => ({ height: 36, paddingHorizontal: 16, borderRadius: 999, backgroundColor: fg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ color, fontSize: 14, fontWeight: '800' }}>Pronto</Text>
        </Pressable>
      </View>
      {rows.length && !typing ? (
        <FlatList
          horizontal
          data={rows}
          keyExtractor={(r) => r.card.id}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          renderItem={({ item }) => (
            <Pressable
              accessibilityLabel={`${local.name(item.card)}: ${item.qty} no deck. Toque tira 1.`}
              onPress={() => onRemove(item.card, item.qty - 1)}
              onLongPress={() => onOpen(item.card)}
              delayLongPress={350}
              style={({ pressed }) => ({ width: 46, opacity: pressed ? 0.7 : 1 })}
            >
              <CardImage card={item.card} label={local.name(item.card)} style={{ width: 46, borderRadius: 5 }} />
              <View style={{ position: 'absolute', right: -3, top: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: fg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color, fontSize: 11, fontWeight: '800' }}>{item.qty}</Text>
              </View>
            </Pressable>
          )}
        />
      ) : null}
    </View>
  );
}
