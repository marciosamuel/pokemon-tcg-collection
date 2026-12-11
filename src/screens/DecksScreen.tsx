import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Empty, Muted, Screen, Title } from '../components/ui';
import { useStore } from '../store';
import { DeckRow } from './HomeScreen';

export function DecksScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const decks = useStore((s) => s.decks);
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
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Novo deck" icon="plus" style={{ flex: 1 }} onPress={create} />
              <Button label="Importar lista" icon="download" variant="secondary" style={{ flex: 1 }} onPress={() => nav.navigate('Import', { target: 'deck' })} />
            </View>
          </View>
        }
        ListEmptyComponent={<Empty icon="decks" title="Nenhum deck ainda" text="Crie um deck do zero ou cole uma lista exportada do TCG Live ou da Liga." />}
        renderItem={({ item }) => <DeckRow deck={item} />}
      />
    </Screen>
  );
}
