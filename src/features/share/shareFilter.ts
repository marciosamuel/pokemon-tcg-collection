import type { Card, CardState, Deck, UserList } from '../../types';
import { countCardFilters, noCardFilters, passes, type CardFilters } from '../cards/cardFilters';
import { fold } from '../../lib/text';

/** What narrows a list before it is sent: where the cards are for, which Pokémon, which expansion, and what the card is. */
export type ShareFilter = {
  /** Ids of decks and of binders: a card goes when any one of them has it. */
  decks: string[];
  lists: string[];
  /** Pokémon, by the keys of `speciesOf`. */
  pokemon: string[];
  /** Expansions, by set id. */
  sets: string[];
  card: CardFilters;
};

export const noShareFilter: ShareFilter = { decks: [], lists: [], pokemon: [], sets: [], card: noCardFilters };

export const countShareFilter = (f: ShareFilter): number => f.decks.length + f.lists.length + f.pokemon.length + f.sets.length + countCardFilters(f.card);

/** "Mega Feraligatr ex", "Dark Feraligatr" and "Feraligatr δ" are all Feraligatr. */
export function speciesName(name: string): string {
  const bare = name
    .replace(/^.*?['’]s\s+/, '')
    .replace(/^((Mega|M|Dark|Light|Shining|Radiant|Alolan|Galarian|Hisuian|Paldean)\s+)+/, '')
    .replace(/([\s-]+(ex|GX|VMAX|VSTAR|V-UNION|V|BREAK|LEGEND|LV\.X|δ|Star|☆|★))+$/i, '')
    .trim();
  return bare || name;
}

/** The Pokémon a card is of. Nothing for a Trainer, an Energy, or a card whose details were not read yet. */
export function speciesOf(card: Card): { key: string; name: string } | undefined {
  if (card.category !== 'Pokemon') return undefined;
  const name = speciesName(card.name);
  return { key: fold(name), name };
}

type Places = { decks: Deck[]; lists: UserList[]; states: Record<string, CardState>; cards: Record<string, Card> };

/** Tells whether a deck lists a card: the same card in any finish, or any print of a Trainer or an Energy, which plays the same. */
export function inDeck(deck: Pick<Deck, 'cards'>, cards: Record<string, Card>): (card: Card) => boolean {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const { cardId, qty } of deck.cards) {
    if (qty <= 0) continue;
    const card = cards[cardId];
    ids.add(card?.origin ?? cardId);
    if (card?.category && card.category !== 'Pokemon') names.add(card.name);
  }
  return (card) => ids.has(card.origin ?? card.id) || names.has(card.name);
}

/** Tells whether a card belongs to a binder: put in it by hand, or part of the expansion of a master set. */
export function inBinder(list: Pick<UserList, 'id' | 'kind' | 'setId'>, states: Record<string, CardState>): (card: Card) => boolean {
  // Every card of a trade or sale list is in the trade binder: it would narrow nothing.
  if (list.kind === 'trade') return () => false;
  if (list.kind === 'master' && list.setId) return (card) => card.setId === list.setId;
  return (card) => !!states[card.id]?.lists.includes(list.id) || (!!card.origin && !!states[card.origin]?.lists.includes(list.id));
}

export type Choice = { key: string; label: string; count: number; color?: string };

/** The decks, binders, Pokémon and expansions the cards of a list have, each with how many of them. */
export function shareChoices(list: Card[], { decks, lists, states, cards }: Places): { decks: Choice[]; lists: Choice[]; pokemon: Choice[]; sets: Choice[] } {
  const count = (test: (c: Card) => boolean) => list.reduce((a, c) => a + (test(c) ? 1 : 0), 0);
  const tally = (of: (c: Card) => { key: string; label: string } | undefined): Choice[] => {
    const found = new Map<string, Choice>();
    for (const c of list) {
      const it = of(c);
      if (!it) continue;
      const cur = found.get(it.key);
      if (cur) cur.count++;
      else found.set(it.key, { ...it, count: 1 });
    }
    return Array.from(found.values()).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
  };
  return {
    decks: decks.map((d) => ({ key: d.id, label: d.name, color: d.color, count: count(inDeck(d, cards)) })).filter((x) => x.count),
    lists: lists.map((l) => ({ key: l.id, label: l.name, color: l.color, count: count(inBinder(l, states)) })).filter((x) => x.count),
    pokemon: tally((c) => {
      const s = speciesOf(c);
      return s && { key: s.key, label: s.name };
    }),
    sets: tally((c) => ({ key: c.setId, label: c.setCode || c.setName || c.setId })),
  };
}

/**
 * The test a filter stands for. Decks and binders are one question ("where is it for?"), so any of
 * the chosen ones will do; the other groups each have to agree. `undefined` when the details of the
 * card are still to be read.
 */
export function shareTest(f: ShareFilter, { decks, lists, states, cards }: Places): (card: Card) => boolean | undefined {
  const places = [...decks.filter((d) => f.decks.includes(d.id)).map((d) => inDeck(d, cards)), ...lists.filter((l) => f.lists.includes(l.id)).map((l) => inBinder(l, states))];
  const placed = f.decks.length + f.lists.length > 0;
  const narrowed = countCardFilters(f.card) > 0;
  return (card) => {
    if (placed && !places.some((has) => has(card))) return false;
    if (f.sets.length && !f.sets.includes(card.setId)) return false;
    let unknown = false;
    if (f.pokemon.length) {
      const s = speciesOf(card);
      if (s ? !f.pokemon.includes(s.key) : card.category || card.detailed) return false;
      if (!s) unknown = true;
    }
    if (narrowed) {
      const ok = passes(card, f.card);
      if (ok === false) return false;
      if (ok === undefined) unknown = true;
    }
    return unknown ? undefined : true;
  };
}
