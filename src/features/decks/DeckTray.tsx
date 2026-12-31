import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, PanResponder, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalNames } from '../../data/local';
import { deep, onColor, HEADING, usePalette } from '../../ui/theme';
import type { Card, Category, Deck } from '../../types';
import { ensureDetails } from '../cards/details';
import { DECK_SIZE } from './deckRules';
import { useOwnedPrintCounts } from '../../hooks';
import { printRows } from './deckPrints';
import type { DeckUse } from './deckState';
import { cardQuickMenu } from '../cards/quickMenu';
import { ColorGradient } from '../../ui/Gradient';
import { Icon } from '../../ui/Icon';
import { Bump, Rise } from '../../ui/motion';
import { CardImage, Chip, Muted } from '../../ui/ui';

const ORDER: Category[] = ['Pokemon', 'Trainer', 'Energy'];
const SHORT: Record<Category, string> = { Pokemon: 'Pokémon', Trainer: 'Treinador', Energy: 'Energia' };
const COLUMNS = 4;
const GAP = 10;
const PAD = 16;

type Row = { card: Card; qty: number; missing: number };
type Tab = 'all' | 'missing' | Category;

/**
 * The deck being built, kept in sight under the search the way a deck builder shows it. Closed, it
 * is a line with the count and its cards in a row, where a tap takes one copy out. Open, it takes
 * the lower part of the screen with every card, its copies and what the collection does not cover.
 */
export function DeckTray({
  deck,
  cards,
  color,
  usage,
  open,
  onToggle,
  onAdd,
  onRemove,
  onOpen,
  onDone,
}: {
  deck: Deck;
  cards: Record<string, Card>;
  color: string;
  /** What this deck can count on for each of its cards, by the rules every deck screen follows. */
  usage?: Map<string, DeckUse>;
  open: boolean;
  onToggle: (open: boolean) => void;
  onAdd: (card: Card) => void;
  onRemove: (card: Card, left: number) => void;
  onOpen: (card: Card) => void;
  onDone: () => void;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const local = useLocalNames();
  const fg = onColor(color);
  // The cover color as text over a pill in the text color.
  const ink = deep(color);
  const [picked, setTab] = useState<Tab>('all');
  // While the keyboard is up the screen is short, so the cards give their room to the search.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // The top of the panel also follows the finger: up opens it, down closes it.
  const hold = (card: Card) => cardQuickMenu(card, () => onOpen(card));
  const toggle = useRef(onToggle);
  toggle.current = onToggle;
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dy) > 24) toggle.current(g.dy < 0);
        },
      }),
    [],
  );
  const owned = useOwnedPrintCounts();
  // Each print of a card is a card of its own here, as it is on the table.
  const rows = useMemo<Row[]>(
    () =>
      deck.cards
        .flatMap((c) => printRows(c, owned, usage?.get(c.cardId)))
        .map((c) => ({ card: cards[c.cardId], qty: c.qty, missing: c.qty - c.avail }))
        .filter((r) => !!r.card)
        .sort((a, b) => ORDER.indexOf(a.card.category ?? 'Pokemon') - ORDER.indexOf(b.card.category ?? 'Pokemon') || a.card.name.localeCompare(b.card.name) || a.card.id.localeCompare(b.card.id)),
    [deck.cards, cards, usage, owned],
  );
  // A card picked from a list comes with name and number only: its details say if it is a Trainer.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const need = rows.map((r) => r.card).filter((c) => !c.detailed && !asked.current.has(c.id));
    if (!need.length) return;
    for (const c of need) asked.current.add(c.id);
    ensureDetails(need);
  }, [rows]);

  const total = rows.reduce((a, r) => a + r.qty, 0);
  const missing = rows.reduce((a, r) => a + r.missing, 0);
  const split = ORDER.map((cat) => ({ cat, n: rows.reduce((a, r) => a + ((r.card.category ?? 'Pokemon') === cat ? r.qty : 0), 0) })).filter((x) => x.n > 0);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'all', label: `Todas ${total}` },
    ...split.map((x) => ({ id: x.cat as Tab, label: `${SHORT[x.cat]} ${x.n}` })),
    ...(missing ? [{ id: 'missing' as const, label: `Faltam ${missing}` }] : []),
  ];
  // A tab that emptied gives way to the whole deck.
  const tab = tabs.some((t) => t.id === picked) ? picked : 'all';
  const shown = rows.filter((r) => tab === 'all' || (tab === 'missing' ? r.missing > 0 : (r.card.category ?? 'Pokemon') === tab));
  const tileW = Math.floor((width - PAD * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const over = total > DECK_SIZE;
  const summary = split.map((x) => `${SHORT[x.cat]} ${x.n}`).join(' · ');

  return (
    <View style={{ borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden', backgroundColor: open && !typing ? p.surface : color }}>
      <View {...drag.panHandlers} style={{ backgroundColor: color, paddingTop: 6, paddingBottom: 10 }}>
        <ColorGradient color={color} />
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: fg, opacity: 0.45, marginBottom: 6 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: PAD }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${deck.name}: ${total} de ${DECK_SIZE}. ${open ? 'Fechar as cartas do deck' : 'Abrir as cartas do deck'}`}
            onPress={() => onToggle(!open)}
            style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.75 : 1 })}
          >
            <View style={{ alignItems: 'center', minWidth: 40 }}>
              <Bump value={total}>
                <Text style={{ color: fg, fontFamily: HEADING, fontSize: 24, lineHeight: 27 }}>{total}</Text>
              </Bump>
              <Text style={{ color: fg, fontSize: 11, fontWeight: '700', opacity: 0.85 }}>de {DECK_SIZE}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: fg, fontSize: 15, fontWeight: '800' }}>
                {deck.name}
              </Text>
              {/* Open, the tabs below already tell the split. */}
              {!open || typing || !summary ? (
                <Text numberOfLines={1} style={{ color: fg, fontSize: 12, opacity: 0.9 }}>
                  {summary || 'Toque numa carta da busca para adicionar ao deck.'}
                </Text>
              ) : null}
              {over || missing ? (
                <Text numberOfLines={1} style={{ color: fg, fontSize: 12, fontWeight: '800' }}>
                  {[over ? `${total - DECK_SIZE} a mais` : '', missing ? (missing === 1 ? 'falta 1 na coleção' : `faltam ${missing} na coleção`) : ''].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </View>
            <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
              <Icon name="up" size={20} color={fg} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar ao deck"
            onPress={onDone}
            hitSlop={6}
            style={({ pressed }) => ({ height: 38, paddingHorizontal: 16, borderRadius: 999, backgroundColor: fg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
          >
            <Text style={{ color: ink, fontSize: 14, fontWeight: '800' }}>Pronto</Text>
          </Pressable>
        </View>
        {/* How far the deck is from its 60 cards. */}
        <View style={{ marginTop: 8, marginHorizontal: PAD, height: 4, borderRadius: 2, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: fg, opacity: 0.25 }} />
          <View style={{ height: 4, borderRadius: 2, width: `${Math.min(1, total / DECK_SIZE) * 100}%`, backgroundColor: fg }} />
        </View>
        {!open && !typing && rows.length ? (
          <FlatList
            horizontal
            style={{ marginTop: 10 }}
            data={rows}
            keyExtractor={(r) => r.card.id}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: 3, gap: 8 }}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${local.name(item.card)}: ${item.qty} no deck`}
                onPress={() => onToggle(true)}
                onLongPress={() => hold(item.card)}
                delayLongPress={350}
                style={({ pressed }) => ({ width: 46, opacity: pressed ? 0.7 : 1 })}
              >
                <CardImage card={item.card} label={local.name(item.card)} style={{ width: 46, borderRadius: 5 }} />
                <View style={{ position: 'absolute', right: -3, top: -3, minWidth: 20, minHeight: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: fg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: ink, fontSize: 11, fontWeight: '800' }}>{item.qty}</Text>
                </View>
              </Pressable>
            )}
          />
        ) : null}
        {!open || typing ? <View style={{ height: insets.bottom }} /> : null}
      </View>
      {open && !typing ? (
        <Rise from={40} style={{ height: Math.round(height * 0.4) }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: PAD, paddingVertical: 10, gap: 8 }}>
            {tabs.map((t) => (
              <Chip key={t.id} compact label={t.label} accessibilityLabel={`Do deck: ${t.label}`} active={tab === t.id} onPress={() => setTab(t.id)} />
            ))}
          </ScrollView>
          <FlatList
            style={{ flex: 1 }}
            data={shown}
            numColumns={COLUMNS}
            keyExtractor={(r) => r.card.id}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: insets.bottom + 16, gap: 12 }}
            ListEmptyComponent={<Muted style={{ textAlign: 'center', padding: 20 }}>O deck ainda está vazio. Toque numa carta da busca, aqui em cima, para adicionar a primeira.</Muted>}
            renderItem={({ item }) => <TrayTile row={item} width={tileW} name={local.name(item.card)} onAdd={onAdd} onRemove={onRemove} onOpen={onOpen} onHold={hold} />}
          />
        </Rise>
      ) : null}
    </View>
  );
}

/** A card of the open deck: the picture opens it, and the buttons under it change its copies. */
function TrayTile({ row, width, name, onAdd, onRemove, onOpen, onHold }: { row: Row; width: number; name: string; onAdd: (card: Card) => void; onRemove: (card: Card, left: number) => void; onOpen: (card: Card) => void; onHold: (card: Card) => void }) {
  const p = usePalette();
  const { card, qty, missing } = row;
  const button = (label: string, icon: 'plus' | 'minus', onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 2 }}
      onPress={onPress}
      style={({ pressed }) => ({ width: 30, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? p.border : p.surface2 })}
    >
      <Icon name={icon} size={16} color={p.text} />
    </Pressable>
  );
  return (
    <View style={{ width, gap: 5 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${name}`} onPress={() => onOpen(card)} onLongPress={() => onHold(card)} delayLongPress={350} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <CardImage card={card} label={name} style={{ borderRadius: 6 }} />
        {missing ? (
          <View style={{ position: 'absolute', left: 3, right: 3, bottom: 3, height: 20, borderRadius: 999, backgroundColor: '#4C8DFF', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#0A0F1F', fontSize: 11, fontWeight: '800' }}>{missing === 1 ? 'falta 1' : `faltam ${missing}`}</Text>
          </View>
        ) : null}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {button(`Remover 1 ${name}`, 'minus', () => onRemove(card, qty - 1))}
        <Text accessibilityLabel={`${name}: ${qty} no deck`} style={{ color: p.text, fontSize: 15, fontWeight: '800' }}>
          {qty}
        </Text>
        {button(`Adicionar mais 1 ${name}`, 'plus', () => onAdd(card))}
      </View>
    </View>
  );
}
