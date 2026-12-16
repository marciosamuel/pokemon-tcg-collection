import { LEGAL_MARKS } from '../api/setCodes';
import type { Card } from '../types';

/** What a search can be narrowed by, the way the deck builder of TCG Live does it. */
export type CardFilters = {
  /** Pokemon, Trainer, Energy. */
  categories: string[];
  /** Type of the Pokémon itself. */
  types: string[];
  /** Energy its attacks ask for. */
  costs: string[];
  /** Basic, Stage1, Stage2. */
  stages: string[];
  mega: boolean;
  ex: boolean;
  /** Only cards legal in Standard. */
  standard: boolean;
};

export const noCardFilters: CardFilters = { categories: [], types: [], costs: [], stages: [], mega: false, ex: false, standard: false };

export const CATEGORIES: [string, string][] = [
  ['Pokemon', 'Pokémon'],
  ['Trainer', 'Treinador'],
  ['Energy', 'Energia'],
];

export const STAGES: [string, string][] = [
  ['Basic', 'Básico'],
  ['Stage1', 'Estágio 1'],
  ['Stage2', 'Estágio 2'],
];

export const countCardFilters = (f: CardFilters): number =>
  f.categories.length + f.types.length + f.costs.length + f.stages.length + (f.mega ? 1 : 0) + (f.ex ? 1 : 0) + (f.standard ? 1 : 0);

/** "Mega Absol ex" and, in the old sets, "M Charizard-EX". */
export const isMega = (name: string): boolean => /^(Mega|M) /.test(name);
/** "Umbreon ex" and, in the old sets, "Mewtwo-EX". */
export const isEx = (name: string): boolean => /[ -]ex$/i.test(name);

/** "Stage 1", "stage1" and "Stage1" are the same stage. */
const stageKey = (stage?: string): string => (stage ?? '').replace(/\s+/g, '').toLowerCase();

/** Filters that only a Pokémon can pass. */
const pokemonOnly = (f: CardFilters): boolean => f.types.length > 0 || f.costs.length > 0 || f.stages.length > 0 || f.mega || f.ex;

const BASIC_ENERGY = /^(Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal) Energy$/;

/** Legal in Standard: a regulation mark of the format, or a basic Energy, which never leaves it. */
export const inStandard = (card: Card): boolean =>
  (!!card.regulationMark && LEGAL_MARKS.includes(card.regulationMark)) || (card.category === 'Energy' && card.energyType !== 'Special' && BASIC_ENERGY.test(card.name));

/**
 * Whether a card passes the filters. `undefined` when it cannot be told yet: the card came from a
 * list of the database, which only carries name and number, and its details were not read.
 */
export function passes(card: Card, f: CardFilters): boolean | undefined {
  // The name tells these two without any detail.
  if (f.mega && !isMega(card.name)) return false;
  if (f.ex && !isEx(card.name)) return false;
  const detailed = !!card.detailed;
  let unknown = false;
  const category = card.category;
  if (f.categories.length || pokemonOnly(f)) {
    if (category) {
      if (f.categories.length && !f.categories.includes(category)) return false;
      if (pokemonOnly(f) && category !== 'Pokemon') return false;
    } else if (detailed) return false;
    else unknown = true;
  }
  if (f.types.length) {
    if (card.types) {
      if (!card.types.some((t) => f.types.includes(t))) return false;
    } else if (detailed) return false;
    else unknown = true;
  }
  if (f.stages.length) {
    if (card.stage) {
      if (!f.stages.some((s) => stageKey(s) === stageKey(card.stage))) return false;
    } else if (detailed) return false;
    else unknown = true;
  }
  if (f.standard) {
    if (detailed || card.regulationMark) {
      if (!inStandard(card)) return false;
    } else unknown = true;
  }
  if (f.costs.length) {
    // Cards saved before the app kept the attack costs are read again.
    if (card.costs) {
      if (!card.costs.some((t) => f.costs.includes(t))) return false;
    } else unknown = true;
  }
  return unknown ? undefined : true;
}

/** True when the details of the card have to be read before `passes` can answer. */
export const needsReading = (card: Card, f: CardFilters): boolean => passes(card, f) === undefined;

/**
 * The filters as the card database takes them ("types=Water|Fire&stage=Stage2"), to narrow a list
 * on its side. The energy of the attacks is not there: the database cannot be asked for it.
 * Read from the source of the database (tcgdex/cards-database, server/src/libs/QueryEngine) on
 * 2026-12-16: a plain value is a contains test without capitals, `|` is "or", and a list such as
 * `types` is tested as its values joined by commas.
 */
export function filterParams(f: CardFilters, named = false): string {
  const parts: string[] = [];
  const any = (key: string, values: string[]) => parts.push(`${key}=${encodeURIComponent(values.join('|'))}`);
  const categories = f.categories.length ? f.categories : pokemonOnly(f) ? ['Pokemon'] : [];
  if (categories.length) any('category', categories);
  if (f.types.length) any('types', f.types);
  if (f.stages.length) any('stage', f.stages);
  if (f.standard) any('regulationMark', LEGAL_MARKS);
  // Only a rough cut ("mega" is also in Meganium): `passes` reads the name again.
  if (!named && (f.mega || f.ex)) any('name', [f.mega ? 'mega' : 'ex']);
  return parts.join('&');
}
