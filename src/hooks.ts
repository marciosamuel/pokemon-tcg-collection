import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { ownedIndex, useStore } from './store';
import { cardFromBrief, getSet, listSets, setOrder as loadSetOrder, type SetBrief } from './api/tcgdex';
import type { Card, UserList, ViewKey } from './types';
import { ensureDetails } from './utils/details';
import { needsDetail, sortCards } from './utils/sort';

export function useGridWidth(columns = 3, padding = 20, gap = 12) {
  const { width } = useWindowDimensions();
  return Math.floor((width - padding * 2 - gap * (columns - 1)) / columns);
}

export function useOwnedIndex() {
  const owned = useStore((s) => s.owned);
  return useMemo(() => ownedIndex(owned), [owned]);
}

export type Filters = {
  langs: string[];
  sets: string[];
  categories: string[];
  marks: string[];
};

export const emptyFilters: Filters = { langs: [], sets: [], categories: [], marks: [] };

export type ViewItem = { card: Card; owned: number; trade: number; want: number; langs: string[] };

/** Cards for a collection view (all / have / want / trade / user list) with filters and text query. */
export function useViewItems(view: ViewKey, query: string, filters: Filters): ViewItem[] {
  const cards = useStore((s) => s.cards);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    const codeQ = q.match(/^([a-z0-9-]{2,6})\s+0*(\w+)$/i);
    const items: ViewItem[] = [];
    const ids = new Set<string>([...Object.keys(states), ...idx.keys()]);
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
      if (filters.categories.length && !filters.categories.includes(card.category ?? '')) continue;
      if (filters.marks.length && !filters.marks.includes(card.regulationMark ?? '')) continue;
      if (q) {
        if (codeQ) {
          const [, c, n] = codeQ;
          const matchCode = card.setCode.toLowerCase() === c.toLowerCase() && card.number.replace(/^0+/, '').toLowerCase() === n.toLowerCase();
          if (!matchCode && !card.name.toLowerCase().includes(q)) continue;
        } else if (!card.name.toLowerCase().includes(q) && !card.setCode.toLowerCase().includes(q)) continue;
      }
      items.push(item);
    }
    items.sort((a, b) => a.card.name.localeCompare(b.card.name) || a.card.setCode.localeCompare(b.card.setCode));
    return items;
  }, [cards, states, idx, view, query, filters]);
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
      if (o.qty > 0 && setId) m.set(setId, (m.get(setId) ?? 0) + 1);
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
