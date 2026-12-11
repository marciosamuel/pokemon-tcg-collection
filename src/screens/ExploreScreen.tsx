import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CARD_DBS,
  cardFromBrief,
  findByCode,
  findInSet,
  getSet,
  langForDb,
  listSets,
  searchByEnglishName,
  searchByName,
  type CardDb,
  type SetBrief,
} from '../api/tcgdex';
import { cardQuickMenu } from '../components/quickMenu';
import { SetTile } from '../components/SetTile';
import { Body, CardTile, Chip, Empty, H2, IconButton, Input, Muted, ProgressBar, Screen, Title, toast } from '../components/ui';
import { useGridWidth, useOwnedIndex, useSetProgress } from '../hooks';
import type { RootStackParamList } from '../navigation';
import { useStore } from '../store';
import { HEADING, usePalette } from '../theme';
import type { Card } from '../types';

const CODE_QUERY = /^([a-z0-9]{2,7}(?:-[a-z]{2})?)[\s-]+([a-z]{0,4}\d+[a-z]?)$/i;

/** Search every card (owned or not). Also works as a picker for a deck or a collection. */
export function ExploreScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Search'>>();
  const deckId = route.params?.deckId;
  const listId = route.params?.listId;
  const slot = route.params?.slot;
  const picker = !!deckId || !!listId;
  const [query, setQuery] = useState(route.params?.initial ?? '');
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<SetBrief[]>([]);
  const [openSet, setOpenSet] = useState<SetBrief | null>(null);
  const [own, setOwn] = useState<'all' | 'have' | 'missing'>('all');
  // Quick marking: a tap adds one copy, so a whole expansion can be checked off without opening each card.
  const [quick, setQuick] = useState(false);
  const defaultLang = useStore((s) => s.settings.defaultLang);
  const progress = useSetProgress();
  const setW = useGridWidth(2);
  const [db, setDb] = useState<CardDb>('en');
  const idx = useOwnedIndex();
  const states = useStore((s) => s.states);
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const w = useGridWidth(3);
  const seq = useRef(0);

  useEffect(() => {
    let alive = true;
    setSets([]);
    listSets(db)
      .then((s) => alive && setSets([...s].reverse()))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [db]);

  // Opening an expansion from another screen (home progress list).
  const wantedSet = route.params?.setId;
  const wantedAt = route.params?.at;
  useEffect(() => {
    if (!wantedSet) return;
    if (db !== 'en') {
      setDb('en');
      return;
    }
    const hit = sets.find((s) => s.id === wantedSet);
    if (hit) {
      setQuery('');
      setOpenSet(hit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedSet, wantedAt, sets]);

  const changeDb = (next: CardDb) => {
    if (next === db) return;
    setOpenSet(null);
    setResults([]);
    setDb(next);
  };

  // "Back" first undoes what was typed or opened here, and only then leaves the screen.
  const canReset = !!query || !!openSet;
  const reset = useCallback(() => {
    setQuery('');
    setOpenSet(null);
  }, []);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!canReset) return false;
        reset();
        return true;
      });
      return () => sub.remove();
    }, [canReset, reset]),
  );
  // Tapping the Buscar tab again while it is open goes back to the list of sets.
  useEffect(() => {
    if (picker) return;
    return (nav as unknown as { addListener: (e: string, cb: () => void) => () => void }).addListener('tabPress', () => {
      if (nav.isFocused()) reset();
    });
  }, [nav, picker, reset]);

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
          const set = await getSet(openSet.id, db);
          cards = await Promise.all(set.cards.map((b) => cardFromBrief(b, set.name, db)));
        } else {
          const m = q.match(CODE_QUERY);
          if (m) {
            const hit = db === 'en' ? await findByCode(m[1], m[2]) : await findInSet(m[1], m[2], db);
            if (hit) cards = [hit];
          }
          if (!cards.length) {
            let briefs = await searchByName(q, 120, db);
            // Asian databases only know local names, so a name typed in English goes through the Pokédex number.
            if (!briefs.length && db !== 'en' && /^[\x20-\x7e]+$/.test(q)) briefs = await searchByEnglishName(q, db);
            cards = await Promise.all(briefs.map((b) => cardFromBrief(b, undefined, db)));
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
  }, [query, openSet, db]);

  const onTile = (c: Card) => {
    if (deckId && deck) {
      const cur = deck.cards.find((x) => x.cardId === c.id)?.qty ?? 0;
      useStore.getState().setDeckQty(deckId, c.id, cur + 1);
      toast(`${c.name}: ${cur + 1} no deck`);
    } else if (listId && slot !== undefined) {
      // Chosen for one pocket of the binder: it takes that place and the search closes.
      const order = [...(useStore.getState().lists.find((l) => l.id === listId)?.order ?? [])];
      if (slot < order.length) order[slot] = c.id;
      else order.push(c.id);
      useStore.getState().upsertCards([c]);
      useStore.getState().arrangeList(listId, order);
      toast(`${c.name} no bolso`);
      nav.goBack();
    } else if (listId) {
      const on = !states[c.id]?.lists.includes(listId);
      useStore.getState().toggleList(c.id, listId, on);
      toast(on ? `${c.name} adicionada` : `${c.name} removida`);
    } else if (quick) {
      const cur = idx.get(c.id)?.qty ?? 0;
      useStore.getState().addOwned(c.id, langForDb(db) ?? defaultLang, 1);
      toast(`${c.name}: tenho ${cur + 1}`);
    } else nav.navigate('Card', { cardId: c.id });
  };
  const onHold = (c: Card) => {
    if (picker) return nav.navigate('Card', { cardId: c.id });
    if (!quick) return cardQuickMenu(c, () => nav.navigate('Card', { cardId: c.id }));
    // Take one copy back, from whichever language holds it.
    const mine = Object.values(useStore.getState().owned).find((o) => o.cardId === c.id && o.qty > 0);
    if (!mine) return nav.navigate('Card', { cardId: c.id });
    useStore.getState().addOwned(c.id, mine.lang, -1);
    toast(`${c.name}: tenho ${Math.max(0, (idx.get(c.id)?.qty ?? 1) - 1)}`);
  };

  const has = (c: Card) => (idx.get(c.id)?.qty ?? 0) > 0;
  const shown = own === 'all' ? results : results.filter((c) => (own === 'have' ? has(c) : !has(c)));
  const haveCount = results.filter(has).length;
  const inSet = !!openSet && !query.trim();
  const browsing = !query.trim() && !openSet;

  const header = (
    <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {picker || canReset ? (
          <IconButton icon="back" label="Voltar" onPress={() => (canReset ? reset() : nav.goBack())} />
        ) : null}
        <View style={{ flex: 1 }}>
          <Title>{openSet && !query.trim() ? openSet.name : deckId ? 'Adicionar ao deck' : listId ? (slot !== undefined ? 'Carta para o bolso' : 'Adicionar ao fichário') : 'Buscar'}</Title>
          <Muted>{picker ? (slot !== undefined ? 'Toque na carta que vai ocupar o bolso.' : 'Toque para adicionar. Segure para ver a carta.') : quick && !browsing ? 'Toque soma 1 em Tenho. Segure para tirar 1.' : 'Todas as cartas, tendo ou não.'}</Muted>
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
      {/* Inside an expansion the database is already chosen, so the row gives its space to the cards. */}
      {!inSet ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
          {CARD_DBS.map((d) => (
            <Chip key={d.id} label={d.label} active={db === d.id} onPress={() => changeDb(d.id)} />
          ))}
        </ScrollView>
      ) : null}
      {db !== 'en' && !inSet ? <Muted style={{ fontSize: 12 }}>Busque pelo nome em inglês, no idioma da carta ou pelo código, como SV9 001.</Muted> : null}
      {!browsing ? (
        <View style={{ gap: 10 }}>
          {inSet && !loading && results.length ? <ProgressBar value={haveCount} total={results.length} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Chip label="Todas" active={own === 'all'} onPress={() => setOwn('all')} />
            <Chip label="Tenho" color="green" active={own === 'have'} onPress={() => setOwn('have')} />
            <Chip label="Não tenho" color="pink" active={own === 'missing'} onPress={() => setOwn('missing')} />
            <View style={{ flex: 1 }} />
            <Muted>{loading ? 'Buscando…' : shown.length === 1 ? '1 carta' : `${shown.length} cartas`}</Muted>
          </View>
          {!picker ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip label={quick ? '✓ Marcando rápido' : 'Marcar rápido'} color="yellow" active={quick} onPress={() => setQuick(!quick)} />
            </View>
          ) : null}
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
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListEmptyComponent={<ActivityIndicator color={p.link} />}
          renderItem={({ item }) => (
            <SetTile set={item} db={db} owned={progress.get(item.id) ?? 0} width={setW} onPress={() => setOpenSet(item)} />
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
        keyboardDismissMode="on-drag"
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
                // Inside an expansion, missing cards are faded so the owned ones stand out.
                dim={inSet && !has(item)}
                trade={idx.get(item.id)?.trade}
                want={states[item.id]?.want}
                onPress={() => onTile(item)}
                onLongPress={() => onHold(item)}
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
