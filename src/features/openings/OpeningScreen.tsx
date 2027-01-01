import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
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
import { LANGS, LANG_NAMES, OPENING_KINDS, type Card, type Layout, type Opening } from '../../types';
import { countCardFilters, isBasicEnergy, noCardFilters, passes, type CardFilters } from '../cards/cardFilters';
import { ensureDetails } from '../cards/details';
import { printLabel, withFoils } from '../cards/finishes';
import { cardCode, count, fmtBRL, stamp } from '../../lib/format';
import { openingTotals, parseBRL, pullPrice } from './openings';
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
 * One opening: what was opened, of which expansion and for how much, and the cards that came out.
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

  const [picking, setPicking] = useState(!opening?.setId);
  const [edition, setEdition] = useState('');
  const [tab, setTab] = useState<'set' | 'pulls'>('set');
  const [query, setQuery] = useState('');
  const [setCards, setSetCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | undefined>();
  // The form is open while the opening is new; after that it folds into one line, so the cards are close.
  const [details, setDetails] = useState(!opening?.cost && !opening?.pulls.length);
  const [paid, setPaid] = useState(opening?.cost ? String(opening.cost).replace('.', ',') : '');

  // An opening left with nothing in it is not kept.
  useEffect(
    () => () => {
      const o = useOpenings.getState().openings.find((x) => x.id === openingId);
      if (o && !o.pulls.length && !o.cost) useOpenings.getState().remove(openingId);
    },
    [openingId],
  );

  const setId = opening?.setId;
  useEffect(() => {
    if (!setId) return;
    let alive = true;
    setSetCards(null);
    setError(undefined);
    getSet(setId)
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
  }, [setId]);

  // The cards of the expansion with their foils beside them, as they are read.
  const every = useMemo(() => withFoils((setCards ?? []).map((c) => (known[c.id] ? { ...c, ...known[c.id] } : c))), [setCards, known]);
  const pulled = useMemo(() => new Map((opening?.pulls ?? []).map((x) => [x.cardId, x.qty])), [opening?.pulls]);
  const pulledCards = useMemo(() => (opening?.pulls ?? []).map((x) => known[x.cardId]).filter((c): c is Card => !!c), [opening?.pulls, known]);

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

  const totals = openingTotals(opening, liga);
  const noLiga = pulledCards.filter((c) => !liga[c.id]);

  const add = (c: Card) => {
    if (isBasicEnergy(c)) return toast('Energia básica normal não entra na conta. Marque a foil, se foi ela que saiu.');
    useStore.getState().upsertCards([c]);
    useStore.getState().addOwned(c.id, opening.lang, 1, true);
    useOpenings.getState().pull(opening.id, c.id, 1);
    toast(`${local.name(c)}: ${(pulled.get(c.id) ?? 0) + 1} nesta abertura`);
  };
  const takeOne = (c: Card) => {
    if (!pulled.get(c.id)) return;
    useOpenings.getState().pull(opening.id, c.id, -1);
    // The copy leaves the collection too, from the language of the opening first.
    const mine = Object.values(useStore.getState().owned).filter((o) => o.cardId === c.id && o.qty > 0);
    const from = mine.find((o) => o.lang === opening.lang) ?? mine[0];
    if (from) useStore.getState().addOwned(c.id, from.lang, -1);
    toast(`${local.name(c)}: ${(pulled.get(c.id) ?? 1) - 1} nesta abertura`);
  };

  const pickSet = (s: SetBrief) => {
    update(opening.id, { setId: s.id, setName: local.setName(s.id, s.name) ?? s.name });
    setPicking(false);
    setEdition('');
    setQuery('');
    setTab('set');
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
                for (const pull of opening.pulls) {
                  const mine = Object.values(owned).filter((o) => o.cardId === pull.cardId && o.qty > 0);
                  const from = mine.find((o) => o.lang === opening.lang) ?? mine[0];
                  if (from) addOwned(pull.cardId, from.lang, -Math.min(pull.qty, from.qty));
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
                <IconButton icon="back" label="Voltar" onPress={() => (opening.setId ? setPicking(false) : navigation.goBack())} />
                <View style={{ flex: 1 }}>
                  <Title>De qual expansão?</Title>
                  <Muted>Escolha a do booster que você abriu. As mais novas vêm primeiro.</Muted>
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
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.surface, opacity: pressed ? 0.8 : 1, borderWidth: 1, borderColor: s.id === opening.setId ? p.accent : p.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 })}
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
  const press = (c: Card) => (tab === 'set' ? add(c) : open(c));
  // Holding a card opens its shortcuts, as in every list; here they can also take it out of the opening.
  const hold = (c: Card) => {
    useStore.getState().upsertCards([c]);
    cardQuickMenu(c, () => open(c), pulled.get(c.id) ? [{ text: 'Remover 1 desta abertura', icon: 'minus', onPress: () => takeOne(c) }] : []);
  };
  const priceNote = (c: Card) => {
    const price = pullPrice(c.id, liga);
    const print = printLabel(c);
    return `${print ? `${print} · ` : ''}${price ? fmtBRL(price) : 'Sem cotação'}`;
  };

  return (
    <Screen>
      <FlatList
        key={`cards-${layout}-${columns}`}
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 80 }}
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
                <Title>Abrir booster</Title>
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Muted style={{ flex: 1 }}>Boosters abertos</Muted>
                  <Stepper label="Boosters" min={1} value={opening.packs} onChange={(v) => update(opening.id, { packs: v })} />
                </View>
                <Muted>Quanto você pagou por tudo (R$)</Muted>
                <Input
                  icon="dollar"
                  placeholder="0,00"
                  keyboardType="decimal-pad"
                  value={paid}
                  onChangeText={(t) => {
                    setPaid(t);
                    update(opening.id, { cost: parseBRL(t) });
                  }}
                />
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
            {tab === 'set' ? (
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
                {totals.best && known[totals.best.cardId] ? <Muted style={{ fontSize: 12 }}>{`Melhor carta: ${local.name(known[totals.best.cardId])} (${cardCode(known[totals.best.cardId])}), ${fmtBRL(totals.best.brl)}.`}</Muted> : null}
                {noLiga.length ? (
                  <Button small variant="secondary" icon="search" label={`Cotar ${count(noLiga.length, 'carta', 'cartas')} na Liga`} onPress={() => navigation.navigate('QuoteAll', { ids: noLiga.map((c) => c.id) })} />
                ) : null}
              </Card_>
            )}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Cartas da expansão" active={tab === 'set'} onPress={() => setTab('set')} />
              <Chip label={`Tirei · ${totals.copies}`} active={tab === 'pulls'} onPress={() => setTab('pulls')} />
              <Chip color="blue" label={`Expansão: ${opening.setName ?? '—'}`} accessibilityLabel="Trocar a expansão" onPress={() => setPicking(true)} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Input icon="search" placeholder="Número ou nome da carta" value={query} onChangeText={setQuery} autoCorrect={false} />
              </View>
              <FilterButton count={countCardFilters(filters)} onPress={() => setShowFilters(true)} />
              <ViewOptions layout={layout} onLayout={setLayout} />
            </View>
            <ActiveFilters items={activeCardFilters(filters).map((a) => ({ key: a.key, label: a.label, dot: a.dot, onRemove: () => setFilters(a.without) }))} onClear={() => setFilters(noCardFilters)} />
            <Muted>{tab === 'set' ? 'Toque na carta que saiu: soma 1 nesta abertura e na coleção. O botão − remove 1. Combo com boosters de outra expansão: troque a expansão e continue marcando. O preço de cada carta fica em "Tirei".' : 'Toque abre a carta, para cotar. O botão − remove 1.'}</Muted>
          </View>
        }
        ListEmptyComponent={
          tab === 'pulls' ? (
            <Empty icon="package" title={q ? 'Nenhuma carta com esse número ou nome' : 'Nenhuma carta marcada ainda'} text={q ? undefined : 'Volte para "Cartas da expansão" e toque nas que saíram.'} />
          ) : error ? (
            <Empty icon="alert" title="Não foi possível abrir a expansão" text={error} />
          ) : setCards === null ? (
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
