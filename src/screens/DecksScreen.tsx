import { useNavigation } from '@react-navigation/native';
import React, { useMemo } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Button, Empty, Muted, Screen, Title } from '../components/ui';
import { deckShortfall, useDeckUsage } from '../hooks';
import { useStore } from '../store';
import { SurfaceGradient } from '../components/Gradient';
import { usePalette } from '../theme';
import { count } from '../utils/format';
import { DeckRow } from './HomeScreen';

export function DecksScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const p = usePalette();
  const decks = useStore((s) => s.decks);
  const usage = useDeckUsage();
  // The shopping list for all decks together.
  const toBuy = useMemo(() => Array.from(deckShortfall(decks, usage), ([cardId, qty]) => ({ cardId, qty })), [decks, usage]);
  const copies = toBuy.reduce((a, i) => a + i.qty, 0);
  const create = () => {
    const id = useStore.getState().createDeck(`Deck ${decks.length + 1}`);
    nav.navigate('Deck', { deckId: id });
  };
  return (
    <Screen>
      <FlatList
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 }}
        data={[...decks].sort((a, b) => b.updatedAt - a.updatedAt)}
        keyExtractor={(d) => d.id}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View>
              <Title>Decks</Title>
              <Muted>{decks.length} {decks.length === 1 ? 'deck' : 'decks'} · formato Standard</Muted>
              {decks.length ? <Muted style={{ fontSize: 12 }}>Toque para abrir. Segure um deck para mais opções.</Muted> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Novo deck" icon="plus" style={{ flex: 1 }} onPress={create} />
              <Button label="Importar lista" icon="download" variant="secondary" style={{ flex: 1 }} onPress={() => nav.navigate('Import', { target: 'deck' })} />
            </View>
            {copies ? (
              <Pressable
                accessibilityLabel="Lista de compras dos decks"
                onPress={() => nav.navigate('Share', { kind: 'want', title: 'Faltam para os meus decks', items: toBuy })}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, overflow: 'hidden', borderWidth: 1, borderColor: p.border, borderRadius: 18, padding: 12 })}
              >
                <SurfaceGradient />
                <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="list" size={18} color={p.link} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>Lista de compras dos decks</Text>
                  <Muted style={{ fontSize: 12 }}>
                    {copies === 1 ? 'Falta 1 cópia' : `Faltam ${copies} cópias`} de {count(toBuy.length, 'carta', 'cartas')} para ter todos completos.
                  </Muted>
                </View>
                <Icon name="chevron" size={18} color={p.muted} />
              </Pressable>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Empty icon="decks" title="Nenhum deck ainda" text="Crie um deck do zero ou cole uma lista exportada do TCG Live ou da Liga." />}
        renderItem={({ item }) => <DeckRow deck={item} />}
      />
    </Screen>
  );
}
