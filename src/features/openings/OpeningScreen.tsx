import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Keyboard, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuotes } from '../quotes/quotes';
import { cardFromBrief, getSet, type SetBrief } from '../../data/tcgdex';
import { alert, menu } from '../../ui/Dialog';
import { Button, CardTile, Card_, Chip, Empty, H2, IconButton, Input, Muted, Screen, Stepper, Title, toast } from '../../ui/ui';
import { useSets } from '../../hooks';
import { CardFilterSheet, activeCardFilters } from '../cards/CardFilterSheet';
import { ActiveFilters, FilterButton } from '../cards/FilterControls';
import { cardQuickMenu } from '../cards/quickMenu';
import { Icon } from '../../ui/Icon';
import { CardRow } from '../../ui/CardRow';
import { useCardColumns, ViewOptions } from '../../ui/ViewOptions';
import { useLocalNames } from '../../data/local';
import type { StackProps } from '../../navigation';
import { useStore } from '../../store';
import { useOpenings } from './store';
import { chip, HEADING, usePalette } from '../../ui/theme';
import { LANGS, LANG_NAMES, OPENING_KINDS, type Card, type Layout, type Opening, type OpeningBoosters } from '../../types';
import { countCardFilters, isBasicEnergy, noCardFilters, passes, type CardFilters } from '../cards/cardFilters';
import { ensureDetails } from '../cards/details';
import { printLabel, withFoils } from '../cards/finishes';
import { cardCode, count, fmtBRL, isPromoSet, stamp } from '../../lib/format';
import { boostersOf, bringsPromo, copiesOf, openingTotals, parseBRL, pullPrice, withBoosters } from './openings';
import { fold, hasText } from '../../lib/text';

/** The label of what was opened: "Booster", "Elite Trainer Box". */
export const kindLabel = (o: Pick<Opening, 'kind'>) => OPENING_KINDS.find((k) => k.key === o.kind)?.label ?? 'Abertura';

/** Spent, got and the difference, side by side. */
export function OpeningStats({ cost, value, balance, partial }: { cost?: number; value: number; balance?: number; /** Cards without a quote are left out of the value. */ partial?: boolean }) {
  const p = usePalette();
  const stat = (label: string, text: string, color: string) => {
    const c = chip(color, p);
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center' }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: HEADING, fontSize: 17, color: c.fg }}>
          {text}
        </Text>
        <Text style={{ fontSize: 12, fontWeight: '600', color: c.fg }}>{label}</Text>
      </View>
    );
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {stat('Gastei', cost ? fmtBRL(cost) : '—', 'gray')}
      {stat('Cartas valem', fmtBRL(value), 'blue')}
      {/* With cards left to quote the difference is not the final one, so it is not called a profit or a loss yet. */}
      {stat(
        balance === undefined ? 'Saldo' : partial ? 'Saldo parcial' : balance >= 0 ? 'Lucro' : 'Prejuízo',
        balance === undefined ? '—' : `${partial && balance < 0 ? '-' : ''}${fmtBRL(Math.abs(balance))}`,
        balance === undefined || partial ? 'gray' : balance >= 0 ? 'green' : 'pink',
      )}
    </View>
  );
}

/**
 * One opening: what was opened, with boosters of which expansions, for how much, and the cards that came out.
 * A product that brings a promo has the card marked apart, from the promos of the database.
 * The cards of the expansion are laid out to be tapped, one tap per copy, so nothing has to be
 * searched for; each copy goes to the collection too. The prices of what came out, added up, are
 * set against what was paid.
 */
export function OpeningScreen({ navigation, route }: StackProps<'Opening'>) {
  const { openingId } = route.params;
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { columns, gap, width } = useCardColumns();
  const layout = useStore((s) => s.settings.layouts?.opening) ?? 'grid';
  const setLayout = (l: Layout) => useStore.getState().setSettings({ layouts: { ...useStore.getState().settings.layouts, opening: l } });
  const [filters, setFilters] = useState<CardFilters>(noCardFilters);
  const [showFilters, setShowFilters] = useState(false);
  const opening = useOpenings((s) => s.openings.find((o) => o.id === openingId));
  const update = useOpenings((s) => s.update);
  const liga = useQuotes((s) => s.liga);
  const known = useStore((s) => s.cards);
  const sets = useSets();
  const local = useLocalNames();

  // Choosing an expansion: one more in the opening, one in the place of another, or the one the promo is from.
  // A loose booster starts by its expansion; a product starts by what is in the box.
  const [picking, setPicking] = useState<{ for: 'add' | 'promo' } | { for: 'swap'; setId: string } | undefined>(() => (opening && !boostersOf(opening).length && !bringsPromo(opening.kind) ? { for: 'add' } : undefined));
  const [edition, setEdition] = useState('');
  const [tab, setTab] = useState<'set' | 'promo' | 'pulls'>(() => (opening && !boostersOf(opening).length ? 'promo' : 'set'));
  const [promoPick, setPromoPick] = useState<SetBrief | undefined>();
  const [query, setQuery] = useState('');
  const [setCards, setSetCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | undefined>();
  // The form is open while the opening is new; after that it folds into one line, so the cards are close.
  const [details, setDetails] = useState(() => !opening?.cost && !opening?.pulls.length);
  const [paid, setPaid] = useState(opening?.cost ? String(opening.cost).replace('.', ',') : '');

  // The Android back button leaves the choice of an expansion as the arrow does, when there is an opening to go back to.
  const canClosePicker = !!picking && !!opening && (boostersOf(opening).length > 0 || bringsPromo(opening.kind) || opening.pulls.some((x) => x.promo));
  useEffect(() => {
    if (!canClosePicker) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicking(undefined);
      return true;
    });
    return () => sub.remove();
  }, [canClosePicker]);

  // The window does not shrink with the keyboard: the field of the price is brought above it, with room below to scroll.
  const listRef = useRef<FlatList<Card>>(null);
  const scrolled = useRef(0);
  // The list is made again, from its top, after the choice of an expansion and when its layout changes.
  useEffect(() => {
    scrolled.current = 0;
  }, [picking, layout, columns]);
  const paidBox = useRef<React.ComponentRef<typeof View>>(null);
  const paying = useRef(false);
  const [keyboard, setKeyboard] = useState(0);
  const showPaid = (top: number, height: number) => {
    setKeyboard(height);
    // After the room below is laid out, or the list would stop short.
    setTimeout(() => {
      paidBox.current?.measureInWindow((_x, y, _w, h) => {
        const hidden = y + h + 40 - top;
        if (hidden > 0) listRef.current?.scrollToOffset({ offset: scrolled.current + hidden, animated: true });
      });
    }, 60);
  };
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      if (paying.current) showPaid(e.endCoordinates.screenY, e.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // An opening left with nothing in it is not kept.
  useEffect(
    () => () => {
      const o = useOpenings.getState().openings.find((x) => x.id === openingId);
      if (o && !o.pulls.length && !o.cost && boostersOf(o).length < 2) useOpenings.getState().remove(openingId);
    },
    [openingId],
  );

  const setId = opening?.setId;
  // The promos of the current series, unless the person says the card is from another expansion.
  const promoSet = useMemo(() => promoPick ?? sets.find((s) => s.id === 'mep') ?? [...sets].reverse().find(isPromoSet), [promoPick, sets]);
  const gridSetId = tab === 'promo' ? promoSet?.id : setId;
  useEffect(() => {
    if (!gridSetId) return;
    let alive = true;
    setSetCards(null);
    setError(undefined);
    getSet(gridSetId)
      .then(async (set) => {
        const full = await Promise.all(set.cards.map((b) => cardFromBrief(b, set.name)));
        if (!alive) return;
        // Cards already read keep what is known of them (rarity, finishes).
        const cards = useStore.getState().cards;
        setSetCards(full.map((c) => ({ ...c, ...cards[c.id] })));
        // The rarity tells which cards also come in foil and reverse foil.
        ensureDetails(full.map((c) => cards[c.id] ?? c));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [gridSetId]);

  // The cards of the expansion with their foils beside them, as they are read.
  const every = useMemo(() => withFoils((setCards ?? []).map((c) => (known[c.id] ? { ...c, ...known[c.id] } : c))), [setCards, known]);
  // The copies the grid shows: the promos in the promo one, what came out of the boosters in the others, all of them in "Tirei".
  const pulled = useMemo(() => copiesOf(opening?.pulls ?? [], tab === 'promo' ? 'promo' : tab === 'set' ? 'boosters' : 'all'), [opening?.pulls, tab]);
  const promos = useMemo(() => copiesOf(opening?.pulls ?? [], 'promo'), [opening?.pulls]);
  const pulledCards = useMemo(() => [...copiesOf(opening?.pulls ?? []).keys()].map((id) => known[id]).filter((c): c is Card => !!c), [opening?.pulls, known]);

  if (!opening) {
    return (
      <Screen>
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20 }}>
          <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
          <Empty icon="package" title="Abertura não encontrada" />
        </View>
      </Screen>
    );
  }

  const boosters = boostersOf(opening);
  const hasPromo = bringsPromo(opening.kind) || promos.size > 0;
  const totals = openingTotals(opening, liga);
  const noLiga = pulledCards.filter((c) => !liga[c.id]);

  const add = (c: Card) => {
    if (isBasicEnergy(c)) return toast('Energia básica normal não entra na conta. Marque a foil, se foi ela que saiu.');
    useStore.getState().upsertCards([c]);
    useStore.getState().addOwned(c.id, opening.lang, 1, true);
    useOpenings.getState().pull(opening.id, c.id, 1, tab === 'promo');
    toast(`${local.name(c)}: ${(pulled.get(c.id) ?? 0) + 1} nesta abertura`);
  };
  const takeOne = (c: Card) => {
    if (!pulled.get(c.id)) return;
    // In "Tirei" both kinds are together: the copy out of a booster goes first, the promo last.
    const promo = tab === 'promo' || (tab === 'pulls' && !opening.pulls.some((x) => x.cardId === c.id && !x.promo));
    useOpenings.getState().pull(opening.id, c.id, -1, promo);
    // The copy leaves the collection too, from the language of the opening first.
    const mine = Object.values(useStore.getState().owned).filter((o) => o.cardId === c.id && o.qty > 0);
    const from = mine.find((o) => o.lang === opening.lang) ?? mine[0];
    if (from) useStore.getState().addOwned(c.id, from.lang, -1);
    toast(`${local.name(c)}: ${(pulled.get(c.id) ?? 1) - 1} nesta abertura`);
  };

  const pickSet = (s: SetBrief) => {
    const line: OpeningBoosters = { setId: s.id, setName: local.setName(s.id, s.name) ?? s.name, packs: 1 };
    if (picking?.for === 'promo') {
      setPromoPick(s);
      setTab('promo');
    } else {
      const there = boosters.some((b) => b.setId === s.id);
      const swapped = picking?.for === 'swap' ? picking.setId : undefined;
      // The expansion picked by mistake gives its place, and its boosters, to the right one; one already in the list is only looked at.
      const next = swapped && !there ? boosters.map((b) => (b.setId === swapped ? { ...line, packs: b.packs } : b)) : there ? boosters : [...boosters, line];
      update(opening.id, withBoosters(next, s.id));
      setTab('set');
    }
    setPicking(undefined);
    setEdition('');
    setQuery('');
  };
  const lookAt = (b: OpeningBoosters) => {
    update(opening.id, withBoosters(boosters, b.setId));
    setTab('set');
  };
  const setPacks = (b: OpeningBoosters, packs: number) => update(opening.id, withBoosters(boosters.map((x) => (x.setId === b.setId ? { ...x, packs } : x)), setId));
  const removeBoosters = (b: OpeningBoosters) => {
    const left = boosters.filter((x) => x.setId !== b.setId);
    update(opening.id, withBoosters(left, setId));
    if (!left.length && tab === 'set') setTab('promo');
  };
  const pickLang = () =>
    menu(
      'Idioma das cartas desta abertura',
      LANGS.map((l) => ({ text: LANG_NAMES[l], icon: l === opening.lang ? ('check' as const) : undefined, onPress: () => update(opening.id, { lang: l }) })),
      'Vale para as cartas que você marcar daqui em diante.',
    );
  const erase = () =>
    alert('Apagar esta abertura?', opening.pulls.length ? 'As cartas que saíram dela podem continuar na coleção ou sair junto.' : undefined, [
      ...(opening.pulls.length
        ? [
            {
              text: 'Apagar e remover as cartas da coleção',
              style: 'destructive' as const,
              onPress: () => {
                const { owned, addOwned } = useStore.getState();
                for (const [cardId, qty] of copiesOf(opening.pulls)) {
                  const mine = Object.values(owned).filter((o) => o.cardId === cardId && o.qty > 0);
                  const from = mine.find((o) => o.lang === opening.lang) ?? mine[0];
                  if (from) addOwned(cardId, from.lang, -Math.min(qty, from.qty));
                }
                useOpenings.getState().remove(opening.id);
                navigation.goBack();
              },
            },
          ]
        : []),
      {
        text: opening.pulls.length ? 'Apagar e manter as cartas' : 'Apagar',
        style: 'destructive' as const,
        onPress: () => {
          useOpenings.getState().remove(opening.id);
          navigation.goBack();
        },
      },
      { text: 'Cancelar', style: 'cancel' as const },
    ]);

  // Picking the expansion: the newest first, narrowed by what is typed.
  if (picking) {
    const q = fold(edition.trim());
    const list = [...sets].reverse().filter((s) => !q || hasText(s.name, q) || hasText(local.setName(s.id, s.name), q) || fold(s.id).includes(q));
    return (
      <Screen>
        <FlatList
          contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 60 }}
          data={list}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListHeaderComponent={
            <View style={{ gap: 12, paddingBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <IconButton icon="back" label="Voltar" onPress={() => (canClosePicker ? setPicking(undefined) : navigation.goBack())} />
                <View style={{ flex: 1 }}>
                  <Title>De qual expansão?</Title>
                  <Muted>{`${picking.for === 'promo' ? 'Escolha a expansão escrita na carta promo.' : 'Escolha a do booster que você abriu.'} As mais novas vêm primeiro.`}</Muted>
                </View>
              </View>
              <Input icon="search" placeholder="Nome da expansão" value={edition} onChangeText={setEdition} autoCorrect={false} />
            </View>
          }
          ListEmptyComponent={sets.length ? <Empty icon="search" title="Nenhuma expansão com esse nome" /> : <ActivityIndicator color={p.muted} style={{ marginTop: 30 }} />}
          renderItem={({ item: s }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => pickSet(s)}
              accessibilityLabel={local.setName(s.id, s.name) ?? s.name}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, borderWidth: 1, borderColor: s.id === gridSetId ? p.accent : p.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 })}
            >
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
                  {local.setName(s.id, s.name) ?? s.name}
                </Text>
                {s.cardCount?.total ? <Muted style={{ fontSize: 12 }}>{count(s.cardCount.total, 'carta', 'cartas')}</Muted> : null}
              </View>
            </Pressable>
          )}
        />
      </Screen>
    );
  }

  const q = fold(query.trim());
  const number = q.replace(/^0+(?=\d)/, '');
  const fits = (c: Card) => !q || fold(c.number).replace(/^0+(?=\d)/, '') === number || hasText(c.name, q) || hasText(local.name(c), q);
  // The cards that came out, the dearest first, so what paid for the opening is on top.
  const mine = [...pulledCards].sort((a, b) => (pullPrice(b.id, liga) ?? 0) - (pullPrice(a.id, liga) ?? 0));
  const shown = (tab === 'pulls' ? mine : every).filter((c) => fits(c) && (!countCardFilters(filters) || passes(c, filters) === true));
  const open = (c: Card) => navigation.navigate('Card', { cardId: c.id, around: shown.map((x) => x.id) });
  const press = (c: Card) => (tab === 'pulls' ? open(c) : add(c));
  // Holding a card opens its shortcuts, as in every list; here they can also take it out of the opening.
  const hold = (c: Card) => {
    useStore.getState().upsertCards([c]);
    cardQuickMenu(c, () => open(c), pulled.get(c.id) ? [{ text: 'Remover 1 desta abertura', icon: 'minus', onPress: () => takeOne(c) }] : []);
  };
  const priceNote = (c: Card) => {
    const price = pullPrice(c.id, liga);
    const print = printLabel(c);
    return `${promos.has(c.id) ? 'Promo · ' : ''}${print ? `${print} · ` : ''}${price ? fmtBRL(price) : 'Sem cotação'}`;
  };

  return (
    <Screen>
      <FlatList
        ref={listRef}
        key={`cards-${layout}-${columns}`}
        onScroll={(e) => {
          scrolled.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 80 + keyboard }}
        data={shown}
        numColumns={layout === 'list' ? 1 : columns}
        keyExtractor={(c) => c.id}
        columnWrapperStyle={layout === 'list' ? undefined : { gap }}
        ItemSeparatorComponent={() => <View style={{ height: layout === 'list' ? 8 : 14 }} />}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={18}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <IconButton icon="back" label="Voltar" onPress={() => navigation.goBack()} />
              <View style={{ flex: 1 }}>
                <Title>{opening.kind === 'booster' ? 'Abrir booster' : kindLabel(opening)}</Title>
                <Muted>{stamp(opening.at)}</Muted>
              </View>
              <IconButton icon="trash" label="Apagar abertura" onPress={erase} />
            </View>

            {details ? (
              <Card_>
                <H2>O que você abriu</H2>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {OPENING_KINDS.map((k) => (
                    <Chip key={k.key} compact label={k.label} active={opening.kind === k.key} onPress={() => update(opening.id, { kind: k.key })} />
                  ))}
                </View>
                {hasPromo ? (
                  <>
                    <Muted>{promos.size ? `Promo: ${[...promos].map(([id, n]) => `${n > 1 ? `${n} ` : ''}${known[id] ? local.name(known[id]) : id}`).join(', ')}` : 'A carta promo que veio junto com os boosters'}</Muted>
                    <Button
                      small
                      variant="secondary"
                      icon="star"
                      label={promos.size ? 'Mudar a carta promo' : 'Marcar a carta promo'}
                      onPress={() => {
                        setTab('promo');
                        setDetails(false);
                      }}
                    />
                  </>
                ) : null}
                <Muted>{boosters.length ? `Boosters de cada expansão${boosters.length > 1 ? ` (${opening.packs} no total)` : ''}` : 'Diga de quais expansões são os boosters e quantos de cada'}</Muted>
                {boosters.map((b) => (
                  <View key={b.setId} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Trocar a expansão ${b.setName}`} hitSlop={8} onPress={() => setPicking({ for: 'swap', setId: b.setId })} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.7 : 1 })}>
                      <Text numberOfLines={2} style={{ color: p.text, fontWeight: '700', fontSize: 14 }}>
                        {b.setName}
                      </Text>
                      <Text style={{ color: p.link, fontWeight: '600', fontSize: 12 }}>Trocar</Text>
                    </Pressable>
                    <Stepper label={`Boosters de ${b.setName}`} min={1} value={b.packs} onChange={(v) => setPacks(b, v)} />
                    {boosters.length > 1 || hasPromo ? <IconButton icon="close" label={`Tirar os boosters de ${b.setName}`} onPress={() => removeBoosters(b)} /> : null}
                  </View>
                ))}
                <Button small variant="secondary" icon="plus" label={boosters.length ? 'Boosters de outra expansão' : 'Adicionar boosters'} onPress={() => setPicking({ for: 'add' })} />
                <Muted>Quanto você pagou por tudo (R$)</Muted>
                <View ref={paidBox} collapsable={false}>
                  <Input
                    icon="dollar"
                    placeholder="0,00"
                    keyboardType="decimal-pad"
                    value={paid}
                    onFocus={() => {
                      paying.current = true;
                      // The keyboard may be open already, from the search.
                      const open = Keyboard.metrics?.();
                      if (open) showPaid(open.screenY, open.height);
                    }}
                    onBlur={() => {
                      paying.current = false;
                    }}
                    onChangeText={(t) => {
                      setPaid(t);
                      update(opening.id, { cost: parseBRL(t) });
                    }}
                  />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip compact label={`Idioma: ${opening.lang}`} accessibilityLabel="Trocar o idioma" onPress={pickLang} />
                  <Chip compact color="yellow" label="Pronto" accessibilityLabel="Fechar os detalhes" onPress={() => setDetails(false)} />
                </View>
              </Card_>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => setDetails(true)}
                accessibilityLabel="Mudar os detalhes da abertura"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, borderWidth: 1, borderColor: p.border, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 })}
              >
                <Text numberOfLines={1} style={{ flex: 1, color: p.text, fontWeight: '600', fontSize: 13 }}>
                  {`${kindLabel(opening)} · ${count(opening.packs, 'booster', 'boosters')} · ${opening.cost ? `paguei ${fmtBRL(opening.cost)}` : 'sem valor pago'} · ${opening.lang}`}
                </Text>
                <Text style={{ color: p.link, fontWeight: '700', fontSize: 13 }}>Mudar</Text>
              </Pressable>
            )}

            {/* While the cards are being marked only the numbers show, so the cards stay close to the top. */}
            {tab !== 'pulls' ? (
              <OpeningStats cost={opening.cost} value={totals.value} balance={totals.balance} partial={totals.priced < totals.cards} />
            ) : (
              <Card_>
                <H2>Valeu a pena?</H2>
                <OpeningStats cost={opening.cost} value={totals.value} balance={totals.balance} partial={totals.priced < totals.cards} />
                <Muted style={{ fontSize: 12 }}>
                  {totals.cards
                    ? `${count(totals.copies, 'carta saiu', 'cartas saíram')}. O valor é o da sua cotação da Liga: ${totals.priced} de ${count(totals.cards, 'carta diferente cotada', 'cartas diferentes cotadas')}.${totals.priced < totals.cards ? ` ${totals.cards - totals.priced === 1 ? 'A que falta ainda não entrou' : `As ${totals.cards - totals.priced} que faltam ainda não entraram`} na conta, então o saldo está incompleto.` : ''}${opening.cost ? '' : ' Diga quanto pagou para ver o saldo.'}`
                  : 'Marque as cartas que saíram e o valor delas pela Liga aparece aqui, contra o que você pagou.'}
                </Muted>
                {totals.promoValue && totals.promoValue < totals.value ? <Muted style={{ fontSize: 12 }}>{`Desse valor, ${fmtBRL(totals.promoValue)} são da promo e ${fmtBRL(totals.value - totals.promoValue)} saíram dos boosters.`}</Muted> : null}
                {totals.best && known[totals.best.cardId] ? <Muted style={{ fontSize: 12 }}>{`Melhor carta: ${local.name(known[totals.best.cardId])} (${cardCode(known[totals.best.cardId])}), ${fmtBRL(totals.best.brl)}.`}</Muted> : null}
                {noLiga.length ? (
                  <Button small variant="secondary" icon="search" label={`Cotar ${count(noLiga.length, 'carta', 'cartas')} na Liga`} onPress={() => navigation.navigate('QuoteAll', { ids: noLiga.map((c) => c.id) })} />
                ) : null}
              </Card_>
            )}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {hasPromo ? <Chip icon="star" label="Promo" active={tab === 'promo'} onPress={() => setTab('promo')} /> : null}
              {boosters.map((b) => (
                <Chip key={b.setId} label={b.setName} accessibilityLabel={`Cartas de ${b.setName}`} active={tab === 'set' && b.setId === setId} onPress={() => lookAt(b)} />
              ))}
              <Chip label={`Tirei · ${totals.copies}`} active={tab === 'pulls'} onPress={() => setTab('pulls')} />
              {tab === 'promo' ? (
                <Chip color="blue" label={`Promo de: ${promoSet ? (local.setName(promoSet.id, promoSet.name) ?? promoSet.name) : '—'}`} accessibilityLabel="Trocar a expansão da promo" onPress={() => setPicking({ for: 'promo' })} />
              ) : null}
              <Chip color="blue" icon="plus" label={boosters.length ? 'Expansão' : 'Boosters'} accessibilityLabel="Boosters de mais uma expansão" onPress={() => setPicking({ for: 'add' })} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Input icon="search" placeholder="Número ou nome da carta" value={query} onChangeText={setQuery} autoCorrect={false} />
              </View>
              <FilterButton count={countCardFilters(filters)} onPress={() => setShowFilters(true)} />
              <ViewOptions layout={layout} onLayout={setLayout} />
            </View>
            <ActiveFilters items={activeCardFilters(filters).map((a) => ({ key: a.key, label: a.label, dot: a.dot, onRemove: () => setFilters(a.without) }))} onClear={() => setFilters(noCardFilters)} />
            <Muted>{tab === 'promo' ? 'Toque na carta promo que veio: soma 1 nesta abertura e na coleção. O botão − remove 1.' : tab === 'set' ? 'Toque na carta que saiu: soma 1 nesta abertura e na coleção. O botão − remove 1. O preço de cada carta fica em "Tirei".' : 'Toque abre a carta, para cotar. O botão − remove 1.'}</Muted>
          </View>
        }
        ListEmptyComponent={
          tab === 'pulls' ? (
            <Empty icon="package" title={q ? 'Nenhuma carta com esse número ou nome' : 'Nenhuma carta marcada ainda'} text={q ? undefined : 'Escolha a expansão do booster acima e toque nas que saíram.'} />
          ) : error ? (
            <Empty icon="alert" title="Não foi possível abrir a expansão" text={error} />
          ) : setCards === null || !gridSetId ? (
            <ActivityIndicator color={p.muted} style={{ marginTop: 30 }} />
          ) : (
            <Empty icon="search" title="Nenhuma carta com esse número ou nome" />
          )
        }
        renderItem={({ item: c }) => {
          const n = pulled.get(c.id);
          const note = tab === 'pulls' ? priceNote(c) : undefined;
          const list = layout === 'list';
          return (
            <View style={list ? { flexDirection: 'row', alignItems: 'center', gap: 8 } : undefined}>
              {list ? (
                <View style={{ flex: 1 }}>
                  <CardRow card={c} note={[n ? `Tirei ${n}` : '', note].filter(Boolean).join(' · ') || undefined} onPressCard={press} onHoldCard={hold} />
                </View>
              ) : (
                <CardTile card={c} width={width} owned={n} ownedLabel="Tirei" note={note} onPress={() => press(c)} onLongPress={() => hold(c)} />
              )}
              {n ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remover 1 ${local.name(c)}`}
                  hitSlop={6}
                  onPress={() => takeOne(c)}
                  style={({ pressed }) => [{ width: 36, height: 36, borderRadius: 18, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 }, list ? null : { position: 'absolute', left: 4, top: 4 }]}
                >
                  <Icon name="minus" size={18} color={p.onAccent} />
                </Pressable>
              ) : null}
            </View>
          );
        }}
      />
      <CardFilterSheet visible={showFilters} onClose={() => setShowFilters(false)} filters={filters} onChange={setFilters} />
    </Screen>
  );
}
