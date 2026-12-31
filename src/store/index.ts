import { createStore } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ShareItem } from '../navigation';
import { once } from '../lib/once';
import { useOnScreen } from './onScreen';
import { lazyStorage } from './storage';
import { addsNothing } from './cardMerge';
import { isAutomatic, withTradeBinder } from '../features/binders/tradeBinder';
import { baseId, foldPrints, ownedPrints, swapPrints, withPrintQty } from '../features/decks/deckPrints';
import { plainPrint } from '../features/cards/stamps';
import { isReady } from '../features/decks/deckState';
import { afterGain, savedAfterBuying, wantAfterGain } from '../features/collection/want';
import type { Card, CardState, Condition, Deck, DeckCard, Finish, Lang, Owned, Settings, UserList } from '../types';

export const DEFAULT_WANT_TEMPLATE =
  'Olá! Estou procurando estas cartas de Pokémon TCG:\n\n{lista}\n\nSe tiver alguma, me chama! 🙏';
export const DEFAULT_TRADE_TEMPLATE =
  'Olá! Tenho estas cartas de Pokémon TCG disponíveis para troca:\n\n{lista}\n\nSe interessar alguma, me chama! 🤝';

export const DEFAULT_SELL_TEMPLATE =
  'Olá! Estou vendendo estas cartas de Pokémon TCG:\n\n{lista}\n\nSe interessar alguma, me chama! 💬';

export const ownedKey = (cardId: string, lang: Lang) => `${cardId}|${lang}`;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export type PersistedData = {
  cards: Record<string, Card>;
  owned: Record<string, Owned>;
  states: Record<string, CardState>;
  lists: UserList[];
  decks: Deck[];
  settings: Settings;
};

type Actions = {
  upsertCards: (cards: Card[]) => void;
  /** `pulled`: the copy came out of a booster, so it is not one of those bought and on their way. */
  addOwned: (cardId: string, lang: Lang, delta: number, pulled?: boolean) => void;
  addTrade: (cardId: string, lang: Lang, delta: number) => void;
  setOffer: (cardId: string, lang: Lang, patch: { condition?: Condition; finish?: Finish; price?: number }) => void;
  setWant: (cardId: string, want: number) => void;
  addWant: (cardId: string, delta: number) => void;
  /** Copies bought and not here yet. Buying one takes it from the wanted count. */
  setComing: (cardId: string, coming: number) => void;
  /** Puts the wanted and bought counts of cards back as they were, to undo a copy that changed them. */
  putCounts: (counts: Record<string, Pick<CardState, 'want' | 'coming'>>) => void;
  toggleList: (cardId: string, listId: string, on?: boolean) => void;
  /** Puts many cards in a binder in one step: a list of hundreds must not write the collection once per card. */
  addManyToList: (listId: string, cardIds: string[]) => void;
  /** Save the pockets of a binder in this exact order; in a custom binder the cards left out leave it and new ones join. */
  arrangeList: (listId: string, order: string[]) => void;
  /** The card that sits in the pocket of `cardId` until the person has it; none takes it away. */
  setTemp: (listId: string, cardId: string, tempId?: string) => void;
  createList: (list: Omit<UserList, 'id'>) => string;
  updateList: (id: string, patch: Partial<Omit<UserList, 'id'>>) => void;
  deleteList: (id: string) => void;
  createDeck: (name: string, cards?: Deck['cards'], color?: string) => string;
  updateDeck: (id: string, patch: Partial<Omit<Deck, 'id' | 'createdAt'>>) => void;
  deleteDeck: (id: string) => void;
  setDeckQty: (deckId: string, cardId: string, qty: number) => void;
  /** In a deck, `qty` copies of the card `from` give their place to the print `to`. */
  swapInDeck: (deckId: string, from: string, to: string, qty: number) => void;
  setSettings: (patch: Partial<Settings>) => void;
  replaceAll: (data: PersistedData) => void;
};

export type Store = PersistedData & Actions;

const ensureState = (states: Record<string, CardState>, cardId: string): CardState =>
  states[cardId] ?? { want: 0, lists: [], addedAt: Date.now() };

export const initialData = (): PersistedData => ({
  cards: {},
  owned: {},
  states: {},
  lists: [
    { id: 'favoritos', name: 'Favoritos', color: '#E0528F', kind: 'custom', pockets: 9, columns: 3, sort: 'pokedex' },
    { id: 'dark', name: 'Dark', color: '#1F4E63', kind: 'custom', pockets: 12, columns: 4, sort: 'pokedex' },
  ],
  decks: [],
  settings: {
    theme: 'system',
    defaultLang: 'PT',
    whatsappWantTemplate: DEFAULT_WANT_TEMPLATE,
    whatsappTradeTemplate: DEFAULT_TRADE_TEMPLATE,
    whatsappSellTemplate: DEFAULT_SELL_TEMPLATE,
  },
});

const store = createStore<Store>()(
  persist(
    (set, get) => ({
      ...initialData(),

      upsertCards: (cards) =>
        set((s) => {
          let next: Record<string, Card> | null = null;
          for (const c of cards) {
            const prev = (next ?? s.cards)[c.id];
            // A card that says nothing new changes nothing: the screens that read the cards stay as they are.
            if (prev && addsNothing(prev, c)) continue;
            next ??= { ...s.cards };
            next[c.id] = prev ? { ...prev, ...stripUndefined(c), detailed: prev.detailed || c.detailed } : c;
          }
          return next ? { cards: next } : s;
        }),

      addOwned: (cardId, lang, delta, pulled) =>
        set((s) => {
          const key = ownedKey(cardId, lang);
          const prev = s.owned[key] ?? { cardId, lang, qty: 0, trade: 0 };
          const qty = Math.max(0, prev.qty + delta);
          const owned = { ...s.owned };
          if (qty === 0 && prev.trade === 0) delete owned[key];
          else owned[key] = { ...prev, qty, trade: Math.min(prev.trade, qty) };
          // Each copy gained is one that was on its way, or takes one from the wanted count.
          const states = (pulled ? wantAfterGain : afterGain)({ ...s.states, [cardId]: ensureState(s.states, cardId) }, s.cards, cardId, qty - prev.qty);
          return { owned, states };
        }),

      addTrade: (cardId, lang, delta) =>
        set((s) => {
          const key = ownedKey(cardId, lang);
          const prev = s.owned[key] ?? { cardId, lang, qty: 0, trade: 0 };
          const trade = Math.max(0, prev.trade + delta);
          // Marking for trade implies owning at least that many copies.
          const qty = Math.max(prev.qty, trade);
          const owned = { ...s.owned };
          if (qty === 0) delete owned[key];
          // Every copy is near mint unless said otherwise: cards go from the booster to the binder.
          else owned[key] = { ...prev, qty, trade, ...(trade > 0 && !prev.condition ? { condition: 'NM' as const } : null) };
          const states = { ...s.states, [cardId]: ensureState(s.states, cardId) };
          return { owned, states };
        }),

      setOffer: (cardId, lang, patch) =>
        set((s) => {
          const key = ownedKey(cardId, lang);
          const prev = s.owned[key];
          if (!prev) return s;
          return { owned: { ...s.owned, [key]: { ...prev, ...patch } } };
        }),

      setWant: (cardId, want) =>
        set((s) => ({
          states: { ...s.states, [cardId]: { ...ensureState(s.states, cardId), want: Math.max(0, want) } },
        })),

      addWant: (cardId, delta) => {
        const cur = get().states[cardId]?.want ?? 0;
        get().setWant(cardId, cur + delta);
      },

      setComing: (cardId, coming) =>
        set((s) => {
          const st = ensureState(s.states, cardId);
          const next = Math.max(0, coming);
          const bought = next - (st.coming ?? 0);
          const states = wantAfterGain({ ...s.states, [cardId]: { ...st, coming: next } }, s.cards, cardId, bought);
          const shareSaved = savedAfterBuying(s.settings.shareSaved, cardId, bought);
          return { states, ...(shareSaved === s.settings.shareSaved ? null : { settings: { ...s.settings, shareSaved } }) };
        }),

      putCounts: (counts) =>
        set((s) => {
          const states = { ...s.states };
          for (const [id, { want, coming }] of Object.entries(counts)) states[id] = { ...ensureState(states, id), want, coming };
          return { states };
        }),

      toggleList: (cardId, listId, on) =>
        set((s) => {
          const st = ensureState(s.states, cardId);
          const has = st.lists.includes(listId);
          const want = on ?? !has;
          const lists = want ? (has ? st.lists : [...st.lists, listId]) : st.lists.filter((l) => l !== listId);
          const userLists = s.lists.map((l) => {
            if (l.id !== listId) return l;
            // A card that leaves the binder takes its stand-in with it.
            const temps = !want && l.temps?.[cardId] ? withoutKey(l.temps, cardId) : l.temps;
            if (!l.order) return temps === l.temps ? l : { ...l, temps };
            const order = want ? (l.order.includes(cardId) ? l.order : [...l.order, cardId]) : l.order.filter((x) => x !== cardId);
            return { ...l, order, temps };
          });
          return { states: { ...s.states, [cardId]: { ...st, lists } }, lists: userLists };
        }),

      addManyToList: (listId, cardIds) =>
        set((s) => {
          const states = { ...s.states };
          const fresh: string[] = [];
          for (const id of new Set(cardIds)) {
            const st = ensureState(states, id);
            if (st.lists.includes(listId)) continue;
            states[id] = { ...st, lists: [...st.lists, listId] };
            fresh.push(id);
          }
          const lists = s.lists.map((l) => (l.id === listId && l.order ? { ...l, order: [...l.order, ...fresh.filter((id) => !l.order!.includes(id))] } : l));
          return { states, lists };
        }),

      arrangeList: (listId, order) =>
        set((s) => {
          const list = s.lists.find((l) => l.id === listId);
          if (!list) return s;
          const keep = new Set(order.filter((id) => !id.startsWith('blank:')));
          // The stand-ins of the pockets that are gone go with them.
          const temps = list.temps && !isAutomatic(list) ? Object.fromEntries(Object.entries(list.temps).filter(([id]) => keep.has(id))) : list.temps;
          const lists = s.lists.map((l) => (l.id === listId ? { ...l, sort: 'custom' as const, order, temps } : l));
          // A master set always shows the whole expansion, and the trade binder what is offered: only the order changes.
          if (isAutomatic(list)) return { lists };
          const states = { ...s.states };
          for (const [id, st] of Object.entries(states)) {
            if (st.lists.includes(listId) && !keep.has(id)) states[id] = { ...st, lists: st.lists.filter((l) => l !== listId) };
          }
          for (const id of keep) {
            const st = ensureState(states, id);
            if (!st.lists.includes(listId)) states[id] = { ...st, lists: [...st.lists, listId] };
          }
          return { lists, states };
        }),

      setTemp: (listId, cardId, tempId) =>
        set((s) => ({
          lists: s.lists.map((l) => {
            if (l.id !== listId) return l;
            const temps = tempId && tempId !== cardId ? { ...l.temps, [cardId]: tempId } : withoutKey(l.temps ?? {}, cardId);
            return { ...l, temps };
          }),
        })),

      createList: (list) => {
        const id = uid();
        set((s) => ({ lists: [...s.lists, { ...list, id }] }));
        return id;
      },

      updateList: (id, patch) => set((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),

      deleteList: (id) =>
        set((s) => {
          const states: Record<string, CardState> = {};
          for (const [k, v] of Object.entries(s.states)) states[k] = { ...v, lists: v.lists.filter((l) => l !== id) };
          return { lists: s.lists.filter((l) => l.id !== id), states };
        }),

      createDeck: (name, cards = [], color) => {
        const id = uid();
        const now = Date.now();
        set((s) => ({ ...withBases(s.cards, cards), decks: [...s.decks, { id, name, cards: foldPrints(cards), color, createdAt: now, updatedAt: now }] }));
        return id;
      },

      updateDeck: (id, patch) =>
        set((s) => ({
          ...withBases(s.cards, patch.cards),
          decks: s.decks.map((d) => {
            if (d.id !== id) return d;
            // The list of a ready deck is locked: it only changes once the deck is back in testing.
            const { cards, ...rest } = patch;
            const locked = isReady(d) && patch.built !== false;
            return { ...d, ...(cards && !locked ? { cards: foldPrints(cards) } : null), ...rest, updatedAt: Date.now() };
          }),
        })),

      deleteDeck: (id) => set((s) => ({ decks: s.decks.filter((d) => d.id !== id) })),

      setDeckQty: (deckId, cardId, qty) =>
        set((s) => {
          const owned = printsOwned(s);
          return {
            ...withBases(s.cards, [{ cardId, qty }]),
            decks: s.decks.map((d) => (d.id !== deckId || isReady(d) ? d : { ...d, cards: withPrintQty(d.cards, cardId, qty, owned), updatedAt: Date.now() })),
          };
        }),

      swapInDeck: (deckId, from, to, qty) =>
        set((s) => {
          const owned = printsOwned(s);
          return {
            ...withBases(s.cards, [{ cardId: to, qty }]),
            decks: s.decks.map((d) => {
              if (d.id !== deckId || isReady(d)) return d;
              const cards = swapPrints(d.cards, from, to, qty, owned);
              if (cards === d.cards) return d;
              const [was, now] = [baseId(from), baseId(to)];
              const gone = !cards.some((c) => c.cardId === was);
              return { ...d, cards, coverCardId: gone && d.coverCardId === was ? now : d.coverCardId, coverCardId2: gone && d.coverCardId2 === was ? now : d.coverCardId2, updatedAt: Date.now() };
            }),
          };
        }),

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      replaceAll: (data) => set(() => withTradeBinder({ ...initialData(), ...data })),
    }),
    {
      name: 'pokedeck-store-v1',
      // The cards worth keeping are picked when the file is written, not at every change.
      storage: lazyStorage<PersistedData>((s) => ({ ...s, cards: keptCards(s) })),
      partialize: (s): PersistedData => ({
        cards: s.cards,
        owned: s.owned,
        states: s.states,
        lists: s.lists,
        decks: s.decks,
        settings: s.settings,
      }),
    },
  ),
);

/** The collection, for components (a screen out of sight waits, see ./onScreen) and, by `getState`, for everything else. */
export const useStore = Object.assign(<T>(selector: (s: Store) => T): T => useOnScreen(store, selector), store);

/**
 * The cards worth writing to the phone: the ones the person has, wants, or put in a binder or a
 * deck. Every card that passed on the screen is in memory too, and writing them all made each
 * save bigger for nothing; those come back from the card database when they are needed.
 */
export function keptCards(s: PersistedData): Record<string, Card> {
  const ids = new Set<string>(Object.keys(s.states));
  for (const o of Object.values(s.owned)) ids.add(o.cardId);
  for (const d of s.decks) {
    for (const c of d.cards) for (const id of [c.cardId, ...Object.keys(c.prints ?? {})]) ids.add(id);
    if (d.coverCardId) ids.add(d.coverCardId);
    if (d.coverCardId2) ids.add(d.coverCardId2);
  }
  for (const l of s.lists) {
    for (const id of l.order ?? []) ids.add(id);
    for (const id of Object.values(l.temps ?? {})) ids.add(id);
    if (l.coverCardId) ids.add(l.coverCardId);
  }
  const out: Record<string, Card> = {};
  for (const id of ids) {
    const card = s.cards[id];
    if (!card) continue;
    out[id] = card;
    // A stamped print is drawn from the card it reproduces.
    const origin = card.origin ? s.cards[card.origin] : undefined;
    if (origin) out[origin.id] = origin;
  }
  return out;
}

/** A line of a deck is the card itself, so a print put in one brings the card it is of when that is not known yet. */
function withBases(cards: Record<string, Card>, lines: DeckCard[] = []): { cards: Record<string, Card> } {
  const more = lines.flatMap((l) => (cards[l.cardId]?.origin && !cards[baseId(l.cardId)] ? [plainPrint(cards[l.cardId])] : []));
  return { cards: more.length ? { ...cards, ...Object.fromEntries(more.map((c) => [c.id, c])) } : cards };
}

const printsOwned = (s: Pick<PersistedData, 'owned' | 'cards'>) => ownedPrints(Object.values(s.owned).map((o) => [o.cardId, o]), s.cards);

function withoutKey<T>(o: Record<string, T>, key: string): Record<string, T> {
  const out = { ...o };
  delete out[key];
  return out;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  return out;
}

/** Total owned copies of a card across languages. */
export function ownedCount(owned: Record<string, Owned>, cardId: string): number {
  let n = 0;
  for (const o of Object.values(owned)) if (o.cardId === cardId) n += o.qty;
  return n;
}

/** One share entry per card and language offered for trade or sale. */
export function offerItems(owned: Record<string, Owned>, cardIds?: Set<string>): ShareItem[] {
  return Object.values(owned)
    .filter((o) => o.trade > 0 && (!cardIds || cardIds.has(o.cardId)))
    .map((o) => ({ cardId: o.cardId, qty: o.trade, lang: o.lang, condition: o.condition, finish: o.finish, price: o.price }));
}

export function tradeCount(owned: Record<string, Owned>, cardId: string): number {
  let n = 0;
  for (const o of Object.values(owned)) if (o.cardId === cardId) n += o.trade;
  return n;
}

/** Owned copies indexed by card id (sum across languages). */
export const ownedIndex = once((owned: Record<string, Owned>): Map<string, { qty: number; trade: number; langs: Set<Lang> }> => {
  const m = new Map<string, { qty: number; trade: number; langs: Set<Lang> }>();
  for (const o of Object.values(owned)) {
    const cur = m.get(o.cardId) ?? { qty: 0, trade: 0, langs: new Set<Lang>() };
    cur.qty += o.qty;
    cur.trade += o.trade;
    if (o.qty > 0) cur.langs.add(o.lang);
    m.set(o.cardId, cur);
  }
  return m;
});
