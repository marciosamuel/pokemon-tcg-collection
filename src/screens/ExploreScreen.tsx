import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, ToastAndroid, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardFromBrief, findByCode, getSet, listSets, searchByName, type SetBrief } from '../api/tcgdex';
import { Body, CardTile, Chip, Empty, H2, IconButton, Input, Muted, Screen, Title } from '../components/ui';
import { useGridWidth, useOwnedIndex } from '../hooks';
import type { RootStackParamList } from '../navigation';
import { useStore } from '../store';
import { HEADING, usePalette } from '../theme';
import type { Card } from '../types';

const CODE_QUERY = /^([a-z0-9]{2,4}(?:-[a-z]{2})?)[\s-]+([a-z]{0,4}\d+[a-z]?)$/i;

/** Search every card (owned or not). Also works as a picker for a deck or a collection. */
export function ExploreScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Search'>>();
  const deckId = route.params?.deckId;
  const listId = route.params?.listId;
  const picker = !!deckId || !!listId;
  const [query, setQuery] = useState(route.params?.initial ?? '');
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<SetBrief[]>([]);
  const [openSet, setOpenSet] = useState<SetBrief | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const idx = useOwnedIndex();
  const states = useStore((s) => s.states);
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const w = useGridWidth(3);
  const seq = useRef(0);

  useEffect(() => {
    listSets()
      .then((s) => setSets([...s].reverse()))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const q = query.trim();
    const my = ++seq.current;
    if (!q && !openSet) {
      setResults([]);
      setError(null);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        let cards: Card[] = [];
        if (!q && openSet) {
          const set = await getSet(openSet.id);
          cards = await Promise.all(set.cards.map((b) => cardFromBrief(b, set.name)));
        } else {
          const m = q.match(CODE_QUERY);
          if (m) {
            const hit = await findByCode(m[1], m[2]);
            if (hit) cards = [hit];
          }
          if (!cards.length) {
            const briefs = await searchByName(q);
            cards = await Promise.all(briefs.map((b) => cardFromBrief(b)));
          }
        }
        if (my !== seq.current) return;
        useStore.getState().upsertCards(cards);
        setResults(cards);
        setError(null);
      } catch (e) {
        if (my !== seq.current) return;
        setError((e as Error).message);
        setResults([]);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [query, openSet]);

  const onTile = (c: Card) => {
    if (deckId && deck) {
      const cur = deck.cards.find((x) => x.cardId === c.id)?.qty ?? 0;
      useStore.getState().setDeckQty(deckId, c.id, cur + 1);
      ToastAndroid.show(`${c.name}: ${cur + 1} no deck`, ToastAndroid.SHORT);
    } else if (listId) {
      const on = !states[c.id]?.lists.includes(listId);
      useStore.getState().toggleList(c.id, listId, on);
      ToastAndroid.show(on ? `${c.name} adicionada` : `${c.name} removida`, ToastAndroid.SHORT);
    } else nav.navigate('Card', { cardId: c.id });
  };

  const shown = onlyMissing ? results.filter((c) => !(idx.get(c.id)?.qty ?? 0)) : results;
  const browsing = !query.trim() && !openSet;

  const header = (
    <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {picker ? <IconButton icon="back" label="Voltar" onPress={() => nav.goBack()} /> : null}
        <View style={{ flex: 1 }}>
          <Title>{deckId ? 'Adicionar ao deck' : listId ? 'Adicionar ao fichário' : 'Buscar'}</Title>
          <Muted>{picker ? 'Toque para adicionar. Segure para ver a carta.' : 'Todas as cartas, tendo ou não.'}</Muted>
        </View>
      </View>
      <Input
        icon="search"
        placeholder="Nome ou código (ex.: Umbreon, DLR 69)"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {openSet && !query.trim() ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Chip label={`✕ ${openSet.name}`} active onPress={() => setOpenSet(null)} />
        </View>
      ) : null}
      {!browsing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Muted>{loading ? 'Buscando…' : `${shown.length} cartas`}</Muted>
          <Chip label="Só as que não tenho" active={onlyMissing} onPress={() => setOnlyMissing(!onlyMissing)} />
        </View>
      ) : (
        <H2>Expansões</H2>
      )}
    </View>
  );

  // The search field lives outside the lists: swapping the list must not remount it, or the keyboard closes.
  const pad = { paddingHorizontal: 20, paddingBottom: 40 };

  if (browsing) {
    return (
      <Screen>
        {header}
        <FlatList
          key="sets"
          style={{ flex: 1 }}
          contentContainerStyle={pad}
          data={sets}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListEmptyComponent={<ActivityIndicator color={p.link} />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setOpenSet(item)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: p.surface,
                borderWidth: 1,
                borderColor: p.border,
                borderRadius: 16,
                paddingHorizontal: 14,
                paddingVertical: 12,
              }}
            >
              <Text style={{ fontFamily: HEADING, fontSize: 15, color: p.text, flex: 1 }} numberOfLines={1}>
                {item.name}
              </Text>
              <Muted>{item.cardCount?.total ?? ''} cartas</Muted>
            </Pressable>
          )}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <FlatList
        key="results"
        style={{ flex: 1 }}
        contentContainerStyle={pad}
        data={shown}
        numColumns={3}
        columnWrapperStyle={{ gap: 12 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={p.link} style={{ marginTop: 24 }} />
          ) : error ? (
            <Empty icon="alert" title="Sem conexão com a base de cartas" text={error} />
          ) : (
            <Empty icon="search" title="Nada encontrado" text="Tente o nome em inglês ou o código da coleção, como MEG 131." />
          )
        }
        renderItem={({ item }) => {
          const inDeck = deck?.cards.find((x) => x.cardId === item.id)?.qty;
          const inList = listId ? states[item.id]?.lists.includes(listId) : false;
          return (
            <View>
              <CardTile
                card={item}
                width={w}
                owned={idx.get(item.id)?.qty}
                trade={idx.get(item.id)?.trade}
                want={states[item.id]?.want}
                onPress={() => onTile(item)}
                onLongPress={() => nav.navigate('Card', { cardId: item.id })}
              />
              {inDeck || inList ? (
                <View style={{ position: 'absolute', left: 4, top: 4, backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 8, height: 22, justifyContent: 'center' }}>
                  <Body style={{ fontSize: 12, fontWeight: '700', color: p.onAccent }}>{inDeck ? `${inDeck}x` : '✓'}</Body>
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </Screen>
  );
}
