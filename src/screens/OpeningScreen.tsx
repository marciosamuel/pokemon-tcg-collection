import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { brlRates, useQuotes } from '../api/quotes';
import { cardFromBrief, getCardDetail, getSet, type SetBrief } from '../api/tcgdex';
import { alert, menu } from '../components/Dialog';
import { Button, CardTile, Card_, Chip, Empty, H2, IconButton, Input, Muted, Screen, Stepper, Title, toast } from '../components/ui';
import { useGridWidth, useSets } from '../hooks';
import { useLocalNames } from '../local';
import type { StackProps } from '../navigation';
import { useStore } from '../store';
import { useOpenings } from '../store/openings';
import { chip, HEADING, usePalette } from '../theme';
import { LANGS, LANG_NAMES, OPENING_KINDS, type Card, type Opening } from '../types';
import { isBasicEnergy } from '../utils/cardFilters';
import { ensureDetails } from '../utils/details';
import { onlyFoil, printLabel, withFoils } from '../utils/finishes';
import { cardCode, count, fmtBRL, stamp } from '../utils/format';
import { openingTotals, outsideBrl, parseBRL, priceKind, pullPrice } from '../utils/openings';
import { fold, hasText } from '../utils/text';

/** The label of what was opened: "Booster", "Elite Trainer Box". */
export const kindLabel = (o: Pick<Opening, 'kind'>) => OPENING_KINDS.find((k) => k.key === o.kind)?.label ?? 'Abertura';

/** Spent, got and the difference, side by side. */
export function OpeningStats({ cost, value, balance }: { cost?: number; value: number; balance?: number }) {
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
      {stat(balance === undefined ? 'Saldo' : balance >= 0 ? 'Lucro' : 'Prejuízo', balance === undefined ? '—' : fmtBRL(Math.abs(balance)), balance === undefined ? 'gray' : balance >= 0 ? 'green' : 'pink')}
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
  const width = useGridWidth(3, 20, 12);
  const opening = useOpenings((s) => s.openings.find((o) => o.id === openingId));
  const outside = useOpenings((s) => s.outside);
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

  // The price from abroad of the cards that came out and have no quote from Liga.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const need = pulledCards.filter((c) => !c.stamp && !c.db && !useQuotes.getState().liga[c.id] && !useOpenings.getState().outside[c.id] && !asked.current.has(c.id));
    if (!need.length) return;
    for (const c of need) asked.current.add(c.id);
    (async () => {
      const rates = await brlRates();
      const found: Record<string, number> = {};
      await Promise.all(
        need.map(async (c) => {
          const detail = await getCardDetail(c.origin ?? c.id).catch(() => undefined);
          const brl = outsideBrl(detail?.pricing, rates, priceKind(c, onlyFoil(c)));
          if (brl) found[c.id] = brl;
        }),
      );
      if (Object.keys(found).length) useOpenings.getState().setOutside(found);
    })();
  }, [pulledCards]);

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

  const totals = openingTotals(opening, liga, outside);
  const noLiga = pulledCards.filter((c) => !liga[c.id]);

  const add = (c: Card) => {
    if (isBasicEnergy(c)) return toast('Energia básica normal não entra na conta. Marque a foil, se foi ela que saiu.');
    useStore.getState().upsertCards([c]);
    useStore.getState().addOwned(c.id, opening.lang, 1);
    useOpenings.getState().pull(opening.id, c.id, 1);
    toast(`${local.name(c)}: ${(pulled.get(c.id) ?? 0) + 1} nesta abertura`);
  };
  const takeOne = (c: Card) => {
    if (!pulled.get(c.id)) return navigation.navigate('Card', { cardId: c.id });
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
              text: 'Apagar e tirar as cartas da coleção',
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
                  <Title>De qual edição?</Title>
                  <Muted>Escolha a expansão do booster que você abriu. As mais novas vêm primeiro.</Muted>
                </View>
              </View>
              <Input icon="search" placeholder="Nome da expansão" value={edition} onChangeText={setEdition} autoCorrect={false} />
            </View>
          }
          ListEmptyComponent={sets.length ? <Empty icon="search" title="Nenhuma expansão com esse nome" /> : <ActivityIndicator color={p.muted} style={{ marginTop: 30 }} />}
          renderItem={({ item: s }) => (
            <Pressable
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
  const mine = [...pulledCards].sort((a, b) => (pullPrice(b.id, liga, outside)?.brl ?? 0) - (pullPrice(a.id, liga, outside)?.brl ?? 0));
  const shown = (tab === 'pulls' ? mine : every).filter(fits);
  const priceNote = (c: Card) => {
    const price = pullPrice(c.id, liga, outside);
    const print = printLabel(c);
    return `${print ? `${print} · ` : ''}${price ? `${fmtBRL(price.brl)}${price.source === 'outside' ? ' · estimado' : ''}` : 'Sem preço'}`;
  };

  return (
    <Screen>
      <FlatList
        key="cards"
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 80 }}
        data={shown}
        numColumns={3}
        keyExtractor={(c) => c.id}
        columnWrapperStyle={{ gap: 12 }}
        ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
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
              <OpeningStats cost={opening.cost} value={totals.value} balance={totals.balance} />
            ) : (
              <Card_>
                <H2>Valeu a pena?</H2>
                <OpeningStats cost={opening.cost} value={totals.value} balance={totals.balance} />
                <Muted style={{ fontSize: 12 }}>
                  {totals.cards
                    ? `${count(totals.copies, 'carta saiu', 'cartas saíram')}; ${totals.priced} de ${count(totals.cards, 'carta diferente tem', 'cartas diferentes têm')} preço${totals.estimated ? `, ${totals.estimated} só pela estimativa do preço de fora (TCGplayer ou Cardmarket em reais)` : ''}. Carta sem preço conta como zero.${opening.cost ? '' : ' Diga quanto pagou para ver o saldo.'}`
                    : 'Marque as cartas que saíram e o valor delas aparece aqui, contra o que você pagou.'}
                </Muted>
                {totals.best && known[totals.best.cardId] ? <Muted style={{ fontSize: 12 }}>{`Melhor carta: ${local.name(known[totals.best.cardId])} (${cardCode(known[totals.best.cardId])}), ${fmtBRL(totals.best.brl)}.`}</Muted> : null}
                {noLiga.length ? (
                  <Button small variant="secondary" icon="search" label={`Cotar ${count(noLiga.length, 'carta', 'cartas')} na Liga`} onPress={() => navigation.navigate('QuoteAll', { ids: noLiga.map((c) => c.id) })} />
                ) : null}
              </Card_>
            )}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Cartas da edição" active={tab === 'set'} onPress={() => setTab('set')} />
              <Chip label={`Tirei · ${totals.copies}`} active={tab === 'pulls'} onPress={() => setTab('pulls')} />
              <Chip color="blue" label={`Edição: ${opening.setName ?? '—'}`} accessibilityLabel="Trocar a edição" onPress={() => setPicking(true)} />
            </View>
            <Input icon="search" placeholder="Número ou nome da carta" value={query} onChangeText={setQuery} autoCorrect={false} />
            <Muted>{tab === 'set' ? 'Toque na carta que saiu: soma 1 nesta abertura e em Tenho. Segure para tirar 1. Combo com boosters de outra edição: troque a edição e continue marcando. O preço de cada carta fica em "Tirei".' : 'Toque abre a carta, para cotar. Segure para tirar 1.'}</Muted>
          </View>
        }
        ListEmptyComponent={
          tab === 'pulls' ? (
            <Empty icon="package" title={q ? 'Nenhuma carta com esse número ou nome' : 'Nenhuma carta marcada ainda'} text={q ? undefined : 'Volte para "Cartas da edição" e toque nas que saíram.'} />
          ) : error ? (
            <Empty icon="alert" title="Não consegui abrir a expansão" text={error} />
          ) : setCards === null ? (
            <ActivityIndicator color={p.muted} style={{ marginTop: 30 }} />
          ) : (
            <Empty icon="search" title="Nenhuma carta com esse número ou nome" />
          )
        }
        renderItem={({ item: c }) => (
          <CardTile
            card={c}
            width={width}
            owned={pulled.get(c.id)}
            ownedLabel="Tirei"
            note={tab === 'pulls' ? priceNote(c) : undefined}
            onPress={() => (tab === 'set' ? add(c) : navigation.navigate('Card', { cardId: c.id, around: shown.map((x) => x.id) }))}
            onLongPress={() => takeOne(c)}
          />
        )}
      />
    </Screen>
  );
}
