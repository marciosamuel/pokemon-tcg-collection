import { useFocusEffect } from 'expo-router';
import { useNavigation, useRoute } from '../../navigation';
import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, FlatList, Pressable, ScrollView, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type CardDb, type SetBrief } from '../../data/tcgdex';
import { SetTile } from '../search/SetTile';
import { alert, menu } from '../../ui/Dialog';
import { FilterSheet } from './FilterSheet';
import { TypeBar } from '../cards/TypeBar';
import { activeCardFilters } from '../cards/CardFilterSheet';
import { ActiveFilters, FilterButton, type ActiveFilter } from '../cards/FilterControls';
import { CardRow } from '../../ui/CardRow';
import { useCardColumns, ViewOptions } from '../../ui/ViewOptions';
import { Icon } from '../../ui/Icon';
import { binderMenu, cardQuickMenu } from '../cards/quickMenu';
import { Body, Button, Chip, Empty, IconButton, Input, Muted, ProgressBar, Screen, Title, toast, ViewToggle } from '../../ui/ui';
import { langForDb } from '../../data/tcgdex';
import { localName } from '../../data/local';
import { tick } from '../../ui/haptics';
import { toastUndo } from '../../ui/Dialog';
import { CardCell, CardGrid, type CardGridRef } from '../../ui/CardGrid';
import { emptyFilters, useDeckCounts, useGridWidth, useLayout, useStable, useSetOrder, useSetProgress, useSets, useViewItems, type Filters, type ViewItem } from '../../hooks';
import type { TabParamList } from '../../navigation';
import { useLocalSetNames } from '../../data/local';
import { offerItems, useStore } from '../../store';
import { usePalette } from '../../ui/theme';
import type { SortKey, ViewKey, Card, Layout } from '../../types';
import { countCardFilters, readsCards } from '../cards/cardFilters';
import { ScrollTopButton, useScrollTop } from '../../ui/ScrollTop';
import { ensureDetails } from '../cards/details';
import { listCsv, listDetailed, listLiga, listText, shareCsv, type ExportRow } from './exportList';
import { count } from '../../lib/format';
import { needsDetail, sortCards } from '../cards/sort';
import { MARKS, TERMS } from '../../ui/terms';
import { gain } from './arrival';

/** One edition with cards on the screen: the set, the cards of it that are listed and their copies. */
type Edition = { key: string; set: SetBrief; db: CardDb; cards: number; code: string };

const editionKey = (it: ViewItem) => `${it.card.db ?? 'en'}:${it.card.setId}`;

export function CollectionScreen() {
  const p = usePalette();
  const setName = useLocalSetNames();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const lists = useStore((s) => s.lists);
  // How many different cards each view holds, shown on its chip.
  const ownedAll = useStore((s) => s.owned);
  const statesAll = useStore((s) => s.states);
  const counts = useMemo(() => {
    const have = new Set<string>();
    const trade = new Set<string>();
    for (const o of Object.values(ownedAll)) {
      if (o.qty > 0) have.add(o.cardId);
      if (o.trade > 0) trade.add(o.cardId);
    }
    let want = 0;
    let coming = 0;
    for (const st of Object.values(statesAll)) {
      if (st.want > 0) want++;
      if (st.coming) coming++;
    }
    return { have: have.size, want, coming, trade: trade.size };
  }, [ownedAll, statesAll]);
  // Quick marking: a tap adds one copy, so a pile of cards is checked off without opening each one.
  const [quick, setQuick] = useState(false);
  const route = useRoute<'Collection'>();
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
  // All the cards together, or the editions they come from, each one opening its own cards.
  const by = useStore((s) => s.settings.collectionBy) ?? 'cards';
  const [openSet, setOpenSet] = useState<string | null>(null);
  const setBy = (v: 'cards' | 'sets') => {
    useStore.getState().setSettings({ collectionBy: v });
    setOpenSet(null);
  };
  const gridRef = useRef<CardGridRef<ViewItem>>(null);
  const setsRef = useRef<FlatList<Edition>>(null);
  const sectionsRef = useRef<SectionList<any, any>>(null);
  const top = useScrollTop();
  const resetTop = top.reset;
  // Grouping swaps the list for another one, which starts at its top.
  useEffect(resetTop, [resetTop, groupBySet, by, openSet]);
  // The back button of the phone leaves the open edition before it leaves the screen.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!openSet) return false;
        setOpenSet(null);
        return true;
      });
      return () => sub.remove();
    }, [openSet]),
  );
  const order = useSetOrder();
  const allSets = useSets();
  const setTotals = useMemo(() => new Map(allSets.map((s) => [s.id, s.cardCount?.total ?? 0])), [allSets]);
  const setProgress = useSetProgress();
  const { columns, gap, width: w } = useCardColumns();
  const layout = useStore((s) => s.settings.layouts?.collection) ?? 'grid';
  const setLayout = (l: Layout) => useStore.getState().setSettings({ layouts: { ...useStore.getState().settings.layouts, collection: l } });
  const perRow = layout === 'list' ? 1 : columns;
  const setW = useGridWidth(2);
  const rowW = useGridWidth(1);
  const [setsLayout, toggleSets] = useLayout('sets', 'grid');
  const inUse = useDeckCounts();

  const raw = useViewItems(view, query, filters);
  const sorted = useMemo(() => sortCards(raw, sort, order), [raw, sort, order]);
  // The editions of the cards that pass the search and the filters, the newest first.
  const editions = useMemo(() => {
    const by = new Map<string, Edition>();
    for (const it of sorted) {
      const key = editionKey(it);
      const e = by.get(key);
      if (e) e.cards += 1;
      else {
        const db = (it.card.db ?? 'en') as CardDb;
        // An edition the list of sets does not have (another base, a Prize Pack) still gets its tile.
        const set = (db === 'en' ? allSets.find((s) => s.id === it.card.setId) : undefined) ?? { id: it.card.setId, name: it.card.setName ?? it.card.setCode };
        by.set(key, { key, set, db, cards: 1, code: it.card.setCode });
      }
    }
    return Array.from(by.values()).sort((a, b) => (order.get(b.set.id) ?? -1) - (order.get(a.set.id) ?? -1) || a.code.localeCompare(b.code));
  }, [sorted, allSets, order]);
  const bySets = by === 'sets';
  const edition = bySets && openSet ? editions.find((e) => e.key === openSet) : undefined;
  // Inside an edition the screen works as always, over the cards of that edition only.
  const items = useMemo(() => (bySets && openSet ? sorted.filter((it) => editionKey(it) === openSet) : sorted), [bySets, openSet, sorted]);
  const showSets = bySets && !openSet;
  const grouped = groupBySet && !bySets;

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
  const cardFilters = countCardFilters(filters);
  const activeFilters = filters.langs.length + filters.sets.length + filters.marks.length + cardFilters;
  // The filters read what only the details of a card tell (type, stage, attacks, Ability, retreat).
  const wantPlay = readsCards(filters);
  useEffect(() => {
    if (cardFilters) ensureDetails(all.map((i) => i.card), undefined, wantPlay);
  }, [cardFilters, wantPlay, all]);
  const currentList = view.startsWith('list:') ? lists.find((l) => l.id === view.slice(5)) : undefined;

  const sections = useMemo(() => {
    if (!grouped) return [];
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
      for (let i = 0; i < its.length; i += perRow) rows.push(its.slice(i, i + perRow));
      return { title: `${k} · ${setName(its[0].card.setId, its[0].card.setName ?? '')}`, count: its.length, setId: its[0].card.setId, data: rows };
    });
  }, [grouped, items, order, setName, perRow]);

  // The card page can go on to the next card, in the order the cards are on this screen.
  const around = useMemo(() => (grouped ? sections.flatMap((s) => s.data.flat()) : items).map((it) => it.card.id), [grouped, sections, items]);

  // Exporting: `picked` holds the cards chosen while the person is choosing; null the rest of the time.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const title = view === 'want' ? 'Cartas que procuro' : view === 'trade' ? 'Cartas para troca' : (currentList?.name ?? 'Minhas cartas');
  const shareItems = (its: ViewItem[]) =>
    view === 'trade'
      ? // One entry per language, with condition and price.
        offerItems(useStore.getState().owned, new Set(its.map((it) => it.card.id)))
      : its.map((it) => ({ cardId: it.card.id, qty: view === 'want' ? it.want : Math.max(1, it.owned) }));
  /** The ways a list of cards leaves the app. */
  const exportCards = (its: ViewItem[], whole = false) => {
    const rows: ExportRow[] = its.map((it) => ({ card: it.card, qty: Math.max(1, view === 'want' ? it.want : view === 'trade' ? it.trade : it.owned || it.want) }));
    const copy = async (text: string, what: string) => {
      await Clipboard.setStringAsync(text);
      toast(`${what} copiada: ${count(rows.length, 'carta', 'cartas')}`, true);
      setPicked(null);
    };
    // The image offers only the cards there are; when the list also has wished ones, it says how many go.
    const mine = view === 'trade' || view === 'want' ? its.length : its.filter((it) => it.owned > 0).length;
    menu(`Exportar ou compartilhar ${count(rows.length, 'carta', 'cartas')}`, [
      {
        text: mine && mine < its.length ? `Imagem e mensagem das ${mine} na coleção` : 'Imagem e mensagem para o WhatsApp',
        icon: 'share',
        onPress: () => {
          setPicked(null);
          if (view === 'trade' || view === 'want') return nav.navigate('Share', { kind: view, title, items: shareItems(its) });
          // A mixed list says what each card is: the image offers the ones there are, and asks for the ones on the wish list.
          const have = its.filter((it) => it.owned > 0).map((it) => ({ cardId: it.card.id, qty: it.owned }));
          const want = its.filter((it) => it.want > 0).map((it) => ({ cardId: it.card.id, qty: it.want }));
          const kind = have.length || !want.length ? 'have' : 'want';
          nav.navigate('Share', { kind, title, items: kind === 'have' && have.length ? have : kind === 'want' ? want : shareItems(its), byKind: { ...(have.length ? { have } : {}), ...(want.length ? { want } : {}) } });
        },
      },
      { text: 'Copiar lista simples', icon: 'copy', onPress: () => copy(listText(rows), 'Lista') },
      { text: 'Copiar lista com idioma, estado e preço', icon: 'copy', onPress: () => copy(listDetailed(rows), 'Lista') },
      {
        text: 'Copiar para a Compra por Lista da Liga',
        icon: 'copy',
        onPress: async () => copy(await listLiga(rows), 'Lista da Liga'),
      },
      {
        text: 'Salvar planilha (CSV)',
        icon: 'upload',
        onPress: () =>
          shareCsv(listCsv(rows), title)
            .then(() => setPicked(null))
            .catch((e) => alert('Não foi possível salvar a planilha', (e as Error).message)),
      },
      // From the whole list, the way to send only some of it.
      ...(whole ? [{ text: 'Escolher só algumas cartas', icon: 'check' as const, onPress: () => setPicked(new Set()) }] : []),
    ]);
  };
  // One function for every cell, so a cell is only drawn again when its own card changes.
  const pressCard = useStable((card: Card) => {
    if (picked) return toggle(card.id);
    if (!quick) return nav.navigate('Card', { cardId: card.id, around });
    const lang = langForDb(card.db) ?? useStore.getState().settings.defaultLang;
    const had = Object.values(useStore.getState().owned).reduce((a, o) => a + (o.cardId === card.id ? o.qty : 0), 0);
    const undo = gain(card.id, lang, 1);
    tick();
    toastUndo(`${localName(card)}: ${had + 1} na coleção`, undo);
  });
  const holdCard = useStable((card: Card) => (picked ? toggle(card.id) : cardQuickMenu(card, () => nav.navigate('Card', { cardId: card.id, around }))));
  const tile = (it: ViewItem) => {
    const on = !!picked?.has(it.card.id);
    return (
      <View key={it.card.id} style={layout === 'list' ? { width: '100%' } : undefined}>
        {layout === 'list' ? (
          <CardRow card={it.card} owned={it.owned} trade={it.trade} want={it.want} coming={it.coming} inUse={inUse.get(it.card.id)} dim={!!picked && !on} onPressCard={pressCard} onHoldCard={holdCard} />
        ) : (
        <CardCell card={it.card} width={w} owned={it.owned} trade={it.trade} want={it.want} coming={it.coming} inUse={inUse.get(it.card.id)} dim={!!picked && !on} onPressCard={pressCard} onHoldCard={holdCard} />
        )}
        {on ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={15} color={p.onAccent} />
          </View>
        ) : null}
      </View>
    );
  };

  // Everything that narrows the list, each with its way off.
  const without = (list: string[], v: string) => list.filter((x) => x !== v);
  const chosen: ActiveFilter[] = [
    ...activeCardFilters(filters).map((a) => ({ key: a.key, label: a.label, dot: a.dot, onRemove: () => setFilters({ ...filters, ...a.without }) })),
    ...filters.langs.map((l) => ({ key: `l:${l}`, label: l, onRemove: () => setFilters({ ...filters, langs: without(filters.langs, l) }) })),
    ...filters.marks.map((m) => ({ key: `m:${m}`, label: `Marca ${m}`, onRemove: () => setFilters({ ...filters, marks: without(filters.marks, m) }) })),
    ...filters.sets.map((x) => ({ key: `x:${x}`, label: x, onRemove: () => setFilters({ ...filters, sets: without(filters.sets, x) }) })),
  ];

  const header = (
    <View style={{ gap: 10, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Title>Coleção</Title>
          <Muted>
            {count(totalCopies, 'carta', 'cartas')} · {count(items.length, 'única', 'únicas')}
          </Muted>
          {items.length ? <Muted style={{ fontSize: 12 }}>{picked ? 'Toque nas cartas que vão para a lista.' : showSets ? `${count(editions.length, 'expansão', 'expansões')}. Toque numa para ver as suas cartas dela.` : 'Toque abre a carta. Segure para os atalhos.'}</Muted> : null}
        </View>
        <IconButton icon="download" label="Importar lista" onPress={() => nav.navigate('Import', { target: view })} />
        {items.length ? <Button small label="Enviar" icon="share" onPress={() => exportCards(items, true)} /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input icon="search" placeholder="Nome ou código" value={query} onChangeText={setQuery} autoCorrect={false} />
        </View>
        <FilterButton label="Ordenar e filtrar" count={activeFilters} onPress={() => setShowFilters(true)} />
        {showSets ? <ViewToggle layout={setsLayout} onToggle={toggleSets} /> : <ViewOptions layout={layout} onLayout={setLayout} />}
      </View>
      <ActiveFilters items={chosen} onClear={() => setFilters(emptyFilters)} />
      {/* The types in one row, as a deck builder has them: a tap keeps only the Pokémon of that type. */}
      <TypeBar active={filters.types} onToggle={(t) => setFilters({ ...filters, types: filters.types.includes(t) ? filters.types.filter((x) => x !== t) : [...filters.types, t] })} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="Todas" active={view === 'all'} onPress={() => setView('all')} />
        <Chip bare icon={MARKS.have} label={TERMS.have} color="green" count={counts.have} active={view === 'have'} onPress={() => setView('have')} />
        <Chip bare icon={MARKS.want} label={TERMS.want} color="blue" count={counts.want} active={view === 'want'} onPress={() => setView('want')} />
        <Chip bare icon={MARKS.trade} label="Troca e venda" color="orange" count={counts.trade} active={view === 'trade'} onPress={() => setView('trade')} />
        {/* What was bought has a screen of its own, where each card is marked as it arrives. */}
        <Chip bare icon={MARKS.coming} label="Cartas a caminho" count={counts.coming} onPress={() => nav.navigate('Coming')} />
        {/* The trade binder is the "Troca e venda" view itself. */}
        {lists.filter((l) => l.kind !== 'trade').map((l) => (
          <Chip
            key={l.id}
            label={l.name}
            dot={l.color}
            active={view === `list:${l.id}`}
            onPress={() => setView(`list:${l.id}`)}
            onLongPress={() => binderMenu(l, nav)}
          />
        ))}
        <Chip label="+ Fichário" onPress={() => nav.navigate('ListEdit', {})} />
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip compact label="Por carta" active={!bySets} onPress={() => setBy('cards')} />
        <Chip compact label="Por expansão" active={bySets} onPress={() => setBy('sets')} />
        <View style={{ flex: 1 }} />
        {items.length && !showSets && !picked ? <Chip compact label={quick ? '✓ Marcar rápido' : 'Marcar rápido'} color="yellow" active={quick} accessibilityLabel="Marcar rápido" onPress={() => setQuick(!quick)} /> : null}
      </View>
      {bySets && openSet ? (
        // The way back to the editions, with the one that is open and how much of it is owned.
        <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar às expansões" onPress={() => setOpenSet(null)} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="chevronLeft" size={18} color={p.link} />
            <Body style={{ fontSize: 13, fontWeight: '700', color: p.link }}>Expansões</Body>
            <Body numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>
              {edition ? `${edition.code} · ${edition.db === 'en' ? setName(edition.set.id, edition.set.name) : edition.set.name}` : 'Nenhuma carta desta expansão aqui'}
            </Body>
          </Pressable>
          {edition?.set.cardCount?.total ? <ProgressBar value={setProgress.get(edition.set.id) ?? 0} total={edition.set.cardCount.total} /> : null}
        </View>
      ) : null}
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

  const narrowed = activeFilters > 0 || !!query.trim();
  const empty = narrowed ? (
    <Empty icon="search" title="Nenhuma carta com esta busca" text="A sua coleção está aqui: remova um filtro ou limpe a busca para ver as outras cartas.">
      <Button
        small
        variant="secondary"
        label="Limpar busca e filtros"
        onPress={() => {
          setQuery('');
          setFilters(emptyFilters);
        }}
      />
    </Empty>
  ) : (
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
  const toTop = () => {
    gridRef.current?.scrollToOffset({ offset: 0, animated: true });
    sectionsRef.current?.getScrollResponder()?.scrollTo({ y: 0, animated: true });
    setsRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  return (
    <Screen>
      {showSets ? (
        <FlatList
          {...common}
          ref={setsRef}
          onScroll={top.onScroll}
          scrollEventThrottle={top.scrollEventThrottle}
          style={{ flex: 1 }}
          data={editions}
          key={`editions-${setsLayout}`}
          numColumns={setsLayout === 'grid' ? 2 : 1}
          columnWrapperStyle={setsLayout === 'grid' ? { gap: 12 } : undefined}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          keyExtractor={(e) => e.key}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item: e }) => (
            <SetTile
              set={e.set}
              db={e.db}
              width={setsLayout === 'grid' ? setW : rowW}
              row={setsLayout !== 'grid'}
              owned={e.db === 'en' ? (setProgress.get(e.set.id) ?? 0) : 0}
              note={view === 'all' || view === 'have' ? undefined : count(e.cards, 'carta aqui', 'cartas aqui')}
              onPress={() => setOpenSet(e.key)}
            />
          )}
        />
      ) : grouped ? (
        <SectionList
          {...common}
          ref={sectionsRef}
          onScroll={top.onScroll}
          scrollEventThrottle={top.scrollEventThrottle}
          style={{ flex: 1 }}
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
                    ? `${setProgress.get(section.setId) ?? 0} de ${setTotals.get(section.setId)} na coleção`
                    : section.count}
                </Muted>
              </View>
              {setTotals.get(section.setId) ? (
                <ProgressBar value={setProgress.get(section.setId) ?? 0} total={setTotals.get(section.setId) ?? 0} label={false} />
              ) : null}
            </View>
          )}
          renderItem={({ item: row }) => <View style={{ flexDirection: 'row', gap, marginBottom: gap }}>{row.map(tile)}</View>}
        />
      ) : (
        <CardGrid
          {...common}
          listRef={gridRef}
          onScroll={top.onScroll}
          scrollEventThrottle={top.scrollEventThrottle}
          style={{ flex: 1 }}
          data={items}
          key={`${layout}-${perRow}`}
          columns={perRow}
          gap={layout === 'list' ? 8 : gap}
          keyExtractor={(it) => it.card.id}
          // The cells of the cards being chosen change with the choice.
          extraData={picked}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderCell={tile}
        />
      )}
      {/* Over the list, and above the bar of the cards being chosen when it is there. */}
      <ScrollTopButton visible={top.far} onPress={toTop} bottom={picked ? 100 : 16} />
      {picked ? (
        // While choosing, the bar keeps the count and the way out in reach of the thumb.
        // The room under it is for the ball of the tab bar, which rises over its edge.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 26, borderTopWidth: 1, borderTopColor: p.border, backgroundColor: p.surface }}>
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '700' }}>{count(picked.size, 'escolhida', 'escolhidas')}</Body>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Escolher todas" hitSlop={8} onPress={() => setPicked(new Set(items.map((it) => it.card.id)))}>
                <Body style={{ fontSize: 13, fontWeight: '600', color: p.link }}>Todas</Body>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Não escolher nenhuma" hitSlop={8} onPress={() => setPicked(new Set())}>
                <Body style={{ fontSize: 13, fontWeight: '600', color: p.link }}>Nenhuma</Body>
              </Pressable>
            </View>
          </View>
          <Button small variant="ghost" label="Cancelar" onPress={() => setPicked(null)} />
          <Button small icon="share" label="Enviar" disabled={!picked.size} onPress={() => exportCards(items.filter((it) => picked.has(it.card.id)))} />
        </View>
      ) : null}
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
        found={items.length}
      />
    </Screen>
  );
}
