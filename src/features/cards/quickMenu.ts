import { isReady } from '../decks/deckState';
import * as Clipboard from 'expo-clipboard';
import type { SetBrief } from '../../data/tcgdex';
import type { RootStackParamList } from '../../navigation';
import { localSetName } from '../../data/local';
import { useOpenings } from '../openings/store';
import { useStore } from '../../store';
import type { Card, Deck, Lang, UserList } from '../../types';
import { exportTcgLive } from '../../lib/format';
import { alert, menu, toast, type DialogAction } from '../../ui/Dialog';
import { thud } from '../../ui/haptics';
import { openCardActions } from './CardActions';

// Only what the menus use, so the navigation object of any screen fits.
type Route = { [K in keyof RootStackParamList]: [K, RootStackParamList[K]] }[keyof RootStackParamList];
type Nav = { navigate: (...args: Route) => void };

/** A short buzz that tells a long press was taken. */
export function haptic() {
  thud();
}

/**
 * What a long press on a card opens: the sheet of actions of the card, the same in every screen.
 * `extra` brings what only makes sense where the card was pressed.
 */
export function cardQuickMenu(card: Card, openCard: () => void, extra: DialogAction[] = [], asLang?: Lang) {
  openCardActions(card, openCard, extra, asLang);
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
    ...(list.kind === 'trade'
      ? [
          { text: 'Adicionar cartas para troca ou venda', icon: 'plus' as const, onPress: () => nav.navigate('Search', { listId: list.id }) },
          { text: 'Importar lista para troca', icon: 'download' as const, onPress: () => nav.navigate('Import', { target: 'trade' }) },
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
      { text: deck.favorite ? 'Remover dos favoritos' : 'Favoritar', icon: 'star', onPress: () => useStore.getState().updateDeck(deck.id, { favorite: !deck.favorite }) },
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
    { text: 'Marcar rápido o que está na coleção', icon: 'check', onPress: actions.quick },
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
