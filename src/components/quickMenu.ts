import { useStore } from '../store';
import type { Card } from '../types';
import { cardCode } from '../utils/format';
import { menu, toast, type DialogAction } from './Dialog';

/**
 * The shortcuts behind a long press on a card: mark it as owned, wanted or for trade and put it in
 * a deck without opening the card page.
 */
export function cardQuickMenu(card: Card, openCard: () => void) {
  const s = useStore.getState();
  const lang = s.settings.defaultLang;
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
        toast(`${card.name}: tenho ${have + 1}`);
      },
    },
  ];
  if (from)
    actions.push({
      text: 'Tirar 1 de Tenho',
      icon: 'minus',
      onPress: () => {
        useStore.getState().addOwned(card.id, from.lang, -1);
        toast(`${card.name}: tenho ${have - 1}`);
      },
    });
  actions.push({
    text: want ? 'Tirar de Quero' : 'Pôr em Quero',
    icon: 'search',
    onPress: () => {
      useStore.getState().upsertCards([card]);
      useStore.getState().setWant(card.id, want ? 0 : 1);
      toast(want ? `${card.name} saiu de Quero` : `${card.name} em Quero`);
    },
  });
  if (free)
    actions.push({
      text: 'Pôr 1 para troca ou venda',
      icon: 'share',
      onPress: () => {
        useStore.getState().addTrade(card.id, free.lang, 1);
        toast(`${card.name}: 1 para troca ou venda`);
      },
    });
  if (s.decks.length)
    actions.push({
      text: 'Adicionar a um deck',
      icon: 'decks',
      onPress: () =>
        menu(
          `${card.name} em qual deck?`,
          useStore.getState().decks.map((d) => ({
            text: d.name,
            icon: 'decks' as const,
            onPress: () => {
              const cur = d.cards.find((c) => c.cardId === card.id)?.qty ?? 0;
              useStore.getState().upsertCards([card]);
              useStore.getState().setDeckQty(d.id, card.id, cur + 1);
              toast(`${card.name}: ${cur + 1} em ${d.name}`);
            },
          })),
        ),
    });
  actions.push({ text: 'Abrir a carta', icon: 'chevron', onPress: openCard });
  menu(card.name, actions, `${cardCode(card)}${have ? ` · tenho ${have}` : ''}`);
}
