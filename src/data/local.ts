import { useCallback, useEffect } from 'react';
import { create } from 'zustand';
import { LOCAL_PRINTS, localNameBook, localSeries, localSet, localSets, normName } from './tcgdex';
import { energyNameIn } from '../lib/energyNames';
import { useStore } from '../store';
import type { Card, Settings } from '../types';

/**
 * Language the cards are shown in. The collection keeps the English data of every card (the lists
 * for TCG Live need it); this only changes the name, the text, the picture and the set name on screen.
 */
export const cardLangOf = (s: Settings): string => s.cardLang ?? (LOCAL_PRINTS[s.defaultLang] ? s.defaultLang : 'EN');
export const useCardLang = () => useStore((s) => cardLangOf(s.settings));

type Named = Pick<Card, 'id' | 'name' | 'setId'> & Partial<Pick<Card, 'db' | 'setName' | 'origin'>>;
/** Names go by the id of the card in the database, which a stamped print borrows from its original. */
const nameId = (card: Named) => card.origin ?? card.id;
type LocalState = {
  /** Card names by language and card id. */
  names: Record<string, Record<string, string>>;
  /** Set names by language and set id. */
  sets: Record<string, Record<string, string>>;
  /** Series names by language and series id. */
  series: Record<string, Record<string, string>>;
  /** Card names by language and English name, for the cards of sets that were not put into the language. */
  book: Record<string, Record<string, string>>;
};

export const useLocal = create<LocalState>(() => ({ names: {}, sets: {}, series: {}, book: {} }));
const asked = new Set<string>();

/** Loads the names by English name, once per language. */
function ensureBook(lang: string) {
  const key = `${lang}:book`;
  if (lang === 'EN' || asked.has(key)) return;
  asked.add(key);
  localNameBook(lang)
    .then((book) => useLocal.setState((s) => ({ book: { ...s.book, [lang]: book } })))
    .catch(() => asked.delete(key));
}

/** The name of a card in a language: the one of its own print, or the one its other prints carry. */
const nameIn = (lang: string, names: Record<string, string> | undefined, book: Record<string, string> | undefined, card: Named): string | undefined => {
  // The database and the store name the Energy cards in different ways; the person goes by the store.
  const energy = energyNameIn(lang, card.name);
  if (energy) return energy;
  const own = names?.[nameId(card)];
  // A set can be in the language with some names left in English: those go by the other prints too.
  return own && own !== card.name ? own : (book?.[normName(card.name)] ?? own);
};

/** Gathers what arrives close together, so the screens that show names draw once and not once per set. */
const GATHER = 150;
let arrived: ((s: LocalState) => LocalState)[] = [];
function gather(change: (s: LocalState) => LocalState) {
  arrived.push(change);
  if (arrived.length > 1) return;
  setTimeout(() => {
    const changes = arrived;
    arrived = [];
    useLocal.setState((s) => changes.reduce((next, apply) => apply(next), s));
  }, GATHER);
}

/** Loads the names of the cards of these sets, once per set and language. */
export function ensureLocalNames(lang: string, setIds: Iterable<string>) {
  if (lang === 'EN') return;
  ensureBook(lang);
  for (const setId of new Set(setIds)) {
    const key = `${lang}:${setId}`;
    if (asked.has(key)) continue;
    asked.add(key);
    localSet(setId, lang)
      .then((set) => {
        if (!set?.cards?.length) return;
        const add = Object.fromEntries(set.cards.filter((c) => c.name).map((c) => [c.id, c.name]));
        gather((s) => ({
          ...s,
          names: { ...s.names, [lang]: { ...s.names[lang], ...add } },
          sets: set.name ? { ...s.sets, [lang]: { ...s.sets[lang], [setId]: set.name } } : s.sets,
        }));
      })
      .catch(() => asked.delete(key));
  }
}

/** Loads the names of every set, once per language. */
export function ensureLocalSets(lang: string) {
  if (lang === 'EN' || asked.has(`${lang}:*`)) return;
  asked.add(`${lang}:*`);
  localSets(lang)
    .then((sets) => {
      if (!sets?.length) return;
      const add = Object.fromEntries(sets.filter((x) => x.name).map((x) => [x.id, x.name]));
      useLocal.setState((s) => ({ sets: { ...s.sets, [lang]: { ...add, ...s.sets[lang] } } }));
    })
    .catch(() => asked.delete(`${lang}:*`));
}

const isLocal = (card: Pick<Named, 'db'>, lang: string) => lang !== 'EN' && !card.db;

/** Name of a card in the language of the screen, outside React (toasts, menus, shared text). */
export function localName(card: Named): string {
  const lang = cardLangOf(useStore.getState().settings);
  if (!isLocal(card, lang)) return card.name;
  ensureLocalNames(lang, [card.setId]);
  return nameIn(lang, useLocal.getState().names[lang], useLocal.getState().book[lang], card) ?? card.name;
}

/** Name of the set of a card, or of a set itself, in the language of the screen, outside React. */
export function localSetName(setId: string, fallback?: string): string | undefined {
  const lang = cardLangOf(useStore.getState().settings);
  return (lang !== 'EN' ? useLocal.getState().sets[lang]?.[setId] : undefined) ?? fallback;
}

/** Name of one card in the language of the screen. */
export function useLocalName(card: Named): string {
  const lang = useCardLang();
  const on = isLocal(card, lang);
  const name = useLocal((s) => (on ? nameIn(lang, s.names[lang], s.book[lang], card) : undefined));
  useEffect(() => {
    if (on) ensureLocalNames(lang, [card.setId]);
  }, [on, lang, card.setId]);
  return name ?? card.name;
}

/**
 * For a screen that lists many cards: `name(card)` and `setName(id, fallback)` in the language of
 * the screen. The screen draws again as the names arrive.
 */
export function useLocalNames(cards?: Named[]) {
  const lang = useCardLang();
  const names = useLocal((s) => s.names[lang]);
  const book = useLocal((s) => s.book[lang]);
  const sets = useLocal((s) => s.sets[lang]);
  const ids = cards ? Array.from(new Set(cards.filter((c) => !c.db).map((c) => c.setId))).sort().join(',') : '';
  useEffect(() => {
    ensureLocalSets(lang);
    if (ids) ensureLocalNames(lang, ids.split(','));
  }, [lang, ids]);
  return {
    lang,
    /** The names loaded so far; a new object each time more arrive. */
    names,
    name: (card: Named) => {
      if (!isLocal(card, lang)) return card.name;
      // Asking is cheap and happens once per set; the answer arrives later and draws the screen again.
      if (!names?.[nameId(card)]) ensureLocalNames(lang, [card.setId]);
      return nameIn(lang, names, book, card) ?? card.name;
    },
    setName: (setId: string, fallback?: string) => (lang !== 'EN' ? sets?.[setId] : undefined) ?? fallback,
  };
}

/** Names of the series in the language of the screen, for the list of series. */
export function useLocalSerieNames() {
  const lang = useCardLang();
  const series = useLocal((s) => s.series[lang]);
  useEffect(() => {
    const key = `${lang}:series`;
    if (lang === 'EN' || asked.has(key)) return;
    asked.add(key);
    localSeries(lang)
      .then((list) => {
        if (!Array.isArray(list) || !list.length) return;
        const add = Object.fromEntries(list.filter((x) => x.name).map((x) => [x.id, x.name]));
        useLocal.setState((s) => ({ series: { ...s.series, [lang]: add } }));
      })
      .catch(() => asked.delete(key));
  }, [lang]);
  return useCallback((serieId: string, fallback: string) => (lang !== 'EN' ? series?.[serieId] : undefined) ?? fallback, [lang, series]);
}

/** Names of the sets in the language of the screen, for lists of sets. */
export function useLocalSetNames() {
  const lang = useCardLang();
  const sets = useLocal((s) => s.sets[lang]);
  useEffect(() => ensureLocalSets(lang), [lang]);
  return useCallback((setId: string, fallback: string) => (lang !== 'EN' ? sets?.[setId] : undefined) ?? fallback, [lang, sets]);
}
