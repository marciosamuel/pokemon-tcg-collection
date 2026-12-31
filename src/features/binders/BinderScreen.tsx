import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, PanResponder, Pressable, Text, TextInput, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { menu, toastUndo, type DialogAction } from '../../ui/Dialog';
import type { Card, Owned } from '../../types';
import { cardQuickMenu, haptic } from '../cards/quickMenu';
import { AccessoryLine, CoverButton, CoverHeader, CoverPicker, DEFAULT_COVER } from './Cover';
import { useCoverScroll } from '../../ui/CoverStatusBar';
import { Icon, type IconName } from '../../ui/Icon';
import { Body, Button, CardImage, Chip, Empty, Muted, Screen, toast } from '../../ui/ui';
import { binderLabel, useBinderItems, useOwnedIndex, type BinderItem } from '../../hooks';
import type { StackProps } from '../../navigation';
import { count, fmtBRL } from '../../lib/format';
import { binderHeader, cardLine } from '../import/listFile';
import { localName } from '../../data/local';
import { offerItems, ownedKey, useStore } from '../../store';
import { fillEmptyPrices } from '../collection/offers';
import { isAutomatic, isTradeBinder, offersByCard, withoutOfferedCopy } from './tradeBinder';
import { takeOff } from '../../ui/flight';
import { lessMotion, SkeletonGrid } from '../../ui/motion';
import { listLiga } from '../collection/exportList';
import { chip, HEADING, onColor, usePalette } from '../../ui/theme';
import { onCover } from '../../ui/scenes';
import { blankId, movePocket, type MoveMode } from './pockets';
import { usePocketDrag } from './usePocketDrag';
import { SORT_LABELS } from '../cards/sort';

/** `temp`: the card that sits in the pocket until the person has the one the pocket is for. */
type Slot = { id: string; item?: BinderItem; temp?: BinderItem };

export function BinderScreen({ route, navigation }: StackProps<'Binder'>) {
  const p = usePalette();
  const { width, height } = useWindowDimensions();
  const { listId } = route.params;
  const list = useStore((s) => s.lists.find((l) => l.id === listId));
  const cards = useStore((s) => s.cards);
  const { items, loading, error } = useBinderItems(list);
  const [page, setPage] = useState(0);
  const [showCover, setShowCover] = useState(false);
  const [organize, setOrganize] = useState(false);
  // Position (in `slots`) of the pocket picked to be moved.
  const [picked, setPicked] = useState<number | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  // The binder as it is meant to be: every pocket shows its own card, whatever sits in it today.
  const [official, setOfficial] = useState(false);
  const idx = useOwnedIndex();
  const ownedCards = useStore((s) => s.owned);
  const trade = isTradeBinder(list);
  const offers = useMemo(() => (trade ? offersByCard(ownedCards) : null), [trade, ownedCards]);
  // What a tap on a second pocket does while organizing.
  const [mode, setMode] = useState<MoveMode>('move');
  const insets = useSafeAreaInsets();
  const clock = useCoverScroll();
  // Where the binder is open: 2 is page 3 lying flat, 2.5 is page 3 half way through its turn.
  const pos = useRef(new Animated.Value(0)).current;
  const pageRef = useRef(0);
  const dragFrom = useRef(0);
  const pressX = useRef(0);
  const live = useRef({ count: 0, width });
  const scroller = useRef<FlatList<number>>(null);
  const scrollY = useRef(0);

  const pockets = list?.pockets ?? 9;
  const cols = list?.columns ?? 3;
  const manual = list?.sort === 'custom' ? list.order : undefined;
  // Pockets in page order. A manual order may hold empty pockets ("blank:...") and the same card twice.
  const slots = useMemo<Slot[]>(() => {
    if (onlyMissing) return items.filter((i) => !i.owned).map((item) => ({ id: item.card.id, item }));
    if (!manual?.length) return items.map((item) => ({ id: item.card.id, item }));
    const by = new Map(items.map((i) => [i.card.id, i]));
    const used = new Set<string>();
    const out: Slot[] = [];
    for (const id of manual) {
      if (id.startsWith('blank:')) out.push({ id });
      else if (by.has(id)) {
        out.push({ id, item: by.get(id) });
        used.add(id);
      }
    }
    for (const item of items) if (!used.has(item.card.id)) out.push({ id: item.card.id, item });
    return out;
  }, [items, manual, onlyMissing]);
  // The stand-in of each pocket that has one, with how many copies of it the person has.
  const temps = useMemo(() => {
    const out = new Map<string, BinderItem>();
    for (const [id, tempId] of Object.entries(list?.temps ?? {})) {
      const card = cards[tempId];
      if (card) out.set(id, { card, owned: idx.get(tempId)?.qty ?? 0, want: 0 });
    }
    return out;
  }, [list?.temps, cards, idx]);
  /** What a pocket shows: its own card, or the stand-in while the person has that one and not the other. */
  const shownIn = (slot: Slot): { item: BinderItem; temp: boolean } | undefined => {
    if (!slot.item) return undefined;
    const temp = temps.get(slot.id);
    return !official && !onlyMissing && temp && temp.owned > 0 && !slot.item.owned ? { item: temp, temp: true } : { item: slot.item, temp: false };
  };
  const pages = useMemo(() => {
    const out: { slot: Slot; index: number }[][] = [];
    const all = slots.map((slot, index) => ({ slot, index }));
    for (let i = 0; i < all.length; i += pockets) out.push(all.slice(i, i + pockets));
    return out;
  }, [slots, pockets]);

  live.current = { count: pages.length, width };
  const goTo = (i: number, animated = true) => {
    const next = Math.max(0, Math.min(live.current.count - 1, i));
    pageRef.current = next;
    setPage(next);
    if (animated && !lessMotion()) Animated.timing(pos, { toValue: next, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    else {
      pos.stopAnimation();
      pos.setValue(next);
    }
  };
  const goToRef = useRef(goTo);
  goToRef.current = goTo;

  const gap = cols >= 4 ? 6 : 8;
  const pocketW = Math.floor((width - 40 - 26 - gap * (cols - 1)) / cols);
  // Every page has the size of a full one, so the page underneath never shows around the edges.
  const pageW = width - 40;
  const pageRows = Math.max(1, Math.ceil(pockets / cols));
  const pageH = Math.ceil(26 + pageRows * ((pocketW * 88) / 63) + (pageRows - 1) * gap);

  // The page of a binder has a border of 1 and a padding of 12.
  const { drag, ghost, ...pocketDrag } = usePocketDrag({
    grid: { columns: cols, pockets, pocketW, pocketH: (pocketW * 88) / 63, gap, pad: 13 },
    pageW,
    width,
    height,
    page: () => pageRef.current,
    pageCount: pages.length,
    turnTo: goTo,
    scroll: () => scrollY.current,
    scrollTo: (y) => scroller.current?.scrollToOffset({ offset: y, animated: false }),
    onDrop: (from, to) => take(from, to),
    onHold: setPicked,
  });
  const dragRef = useRef(pocketDrag);
  dragRef.current = pocketDrag;

  // A sideways drag turns the page with the finger; up and down still scrolls the screen.
  const pan = useMemo(
    () =>
      PanResponder.create({
        // A pocket that was picked up goes with the finger, whatever the direction.
        onMoveShouldSetPanResponderCapture: () => dragRef.current.claims(),
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          if (dragRef.current.active()) return;
          dragFrom.current = pageRef.current;
          pos.stopAnimation((v) => {
            dragFrom.current = v;
          });
        },
        onPanResponderMove: (_, g) => {
          if (dragRef.current.active()) return dragRef.current.move(g);
          const { count, width: w } = live.current;
          pos.setValue(Math.max(0, Math.min(count - 1, dragFrom.current - g.dx / w)));
        },
        onPanResponderRelease: (_, g) => {
          if (dragRef.current.active()) return dragRef.current.drop();
          const moved = -g.dx / live.current.width;
          const at = dragFrom.current + moved;
          // A short flick is enough; otherwise the page has to be about a quarter of the way.
          const target = moved > 0.22 || g.vx < -0.35 ? Math.ceil(at) : moved < -0.22 || g.vx > 0.35 ? Math.floor(at) : Math.round(dragFrom.current);
          goToRef.current(target);
        },
        onPanResponderTerminate: () => {
          if (dragRef.current.active()) return dragRef.current.cancel();
          goToRef.current(Math.round(dragFrom.current));
        },
      }),
    [pos],
  );

  useEffect(() => {
    // A page that no longer exists (cards taken out, filter switched on) falls back to the last one.
    if (pages.length && page > pages.length - 1) goTo(pages.length - 1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length]);

  // Page titles follow the pages as they are; the filtered view has other pages, so it shows none.
  const pageNames: Record<number, string> = (!onlyMissing && list?.pageNames) || {};
  // The title being typed, with the page it is of: turning the page meanwhile must not move it to another one.
  const [titleDraft, setTitleDraft] = useState<{ page: number; text: string } | null>(null);
  const saveTitle = () => {
    if (titleDraft === null || !list) return;
    const next = { ...list.pageNames };
    if (titleDraft.text.trim()) next[titleDraft.page] = titleDraft.text.trim();
    else delete next[titleDraft.page];
    useStore.getState().updateList(list.id, { pageNames: next });
    setTitleDraft(null);
  };

  if (!list) return <Screen><Empty icon="book" title="Fichário não encontrado" /></Screen>;

  const color = list.color || DEFAULT_COVER;
  const coverType = list?.coverCardId ? cards[list.coverCardId]?.types?.[0] : undefined;
  const fg = onCover(color, coverType, onColor);
  const master = list.kind === 'master';
  // The cards come by themselves: nothing is put in or taken out of a pocket by hand.
  const auto = isAutomatic(list);
  const asked = Array.from(offers?.values() ?? []).reduce((a, o) => ({ copies: a.copies + o.qty, total: a.total + o.total, unpriced: a.unpriced + (o.unpriced ? 1 : 0) }), { copies: 0, total: 0, unpriced: 0 });
  const owned = items.filter((i) => i.owned > 0).length;
  const missing = items.filter((i) => !i.owned);
  // Bought and on the way: not here yet, and not to be bought again.
  const toBuy = missing.filter((i) => !i.coming);
  const coming = missing.length - toBuy.length;
  const pct = items.length ? owned / items.length : 0;
  const sort = list.sort ?? (master ? 'number' : 'pokedex');
  const ok = chip('green', p);
  const miss = chip('blue', p);
  const hold_ = chip('orange', p);
  // Pockets where a stand-in is sitting today.
  const standing = items.filter((i) => !i.owned && (temps.get(i.card.id)?.owned ?? 0) > 0).length;

  // A press that travelled sideways was a page being turned, not a tap on the pocket.
  const pressIn = (e: GestureResponderEvent) => {
    pressX.current = e.nativeEvent.pageX;
  };
  const isTap = (e: GestureResponderEvent) => !(Math.abs((e.nativeEvent.pageX ?? pressX.current) - pressX.current) > 8);

  // The card opens from its pocket.
  const press = (e: GestureResponderEvent, slot: Slot, index: number) => {
    if (!isTap(e)) return;
    const card = shownIn(slot)?.item.card;
    if (card && !organize) takeOff(card.id, e);
    tap(slot, index);
  };

  const ids = () => slots.map((sl) => sl.id);
  // The cards in the order of the pockets, for the card page to go from one to the next.
  const around = () => Array.from(new Set(slots.filter((sl) => sl.item).map((sl) => sl.item!.card.id)));
  const saveOrder = (order: string[]) => useStore.getState().arrangeList(list.id, order);
  const nameOf = (slot: Slot) => (slot.item ? localName(slot.item.card) : 'Bolso vago');

  const tap = (slot: Slot, index: number) => {
    if (!organize) {
      const shown = shownIn(slot);
      // A stand-in is not one of the cards of the binder, so its page opens alone.
      if (shown?.temp) navigation.navigate('Card', { cardId: shown.item.card.id });
      else if (slot.item) navigation.navigate('Card', { cardId: slot.item.card.id, around: around() });
      // An empty pocket asks for a card.
      else if (!auto) placeCard(index);
      return;
    }
    if (picked === null) return setPicked(index);
    if (picked !== index) {
      take(picked, index);
    }
    setPicked(null);
  };

  /** Takes a pocket to the place of another, by dragging it or by tapping the two. */
  function take(from: number, to: number) {
    if (!list) return;
    const { sort: oldSort, order: oldOrder } = list;
    saveOrder(movePocket(ids(), from, to, mode));
    setPicked(null);
    // It stays longer than other notes: the person first looks at where the cards ended up.
    toastUndo(mode === 'swap' ? 'Bolsos trocados de lugar' : 'Bolso movido', () => useStore.getState().updateList(list.id, { sort: oldSort, order: oldOrder }), undefined, 8000);
  }

  const addBlank = (at: number) => {
    const order = ids();
    order.splice(at, 0, blankId());
    saveOrder(order);
    setPicked(null);
  };

  const removeAt = (index: number, leaveBlank: boolean) => {
    const before = ids();
    const order = [...before];
    if (leaveBlank) order[index] = blankId();
    else order.splice(index, 1);
    saveOrder(order);
    setPicked(null);
    // Taking a pocket out can be taken back for a few seconds.
    toastUndo(leaveBlank ? 'Carta removida, bolso vago' : 'Removido do fichário', () => saveOrder(before));
  };

  const removeBlank = (index: number) => removeAt(index, false);

  /** Take a card out of the binder: its pocket either stays empty or closes up. */
  const removeCard = (slot: Slot, index: number) =>
    menu(`Remover ${nameOf(slot)} do fichário?`, [
      { text: 'Remover e deixar o bolso vago', icon: 'trash', onPress: () => removeAt(index, true) },
      { text: 'Remover e puxar as seguintes', icon: 'trash', style: 'destructive', onPress: () => removeAt(index, false) },
    ], 'A carta continua na sua coleção.');

  /** Pick a card in the search for this exact pocket. */
  const placeCard = (index: number) => {
    // The search reads the saved order, so it has to be written out first.
    saveOrder(ids());
    setPicked(null);
    navigation.navigate('Search', { listId: list.id, slot: index });
  };

  /** The binder as text, in the same format the import reads, to edit outside and bring back. */
  const exportText = () => {
    const out = binderHeader(list, cards);
    slots.forEach((sl, i) => {
      const title = pageNames[i / pockets];
      if (i % pockets === 0) out.push('', `# Página ${i / pockets + 1}${title ? `: ${title}` : ''}`);
      const temp = temps.get(sl.id);
      out.push(sl.item ? `[${sl.item.owned ? 'x' : ' '}] ${cardLine(1, sl.item.card)}${temp ? ` (por enquanto: ${cardLine(1, temp.card).replace(/^1 /, '')})` : ''}` : '(vago)');
    });
    return out.join('\n');
  };
  /** Proxies of the cards the binder still waits for, in the order of the pockets, to fill them until the real ones come. */
  const proxyMissing = () => {
    const qty = new Map<string, number>();
    for (const sl of slots) if (sl.item && !sl.item.owned) qty.set(sl.item.card.id, (qty.get(sl.item.card.id) ?? 0) + 1);
    navigation.navigate('Proxy', { title: `Proxy ${list.name}`, items: Array.from(qty, ([cardId, n]) => ({ cardId, qty: n })) });
  };
  const copyList = async () => {
    await Clipboard.setStringAsync(exportText());
    toast('Lista do fichário copiada', true);
  };

  const importTo = trade ? 'trade' : `list:${list.id}`;
  /** The offered copies in the order of the pockets. */
  const shareOffers = (kind: 'trade' | 'sell') => {
    const at = new Map(slots.map((sl, i) => [sl.id, i]));
    const listed = offerItems(ownedCards).sort((a, b) => (at.get(a.cardId) ?? 0) - (at.get(b.cardId) ?? 0));
    navigation.navigate('Share', { kind, title: kind === 'trade' ? 'Cartas para troca' : 'Cartas à venda', items: listed, inOrder: true });
  };
  const fillPrices = () => {
    let filled = 0;
    for (const [id, o] of offers ?? []) if (o.unpriced && fillEmptyPrices(id) !== undefined) filled++;
    toast(filled ? `${count(filled, 'carta', 'cartas')} com o preço da cotação` : 'Nenhuma delas tem cotação da Liga guardada. Use "Cotar" no Início.', true);
  };
  /** Copies changed from the binder, with a few seconds to take it back. */
  const changeOwned = (keys: string[], next: Record<string, Owned>, said: string) => {
    const before = useStore.getState().owned;
    useStore.setState({ owned: next });
    toastUndo(said, () =>
      useStore.setState((s) => ({ owned: { ...s.owned, ...Object.fromEntries(keys.flatMap((k) => (before[k] ? [[k, before[k]]] : []))) } })),
    );
  };
  /** What a pocket of the trade binder offers: the copy that was traded or sold, and calling the offer off. */
  const tradeActions = (card: Card): DialogAction[] => {
    const mine = Object.values(ownedCards).filter((o) => o.cardId === card.id && o.trade > 0);
    return [
      ...mine.map((o) => ({
        text: `Troquei ou vendi 1${mine.length > 1 ? ` (${o.lang})` : ''}`,
        icon: 'check' as const,
        onPress: () => {
          const key = ownedKey(o.cardId, o.lang);
          changeOwned([key], withoutOfferedCopy(useStore.getState().owned, key), `${localName(card)}: 1 cópia saiu da coleção`);
        },
      })),
      {
        text: 'Remover da troca',
        icon: 'trash' as const,
        onPress: () => {
          const now = useStore.getState().owned;
          const keys = mine.map((o) => ownedKey(o.cardId, o.lang)).filter((k) => now[k]);
          changeOwned(keys, { ...now, ...Object.fromEntries(keys.map((k) => [k, { ...now[k], trade: 0 }])) }, `${localName(card)} saiu da troca e continua na coleção`);
        },
      },
    ];
  };

  /** Every way the binder leaves the app, in one place. */
  const send = () =>
    menu(
      'Exportar ou compartilhar',
      [
        ...(toBuy.length
          ? [
              {
                text: 'Pedir as que faltam (WhatsApp)',
                icon: 'share' as const,
                onPress: () => navigation.navigate('Share', { kind: 'want', title: `Faltam no fichário ${list.name}`, items: toBuy.map((m) => ({ cardId: m.card.id, qty: 1 })) }),
              },
              {
                text: 'Copiar as que faltam para a Liga',
                icon: 'copy' as const,
                onPress: async () => {
                  await Clipboard.setStringAsync(await listLiga(toBuy.map((m) => ({ card: m.card, qty: 1 }))));
                  toast('Lista copiada. Cole na Compra por Lista da Liga.', true);
                },
              },
            ]
          : []),
        ...(missing.length && !onlyMissing ? [{ text: 'Proxy das que faltam', icon: 'printer' as const, onPress: proxyMissing }] : []),
        // The filtered view does not have every pocket, so it cannot tell the binder whole.
        ...(!onlyMissing ? [{ text: 'Copiar lista do fichário', icon: 'copy' as const, onPress: copyList }] : []),
      ],
      onlyMissing ? undefined : 'A lista do fichário pode ser editada fora e importada de volta. O proxy enche o bolso até a carta chegar.',
    );

  /** Long press on a pocket: the card shortcuts plus what can be done with that pocket. */
  const hold = (slot: Slot, index: number, e: GestureResponderEvent) => {
    if (organize) {
      // While organizing, a long press picks the pocket up to be dragged.
      haptic();
      setPicked(null);
      return pocketDrag.lift(index, e);
    }
    // The filtered view shows other positions, so pocket actions stay out of it.
    const pocket = !onlyMissing;
    const arrange = { text: 'Organizar a partir deste bolso', icon: 'move' as const, onPress: () => { setOrganize(true); setPicked(index); } };
    if (!slot.item) {
      haptic();
      return menu(`Bolso vago · bolso ${index + 1}`, [
        ...(!auto ? [{ text: 'Adicionar uma carta aqui', icon: 'plus' as const, onPress: () => placeCard(index) }] : []),
        { text: 'Remover o bolso vago', icon: 'trash', onPress: () => removeBlank(index) },
        arrange,
      ]);
    }
    const card = slot.item.card;
    const temp = temps.get(slot.id);
    const pickTemp = () => navigation.navigate('Search', { listId: list.id, tempFor: card.id });
    // The shortcuts are of the card the pocket is for; the stand-in has its own lines.
    cardQuickMenu(card, () => navigation.navigate('Card', { cardId: card.id, around: around() }), pocket
      ? [
          ...(trade ? tradeActions(card) : []),
          ...(!auto
            ? [
                ...(temp
                  ? [
                      { text: `Ver a temporária: ${localName(temp.card)}`, icon: 'info' as const, onPress: () => navigation.navigate('Card', { cardId: temp.card.id }) },
                      { text: 'Trocar a carta temporária', icon: 'refresh' as const, onPress: pickTemp },
                      { text: 'Remover a carta temporária', icon: 'trash' as const, onPress: () => { useStore.getState().setTemp(list.id, card.id); toast('Carta temporária removida do bolso'); } },
                      {
                        text: 'A temporária vira a oficial deste bolso',
                        icon: 'check' as const,
                        onPress: () => {
                          useStore.getState().setTemp(list.id, card.id);
                          saveOrder(ids().map((id) => (id === card.id ? temp.card.id : id)));
                          toast(`${localName(temp.card)} agora é a carta oficial do bolso`, true);
                        },
                      },
                    ]
                  : [{ text: 'Adicionar uma carta temporária neste bolso', icon: 'plus' as const, onPress: pickTemp }]),
                { text: 'Trocar a carta deste bolso', icon: 'refresh' as const, onPress: () => placeCard(index) },
                ...(list.coverCardId !== card.id
                  ? [{ text: 'Usar na capa do fichário', icon: 'image' as const, onPress: () => { useStore.getState().updateList(list.id, { coverCardId: card.id }); toast(`${localName(card)} é a carta em destaque do fichário`, true); } }]
                  : []),
                { text: 'Remover do fichário', icon: 'trash' as const, onPress: () => removeCard(slot, index) },
              ]
            : []),
          arrange,
        ]
      : []);
  };

  const jump = () =>
    menu(
      'Ir para a página',
      pages.map((pg, i) => {
        const firstCard = pg.find((x) => x.slot.item)?.slot.item?.card;
        const first = firstCard ? localName(firstCard) : undefined;
        const title = pageNames[i] ?? first;
        return { text: `Página ${i + 1}${title ? ` · ${title}` : ''}`, icon: i === page ? ('check' as const) : ('book' as const), onPress: () => goTo(i, false) };
      }),
    );


  const PageBtn = ({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? p.surface2 : p.surface, borderWidth: 1, borderColor: p.border, opacity: disabled ? 0.3 : 1 })}
    >
      <Icon name={icon} size={20} color={p.text} />
    </Pressable>
  );

  const BarBtn = ({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 14, backgroundColor: pressed ? p.surface2 : 'transparent' })}>
      <Icon name={icon} size={20} color={danger ? p.danger : p.text} />
      <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: danger ? p.danger : p.text }}>
        {label}
      </Text>
    </Pressable>
  );

  const heldSlot = drag ? slots[drag.from] : undefined;
  /** The pocket picked by a tap, or the one the dragged card would go to. */
  const marked = (index: number) => (drag ? drag.over === index && drag.from !== index : picked === index);
  const faded = (index: number) => (drag?.from === index ? 0.25 : 1);

  const pickedSlot = picked !== null ? slots[picked] : undefined;
  // The actions for the picked pocket, always within reach of the thumb.
  const bar = organize && !drag ? (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 12, backgroundColor: p.surface, borderRadius: 20, borderWidth: 1, borderColor: p.border, padding: 6, gap: 2, elevation: 8 }}>
      {pickedSlot && picked !== null ? (
        <>
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: p.muted, paddingHorizontal: 10, paddingTop: 4 }}>
            {nameOf(pickedSlot)} · bolso {picked + 1}
          </Text>
          <View style={{ flexDirection: 'row' }}>
            {!auto ? <BarBtn icon="refresh" label={pickedSlot.item ? 'Trocar carta' : 'Adicionar carta'} onPress={() => placeCard(picked)} /> : null}
            <BarBtn icon="plus" label="Vago antes" onPress={() => addBlank(picked)} />
            <BarBtn icon="plus" label="Vago depois" onPress={() => addBlank(picked + 1)} />
            {pickedSlot.item ? <BarBtn icon="info" label="Ver carta" onPress={() => navigation.navigate('Card', { cardId: pickedSlot.item!.card.id, around: around() })} /> : null}
            {!pickedSlot.item ? <BarBtn icon="trash" label="Remover bolso" danger onPress={() => removeBlank(picked)} /> : !auto ? <BarBtn icon="trash" label="Remover" danger onPress={() => removeCard(pickedSlot, picked)} /> : null}
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row' }}>
          {!master ? <BarBtn icon="plus" label="Adicionar cartas" onPress={() => navigation.navigate('Search', { listId: list.id })} /> : null}
          <BarBtn icon="plus" label="Bolso vago no fim" onPress={() => addBlank(slots.length)} />
          <BarBtn icon="check" label="Concluir" onPress={() => setOrganize(false)} />
        </View>
      )}
    </View>
  ) : null;

  const header = (
    <View>
      <CoverHeader
        gone={clock.gone}
        onLayout={clock.onLayout}
        color={color}
        card={list.coverCardId ? cards[list.coverCardId] : undefined}
        sleeve={list.sleeve?.color}
        eyebrow={master ? 'Fichário · Master set' : trade ? 'Fichário · Automático' : 'Fichário'}
        title={list.name}
        subtitle={`${master ? list.setName ?? 'Master set' : trade ? 'Cartas para troca e venda' : 'Personalizado'} · ${pockets} bolsos (${binderLabel(list)}) · ${SORT_LABELS[sort]}`}
        onBack={() => navigation.goBack()}
        right={
          <>
            <CoverButton color={color} type={coverType} icon="image" label="Personalizar capa" onPress={() => setShowCover(true)} />
            <CoverButton color={color} type={coverType} icon="edit" label="Editar fichário" onPress={() => navigation.navigate('ListEdit', { listId: list.id })} />
            {!master ? <CoverButton color={color} type={coverType} icon="plus" label="Adicionar cartas" onPress={() => navigation.navigate('Search', { listId: list.id })} /> : null}
          </>
        }
      >
        <AccessoryLine items={[['book', list.binder], ['shield', list.sleeve]]} color={fg} />
        {trade ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>
              {count(items.length, 'carta', 'cartas')} · {count(asked.copies, 'cópia', 'cópias')}
            </Text>
            {asked.total ? <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>Pedindo {fmtBRL(asked.total)}</Text> : null}
          </View>
        ) : (
        <View style={{ gap: 6 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: fg === '#FFFFFF' ? 'rgba(255,255,255,0.25)' : 'rgba(10,15,31,0.2)' }}>
            <View style={{ height: 8, borderRadius: 4, width: `${Math.round(pct * 100)}%`, backgroundColor: fg === '#FFFFFF' ? '#FFD23F' : '#0A0F1F' }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>
              {owned} de {count(items.length, 'carta', 'cartas')}
            </Text>
            <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{Math.round(pct * 100)}%</Text>
          </View>
        </View>
        )}
      </CoverHeader>
      <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {!trade ? <Chip label="Só as que faltam" active={onlyMissing} onPress={() => { setOnlyMissing(!onlyMissing); setOrganize(false); setPicked(null); goTo(0, false); }} /> : null}
          {standing ? <Chip label="Ver as oficiais" active={official} onPress={() => setOfficial(!official)} /> : null}
          <Chip label={organize ? 'Concluir organização' : 'Organizar'} active={organize} onPress={() => { setOrganize(!organize); setOnlyMissing(false); setPicked(null); }} />
          {!master && !organize ? <Chip label="Importar lista" onPress={() => navigation.navigate('Import', { target: importTo })} /> : null}
        </View>
        {!organize && pages.length ? (
          <Muted style={{ fontSize: 12 }}>
            Toque abre a carta. Segure um bolso para os atalhos.
            {trade ? ' As cartas entram e saem sozinhas, conforme as cópias que você marca para troca ou venda.' : ''}
            {standing ? (official ? ' Você está vendo a carta oficial de cada bolso.' : ' A etiqueta Temporária marca o bolso que guarda outra carta até a oficial chegar.') : ''}
          </Muted>
        ) : null}
        {organize ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Muted style={{ fontSize: 12 }}>Ao soltar no destino:</Muted>
              <Chip label="Mover" active={mode === 'move'} onPress={() => setMode('move')} />
              <Chip label="Trocar de lugar" active={mode === 'swap'} onPress={() => setMode('swap')} />
            </View>
            <TextInput
              accessibilityLabel="Título da página"
              placeholder={`Título da página ${page + 1} (ex.: Croconaw)`}
              placeholderTextColor={p.muted}
              value={titleDraft?.page === page ? titleDraft.text : pageNames[page] ?? ''}
              onChangeText={(text) => setTitleDraft({ page, text })}
              // Written once, when the typing is over: every save writes the whole collection.
              onBlur={saveTitle}
              onSubmitEditing={saveTitle}
              returnKeyType="done"
              style={{ minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, color: p.text, paddingHorizontal: 12, fontSize: 14 }}
            />
            <Muted>
              {picked === null
                ? mode === 'move'
                  ? 'Segure um bolso e arraste: ele entra onde você soltar e os outros andam. Na borda da tela, a página vira. Tocar no bolso mostra as ações.'
                  : 'Segure um bolso e arraste até outro: os dois trocam de lugar. Na borda da tela, a página vira. Tocar no bolso mostra as ações.'
                : 'Toque também no destino, ou toque nele de novo para soltar.'}
            </Muted>
          </View>
        ) : null}
        {pages.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <PageBtn icon="chevronLeft" label="Página anterior" disabled={page <= 0} onPress={() => goTo(page - 1)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Ir para a página" onPress={jump} hitSlop={6} style={({ pressed }) => ({ alignItems: 'center', minWidth: 150, opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ fontFamily: HEADING, fontSize: 17, color: p.text }}>
                Página {Math.min(page + 1, pages.length)} de {pages.length}
              </Text>
              {pageNames[page] ? (
                <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: p.link, maxWidth: 220 }}>
                  {pageNames[page]}
                </Text>
              ) : pages.length > 1 ? (
                <Muted style={{ fontSize: 12 }}>Deslize para virar · toque para escolher</Muted>
              ) : null}
            </Pressable>
            <PageBtn icon="chevron" label="Próxima página" disabled={page >= pages.length - 1} onPress={() => goTo(page + 1)} />
          </View>
        ) : null}
      </View>
    </View>
  );

  const footer = (
    <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 10 }}>
      {/* The header already counts the cards: here only what is left, or that it is done. */}
      {!trade && (missing.length || owned) ? (
        <View style={{ flexDirection: 'row' }}>
          <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: missing.length ? miss.bg : ok.bg }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: missing.length ? miss.fg : ok.fg }}>
              {missing.length ? (missing.length === 1 ? 'Falta 1 carta' : `Faltam ${missing.length} cartas`) + (coming ? `, ${coming} a caminho` : '') : '✓ Completo'}
            </Text>
          </View>
          {standing ? (
            <View style={{ marginLeft: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: hold_.bg }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: hold_.fg }}>{count(standing, 'bolso com temporária', 'bolsos com temporária')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {trade && slots.length ? (
        <>
          <Button label="Enviar cartas para troca" icon="share" onPress={() => shareOffers('trade')} />
          <Button label="Enviar cartas à venda" icon="tag" variant="secondary" onPress={() => shareOffers('sell')} />
          {asked.unpriced ? (
            <>
              <Button label="Preencher preços com a cotação" icon="refresh" variant="secondary" onPress={fillPrices} />
              <Muted style={{ fontSize: 12 }}>{count(asked.unpriced, 'carta está', 'cartas estão')} sem preço. O preço que você já digitou não muda.</Muted>
            </>
          ) : null}
        </>
      ) : null}
      {!trade && slots.length ? <Button label="Exportar ou compartilhar" icon="share" onPress={send} /> : null}
      {toBuy.length ? (
        <Button
          label="Faltantes para a lista de desejos"
          icon="heart"
          variant="secondary"
          onPress={() => {
            const { setWant, states } = useStore.getState();
            for (const m of toBuy) if (!(states[m.card.id]?.want ?? 0)) setWant(m.card.id, 1);
            toast(`${count(toBuy.length, 'carta', 'cartas')} na lista de desejos`);
          }}
        />
      ) : null}
      {slots.length && !onlyMissing && !auto ? (
        <View style={{ gap: 4 }}>
          <Button label="Importar lista para este fichário" icon="download" variant="secondary" onPress={() => navigation.navigate('Import', { target: `list:${list.id}` })} />
          <Muted style={{ fontSize: 12 }}>Um arquivo com "# Fichário:" troca as cartas, as páginas, a capa e o nome pelos do arquivo. Uma lista simples entra depois das cartas que já estão aqui.</Muted>
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <FlatList
        {...clock.scroll}
        ref={scroller}
        data={[0]}
        // The list redraws its one row when the pocket in the hand changes place.
        scrollEnabled={!drag}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          clock.scroll.onScroll(e);
        }}
        // Often enough for the card being dragged to stay under the finger while the screen scrolls.
        scrollEventThrottle={16}
        keyExtractor={() => 'binder'}
        contentContainerStyle={{ paddingBottom: organize ? 150 : 40 }}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={() =>
          loading ? (
            <View style={{ margin: 20 }}>
              <SkeletonGrid width={pocketW} columns={cols} rows={pageRows} gap={gap} />
            </View>
          ) : error ? (
            <Empty icon="alert" title="Não foi possível carregar a expansão" text={error} />
          ) : !pages.length ? (
            <Empty icon="book" title={onlyMissing ? 'Nada faltando aqui' : trade ? 'Nenhuma carta para troca' : 'Fichário vazio'} text={onlyMissing ? undefined : trade ? 'Marque cópias em "Para troca ou venda", na carta ou ao segurar uma carta, e elas aparecem aqui sozinhas.' : 'Adicione cartas pela busca, pelo scanner ou importando uma lista.'}>
              {!master && !onlyMissing ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button small label="Buscar cartas" icon="search" onPress={() => navigation.navigate('Search', { listId: list.id })} />
                  <Button small variant="secondary" label="Importar" icon="download" onPress={() => navigation.navigate('Import', { target: importTo })} />
                </View>
              ) : null}
            </Empty>
          ) : (
            <View {...pan.panHandlers} style={{ marginTop: 12, marginHorizontal: 20, height: pageH }}>
              {pages
                .map((pg, pi) => ({ pg, pi }))
                // The page the pocket was picked up from stays: the touch belongs to it and would end with it.
                .filter(({ pi }) => Math.abs(pi - page) <= 2 || (drag && pi === Math.floor(drag.from / pockets)))
                // Later pages first, so the page being turned is drawn over the one it uncovers.
                .reverse()
                .map(({ pg, pi }) => {
                // Like a sheet in a binder: it turns on the left edge and uncovers the next page.
                const turn = {
                  opacity: pos.interpolate({ inputRange: [pi, pi + 0.92, pi + 1], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
                  transform: [
                    { perspective: 1400 },
                    { translateX: -pageW / 2 },
                    { rotateY: pos.interpolate({ inputRange: [pi, pi + 1], outputRange: ['0deg', '-90deg'], extrapolate: 'clamp' }) },
                    { translateX: pageW / 2 },
                  ],
                };
                const shade = pos.interpolate({ inputRange: [pi - 1, pi, pi + 1], outputRange: [0.55, 0, 0.3], extrapolate: 'clamp' });
                return (
                <Animated.View key={`p${pi}`} pointerEvents={pi === page ? 'auto' : 'none'} style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, turn]}>
                  <View style={{ height: pageH, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 20, padding: 12, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap, overflow: 'hidden' }}>
                    {pg.map(({ slot, index }) => {
                      const it = slot.item;
                      if (!it) {
                        return (
                          <Pressable
                            accessibilityRole="button"
                            key={index}
                            accessibilityLabel="Bolso vago"
                            onPressIn={pressIn} onPress={(e) => press(e, slot, index)}
                            onLongPress={(e) => hold(slot, index, e)} onPressOut={pocketDrag.letGo}
                            delayLongPress={350}
                            style={{
                              width: pocketW,
                              opacity: faded(index),
                              aspectRatio: 63 / 88,
                              borderRadius: 6,
                              borderWidth: marked(index) ? 3 : 1.5,
                              borderStyle: marked(index) ? 'solid' : 'dashed',
                              borderColor: marked(index) ? p.accent : p.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {!auto && !organize ? <Icon name="plus" size={14} color={p.muted} /> : null}
                            <Text style={{ fontSize: 9, color: p.muted }}>vago</Text>
                          </Pressable>
                        );
                      }
                      const shown = shownIn(slot)!;
                      if (shown.temp) {
                        return (
                          <Pressable accessibilityRole="button" key={index} accessibilityLabel={`Carta temporária no bolso de ${localName(it.card)}`} onPressIn={pressIn} onPress={(e) => press(e, slot, index)} onLongPress={(e) => hold(slot, index, e)} onPressOut={pocketDrag.letGo} delayLongPress={350} style={({ pressed }) => ({ width: pocketW, opacity: pressed && !drag ? 0.8 : faded(index) })}>
                            <CardImage card={shown.item.card} style={{ borderRadius: 6, borderWidth: marked(index) ? 3 : 0, borderColor: p.accent }} />
                            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' }}>
                              <View style={{ backgroundColor: hold_.bg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: hold_.fg }}>
                                <Text numberOfLines={1} style={{ fontSize: 8.5, fontWeight: '700', color: hold_.fg }}>
                                  TEMPORÁRIA
                                </Text>
                              </View>
                            </View>
                          </Pressable>
                        );
                      }
                      return (
                      <Pressable accessibilityRole="button" key={index} onPressIn={pressIn} onPress={(e) => press(e, slot, index)} onLongPress={(e) => hold(slot, index, e)} onPressOut={pocketDrag.letGo} delayLongPress={350} style={({ pressed }) => ({ width: pocketW, opacity: pressed && !drag ? 0.8 : faded(index) })}>
                        <View style={{ opacity: it.owned ? 1 : 0.32 }}>
                          <CardImage card={it.card} style={{ borderRadius: 6, borderWidth: marked(index) ? 3 : 0, borderColor: p.accent }} />
                        </View>
                        {!it.owned ? (
                          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' }}>
                            <View style={{ backgroundColor: p.dark ? '#0A0F1F' : '#FFFFFF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: p.border }}>
                              <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: '700', color: p.text }}>
                                {it.coming ? 'A CAMINHO' : 'FALTA'}
                              </Text>
                            </View>
                          </View>
                        ) : it.owned > 1 ? (
                          <View style={{ position: 'absolute', right: 3, top: 3, backgroundColor: '#0A0F1F', borderRadius: 999, paddingHorizontal: 5 }}>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>{it.owned}</Text>
                          </View>
                        ) : null}
                        {offers?.get(it.card.id)?.price ? (
                          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' }}>
                            <View style={{ backgroundColor: '#0A0F1F', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }}>
                              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>{fmtBRL(offers.get(it.card.id)!.price!)}</Text>
                            </View>
                          </View>
                        ) : null}
                      </Pressable>
                      );
                    })}
                    {Array.from({ length: Math.max(0, pockets - pg.length) }).map((_, i) => (
                      <Pressable
                        accessibilityRole="button"
                        key={`e${i}`}
                        accessibilityLabel="Bolso livre"
                        disabled={master || onlyMissing}
                        // The pockets after the last card take the next card of the binder.
                        onPress={() => navigation.navigate('Search', { listId: list.id })}
                        style={{ width: pocketW, aspectRatio: 63 / 88, borderRadius: 6, borderWidth: marked(pi * pockets + pg.length + i) ? 3 : 1.5, borderStyle: marked(pi * pockets + pg.length + i) ? 'solid' : 'dashed', borderColor: marked(pi * pockets + pg.length + i) ? p.accent : p.border, alignItems: 'center', justifyContent: 'center' }}
                      >
                        {!master && !onlyMissing ? <Icon name="plus" size={14} color={p.muted} /> : null}
                      </Pressable>
                    ))}
                    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#050812', opacity: shade }} />
                  </View>
                </Animated.View>
                );
              })}
              {heldSlot ? (
                <Animated.View testID="held-pocket" pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, zIndex: 10, width: pocketW, opacity: 0.92, transform: [...ghost.getTranslateTransform(), { scale: 1.08 }] }}>
                  {heldSlot.item ? (
                    <CardImage card={shownIn(heldSlot)!.item.card} style={{ borderRadius: 6, borderWidth: 2, borderColor: p.accent }} />
                  ) : (
                    <View style={{ aspectRatio: 63 / 88, borderRadius: 6, borderWidth: 2, borderColor: p.accent, backgroundColor: p.surface2 }} />
                  )}
                </Animated.View>
              ) : null}
            </View>
          )
        }
      />
      {bar}
      <CoverPicker
        visible={showCover}
        onClose={() => setShowCover(false)}
        color={color}
        coverCardId={list.coverCardId}
        cardIds={items.map((i) => i.card.id)}
        onChange={(patch) => useStore.getState().updateList(list.id, patch)}
        accessories={[
          { key: 'binder', label: 'Fichário (marca e modelo)', placeholder: 'Ex.: Vault X Exo-Tec 12 bolsos', value: list.binder },
          { key: 'sleeve', label: 'Shield / sleeve', placeholder: 'Ex.: Dragon Shield Perfect Fit', value: list.sleeve },
        ]}
        onAccessory={(key, value) => useStore.getState().updateList(list.id, key === 'binder' ? { binder: value } : { sleeve: value })}
      />
    </Screen>
  );
}

export { Body };
