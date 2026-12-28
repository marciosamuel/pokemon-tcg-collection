import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { ownedIndex, useStore } from './store';
import { cardLangOf, useLocal } from './local';
import { samePrints } from './api/samePrints';
import { cardFromBrief, getSet, listSets, normName, setOrder as loadSetOrder, type SetBrief } from './api/tcgdex';
import type { Card, Deck, Layout, LayoutKey, UserList, ViewKey } from './types';
import { countCardFilters, isBasicEnergy, noCardFilters, passes, type CardFilters } from './utils/cardFilters';
import { coverWithOtherPrints, deckNeeds, type DeckNeed } from './utils/deckNeeds';
import { ensureDetails } from './utils/details';
import { needsDetail, sortCards } from './utils/sort';
import { fold, hasText } from './utils/text';

export function useGridWidth(columns = 3, padding = 20, gap = 12) {
  const { width } = useWindowDimensions();
  return Math.floor((width - padding * 2 - gap * (columns - 1)) / columns);
}

/** How a screen shows its rows, as the person left it, and the way to switch it. */
export function useLayout(key: LayoutKey, fallback: Layout = 'list'): [Layout, () => void] {
  const layout = useStore((s) => s.settings.layouts?.[key]) ?? fallback;
  const toggle = () => {
    const s = useStore.getState();
    s.setSettings({ layouts: { ...s.settings.layouts, [key]: layout === 'grid' ? 'list' : 'grid' } });
  };
  return [layout, toggle];
}

export function useOwnedIndex() {
  const owned = useStore((s) => s.owned);
  return useMemo(() => ownedIndex(owned), [owned]);
}

/**
 * What one deck can count on for one card: `avail` copies out of the `owned` ones, after the
 * `trade` copies offered for trade or sale and the `taken` ones held by the `others` built decks.
 */
export type DeckUse = { avail: number; owned: number; trade: number; taken: number; others: { name: string; qty: number }[]; /** A basic Energy: never missing, whatever is marked. */ endless?: boolean };

/**
 * Shares the owned copies among the decks. Copies offered for trade or sale are on their way out,
 * so no deck counts on them. Built decks take what is left in the order they were created, so two
 * decks that need 2 copies each only come out complete with 4. A deck that is not built neither
 * reserves cards nor loses them to the others.
 */
export function deckUsage(decks: Deck[], owned: Map<string, { qty: number; trade: number }>, endless: (cardId: string) => boolean = () => false): Map<string, Map<string, DeckUse>> {
  const out = new Map<string, Map<string, DeckUse>>();
  const built = decks.filter((d) => d.built !== false).sort((a, b) => a.createdAt - b.createdAt);
  const left = new Map<string, number>();
  for (const d of built) {
    const use = new Map<string, DeckUse>();
    for (const c of d.cards) {
      const o = owned.get(c.cardId);
      const have = o?.qty ?? 0;
      const trade = o?.trade ?? 0;
      if (endless(c.cardId)) {
        use.set(c.cardId, { avail: c.qty, owned: have, trade, taken: 0, others: [], endless: true });
        continue;
      }
      const pool = Math.max(0, have - trade);
      const free = left.get(c.cardId) ?? pool;
      const avail = Math.min(c.qty, free);
      left.set(c.cardId, free - avail);
      const others = built
        .filter((x) => x.id !== d.id)
        .map((x) => ({ name: x.name, qty: x.cards.find((y) => y.cardId === c.cardId)?.qty ?? 0 }))
        .filter((x) => x.qty > 0);
      use.set(c.cardId, { avail, owned: have, trade, taken: pool - free, others });
    }
    out.set(d.id, use);
  }
  for (const d of decks.filter((x) => x.built === false)) {
    out.set(
      d.id,
      new Map(
        d.cards.map((c) => {
          const o = owned.get(c.cardId);
          const have = o?.qty ?? 0;
          const trade = o?.trade ?? 0;
          if (endless(c.cardId)) return [c.cardId, { avail: c.qty, owned: have, trade, taken: 0, others: [], endless: true }];
          return [c.cardId, { avail: Math.max(0, have - trade), owned: have, trade, taken: 0, others: [] }];
        }),
      ),
    );
  }
  return out;
}

/**
 * What the person has of each card to play with: a foil, reverse foil or stamped print (Prize
 * Pack) plays as the card it is a print of, so its copies count for that card too.
 */
export function playPool(idx: Map<string, { qty: number; trade: number }>, cards: Record<string, Card>): Map<string, { qty: number; trade: number }> {
  const pool = new Map<string, { qty: number; trade: number }>(idx);
  for (const [id, o] of idx) {
    const origin = cards[id]?.origin;
    if (!origin) continue;
    const base = pool.get(origin);
    pool.set(origin, { qty: (base?.qty ?? 0) + o.qty, trade: (base?.trade ?? 0) + o.trade });
  }
  return pool;
}

export function usePlayPool() {
  const idx = useOwnedIndex();
  const cards = useStore((s) => s.cards);
  return useMemo(() => playPool(idx, cards), [idx, cards]);
}

export function useDeckUsage() {
  const decks = useStore((s) => s.decks);
  const pool = usePlayPool();
  const cards = useStore((s) => s.cards);
  return useMemo(() => deckUsage(decks, pool, (id) => isBasicEnergy(cards[id])), [decks, pool, cards]);
}

/**
 * For each of the cards given, the other prints of it that the person has (a foil or stamped copy
 * counts as the card it is a print of). Empty until the cards were compared.
 */
export function useOwnedPrints(list: Card[]): Record<string, Card[]> {
  const pool = usePlayPool();
  const [alts, setAlts] = useState<Record<string, Card[]>>({});
  const listKey = list.map((c) => `${c.id}:${c.category ?? ''}`).join(',');
  const ownedKey = useMemo(
    () =>
      Array.from(pool)
        .filter(([, o]) => o.qty > 0)
        .map(([id]) => id)
        .sort()
        .join(','),
    [pool],
  );
  useEffect(() => {
    let alive = true;
    const known = useStore.getState().cards;
    // A foil or stamped print already counts as the card it is a print of. When only such a print
    // is owned, that card may not be in memory: it is the print without what sets it apart.
    const prints = Object.values(known).filter((c) => c.origin);
    const base = (id: string): Card | undefined => {
      const print = prints.find((c) => c.origin === id);
      return known[id] ?? (print ? { ...print, id, origin: undefined, foil: undefined, stamp: undefined } : undefined);
    };
    const owned = ownedKey
      .split(',')
      .map(base)
      .filter((c): c is Card => !!c && !c.origin);
    const fresh = owned.filter((c) => !known[c.id]);
    if (fresh.length) useStore.getState().upsertCards(fresh);
    Promise.all(list.map(async (c) => [c.id, await samePrints(c, owned).catch(() => [] as Card[])] as const)).then((found) => {
      if (alive) setAlts(Object.fromEntries(found.filter(([, same]) => same.length)));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey, ownedKey]);
  return alts;
}

/**
 * What the decks ask for added up, against the collection: every deck, less the ones the person
 * left out of the sum (`settings.needDecksOff`). Another print the person has covers a missing copy.
 */
export function useDeckNeeds(): { rows: DeckNeed[]; picked: Deck[] } {
  const decks = useStore((s) => s.decks);
  const off = useStore((s) => s.settings.needDecksOff);
  const cards = useStore((s) => s.cards);
  const pool = usePlayPool();
  const picked = useMemo(() => decks.filter((d) => !off?.includes(d.id)), [decks, off]);
  const plain = useMemo(() => deckNeeds(picked, pool, (id) => isBasicEnergy(cards[id])), [picked, pool, cards]);
  const lacking = useMemo(() => plain.filter((r) => r.missing > 0).map((r) => cards[r.cardId]).filter((c): c is Card => !!c), [plain, cards]);
  const alts = useOwnedPrints(lacking);
  const rows = useMemo(() => coverWithOtherPrints(plain, Object.fromEntries(Object.entries(alts).map(([id, same]) => [id, same.map((c) => c.id)])), pool), [plain, alts, pool]);
  return { rows, picked };
}

export type Filters = CardFilters & {
  langs: string[];
  sets: string[];
  marks: string[];
};

export const emptyFilters: Filters = { ...noCardFilters, langs: [], sets: [], marks: [] };

export type ViewItem = { card: Card; owned: number; trade: number; want: number; langs: string[] };

/** Cards for a collection view (all / have / want / trade / user list) with filters and text query. */
export function useViewItems(view: ViewKey, query: string, filters: Filters): ViewItem[] {
  const cards = useStore((s) => s.cards);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  // Names in the language of the screen, so a search in Portuguese finds the card too.
  const lang = useStore((s) => cardLangOf(s.settings));
  const local = useLocal((s) => s.names[lang]);
  const book = useLocal((s) => s.book[lang]);
  return useMemo(() => {
    const q = fold(query.trim());
    // Without accents and capitals: "pocao" finds "Poção", and "pokemon" finds "Pokémon".
    const named = (card: Card) => fold(card.name).includes(q) || hasText(local?.[card.id], q) || hasText(book?.[normName(card.name)], q);
    const codeQ = q.match(/^([a-z0-9-]{2,6})\s+0*(\w+)$/i);
    const items: ViewItem[] = [];
    const ids = new Set<string>([...Object.keys(states), ...idx.keys()]);
    const narrowed = countCardFilters(filters) > 0;
    for (const id of ids) {
      const card = cards[id];
      if (!card) continue;
      const o = idx.get(id);
      const st = states[id];
      const item: ViewItem = {
        card,
        owned: o?.qty ?? 0,
        trade: o?.trade ?? 0,
        want: st?.want ?? 0,
        langs: o ? Array.from(o.langs) : [],
      };
      if (view === 'have' && !item.owned) continue;
      if (view === 'want' && !item.want) continue;
      if (view === 'trade' && !item.trade) continue;
      if (view.startsWith('list:') && !st?.lists.includes(view.slice(5))) continue;
      if (view === 'all' && !item.owned && !item.want && !st?.lists.length) continue;
      if (filters.langs.length && !item.langs.some((l) => filters.langs.includes(l))) continue;
      if (filters.sets.length && !filters.sets.includes(card.setCode)) continue;
      // A card whose details were not read yet waits outside the list until they are.
      if (narrowed && passes(card, filters) !== true) continue;
      if (filters.marks.length && !filters.marks.includes(card.regulationMark ?? '')) continue;
      if (q) {
        if (codeQ) {
          const [, c, n] = codeQ;
          const matchCode = card.setCode.toLowerCase() === c.toLowerCase() && card.number.replace(/^0+/, '').toLowerCase() === n.toLowerCase();
          if (!matchCode && !named(card)) continue;
        } else if (!named(card) && !card.setCode.toLowerCase().includes(q)) continue;
      }
      items.push(item);
    }
    items.sort((a, b) => a.card.name.localeCompare(b.card.name) || a.card.setCode.localeCompare(b.card.setCode));
    return items;
  }, [cards, states, idx, view, query, filters, local, book]);
}

let cachedOrder: Map<string, number> | null = null;

/** Release order of sets (TCGdex set id -> position). */
export function useSetOrder(): Map<string, number> {
  const [order, setOrder] = useState<Map<string, number>>(cachedOrder ?? new Map());
  useEffect(() => {
    if (cachedOrder) return;
    loadSetOrder()
      .then((o) => {
        cachedOrder = o;
        setOrder(o);
      })
      .catch(() => undefined);
  }, []);
  return order;
}

let cachedSets: SetBrief[] | null = null;

/** International sets, oldest first. Empty until loaded (or when offline with no cache). */
export function useSets(): SetBrief[] {
  const [sets, setSets] = useState<SetBrief[]>(cachedSets ?? []);
  useEffect(() => {
    if (cachedSets) return;
    listSets()
      .then((s) => {
        cachedSets = s;
        setSets(s);
      })
      .catch(() => undefined);
  }, []);
  return sets;
}

/** How many different cards of each set are owned (TCGdex set id -> count). */
export function useSetProgress(): Map<string, number> {
  const cards = useStore((s) => s.cards);
  const idx = useOwnedIndex();
  return useMemo(() => {
    const m = new Map<string, number>();
    for (const [id, o] of idx) {
      const setId = cards[id]?.setId;
      // A stamped print is not one more card of the set.
      if (o.qty > 0 && setId && !cards[id]?.origin) m.set(setId, (m.get(setId) ?? 0) + 1);
    }
    return m;
  }, [cards, idx]);
}

export type BinderItem = { card: Card; owned: number; want: number };

/** Cards of a collection (custom list or master set), sorted as configured. */
export function useBinderItems(list: UserList | undefined): { items: BinderItem[]; loading: boolean; error?: string } {
  const cards = useStore((s) => s.cards);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  const order = useSetOrder();
  const [setCardIds, setSetCardIds] = useState<string[] | null>(null);
  const [error, setError] = useState<string | undefined>();
  const master = list?.kind === 'master' && !!list.setId;

  useEffect(() => {
    if (!master || !list?.setId) return;
    let alive = true;
    setSetCardIds(null);
    getSet(list.setId)
      .then(async (set) => {
        const full = await Promise.all(set.cards.map((b) => cardFromBrief(b, set.name)));
        if (!alive) return;
        useStore.getState().upsertCards(full);
        setSetCardIds(full.map((c) => c.id));
        const cur = useStore.getState().lists.find((l) => l.id === list.id);
        if (cur && (cur.setTotal !== full.length || cur.setName !== set.name)) {
          useStore.getState().updateList(list.id, { setTotal: full.length, setName: set.name });
        }
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [master, list?.setId, list?.id]);

  const sort = list?.sort ?? (master ? 'number' : 'pokedex');
  const items = useMemo(() => {
    if (!list) return [];
    let ids: string[];
    if (master) ids = setCardIds ?? [];
    else ids = Object.keys(states).filter((id) => states[id].lists.includes(list.id));
    const out: BinderItem[] = [];
    for (const id of ids) {
      const card = cards[id];
      if (!card) continue;
      out.push({ card, owned: idx.get(id)?.qty ?? 0, want: states[id]?.want ?? 0 });
    }
    return sortCards(out, sort, order, list.order);
  }, [list, master, setCardIds, states, cards, idx, sort, order]);

  useEffect(() => {
    if (needsDetail(sort) && items.length) ensureDetails(items.map((i) => i.card));
  }, [sort, items]);

  return { items, loading: master && setCardIds === null && !error, error };
}

/** Quick progress for a collection without loading its set: [owned, total]. */
export function useListProgress(list: UserList): [number, number] {
  const cards = useStore((s) => s.cards);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  return useMemo(() => {
    if (list.kind === 'master' && list.setId) {
      let owned = 0;
      for (const [id, o] of idx) if (o.qty > 0 && cards[id]?.setId === list.setId) owned++;
      return [owned, list.setTotal ?? 0];
    }
    let owned = 0;
    let total = 0;
    for (const [id, st] of Object.entries(states)) {
      if (!st.lists.includes(list.id)) continue;
      total++;
      if ((idx.get(id)?.qty ?? 0) > 0) owned++;
    }
    return [owned, total];
  }, [list, cards, states, idx]);
}

export const binderLabel = (l: UserList) => {
  const pockets = l.pockets ?? 9;
  const cols = l.columns ?? 3;
  return `${cols}x${Math.max(1, Math.round(pockets / cols))}`;
};
