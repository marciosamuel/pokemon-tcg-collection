import { useNavigation } from '../../navigation';
import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, Empty, Muted, Screen, Title, ViewToggle } from '../../ui/ui';
import { useDeckNeeds, useGridWidth, useLayout } from '../../hooks';
import { useStore } from '../../store';
import { DeckNeedsCard } from './DeckNeedsCard';
import { sortDecks } from './deckState';
import { DeckRow, DeckTile } from '../collection/HomeScreen';

export function DecksScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const decks = useStore((s) => s.decks);
  // What all the decks ask for together, against the collection.
  const { rows, picked } = useDeckNeeds();
  const [layout, toggleLayout] = useLayout('decks');
  const grid = layout === 'grid';
  const w = useGridWidth(2);
  // Only the favorite decks, while there is one.
  const [onlyFav, setOnlyFav] = useState(false);
  const favorites = decks.filter((d) => d.favorite).length;
  const fav = onlyFav && favorites > 0;
  const create = () => {
    const id = useStore.getState().createDeck(`Deck ${decks.length + 1}`);
    nav.navigate('Deck', { deckId: id });
  };
  return (
    <Screen>
      <FlatList
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 }}
        data={sortDecks(fav ? decks.filter((d) => d.favorite) : decks)}
        keyExtractor={(d) => d.id}
        // Changing the number of columns needs a new list.
        key={layout}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? { gap: 12 } : undefined}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Title>Decks</Title>
                <Muted>{decks.length} {decks.length === 1 ? 'deck' : 'decks'} · formato Standard</Muted>
                {decks.length ? <Muted style={{ fontSize: 12 }}>Toque para abrir. Segure, ou toque nos três pontos, para mais opções.</Muted> : null}
              </View>
              {decks.length ? <ViewToggle layout={layout} onToggle={toggleLayout} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Novo deck" icon="plus" style={{ flex: 1 }} onPress={create} />
              <Button label="Importar lista" icon="download" variant="secondary" style={{ flex: 1 }} onPress={() => nav.navigate('Import', { target: 'deck' })} />
            </View>
            {decks.some((d) => d.cards.length) ? (
              <DeckNeedsCard rows={rows} picked={picked} />
            ) : null}
            {favorites ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label={`Todos · ${decks.length}`} active={!fav} onPress={() => setOnlyFav(false)} />
                <Chip label={`Favoritos · ${favorites}`} active={fav} onPress={() => setOnlyFav(true)} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Empty icon="decks" title="Nenhum deck ainda" text="Crie um deck do zero ou cole uma lista exportada do TCG Live ou da Liga." />}
        renderItem={({ item }) => (grid ? <DeckTile deck={item} width={w} /> : <DeckRow deck={item} />)}
      />
    </Screen>
  );
}
