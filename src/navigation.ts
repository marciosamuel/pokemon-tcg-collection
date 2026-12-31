import type { QuoteScope } from './features/quotes/queue';
import { router, useLocalSearchParams, useNavigation as useRouterNavigation, type Href } from 'expo-router';
import { useMemo } from 'react';
import { hasOrigin } from './ui/flight';
import type { InsightTab } from './features/insights/InsightsScreen';
import type { Condition, Finish, Lang, ViewKey } from './types';

export type ShareKind = 'want' | 'trade' | 'sell' | 'have';

export type ShareItem = { cardId: string; qty: number; lang?: Lang; condition?: Condition; finish?: Finish; price?: number };

export type RootStackParamList = {
  Tabs: { screen?: keyof TabParamList; params?: TabParamList[keyof TabParamList] } | undefined;
  /**
   * `around`: the cards of the list the person came from, in the order shown there, so the page can
   * go to the next and the previous one. `dir`: which way the page was turned to get here.
   */
  /** `zoom`: the page opens from the picture that was pressed; `navigate` sets it. */
  Card: { cardId: string; lang?: Lang; around?: string[]; dir?: 1 | -1; db?: string; zoom?: 1 };
  Deck: { deckId: string };
  /** What all the decks ask for added up, against the collection. */
  DeckNeeds: undefined;
  /** The cards bought that did not arrive yet. */
  Coming: undefined;
  /** `slot` (with `listId`): the picked card goes into that pocket of the binder, in place of what is there. */
  /** `tempFor`: the card picked is the stand-in of that card in the binder `listId`. */
  Search: { deckId?: string; listId?: string; slot?: number; tempFor?: string; initial?: string; setId?: string; at?: number; db?: string };
  /** `target`: where the list goes: 'have', 'want', 'coming', 'trade', 'deck' (a new one), `list:<id>` or `deck:<id>` (a deck that exists). */
  Import: { target?: string };
  /** `byKind`: the entries of each kind of share, when they differ (one card shared from its page). */
  /** `saveKey`: what the list is of; with it, a list changed on the screen is kept for the next time. */
  /** `inOrder`: the list goes in the order it was given (the pockets of a binder) instead of by name. */
  Share: { kind: ShareKind; title: string; items: ShareItem[]; inOrder?: boolean; saveKey?: string; byKind?: Partial<Record<ShareKind, ShareItem[]>> };
  /** The list of a deck as a tournament asks for it: text, plain PDF and the official form filled in. */
  Tournament: { deckId: string };
  Proxy: { title: string; items: { cardId: string; qty: number }[] };
  /** The camera that reads a card; opened from the search field and from the home screen. */
  Scan: undefined;
  /** Once, on the first run of version 2: where the things that moved are now. */
  WhatsNew: undefined;
  ListEdit: { listId?: string };
  Binder: { listId: string };
  Settings: undefined;
  /** The page of the card at Liga Pokémon, opened inside the app to pick or type its price. */
  LigaQuote: { cardId: string };
  /** Quotes at Liga Pokémon, one after the other, the owned cards that have no quote. */
  /** `ids`: only these cards are quoted (the ones that came out of an opening); every owned card without a quote when unset. */
  QuoteAll: { ids?: string[]; scope?: QuoteScope } | undefined;
  /** The openings the person kept: boosters and products opened, what they cost and what they gave. */
  Openings: undefined;
  /** One opening, where the cards that came out are marked. */
  Opening: { openingId: string };
  /** The charts: value, money, tournaments and cards. */
  Insights: { tab?: InsightTab } | undefined;
};

export type TabParamList = {
  Home: undefined;
  /** `at` makes repeated jumps to the same view count as a change. */
  Collection: { view?: ViewKey; at?: number } | undefined;
  Explore: { setId?: string; at?: number; db?: string } | undefined;
  Decks: undefined;
  /** The binders. */
  Lists: undefined;
};

type Routes = RootStackParamList & TabParamList;
export type RouteName = keyof Routes;

/** Where each screen lives in `src/app`. */
const PATHS: Record<RouteName, string> = {
  Tabs: '/',
  Home: '/',
  Collection: '/collection',
  Scan: '/scan',
  Decks: '/decks',
  Explore: '/explore',
  Card: '/card',
  Deck: '/deck',
  DeckNeeds: '/deck-needs',
  Coming: '/coming',
  Search: '/search',
  Import: '/import',
  Share: '/share',
  Tournament: '/tournament',
  Proxy: '/proxy',
  Lists: '/binders',
  WhatsNew: '/whats-new',
  ListEdit: '/list-edit',
  Binder: '/binder',
  Settings: '/settings',
  LigaQuote: '/liga-quote',
  QuoteAll: '/quote-all',
  Openings: '/openings',
  Opening: '/opening',
  Insights: '/insights',
};

const TABS: readonly RouteName[] = ['Home', 'Collection', 'Explore', 'Decks', 'Lists'];

/**
 * What a screen was opened with, by the key that travels in its address (`_k`). An address only
 * carries text, and screens are opened with lists of cards and other objects, so the address takes
 * the key and what can be written as text, and the rest waits here for the screen.
 */
const session = new Map<string, object>();
let opened = 0;

type Args<K extends RouteName> = undefined extends Routes[K] ? [name: K] | [name: K, params: Routes[K]] : [name: K, params: Routes[K]];

function hrefOf(name: RouteName, params?: object): Href {
  const text: Record<string, string | number> = {};
  if (params) {
    const key = `${Date.now().toString(36)}${(opened++).toString(36)}`;
    session.set(key, params);
    text._k = key;
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === 'string' || typeof v === 'number') text[k] = v;
    }
  }
  return { pathname: PATHS[name], params: text } as Href;
}

function go(mode: 'push' | 'replace', name: RouteName, params?: object) {
  if (name === 'Tabs') {
    const to = params as RootStackParamList['Tabs'];
    return go(mode, to?.screen ?? 'Home', to?.params);
  }
  if (TABS.includes(name)) {
    // A tab is under every other screen: the ones on top of it go away first.
    if (router.canDismiss()) router.dismissAll();
    return router.navigate(hrefOf(name, params));
  }
  const zoom = mode === 'push' && name === 'Card' && hasOrigin((params as RootStackParamList['Card']).cardId);
  router[mode](hrefOf(name, zoom ? { ...params, zoom: 1 } : params));
}

/** The way screens move around, with the names and the params of the routes above. */
export type AppNavigation = {
  navigate: <K extends RouteName>(...args: Args<K>) => void;
  push: <K extends RouteName>(...args: Args<K>) => void;
  replace: <K extends RouteName>(...args: Args<K>) => void;
  goBack: () => void;
  /** Back to the tabs, leaving every screen opened over them. */
  popToTop: () => void;
  addListener: (event: 'focus' | 'blur' | 'tabPress', callback: () => void) => () => void;
  isFocused: () => boolean;
};

const moves: Pick<AppNavigation, 'navigate' | 'push' | 'replace' | 'goBack' | 'popToTop'> = {
  navigate: (name, params?: object) => go('push', name, params),
  push: (name, params?: object) => go('push', name, params),
  replace: (name, params?: object) => go('replace', name, params),
  goBack: () => router.back(),
  popToTop: () => {
    if (router.canDismiss()) router.dismissAll();
  },
};

/** The same moves for what is drawn outside the screens (a sheet at the root of the app). */
export const navigation = moves;

export function useNavigation(): AppNavigation {
  const own = useRouterNavigation() as unknown as Pick<AppNavigation, 'addListener' | 'isFocused'>;
  return useMemo(() => ({ ...moves, addListener: (event, callback) => own.addListener(event, callback), isFocused: () => own.isFocused() }), [own]);
}

/** Params that are numbers: an address read without its key (a page loaded again) gives them back as text. */
const NUMBERS = ['slot', 'at', 'dir'];

/** What the screen was opened with. `fallback` fills what an address without its key cannot bring. */
export function useRouteParams<K extends RouteName>(fallback?: object): Routes[K] {
  const raw = useLocalSearchParams() as Record<string, string | string[] | undefined>;
  const key = typeof raw._k === 'string' ? raw._k : undefined;
  const text = JSON.stringify(raw);
  return useMemo(() => {
    const kept = key ? session.get(key) : undefined;
    if (kept) return kept as Routes[K];
    const out: Record<string, unknown> = { ...fallback };
    for (const [k, v] of Object.entries(JSON.parse(text) as Record<string, unknown>)) {
      if (k === '_k' || typeof v !== 'string') continue;
      out[k] = NUMBERS.includes(k) ? Number(v) : v;
    }
    return out as Routes[K];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, text]);
}

export function useRoute<K extends RouteName>(): { params: Routes[K] } {
  const params = useRouteParams<K>();
  return useMemo(() => ({ params }), [params]);
}

export type StackProps<K extends keyof RootStackParamList> = { navigation: AppNavigation; route: { params: RootStackParamList[K] } };

/** The props a screen opened over the tabs is given. */
export function useScreenProps<K extends keyof RootStackParamList>(fallback?: Partial<NonNullable<RootStackParamList[K]>>): StackProps<K> {
  const navigation = useNavigation();
  const params = useRouteParams<K>(fallback) as RootStackParamList[K];
  return useMemo(() => ({ navigation, route: { params } }), [navigation, params]);
}
