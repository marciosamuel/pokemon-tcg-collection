import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Condition, Finish, Lang, ViewKey } from './types';

export type ShareKind = 'want' | 'trade' | 'sell';

export type ShareItem = { cardId: string; qty: number; lang?: Lang; condition?: Condition; finish?: Finish; price?: number };

export type RootStackParamList = {
  Tabs: { screen?: keyof TabParamList; params?: TabParamList[keyof TabParamList] } | undefined;
  Card: { cardId: string };
  Deck: { deckId: string };
  Search: { deckId?: string; listId?: string; initial?: string; setId?: string; at?: number };
  Import: { target?: string };
  Share: { kind: ShareKind; title: string; items: ShareItem[] };
  Proxy: { title: string; items: { cardId: string; qty: number }[] };
  Lists: undefined;
  ListEdit: { listId?: string };
  Binder: { listId: string };
  Settings: undefined;
};

export type TabParamList = {
  Home: undefined;
  /** `at` makes repeated jumps to the same view count as a change. */
  Collection: { view?: ViewKey; at?: number } | undefined;
  Scan: undefined;
  Decks: undefined;
  Explore: { setId?: string; at?: number } | undefined;
};

export type StackProps<K extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, K>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
