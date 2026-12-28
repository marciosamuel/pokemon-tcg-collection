import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Condition, Finish, Lang, ViewKey } from './types';

export type ShareKind = 'want' | 'trade' | 'sell' | 'have';

export type ShareItem = { cardId: string; qty: number; lang?: Lang; condition?: Condition; finish?: Finish; price?: number };

export type RootStackParamList = {
  Tabs: { screen?: keyof TabParamList; params?: TabParamList[keyof TabParamList] } | undefined;
  /**
   * `around`: the cards of the list the person came from, in the order shown there, so the page can
   * go to the next and the previous one. `dir`: which way the page was turned to get here.
   */
  Card: { cardId: string; lang?: Lang; around?: string[]; dir?: 1 | -1; db?: string };
  Deck: { deckId: string };
  /** What all the decks ask for added up, against the collection. */
  DeckNeeds: undefined;
  /** `slot` (with `listId`): the picked card goes into that pocket of the binder, in place of what is there. */
  /** `tempFor`: the card picked is the stand-in of that card in the binder `listId`. */
  Search: { deckId?: string; listId?: string; slot?: number; tempFor?: string; initial?: string; setId?: string; at?: number; db?: string };
  /** `target`: where the list goes: 'have', 'want', 'trade', 'deck' (a new one), `list:<id>` or `deck:<id>` (a deck that exists). */
  Import: { target?: string };
  /** `byKind`: the entries of each kind of share, when they differ (one card shared from its page). */
  /** `saveKey`: what the list is of; with it, a list changed on the screen is kept for the next time. */
  Share: { kind: ShareKind; title: string; items: ShareItem[]; saveKey?: string; byKind?: Partial<Record<ShareKind, ShareItem[]>> };
  /** The list of a deck for the organizer of an official tournament: message, PDF or the filled-in form. */
  Tournament: { deckId: string };
  Proxy: { title: string; items: { cardId: string; qty: number }[] };
  Lists: undefined;
  ListEdit: { listId?: string };
  Binder: { listId: string };
  Settings: undefined;
  /** The page of the card at Liga Pokémon, opened inside the app to pick or type its price. */
  LigaQuote: { cardId: string };
  /** Quotes at Liga Pokémon, one after the other, the owned cards that have no quote. */
  /** `ids`: only these cards are quoted (the ones that came out of an opening); every owned card without a quote when unset. */
  QuoteAll: { ids?: string[] } | undefined;
  /** The openings the person kept: boosters and products opened, what they cost and what they gave. */
  Openings: undefined;
  /** One opening, where the cards that came out are marked. */
  Opening: { openingId: string };
};

export type TabParamList = {
  Home: undefined;
  /** `at` makes repeated jumps to the same view count as a change. */
  Collection: { view?: ViewKey; at?: number } | undefined;
  Scan: undefined;
  Decks: undefined;
  Explore: { setId?: string; at?: number; db?: string } | undefined;
};

export type StackProps<K extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, K>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
