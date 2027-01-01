import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Share as RNShare, Text, TextInput, View } from 'react-native';
import { useOutOfStandard } from './legality';
import { ROTATING_NEXT } from '../../data/setCodes';
import { CardPicker } from '../cards/CardPicker';
import { CoverButton, CoverHeader, CoverPicker, CoverPill, DeckArt, DEFAULT_COVER } from '../binders/Cover';
import { Icon } from '../../ui/Icon';
import { alert, menu, toastUndo } from '../../ui/Dialog';
import { ScrollTopButton, useScrollTop } from '../../ui/ScrollTop';
import { useCoverScroll } from '../../ui/CoverStatusBar';
import { Sheet, SheetAction } from '../../ui/Sheet';
import { Body, Button, CardImage, Chip, Empty, Muted, PriceTag, Screen, Stepper, toast } from '../../ui/ui';
import { useComing, useDeckUsage, useOwnedIndex, useOwnedPrintCounts, useOwnedPrints, usePlayPool, type DeckUse } from '../../hooks';
import type { StackProps } from '../../navigation';
import { localName, useLocalNames } from '../../data/local';
import { useStore } from '../../store';
import { chip, HEADING, usePalette } from '../../ui/theme';
import type { Card, Category } from '../../types';
import { ensureDetails } from '../cards/details';
import { printLabel } from '../cards/finishes';
import { deckCoverCards } from './deckCover';
import { copiedNote, readDeckLines } from './deckLines';
import { linesOf, printRows } from './deckPrints';
import { isReady } from './deckState';
import { freeCopies, planComing, planSwaps, type Swap } from './deckSwap';
import { cardQuickMenu } from '../cards/quickMenu';
import { useCardColumns, ViewOptions } from '../../ui/ViewOptions';
import { useQuotes } from '../quotes/quotes';
import { cardCode, categoryLabel, count, exportTcgLive, fmtBRL } from '../../lib/format';
import { listLiga } from '../collection/exportList';
import { cardLine, deckHeader } from '../import/listFile';
import { TERMS } from '../../ui/terms';

/** "POR 086 · Prize Pack 9 · Foil": the print of a card in the deck. */
const printName = (card: Card) => [cardCode(card), printLabel(card)].filter(Boolean).join(' · ');

/** One print of a card of the deck. `owned` is what this deck can count on; `total` is every copy in the collection. */
type Row = { card: Card; /** The line of the deck, by the card this is a print of. */ line: string; qty: number; owned: number; total: number; trade: number; taken: number; others: DeckUse['others'] };

export function DeckScreen({ route, navigation }: StackProps<'Deck'>) {
  const p = usePalette();
  const local = useLocalNames();
  const { deckId } = route.params;
  const deck = useStore((s) => s.decks.find((d) => d.id === deckId));
  const cards = useStore((s) => s.cards);
  const liga = useQuotes((q) => q.liga);
  const usage = useDeckUsage().get(deckId);
  const { setDeckQty, swapInDeck, updateDeck, deleteDeck, addWant, addOwned, createDeck, setSettings } = useStore.getState();
  // A card that leaves the deck can come back for a few seconds, with the copies it had.
  const changeQty = (card: Card, from: number, to: number) => {
    setDeckQty(deckId, card.id, to);
    if (to === 0) toastUndo(`${localName(card)} saiu do deck`, () => setDeckQty(deckId, card.id, from));
  };
  const decks = useStore((s) => s.decks);
  const idx = useOwnedIndex();
  // Foil, reverse foil and stamped copies count for the card they are a print of.
  const pool = usePlayPool();
  const coming = useComing();
  const printCounts = useOwnedPrintCounts();
  const view = useStore((s) => s.settings.deckView ?? 'grid');
  const { gap: tileGap, width: tileW } = useCardColumns();
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const top = useScrollTop();
  const clock = useCoverScroll();
  // The cards on the screen: all of them, one kind, or the ones the collection does not cover.
  const [tab, setTab] = useState<'all' | 'missing' | Category>('all');
  // The card whose panel is open, with what can be done to it in this deck.
  const [open, setOpen] = useState<string | null>(null);
  // The card whose other prints are listed, to change the one the deck uses by hand.
  const [artOf, setArtOf] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(deck?.name ?? '');
  const [showCover, setShowCover] = useState(false);

  const rows = useMemo<Row[]>(
    () =>
      (deck?.cards ?? [])
        .flatMap((dc) => {
          const use = usage?.get(dc.cardId);
          return printRows(dc, printCounts, use).map((x) => ({ card: cards[x.cardId], line: dc.cardId, qty: x.qty, owned: x.avail, total: use?.owned ?? 0, trade: x.trade, taken: x.taken, others: use?.others ?? [] }));
        })
        .filter((r): r is Row => !!r.card),
    [deck, cards, usage, printCounts],
  );
  // The cards of the deck whatever their print, for what goes by the card: the other editions and the list for the game.
  const lines = useMemo(() => (deck ? linesOf(deck, cards) : []), [deck, cards]);

  useEffect(() => {
    ensureDetails([...rows, ...lines].map((r) => r.card));
  }, [rows, lines]);

  const alts = useOwnedPrints(useMemo(() => lines.map((x) => x.card), [lines]));

  // An old print is legal while the same card has a print of the format.
  const { ids: outOfStandard } = useOutOfStandard(useMemo(() => rows.map((r) => r.card), [rows]));

  if (!deck) return <Screen><Empty icon="decks" title="Deck não encontrado" /></Screen>;

  const color = deck.color || DEFAULT_COVER;
  const [cover, second] = deckCoverCards(deck, cards);
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const have = rows.reduce((a, r) => a + Math.min(r.qty, r.owned), 0);
  const missing = rows.filter((r) => r.owned < r.qty);
  // What was bought covers the print it is of first, then a plain card by any print that plays the same.
  const comingFor = planComing(
    missing.map((r) => ({ id: r.card.id, need: r.qty - r.owned })),
    coming.byPrint,
    Object.fromEntries(
      missing.map((r) => {
        const same = new Set([r.line, ...(alts[r.line] ?? []).map((c) => c.id)]);
        return [r.card.id, r.card.origin ? [] : Array.from(coming.byPrint.keys()).filter((id) => same.has(cards[id]?.origin ?? id))];
      }),
    ),
  );
  const onWay = (r: Row) => comingFor.get(r.card.id) ?? 0;
  const toBuy = missing.map((r) => ({ card: r.card, qty: r.qty - r.owned - onWay(r) })).filter((r) => r.qty > 0);
  const buying = toBuy.reduce((a, r) => a + r.qty, 0);
  const onWayCopies = missing.reduce((a, r) => a + onWay(r), 0);
  const lack = (r: Row) => {
    const n = r.qty - r.owned - onWay(r);
    return [n ? `falta ${n}` : '', onWay(r) ? `${onWay(r)} a caminho` : ''].filter(Boolean).join(' · ');
  };
  // A ready deck is put together: it holds its cards and its list does not change.
  const ready = isReady(deck);
  // Copies the collection has but a ready deck holds.
  const shared = missing.filter((r) => r.taken > 0 && r.others.length);
  const sharedCopies = shared.reduce((a, r) => a + Math.min(r.qty - r.owned, r.taken), 0);
  const sharedDecks = Array.from(new Set(shared.flatMap((r) => r.others.map((o) => o.name))));
  // What the missing copies cost by the quotes kept from Liga, and how many cards of them have none.
  const cost = toBuy.reduce((a, r) => (liga[r.card.id] ? { ...a, brl: a.brl + liga[r.card.id].brl * r.qty } : { ...a, open: a.open + 1 }), { brl: 0, open: 0 });
  // Copies this deck would use but that are offered for trade or sale.
  const offered = missing.reduce((a, r) => a + Math.min(r.qty - r.owned - Math.min(r.qty - r.owned, r.taken), r.trade), 0);
  const rotating = rows.filter((r) => r.card.regulationMark && ROTATING_NEXT.includes(r.card.regulationMark));
  const illegal = rows.filter((r) => outOfStandard.has(r.card.id));
  const groups: Record<Category, Row[]> = { Pokemon: [], Trainer: [], Energy: [] };
  for (const r of rows) groups[r.card.category ?? 'Pokemon'].push(r);
  const CATS: Category[] = ['Pokemon', 'Trainer', 'Energy'];
  const tabs: { id: typeof tab; label: string }[] = [
    { id: 'all', label: `Todas · ${total}` },
    ...CATS.filter((c) => groups[c].length).map((c) => ({ id: c, label: `${categoryLabel[c]} · ${groups[c].reduce((a, r) => a + r.qty, 0)}` })),
    ...(missing.length ? [{ id: 'missing' as const, label: `Faltam · ${total - have}` }] : []),
  ];
  // A tab that emptied (the last missing card arrived) gives way to the whole deck.
  const at = tabs.some((t) => t.id === tab) ? tab : 'all';
  const shown = (cat: Category) => (at === 'all' || at === 'missing' || at === cat ? groups[cat].filter((r) => at !== 'missing' || r.owned < r.qty) : []);
  // The cards as they are listed below, for the card page to go from one to the next.
  const around = CATS.flatMap(shown).map((r) => r.card.id);

  // Other prints the person has of what the deck misses, and the copies of them no deck counts on.
  const free = (id: string) => freeCopies(id, deck.id, decks, pool);
  const plan = ready ? [] : planSwaps(
    lines.map((x) => ({ id: x.card.id, need: missing.reduce((a, r) => a + (r.line === x.card.id ? r.qty - r.owned : 0), 0) })).filter((x) => x.need > 0),
    Object.fromEntries(Object.entries(alts).map(([id, same]) => [id, same.map((c) => c.id)])),
    free,
  );
  const applySwaps = (swaps: Swap[]) => {
    for (const s of swaps) swapInDeck(deck.id, s.from, s.to, s.qty);
    const copies = swaps.reduce((a, s) => a + s.qty, 0);
    toast(swaps.length === 1 ? `${localName(cards[swaps[0].to])}: o deck agora usa ${cardCode(cards[swaps[0].to])}` : `${count(copies, 'cópia trocada', 'cópias trocadas')} pela edição que você tem`, true);
  };
  const openRow = rows.find((r) => r.card.id === open);
  const artRow = rows.find((r) => r.card.id === artOf);
  // Any other print of the same card, owned or not: the deck lists the one the person picks.
  const pickArt = (to: Card) => {
    const row = artRow;
    setArtOf(null);
    if (!row || to.id === row.card.id) return;
    useStore.getState().upsertCards([to]);
    const swap = (qty: number) => {
      swapInDeck(deck.id, row.card.id, to.id, qty);
      toast(`${localName(to)}: ${qty === row.qty ? 'o deck agora usa' : `${count(qty, 'cópia', 'cópias')} agora em`} ${printName(to)}`, true);
    };
    if (row.qty === 1) return swap(1);
    menu(`Trocar por ${printName(to)}`, [
      { text: `As ${row.qty} cópias`, icon: 'refresh', onPress: () => swap(row.qty) },
      { text: 'Só 1 cópia', icon: 'refresh', onPress: () => swap(1) },
    ], `${localName(row.card)} · ${printName(row.card)} · ${row.qty} cópias no deck`);
  };


  const copyWhole = async () => {
    // With the "# Deck:" line the import knows which deck to update.
    // Its look goes too (color, cover, sleeves, deck box), and each card in the print the deck lists.
    await Clipboard.setStringAsync(`${deckHeader(deck, useStore.getState().cards).join('\n')}\n\n${exportTcgLive(rows.map((r) => ({ card: r.card, qty: r.qty })), cardLine)}`);
    toast('Lista copiada. Importar de volta atualiza este deck.', true);
  };

  const copyExport = async () => {
    // The game knows the card, not the print.
    const { lines: list, unread } = await readDeckLines(deck);
    await Clipboard.setStringAsync(exportTcgLive(list));
    toast(copiedNote(unread), true);
  };

  const missingToWant = () => {
    for (const r of toBuy) {
      const cur = useStore.getState().states[r.card.id]?.want ?? 0;
      if (cur < r.qty) addWant(r.card.id, r.qty - cur);
    }
    toast(`${count(toBuy.length, 'carta', 'cartas')} na lista de desejos`);
  };

  const proxy = (onlyMissing: boolean) =>
    navigation.navigate('Proxy', {
      title: `Proxy ${deck.name}`,
      items: onlyMissing ? missing.map((r) => ({ cardId: r.card.id, qty: r.qty - r.owned })) : rows.map((r) => ({ cardId: r.card.id, qty: r.qty })),
    });

  /** Every way the deck leaves the app, in one place. */
  const send = () =>
    menu('Exportar ou compartilhar', [
      { text: 'Copiar para o TCG Live', icon: 'copy', onPress: copyExport },
      { text: 'Enviar a lista (WhatsApp e outros)', icon: 'share', onPress: async () => void RNShare.share({ message: exportTcgLive((await readDeckLines(deck)).lines) }) },
      ...(toBuy.length
        ? [
            {
              text: `Pedir as faltantes (${buying})`,
              icon: 'heart' as const,
              onPress: () =>
                navigation.navigate('Share', {
                  saveKey: `deck:${deck.id}`,
                  kind: 'want',
                  title: `Faltam para o deck ${deck.name}`,
                  items: toBuy.map((r) => ({ cardId: r.card.id, qty: r.qty })),
                }),
            },
            {
              text: 'Copiar as faltantes para a Liga',
              icon: 'copy' as const,
              onPress: async () => {
                await Clipboard.setStringAsync(await listLiga(toBuy));
                toast('Lista copiada. Cole na Compra por Lista da Liga.', true);
              },
            },
          ]
        : []),
      { text: 'Lista de torneio', icon: 'file', onPress: () => navigation.navigate('Tournament', { deckId: deck.id }) },
      { text: 'Proxy do deck', icon: 'printer', onPress: () => proxy(false) },
      ...(missing.length ? [{ text: 'Proxy das faltantes', icon: 'printer' as const, onPress: () => proxy(true) }] : []),
      { text: 'Copiar com a capa e o nome do deck', icon: 'copy', onPress: copyWhole },
    ]);

  // Cards bought for the deck go straight to "Tenho", without leaving the deck.
  const lang = useStore.getState().settings.defaultLang;
  const markOwned = (r: Row, copies: number) => {
    addOwned(r.card.id, lang, copies);
    toast(`${localName(r.card)}: ${r.total + copies} na coleção`);
  };
  // Bought for the deck: it stops being asked for, and waits to arrive.
  const markBought = (r: Row) => {
    const more = r.qty - r.owned - onWay(r);
    const s = useStore.getState();
    s.setComing(r.card.id, (s.states[r.card.id]?.coming ?? 0) + more);
    toast(`${localName(r.card)}: ${more} a caminho`);
  };
  // "2 em uso em Mega Malamar": why a card the collection has still counts as missing here.
  const inUse = (r: Row) =>
    [
      r.taken > 0 && r.others.length ? `${r.taken} em uso em ${r.others.map((o) => o.name).join(', ')}` : '',
      r.trade > 0 ? `${r.trade} para troca ou venda` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  const onMissing = (r: Row) => {
    const need = r.qty - r.owned;
    menu(
      localName(r.card),
      [
        ...(need > 1 ? [{ text: 'Adicionar 1 à coleção', icon: 'plus' as const, onPress: () => markOwned(r, 1) }] : []),
        { text: need > 1 ? `Adicionar as ${need} que faltam à coleção` : 'Adicionar à coleção', icon: 'check' as const, onPress: () => markOwned(r, need) },
        ...(need > onWay(r) ? [{ text: 'Já comprei, está a caminho', icon: 'truck' as const, onPress: () => markBought(r) }] : []),
        {
          text: 'Adicionar à lista de desejos',
          icon: 'heart' as const,
          onPress: () => {
            const cur = useStore.getState().states[r.card.id]?.want ?? 0;
            const open = need - onWay(r);
            if (cur < open) addWant(r.card.id, open - cur);
            toast(`${localName(r.card)} na lista de desejos`);
          },
        },
      ],
      `${need === 1 ? 'Falta 1 cópia' : `Faltam ${need} cópias`} para o deck${inUse(r) ? `: você tem ${r.total}, mas ${inUse(r)}` : ''}. Entra na coleção como ${lang}.`,
    );
  };
  const markAllOwned = () => {
    const copies = missing.reduce((a, r) => a + r.qty - r.owned, 0);
    alert('Adicionar as faltantes à coleção?', `${copies} ${copies === 1 ? 'cópia entra' : 'cópias entram'} na coleção como ${lang}, só o que falta para completar o deck.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Marcar',
        onPress: () => {
          for (const r of missing) addOwned(r.card.id, lang, r.qty - r.owned);
          toast(`${copies} ${copies === 1 ? 'cópia adicionada' : 'cópias adicionadas'} à coleção`);
        },
      },
    ]);
  };

  // A pasted list into this deck: in place of its cards, or only what it does not have yet.
  const importList = () => navigation.navigate('Import', { target: `deck:${deck.id}` });

  const more = () =>
    menu(deck.name, [
      { text: 'Renomear', icon: 'edit', onPress: () => setEditing(true) },
      ...(ready ? [] : [{ text: 'Importar lista para este deck', icon: 'download' as const, onPress: importList }]),
      {
        text: 'Duplicar',
        icon: 'decks',
        onPress: () => {
          const id = createDeck(`${deck.name} (cópia)`, deck.cards, deck.color);
          navigation.replace('Deck', { deckId: id });
        },
      },
      {
        text: 'Excluir deck',
        icon: 'trash',
        style: 'destructive',
        onPress: () =>
          alert('Excluir este deck?', 'As cartas da coleção não são alteradas.', [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Excluir',
              style: 'destructive',
              onPress: () => {
                navigation.goBack();
                deleteDeck(deck.id);
              },
            },
          ]),
      },
    ]);

  const type = cover?.types?.[0];
  const ok = chip('green', p);
  const miss = chip('blue', p);
  const warn = chip('yellow', p);

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" ref={scroller} {...clock.scroll} onScroll={(e) => { top.onScroll(e); clock.scroll.onScroll(e); }} contentContainerStyle={{ paddingBottom: 40 }} stickyHeaderIndices={[]}>
        <CoverHeader
          gone={clock.gone}
          onLayout={clock.onLayout}
          color={color}
          type={type}
          art={<DeckArt card={cover} second={second} pokemon={deck.coverStyle === 'pokemon'} width={72} sleeve={deck.sleeve?.color} deckbox={deck.deckbox?.color} />}
          textWidth="56%"
          eyebrow="Deck · Standard"
          title={deck.name}
          onBack={() => navigation.goBack()}
          right={
            <>
              <CoverButton
                color={color}
                type={type}
                icon="star"
                on={!!deck.favorite}
                label={deck.favorite ? 'Remover dos favoritos' : 'Favoritar deck'}
                onPress={() => {
                  updateDeck(deck.id, { favorite: !deck.favorite });
                  toast(deck.favorite ? 'Deck fora dos favoritos' : 'Deck favorito: fica no topo da lista de decks');
                }}
              />
              <CoverButton color={color} type={type} icon="image" label="Personalizar capa" onPress={() => setShowCover(true)} />
              <CoverButton color={color} type={type} icon="more" label="Mais opções" onPress={more} />
            </>
          }
        >
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {/* One label when there is nothing left to do; otherwise only what is still open. */}
            {ready ? <CoverPill text="Pronto" color={color} type={type} solid /> : null}
            {total === 60 && have === total ? <CoverPill text="✓ Completo" color={color} type={type} solid /> : null}
            {total !== 60 ? <CoverPill text={`${total} de 60`} color={color} type={type} solid /> : null}
            {total - have ? <CoverPill text={total - have === 1 ? 'Falta 1' : `Faltam ${total - have}`} color={color} type={type} solid={total === 60} /> : null}
            {total !== 60 && total > 0 && have === total ? <CoverPill text="Todas na coleção" color={color} type={type} /> : null}
          </View>
        </CoverHeader>

        <View style={{ padding: 20, gap: 10 }}>
          {editing ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={name}
                onChangeText={setName}
                autoFocus
                style={{ flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, color: p.text, paddingHorizontal: 14, fontSize: 15 }}
              />
              <Button
                small
                label="Salvar"
                onPress={() => {
                  updateDeck(deck.id, { name: name.trim() || deck.name });
                  setEditing(false);
                }}
              />
            </View>
          ) : null}

          <Warnings
            items={[
              total !== 60 && total > 0 ? `O deck tem ${count(total, 'carta', 'cartas')}. No Standard precisa ter exatamente 60.` : '',
              illegal.length ? `Fora do Standard: ${illegal.map((r) => local.name(r.card)).join(', ')}.` : '',
              rotating.length
                ? `${count(rotating.reduce((a, r) => a + r.qty, 0), 'carta', 'cartas')} de marca ${ROTATING_NEXT.join('/')} ${rotating.reduce((a, r) => a + r.qty, 0) === 1 ? 'sai' : 'saem'} na próxima rotação: ${Array.from(new Set(rotating.map((r) => local.name(r.card)))).join(', ')}.`
                : '',
              shared.length
                ? `${sharedCopies} ${sharedCopies === 1 ? 'cópia deste deck está' : 'cópias deste deck estão'} em uso em deck pronto (${sharedDecks.join(', ')}). Para ter todos montados ao mesmo tempo, ${sharedCopies === 1 ? 'falta comprar essa cópia' : 'falta comprar essas cópias'}.`
                : '',
              offered
                ? `${offered} ${offered === 1 ? 'cópia que este deck usa está marcada' : 'cópias que este deck usa estão marcadas'} para troca ou venda, e por isso ${offered === 1 ? 'aparece' : 'aparecem'} como faltando.`
                : '',
            ].filter(Boolean)}
          />

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Em teste" active={!ready} onPress={() => (ready ? updateDeck(deck.id, { built: false }) : undefined)} />
              <Chip label="Pronto" active={ready} onPress={() => (ready ? undefined : updateDeck(deck.id, { built: true }))} />
            </View>
            <Muted style={{ fontSize: 12 }}>
              {ready
                ? 'Deck pronto: as cartas daqui contam como em uso para os outros decks e a lista está travada. Para mexer nas cartas, volte para Em teste.'
                : 'Em teste: pode mexer à vontade e as cartas daqui continuam livres para qualquer deck. Quando montar o deck de verdade, marque como Pronto.'}
            </Muted>
          </View>

          {ready ? null : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Adicionar cartas" icon="plus" style={{ flex: 1 }} onPress={() => navigation.navigate('Search', { deckId: deck.id })} />
              <Button label="Importar" icon="download" variant="secondary" onPress={importList} />
            </View>
          )}

          {rows.length ? <Button label="Exportar ou compartilhar" icon="share" variant="secondary" onPress={send} /> : null}

          {!rows.length ? <Empty icon="decks" title="Deck vazio" text={ready ? 'Volte para Em teste para adicionar cartas.' : 'Adicione cartas pela busca ou importe uma lista.'} /> : null}

          {missing.length ? (
            <Muted>
              {`${have} de ${total} na coleção, ${total - have === 1 ? 'falta 1' : `faltam ${total - have}`}${onWayCopies ? ` (${onWayCopies} a caminho)` : ''}.`}
              {cost.brl ? ` Completar custa cerca de ${fmtBRL(cost.brl)}${cost.open ? `, fora ${count(cost.open, 'carta', 'cartas')} sem cotação` : ''}.` : ''}
            </Muted>
          ) : null}

          {plan.length ? (
            <View style={{ backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 12, gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Icon name="refresh" size={16} color={p.text} />
                <Body style={{ flex: 1, fontSize: 14, fontWeight: '700' }}>
                  {new Set(plan.map((s) => s.from)).size === 1 ? 'Falta 1 carta que você tem em outra edição' : `Faltam ${new Set(plan.map((s) => s.from)).size} cartas que você tem em outra edição`}
                </Body>
              </View>
              {plan.map((s) => (
                <View key={`${s.from}>${s.to}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <CardImage card={cards[s.to]} style={{ width: 30, borderRadius: 4 }} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: p.text }}>
                      {s.qty}x {local.name(cards[s.to])}
                    </Text>
                    <Muted style={{ fontSize: 12 }}>
                      falta {cardCode(cards[s.from])} · você tem {cardCode(cards[s.to])}
                    </Muted>
                  </View>
                  {plan.length > 1 ? <Button small variant="secondary" label="Trocar" onPress={() => applySwaps([s])} /> : null}
                </View>
              ))}
              <Button small icon="refresh" label={plan.length > 1 ? 'Trocar todas pelas que estão na coleção' : 'Trocar pela que está na coleção'} onPress={() => applySwaps(plan)} />
              <Muted style={{ fontSize: 12 }}>É a mesma carta para jogar. Na lista do deck só muda o código da edição.</Muted>
            </View>
          ) : null}

          {rows.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
                {tabs.map((t) => (
                  <Chip key={t.id} label={t.label} active={at === t.id} onPress={() => setTab(t.id)} />
                ))}
              </ScrollView>
              <ViewOptions layout={view} onLayout={(deckView) => setSettings({ deckView })} />
            </View>
          ) : null}

          {CATS.map((cat) =>
            shown(cat).length ? (
              <View key={cat} style={{ gap: 8 }}>
                {at === 'all' || at === 'missing' ? (
                  <Muted style={{ fontWeight: '700', letterSpacing: 0.8, marginTop: 6 }}>
                    {categoryLabel[cat].toUpperCase()} · {shown(cat).reduce((a, r) => a + r.qty, 0)}
                  </Muted>
                ) : null}
                {view === 'grid' ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tileGap }}>
                    {shown(cat).map((r) => (
                      <Pressable
                        accessibilityRole="button"
                        key={r.card.id}
                        accessibilityLabel={`${r.card.name} no deck`}
                        onPress={() => setOpen(r.card.id)}
                        onLongPress={() => cardQuickMenu(r.card, () => navigation.navigate('Card', { cardId: r.card.id, around }))}
                        delayLongPress={350}
                        style={({ pressed }) => ({ width: tileW, gap: 4, opacity: pressed ? 0.8 : 1 })}
                      >
                        <View>
                          <CardImage card={r.card} label={local.name(r.card)} style={{ borderRadius: 6 }} />
                          <View style={{ position: 'absolute', right: 4, top: 4, minWidth: 26, minHeight: 26, paddingHorizontal: 6, borderRadius: 999, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 13, fontWeight: '800', color: p.onPrimary }}>{r.qty}x</Text>
                          </View>
                          <PriceTag cardId={r.card.id} over />
                        </View>
                        <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                          {printLabel(r.card) ? <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: p.link }}>{printLabel(r.card)}</Text> : null}
                          {r.owned < r.qty ? <Tag bg={miss.bg} fg={miss.fg} text={lack(r)} /> : null}
                          {r.card.regulationMark && ROTATING_NEXT.includes(r.card.regulationMark) ? <Tag bg={warn.bg} fg={warn.fg} text={`marca ${r.card.regulationMark}`} /> : null}
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  shown(cat).map((r) => {
                    const mark = r.card.regulationMark;
                    const st = r.owned >= r.qty ? { ...ok, t: TERMS.have.toLowerCase() } : { ...miss, t: lack(r) };
                    return (
                      <Pressable
                        accessibilityRole="button"
                        key={r.card.id}
                        accessibilityLabel={`${r.card.name} no deck`}
                        onPress={() => setOpen(r.card.id)}
                        onLongPress={() => cardQuickMenu(r.card, () => navigation.navigate('Card', { cardId: r.card.id, around }))}
                        delayLongPress={350}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? p.surface2 : p.surface, borderRadius: 18, padding: 8 })}
                      >
                        <CardImage card={r.card} style={{ width: 34, borderRadius: 4 }} />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: p.text }}>
                            {local.name(r.card)}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                            <Muted style={{ fontSize: 12 }}>{printName(r.card)}</Muted>
                            <PriceTag cardId={r.card.id} />
                            {r.owned >= r.qty ? (
                              <Tag bg={st.bg} fg={st.fg} text={st.t} />
                            ) : (
                              <Pressable accessibilityRole="button" onPress={() => onMissing(r)} hitSlop={8} accessibilityLabel={`${r.card.name}: ${st.t}, adicionar à coleção`}>
                                <Tag bg={st.bg} fg={st.fg} text={`${st.t} · marcar`} />
                              </Pressable>
                            )}
                            {r.owned < r.qty && inUse(r) ? <Tag bg={warn.bg} fg={warn.fg} text={inUse(r)} /> : null}
                            {mark && ROTATING_NEXT.includes(mark) ? <Tag bg={warn.bg} fg={warn.fg} text={`marca ${mark}`} /> : null}
                          </View>
                        </View>
                        {ready ? (
                          <Text style={{ fontSize: 15, fontWeight: '800', color: p.text, paddingHorizontal: 8 }}>{r.qty}x</Text>
                        ) : (
                          <Stepper value={r.qty} onChange={(v) => changeQty(r.card, r.qty, v)} />
                        )}
                      </Pressable>
                    );
                  })
                )}
              </View>
            ) : null,
          )}

          {missing.length ? (
            <View style={{ gap: 10, marginTop: 10 }}>
              <Button label="Adicionar faltantes à coleção" icon="check" variant="secondary" onPress={markAllOwned} />
              {toBuy.length ? <Button label="Faltantes para a lista de desejos" icon="heart" variant="secondary" onPress={missingToWant} /> : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
      <ScrollTopButton visible={top.far} onPress={() => scroller.current?.scrollTo({ y: 0, animated: true })} />
      <Sheet visible={!!openRow} onClose={() => setOpen(null)}>
        {openRow ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 10, paddingBottom: 6 }}>
              <CardImage card={openRow.card} style={{ width: 72, borderRadius: 6 }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 18, color: p.text }}>
                  {local.name(openRow.card)}
                </Text>
                <Muted style={{ fontSize: 13 }}>{[printName(openRow.card), local.setName(openRow.card.setId, openRow.card.setName)].filter(Boolean).join(' · ')}</Muted>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {openRow.owned >= openRow.qty ? <Tag bg={ok.bg} fg={ok.fg} text={TERMS.have.toLowerCase()} /> : <Tag bg={miss.bg} fg={miss.fg} text={lack(openRow)} />}
                  {openRow.owned < openRow.qty && inUse(openRow) ? <Tag bg={warn.bg} fg={warn.fg} text={inUse(openRow)} /> : null}
                  <PriceTag cardId={openRow.card.id} />
                </View>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 6 }}>
              <Body style={{ fontWeight: '600' }}>Cópias no deck</Body>
              {ready ? (
                <Body style={{ fontWeight: '800' }}>{openRow.qty}x</Body>
              ) : (
                <Stepper value={openRow.qty} min={1} onChange={(v) => setDeckQty(deck.id, openRow.card.id, v)} />
              )}
            </View>
            {ready ? <Muted style={{ fontSize: 12, paddingHorizontal: 10 }}>Deck pronto: para trocar ou remover esta carta, volte o deck para Em teste.</Muted> : null}
            {(ready ? [] : alts[openRow.line] ?? [])
              .map((card) => ({ card, free: free(card.id) }))
              .filter((x) => x.free > 0)
              .map(({ card, free: copies }) => {
                // What is missing is swapped first; a card the deck already has changes print as a whole.
                const need = openRow.qty - openRow.owned;
                const qty = Math.min(need > 0 ? need : openRow.qty, copies);
                return (
                  <SheetAction
                    key={card.id}
                    icon="refresh"
                    text={`Trocar ${qty} por ${cardCode(card)}`}
                    hint={`${[local.setName(card.setId, card.setName), `você tem ${copies} ${copies === 1 ? 'livre' : 'livres'}`].filter(Boolean).join(' · ')}`}
                    onPress={() => {
                      setOpen(null);
                      applySwaps([{ from: openRow.card.id, to: card.id, qty }]);
                    }}
                  />
                );
              })}
            {openRow.owned < openRow.qty ? (
              <>
                <SheetAction
                  icon="check"
                  text={openRow.qty - openRow.owned > 1 ? `Adicionar as ${openRow.qty - openRow.owned} que faltam à coleção` : 'Adicionar à coleção'}
                  hint={`Entra na coleção como ${lang}`}
                  onPress={() => {
                    // The notice of what was done shows on the screen, under this panel.
                    setOpen(null);
                    markOwned(openRow, openRow.qty - openRow.owned);
                  }}
                />
                {openRow.qty - openRow.owned > onWay(openRow) ? (
                  <SheetAction
                    icon="truck"
                    text="Já comprei, está a caminho"
                    onPress={() => {
                      setOpen(null);
                      markBought(openRow);
                    }}
                  />
                ) : null}
                <SheetAction
                  icon="heart"
                  text="Adicionar à lista de desejos"
                  onPress={() => {
                    setOpen(null);
                    const need = openRow.qty - openRow.owned - onWay(openRow);
                    const cur = useStore.getState().states[openRow.card.id]?.want ?? 0;
                    if (cur < need) addWant(openRow.card.id, need - cur);
                    toast(`${localName(openRow.card)} na lista de desejos`);
                  }}
                />
              </>
            ) : null}
            {ready ? null : (
              <SheetAction
                icon="image"
                text="Trocar por outra versão"
                hint="Prize Pack, foil, selo, outra arte ou edição, mesmo que você não tenha"
                onPress={() => {
                  setOpen(null);
                  setArtOf(openRow.card.id);
                }}
              />
            )}
            <SheetAction
              icon="info"
              text="Ver a carta"
              onPress={() => {
                setOpen(null);
                navigation.navigate('Card', { cardId: openRow.card.id, around });
              }}
            />
            {ready ? null : (
              <SheetAction
                icon="trash"
                destructive
                text={`Remover do deck (${openRow.qty})`}
                onPress={() => {
                  setOpen(null);
                  changeQty(openRow.card, openRow.qty, 0);
                }}
              />
            )}
          </View>
        ) : null}
      </Sheet>
      <CardPicker
        visible={!!artRow}
        artOf={artRow?.card}
        sameCard
        owned={(c) => {
          return idx.get(c.id)?.qty ?? 0;
        }}
        hint={artRow ? `Outras versões de ${localName(artRow.card)}. Toque na que o deck vai usar.` : undefined}
        onPick={pickArt}
        onClose={() => setArtOf(null)}
      />
      <CoverPicker
        visible={showCover}
        onClose={() => setShowCover(false)}
        color={color}
        coverCardId={deck.coverCardId}
        cardIds={deck.cards.map((c) => c.cardId)}
        onChange={(patch) => updateDeck(deck.id, patch)}
        secondCardId={deck.coverCardId2}
        secondAuto={second}
        onSecond={(id) => updateDeck(deck.id, { coverCardId2: id })}
        artStyle={deck.coverStyle}
        onArtStyle={(coverStyle) => updateDeck(deck.id, { coverStyle })}
        accessories={[
          { key: 'sleeve', label: 'Cor do shield', value: deck.sleeve },
          { key: 'deckbox', label: 'Cor do deckbox', value: deck.deckbox },
        ]}
        onAccessory={(key, value) => updateDeck(deck.id, key === 'sleeve' ? { sleeve: value } : { deckbox: value })}
      />
    </Screen>
  );
}

function Tag({ bg, fg, text }: { bg: string; fg: string; text: string }) {
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: bg }}>
      <Text style={{ fontSize: 11, fontWeight: '600', color: fg }}>{text}</Text>
    </View>
  );
}

/** Every warning about the deck in one box, so the card list stays close to the top. */
function Warnings({ items }: { items: string[] }) {
  const p = usePalette();
  if (!items.length) return null;
  return (
    <View style={{ backgroundColor: p.warnBg, borderRadius: 16, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Icon name="alert" size={16} color={p.warnText} />
        <Body style={{ fontSize: 13, fontWeight: '700', color: p.warnText }}>{items.length === 1 ? 'Atenção' : `${items.length} avisos`}</Body>
      </View>
      {items.map((text, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <Body style={{ fontSize: 13, color: p.warnText }}>•</Body>
          <Body style={{ flex: 1, fontSize: 13, color: p.warnText }}>{text}</Body>
        </View>
      ))}
    </View>
  );
}

export { HEADING };
