import { isReady } from '../decks/deckState';
import * as Clipboard from 'expo-clipboard';
import { Platform, Vibration } from 'react-native';
import { useQuotes } from '../quotes/quotes';
import { langForDb, type SetBrief } from '../../data/tcgdex';
import type { RootStackParamList } from '../../navigation';
import { localName, localSetName } from '../../data/local';
import { useOpenings } from '../openings/store';
import { useStore } from '../../store';
import type { Card, Deck, Lang, UserList } from '../../types';
import { cardCode, exportTcgLive, fmtBRL } from '../../lib/format';
import { alert, menu, toast, type DialogAction } from '../../ui/Dialog';

// Only what the menus use, so the navigation object of any screen fits.
type Route = { [K in keyof RootStackParamList]: [K, RootStackParamList[K]] }[keyof RootStackParamList];
type Nav = { navigate: (...args: Route) => void };

/** A short buzz that tells a long press was taken. */
export function haptic() {
  if (Platform.OS === 'android') Vibration.vibrate(12);
}

/**
 * The shortcuts behind a long press on a card: mark it as owned, wanted or for trade and put it in
 * a deck without opening the card page.
 */
export function cardQuickMenu(card: Card, openCard: () => void, extra: DialogAction[] = [], asLang?: Lang) {
  haptic();
  const s = useStore.getState();
  const name = localName(card);
  // A copy is marked in the language asked for, or the one of the card's database, or the usual one.
  const lang = asLang ?? langForDb(card.db) ?? s.settings.defaultLang;
  const mine = Object.values(s.owned).filter((o) => o.cardId === card.id && o.qty > 0);
  const have = mine.reduce((a, o) => a + o.qty, 0);
  const want = s.states[card.id]?.want ?? 0;
  // Copies come off, and go to the trade pile, from the default language first.
  const from = mine.find((o) => o.lang === lang) ?? mine[0];
  const free = mine.find((o) => o.qty > o.trade);
  const actions: DialogAction[] = [
    {
      text: have ? `Tenho mais 1 (${lang})` : `Marcar como Tenho (${lang})`,
      icon: 'plus',
      onPress: () => {
        useStore.getState().upsertCards([card]);
        useStore.getState().addOwned(card.id, lang, 1);
        toast(want ? `${name}: tenho ${have + 1}, quero ${want - 1}` : `${name}: tenho ${have + 1}`);
      },
    },
  ];
  if (from)
    actions.push({
      text: 'Tirar 1 de Tenho',
      icon: 'minus',
      onPress: () => {
        useStore.getState().addOwned(card.id, from.lang, -1);
        toast(`${name}: tenho ${have - 1}`);
      },
    });
  actions.push({
    text: want ? 'Tirar de Quero' : 'Pôr em Quero',
    icon: 'search',
    onPress: () => {
      useStore.getState().upsertCards([card]);
      useStore.getState().setWant(card.id, want ? 0 : 1);
      toast(want ? `${name} saiu de Quero` : `${name} em Quero`);
    },
  });
  if (free)
    actions.push({
      text: 'Pôr 1 para troca ou venda',
      icon: 'share',
      onPress: () => {
        useStore.getState().addTrade(card.id, free.lang, 1);
        toast(`${name}: 1 para troca ou venda`);
      },
    });
  if (s.decks.some((d) => !isReady(d)))
    actions.push({
      text: 'Adicionar a um deck',
      icon: 'decks',
      onPress: () =>
        menu(
          `${name} em qual deck?`,
          // A ready deck is locked, so only the ones being tested are offered.
          useStore.getState().decks.filter((d) => !isReady(d)).map((d) => ({
            text: d.name,
            icon: 'decks' as const,
            onPress: () => {
              const cur = d.cards.find((c) => c.cardId === card.id)?.qty ?? 0;
              useStore.getState().upsertCards([card]);
              useStore.getState().setDeckQty(d.id, card.id, cur + 1);
              toast(`${name}: ${cur + 1} em ${d.name}`);
            },
          })),
        ),
    });
  // What only makes sense where the card was pressed (a pocket of a binder, a line of a deck).
  actions.push(...extra);
  actions.push({ text: 'Abrir a carta', icon: 'chevron', onPress: openCard });
  // The price kept from Liga, when the card has one.
  const brl = useQuotes.getState().liga[card.id]?.brl;
  menu(name, actions, `${cardCode(card)}${have ? ` · tenho ${have}` : ''}${brl ? ` · ${fmtBRL(brl)}` : ''}`);
}

/** Long press on a binder, wherever it is listed. */
export function binderMenu(list: UserList, nav: Nav) {
  haptic();
  const custom = (list.kind ?? 'custom') === 'custom';
  menu(list.name, [
    { text: 'Abrir', icon: 'book', onPress: () => nav.navigate('Binder', { listId: list.id }) },
    ...(custom
      ? [
          { text: 'Adicionar cartas', icon: 'plus' as const, onPress: () => nav.navigate('Search', { listId: list.id }) },
          { text: 'Importar lista para ele', icon: 'download' as const, onPress: () => nav.navigate('Import', { target: `list:${list.id}` }) },
        ]
      : []),
    { text: 'Editar nome, bolsos e ordem', icon: 'edit', onPress: () => nav.navigate('ListEdit', { listId: list.id }) },
    {
      text: 'Excluir fichário',
      icon: 'trash',
      style: 'destructive',
      onPress: () =>
        alert('Excluir este fichário?', 'As cartas continuam na sua coleção.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Excluir', style: 'destructive', onPress: () => useStore.getState().deleteList(list.id) },
        ]),
    },
  ]);
}

/** Long press on a deck, wherever it is listed. */
export function deckMenu(deck: Deck, nav: Nav) {
  haptic();
  const total = deck.cards.reduce((a, c) => a + c.qty, 0);
  menu(
    deck.name,
    [
      { text: 'Abrir', icon: 'decks', onPress: () => nav.navigate('Deck', { deckId: deck.id }) },
      { text: deck.favorite ? 'Tirar dos favoritos' : 'Favoritar', icon: 'star', onPress: () => useStore.getState().updateDeck(deck.id, { favorite: !deck.favorite }) },
      ...(isReady(deck)
        ? [{ text: 'Voltar para Em teste', icon: 'edit' as const, onPress: () => useStore.getState().updateDeck(deck.id, { built: false }) }]
        : [
            { text: 'Adicionar cartas', icon: 'plus' as const, onPress: () => nav.navigate('Search', { deckId: deck.id }) },
            { text: 'Marcar como Pronto', icon: 'check' as const, onPress: () => useStore.getState().updateDeck(deck.id, { built: true }) },
          ]),
      {
        text: 'Copiar para o TCG Live',
        icon: 'copy',
        onPress: async () => {
          const cards = useStore.getState().cards;
          const entries = deck.cards.flatMap((c) => (cards[c.cardId] ? [{ card: cards[c.cardId], qty: c.qty }] : []));
          await Clipboard.setStringAsync(exportTcgLive(entries));
          toast('Lista copiada. Cole em Importar no TCG Live.', true);
        },
      },
      {
        text: 'Duplicar',
        icon: 'decks',
        onPress: () => {
          const id = useStore.getState().createDeck(`${deck.name} (cópia)`, deck.cards, deck.color);
          nav.navigate('Deck', { deckId: id });
        },
      },
      {
        text: 'Excluir deck',
        icon: 'trash',
        style: 'destructive',
        onPress: () =>
          alert('Excluir este deck?', 'As cartas da coleção não são alteradas.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Excluir', style: 'destructive', onPress: () => useStore.getState().deleteDeck(deck.id) },
          ]),
      },
    ],
    `${total} de 60 cartas · ${isReady(deck) ? 'pronto, lista travada' : 'em teste'}`,
  );
}

/** Long press on an expansion. */
export function setMenu(set: SetBrief, nav: Nav, actions: { open: () => void; quick: () => void }) {
  haptic();
  const existing = useStore.getState().lists.find((l) => l.kind === 'master' && l.setId === set.id);
  const name = localSetName(set.id, set.name) ?? set.name;
  menu(name, [
    { text: 'Ver as cartas', icon: 'search', onPress: actions.open },
    { text: 'Marcar rápido as que tenho', icon: 'check', onPress: actions.quick },
    // A Prize Pack series is not sold in boosters of its own.
    ...(/^prizepack-/.test(set.id) ? [] : [{
      text: 'Abrir booster desta expansão',
      icon: 'package',
      onPress: () => nav.navigate('Opening', { openingId: useOpenings.getState().start({ setId: set.id, setName: name, lang: useStore.getState().settings.defaultLang }) }),
    } satisfies DialogAction]),
    existing
      ? { text: 'Abrir o fichário desta expansão', icon: 'book', onPress: () => nav.navigate('Binder', { listId: existing.id }) }
      : {
          text: 'Criar fichário master set',
          icon: 'book',
          onPress: () => {
            const id = useStore.getState().createList({ name, color: '#3B5BDB', kind: 'master', setId: set.id, setName: name, pockets: 9, columns: 3, sort: 'number' });
            nav.navigate('Binder', { listId: id });
          },
        },
  ]);
}
