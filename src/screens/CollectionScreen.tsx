import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FilterSheet } from '../components/FilterSheet';
import { Icon } from '../components/Icon';
import { cardQuickMenu } from '../components/quickMenu';
import { Button, CardTile, Chip, Empty, IconButton, Input, Muted, ProgressBar, Screen, Title } from '../components/ui';
import { emptyFilters, useGridWidth, useSetOrder, useSetProgress, useSets, useViewItems, type Filters, type ViewItem } from '../hooks';
import type { TabParamList } from '../navigation';
import { useLocalSetNames } from '../local';
import { offerItems, useStore } from '../store';
import { usePalette } from '../theme';
import type { SortKey, ViewKey } from '../types';
import { ensureDetails } from '../utils/details';
import { count } from '../utils/format';
import { needsDetail, sortCards } from '../utils/sort';

const COLS = 3;

export function CollectionScreen() {
  const p = usePalette();
  const setName = useLocalSetNames();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const lists = useStore((s) => s.lists);
  const route = useRoute<RouteProp<TabParamList, 'Collection'>>();
  const [view, setView] = useState<ViewKey>(route.params?.view ?? 'all');
  // Shortcuts on the home screen open the collection already filtered.
  useEffect(() => {
    if (route.params?.view) setView(route.params.view);
  }, [route.params?.view, route.params?.at]);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [sort, setSort] = useState<SortKey>('name');
  const [groupBySet, setGroupBySet] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const order = useSetOrder();
  const allSets = useSets();
  const setTotals = useMemo(() => new Map(allSets.map((s) => [s.id, s.cardCount?.total ?? 0])), [allSets]);
  const setProgress = useSetProgress();
  const w = useGridWidth(COLS);

  const raw = useViewItems(view, query, filters);
  const items = useMemo(() => sortCards(raw, sort, order), [raw, sort, order]);

  useEffect(() => {
    if (needsDetail(sort)) ensureDetails(raw.map((i) => i.card));
  }, [sort, raw]);

  const all = useViewItems('all', '', emptyFilters);
  const availableSets = useMemo(() => Array.from(new Set(all.map((i) => i.card.setCode))).sort(), [all]);
  const availableMarks = useMemo(
    () => Array.from(new Set(all.map((i) => i.card.regulationMark).filter((x): x is string => !!x))).sort(),
    [all],
  );

  const totalCopies = items.reduce((a, b) => a + (view === 'want' ? b.want : view === 'trade' ? b.trade : b.owned), 0);
  const activeFilters = filters.langs.length + filters.sets.length + filters.categories.length + filters.marks.length;
  const currentList = view.startsWith('list:') ? lists.find((l) => l.id === view.slice(5)) : undefined;
  const canShare = view !== 'all' && items.length > 0;

  const sections = useMemo(() => {
    if (!groupBySet) return [];
    const by = new Map<string, ViewItem[]>();
    for (const it of items) {
      const k = it.card.setCode;
      by.set(k, [...(by.get(k) ?? []), it]);
    }
    const keys = Array.from(by.keys()).sort((a, b) => {
      const sa = order.get(by.get(a)![0].card.setId) ?? -1;
      const sb = order.get(by.get(b)![0].card.setId) ?? -1;
      return sb - sa;
    });
    return keys.map((k) => {
      const its = by.get(k)!;
      const rows: ViewItem[][] = [];
      for (let i = 0; i < its.length; i += COLS) rows.push(its.slice(i, i + COLS));
      return { title: `${k} · ${setName(its[0].card.setId, its[0].card.setName ?? '')}`, count: its.length, setId: its[0].card.setId, data: rows };
    });
  }, [groupBySet, items, order, setName]);

  // The card page can go on to the next card, in the order the cards are on this screen.
  const around = useMemo(() => (groupBySet ? sections.flatMap((s) => s.data.flat()) : items).map((it) => it.card.id), [groupBySet, sections, items]);

  const tile = (it: ViewItem) => (
    <CardTile
      key={it.card.id}
      card={it.card}
      width={w}
      owned={it.owned}
      trade={it.trade}
      want={it.want}
      onPress={() => nav.navigate('Card', { cardId: it.card.id, around })}
      onLongPress={() => cardQuickMenu(it.card, () => nav.navigate('Card', { cardId: it.card.id, around }))}
    />
  );

  const header = (
    <View style={{ gap: 14, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Title>Coleção</Title>
          <Muted>
            {count(totalCopies, 'carta', 'cartas')} · {count(items.length, 'única', 'únicas')}
          </Muted>
          {items.length ? <Muted style={{ fontSize: 12 }}>Toque abre a carta. Segure para os atalhos.</Muted> : null}
        </View>
        <IconButton icon="download" label="Importar lista" onPress={() => nav.navigate('Import', { target: view })} />
        {canShare ? (
          <Button
            small
            label="Compartilhar"
            icon="share"
            onPress={() =>
              nav.navigate('Share', {
                kind: view === 'trade' || view === 'have' ? 'trade' : 'want',
                title: view === 'want' ? 'Cartas que procuro' : view === 'trade' ? 'Cartas para troca' : currentList?.name ?? 'Minhas cartas',
                items:
                  view === 'trade'
                    ? // One entry per language, with condition and price.
                      offerItems(useStore.getState().owned, new Set(items.map((it) => it.card.id)))
                    : items.map((it) => ({ cardId: it.card.id, qty: view === 'want' ? it.want : Math.max(1, it.owned) })),
              })
            }
          />
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input icon="search" placeholder="Nome ou código (ex.: DLR 69)" value={query} onChangeText={setQuery} autoCorrect={false} />
        </View>
        <Pressable
          accessibilityLabel="Ordenar e filtrar"
          onPress={() => setShowFilters(true)}
          style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: activeFilters ? p.primary : p.border,
            backgroundColor: p.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="filter" size={18} color={activeFilters ? p.primary : p.muted} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="Todas" active={view === 'all'} onPress={() => setView('all')} />
        <Chip label="Tenho" color="green" active={view === 'have'} onPress={() => setView('have')} />
        <Chip label="Quero" color="blue" active={view === 'want'} onPress={() => setView('want')} />
        <Chip label="Troca e venda" color="orange" active={view === 'trade'} onPress={() => setView('trade')} />
        {lists.map((l) => (
          <Chip
            key={l.id}
            label={l.name}
            dot={l.color}
            active={view === `list:${l.id}`}
            onPress={() => setView(`list:${l.id}`)}
            onLongPress={() => nav.navigate('Lists')}
          />
        ))}
        <Chip label="+ Fichário" onPress={() => nav.navigate('ListEdit', {})} />
      </ScrollView>
      {currentList ? (
        <Button
          variant="secondary"
          icon="collection"
          label={`Abrir fichário ${currentList.name}`}
          onPress={() => nav.navigate('Binder', { listId: currentList.id })}
        />
      ) : null}
    </View>
  );

  const empty = (
    <Empty
      icon="collection"
      title={view === 'all' ? 'Sua coleção está vazia' : 'Nada por aqui'}
      text="Busque cartas, escaneie com a câmera ou importe uma lista do TCG Live ou da Liga."
    >
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button small label="Buscar" icon="search" onPress={() => nav.navigate('Tabs', { screen: 'Explore' })} />
        <Button small variant="secondary" label="Importar" icon="download" onPress={() => nav.navigate('Import', { target: view })} />
      </View>
    </Empty>
  );

  const common = { contentContainerStyle: { padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 } };

  return (
    <Screen>
      {groupBySet ? (
        <SectionList
          {...common}
          sections={sections}
          keyExtractor={(row) => row.map((r) => r.card.id).join()}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View style={{ paddingTop: 12, paddingBottom: 8, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Muted numberOfLines={1} style={{ fontWeight: '700', color: p.text, flex: 1 }}>
                  {section.title}
                </Muted>
                <Muted>
                  {setTotals.get(section.setId)
                    ? `Tenho ${setProgress.get(section.setId) ?? 0} de ${setTotals.get(section.setId)}`
                    : section.count}
                </Muted>
              </View>
              {setTotals.get(section.setId) ? (
                <ProgressBar value={setProgress.get(section.setId) ?? 0} total={setTotals.get(section.setId) ?? 0} label={false} />
              ) : null}
            </View>
          )}
          renderItem={({ item: row }) => <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>{row.map(tile)}</View>}
        />
      ) : (
        <FlatList
          {...common}
          data={items}
          key={`grid-${COLS}`}
          numColumns={COLS}
          columnWrapperStyle={{ gap: 12 }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          keyExtractor={(it) => it.card.id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item }) => tile(item)}
        />
      )}
      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        filters={filters}
        setFilters={setFilters}
        sort={sort}
        setSort={setSort}
        groupBySet={groupBySet}
        setGroupBySet={setGroupBySet}
        availableSets={availableSets}
        availableMarks={availableMarks}
      />
    </Screen>
  );
}
