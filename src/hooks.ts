import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { ownedIndex, useStore } from './store';
import { cardLangOf, useLocal } from './data/local';
import { samePrints } from './data/samePrints';
import { cardFromBrief, getSet, listSets, normName, setOrder as loadSetOrder, type SetBrief } from './data/tcgdex';
import type { Card, CardState, Deck, Layout, LayoutKey, UserList, ViewKey } from './types';
import { countCardFilters, isBasicEnergy, noCardFilters, passes, type CardFilters } from './features/cards/cardFilters';
import { coverWithComing, coverWithOtherPrints, deckNeeds, type DeckNeed } from './features/decks/deckNeeds';
import { isTradeBinder } from './features/binders/tradeBinder';
import { energyNameIn } from './lib/energyNames';
import { count } from './lib/format';
import { ownedPrints } from './features/decks/deckPrints';
import { deckCounts, deckUsage } from './features/decks/deckState';
import { ensureDetails } from './features/cards/details';
import { needsDetail, sortCards } from './features/cards/sort';
import { once } from './lib/once';
import { byText, fold, hasText } from './lib/text';

/**
 * A function that is always the same one and always runs the newest `fn`. For handlers given to
 * memoized cells: the cell is not drawn again, and its tap still sees the screen as it is now.
 */
export function useStable<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args: A) => ref.current(...args), []);
}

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
  return ownedIndex(useStore((s) => s.owned));
}

/**
 * What the person has of each card to play with: a foil, reverse foil or stamped print (Prize
 * Pack) plays as the card it is a print of, so its copies count for that card too.
 */
export const playPool = once((idx: Map<string, { qty: number; trade: number }>, cards: Record<string, Card>): Map<string, { qty: number; trade: number }> => {
  const pool = new Map<string, { qty: number; trade: number }>(idx);
  for (const [id, o] of idx) {
    const origin = cards[id]?.origin;
    if (!origin) continue;
    const base = pool.get(origin);
    pool.set(origin, { qty: (base?.qty ?? 0) + o.qty, trade: (base?.trade ?? 0) + o.trade });
  }
  return pool;
});

export function usePlayPool() {
  const idx = useOwnedIndex();
  const cards = useStore((s) => s.cards);
  return playPool(idx, cards);
}

/** Copies bought and on their way, by print and by the card each print plays as. */
const comingOf = once((states: Record<string, CardState>, cards: Record<string, Card>) => {
  const byPrint = new Map<string, number>();
  const byCard = new Map<string, number>();
  for (const [id, st] of Object.entries(states)) {
    if (!st.coming) continue;
    byPrint.set(id, st.coming);
    const base = cards[id]?.origin ?? id;
    byCard.set(base, (byCard.get(base) ?? 0) + st.coming);
  }
  return { byPrint, byCard };
});

export function useComing() {
  const states = useStore((s) => s.states);
  return comingOf(states, useStore((s) => s.cards));
}

const printsOf = once(ownedPrints);
/** Copies the person has of each card by print, to show the copies of a deck as they are. */
export function useOwnedPrintCounts() {
  const idx = useOwnedIndex();
  return printsOf(idx, useStore((s) => s.cards));
}

export { deckUsage, type DeckUse } from './features/decks/deckState';

const countsOf = once(deckCounts);
const usageOf = once((decks: Deck[], pool: ReturnType<typeof playPool>, cards: Record<string, Card>) => deckUsage(decks, pool, (id) => isBasicEnergy(cards[id])));

/** Copies of each card in use in the decks, for the mark over the card pictures. */
export function useDeckCounts() {
  const decks = useStore((s) => s.decks);
  return countsOf(decks);
}

export function useDeckUsage() {
  const decks = useStore((s) => s.decks);
  const pool = usePlayPool();
  const cards = useStore((s) => s.cards);
  return usageOf(decks, pool, cards);
}

/**
 * For each of the cards given, the other prints of it that the person has or bought (a foil or
 * stamped copy counts as the card it is a print of). Empty until the cards were compared.
 */
export function useOwnedPrints(list: Card[]): Record<string, Card[]> {
  const pool = usePlayPool();
  const coming = useComing().byCard;
  const [alts, setAlts] = useState<Record<string, Card[]>>({});
  const listKey = list.map((c) => `${c.id}:${c.category ?? ''}`).join(',');
  const ownedKey = useMemo(
    () =>
      Array.from(new Set([...Array.from(pool).flatMap(([id, o]) => (o.qty > 0 ? [id] : [])), ...coming.keys()]))
        .sort()
        .join(','),
    [pool, coming],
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
  const coming = useComing().byCard;
  const picked = useMemo(() => decks.filter((d) => !off?.includes(d.id)), [decks, off]);
  const plain = useMemo(() => deckNeeds(picked, pool, (id) => isBasicEnergy(cards[id])), [picked, pool, cards]);
  const lacking = useMemo(() => plain.filter((r) => r.missing > 0).map((r) => cards[r.cardId]).filter((c): c is Card => !!c), [plain, cards]);
  const alts = useOwnedPrints(lacking);
  const rows = useMemo(() => {
    const same = Object.fromEntries(Object.entries(alts).map(([id, prints]) => [id, prints.map((c) => c.id)]));
    return coverWithComing(coverWithOtherPrints(plain, same, pool), coming, same);
  }, [plain, alts, pool, coming]);
  return { rows, picked };
}

export type Filters = CardFilters & {
  langs: string[];
  sets: string[];
  marks: string[];
};

export const emptyFilters: Filters = { ...noCardFilters, langs: [], sets: [], marks: [] };

export type ViewItem = { card: Card; owned: number; trade: number; want: number; coming: number; langs: string[] };

/** Every card with a copy, a wish or a list, in order: sorted once per change of the collection and shared by every view. */
const collectionItems = once((cards: Record<string, Card>, states: Record<string, CardState>, idx: ReturnType<typeof ownedIndex>): ViewItem[] => {
  const items: ViewItem[] = [];
  for (const id of new Set<string>([...Object.keys(states), ...idx.keys()])) {
    const card = cards[id];
    if (!card) continue;
    const o = idx.get(id);
    items.push({ card, owned: o?.qty ?? 0, trade: o?.trade ?? 0, want: states[id]?.want ?? 0, coming: states[id]?.coming ?? 0, langs: o ? Array.from(o.langs) : [] });
  }
  return items.sort((a, b) => byText(a.card.name, b.card.name) || byText(a.card.setCode, b.card.setCode));
});

/** Cards for a collection view (all / have / want / trade / user list) with filters and text query. */
export function useViewItems(view: ViewKey, query: string, filters: Filters): ViewItem[] {
  const cards = useStore((s) => s.cards);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  // Names in the language of the screen, so a search in Portuguese finds the card too.
  const lang = useStore((s) => cardLangOf(s.settings));
  // Names arrive set by set while the screen fills: without a search they change nothing here.
  const searching = !!query.trim();
  const local = useLocal((s) => (searching ? s.names[lang] : undefined));
  const book = useLocal((s) => (searching ? s.book[lang] : undefined));
  return useMemo(() => {
    const q = fold(query.trim());
    // Without accents and capitals: "pocao" finds "Poção", and "pokemon" finds "Pokémon".
    const named = (card: Card) => fold(card.name).includes(q) || hasText(local?.[card.id], q) || hasText(book?.[normName(card.name)], q) || hasText(energyNameIn(lang, card.name), q);
    const codeQ = q.match(/^([a-z0-9-]{2,6})\s+0*(\w+)$/i);
    const items: ViewItem[] = [];
    const narrowed = countCardFilters(filters) > 0;
    for (const item of collectionItems(cards, states, idx)) {
      const card = item.card;
      const st = states[card.id];
      if (view === 'have' && !item.owned) continue;
      if (view === 'want' && !item.want) continue;
      if (view === 'trade' && !item.trade) continue;
      if (view.startsWith('list:') && !st?.lists.includes(view.slice(5))) continue;
      if (view === 'all' && !item.owned && !item.want && !item.coming && !st?.lists.length) continue;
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
    return items;
  }, [cards, states, idx, view, query, filters, lang, local, book]);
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

/** `owned`: in the trade binder, the copies offered. */
export type BinderItem = { card: Card; owned: number; want: number; coming?: number };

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
    const trade = isTradeBinder(list);
    if (master) ids = setCardIds ?? [];
    else if (trade) ids = Array.from(idx).flatMap(([id, o]) => (o.trade > 0 ? [id] : []));
    else ids = Object.keys(states).filter((id) => states[id].lists.includes(list.id));
    const out: BinderItem[] = [];
    for (const id of ids) {
      const card = cards[id];
      if (!card) continue;
      out.push({ card, owned: (trade ? idx.get(id)?.trade : idx.get(id)?.qty) ?? 0, want: states[id]?.want ?? 0, coming: states[id]?.coming });
    }
    return sortCards(out, sort, order, list.order);
  }, [list, master, setCardIds, states, cards, idx, sort, order]);

  useEffect(() => {
    if (needsDetail(sort) && items.length) ensureDetails(items.map((i) => i.card));
  }, [sort, items]);

  return { items, loading: master && setCardIds === null && !error, error };
}

/** Different prints owned of each set, for the master sets. */
const ownedBySet = once((idx: ReturnType<typeof ownedIndex>, cards: Record<string, Card>) => {
  const out = new Map<string, number>();
  for (const [id, o] of idx) {
    const setId = cards[id]?.setId;
    if (o.qty > 0 && setId) out.set(setId, (out.get(setId) ?? 0) + 1);
  }
  return out;
});

/** Owned and total cards of every custom binder, in one pass over the collection. */
const customProgress = once((states: Record<string, CardState>, idx: ReturnType<typeof ownedIndex>) => {
  const out = new Map<string, [number, number]>();
  for (const id of Object.keys(states)) {
    const has = (idx.get(id)?.qty ?? 0) > 0 ? 1 : 0;
    // A binder counts a card once, even if it was put in it twice.
    for (const list of new Set(states[id].lists)) {
      const cur = out.get(list) ?? [0, 0];
      out.set(list, [cur[0] + has, cur[1] + 1]);
    }
  }
  return out;
});

/** Different cards with copies for trade or sale. */
const offeredCards = once((idx: ReturnType<typeof ownedIndex>) => {
  let n = 0;
  for (const o of idx.values()) if (o.trade > 0) n++;
  return n;
});

/** Quick progress for a collection without loading its set: [owned, total]. */
export function useListProgress(list: UserList): [number, number] {
  const cards = useStore((s) => s.cards);
  const states = useStore((s) => s.states);
  const idx = useOwnedIndex();
  if (isTradeBinder(list)) return [offeredCards(idx), offeredCards(idx)];
  return list.kind === 'master' && list.setId ? [ownedBySet(idx, cards).get(list.setId) ?? 0, list.setTotal ?? 0] : customProgress(states, idx).get(list.id) ?? [0, 0];
}

/** "12 de 40"; the trade binder has nothing missing, so it only says how many cards it has. */
export const binderProgress = (l: UserList, owned: number, total: number) => (isTradeBinder(l) ? count(total, 'carta', 'cartas') : `${owned} de ${total}`);

export const binderLabel = (l: UserList) => {
  const pockets = l.pockets ?? 9;
  const cols = l.columns ?? 3;
  return `${cols}x${Math.max(1, Math.round(pockets / cols))}`;
};
