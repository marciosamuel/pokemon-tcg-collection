import { LEGAL_MARKS } from '../../data/setCodes';
import type { Card } from '../../types';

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
  /** Pokémon with an Ability, or without one. */
  ability: '' | 'with' | 'without';
  /** Retreat costs, 0 to 4; 4 stands for "4 or more". */
  retreats: number[];
  /** Types the Pokémon is weak to. */
  weak: string[];
  /** HP ranges, by the keys of `HP_RANGES`. */
  hp: string[];
  /** Kinds of Trainer, by the keys of `TRAINERS`. */
  trainers: string[];
  /** Kinds of Energy card: basic, special. */
  energies: string[];
  /** Rarities, by the keys of `RARITIES`. */
  rarities: string[];
  /** Only cards legal in Standard. */
  standard: boolean;
};

export const noCardFilters: CardFilters = {
  categories: [],
  types: [],
  costs: [],
  stages: [],
  mega: false,
  ex: false,
  ability: '',
  retreats: [],
  weak: [],
  hp: [],
  trainers: [],
  energies: [],
  rarities: [],
  standard: false,
};

export const HP_RANGES: { key: string; label: string; min: number; max: number }[] = [
  { key: 'low', label: 'Até 70', min: 0, max: 70 },
  { key: 'mid', label: '80 a 120', min: 71, max: 120 },
  { key: 'high', label: '130 a 200', min: 121, max: 200 },
  { key: 'top', label: '210 ou mais', min: 201, max: 9999 },
];

/** Kinds of Trainer, with the piece of the name the database gives each one. */
export const TRAINERS: { key: string; label: string; term: string }[] = [
  { key: 'item', label: 'Item', term: 'item' },
  { key: 'supporter', label: 'Apoiador', term: 'supporter' },
  { key: 'stadium', label: 'Estádio', term: 'stadium' },
  { key: 'tool', label: 'Ferramenta', term: 'tool' },
];

export const ENERGIES: [string, string][] = [
  ['basic', 'Básica'],
  ['special', 'Especial'],
];

/**
 * Rarities in groups. `term` is a piece of the name every rarity of the group has, to narrow the
 * list on the side of the database; `rarityOf` is what decides, card by card.
 */
export const RARITIES: { key: string; label: string; term: string }[] = [
  { key: 'common', label: 'Comum', term: 'common' },
  { key: 'uncommon', label: 'Incomum', term: 'uncommon' },
  { key: 'rare', label: 'Rara', term: 'rare' },
  { key: 'double', label: 'Dupla rara', term: 'double rare' },
  { key: 'ultra', label: 'Ultra rara', term: 'ultra rare' },
  { key: 'illustration', label: 'Ilustração rara', term: 'illustration rare' },
  { key: 'special', label: 'Ilustração especial', term: 'special illustration' },
  { key: 'hyper', label: 'Hiper rara', term: 'hyper rare' },
  { key: 'ace', label: 'ACE SPEC', term: 'ace spec' },
  { key: 'shiny', label: 'Brilhante', term: 'shiny' },
];

/** The group of `RARITIES` a rarity belongs to, however the database writes it. */
export function rarityOf(rarity?: string): string | undefined {
  const r = (rarity ?? '').toLowerCase();
  if (!r) return undefined;
  if (r.includes('special illustration')) return 'special';
  if (r.includes('illustration')) return 'illustration';
  if (r.includes('hyper')) return 'hyper';
  if (r.includes('shiny')) return 'shiny';
  if (r.includes('ace spec')) return 'ace';
  if (r.includes('ultra')) return 'ultra';
  if (r.includes('double')) return 'double';
  if (r.includes('uncommon')) return 'uncommon';
  if (r.includes('common')) return 'common';
  if (r === 'rare' || r === 'rare holo' || r === 'holo rare') return 'rare';
  return 'other';
}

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
  f.categories.length +
  f.types.length +
  f.costs.length +
  f.stages.length +
  f.retreats.length +
  f.weak.length +
  f.hp.length +
  f.trainers.length +
  f.energies.length +
  f.rarities.length +
  (f.mega ? 1 : 0) +
  (f.ex ? 1 : 0) +
  (f.ability ? 1 : 0) +
  (f.standard ? 1 : 0);

/** "Mega Absol ex" and, in the old sets, "M Charizard-EX". */
export const isMega = (name: string): boolean => /^(Mega|M) /.test(name);
/** "Umbreon ex" and, in the old sets, "Mewtwo-EX". */
export const isEx = (name: string): boolean => /[ -]ex$/i.test(name);

/** "Stage 1", "stage1" and "Stage1" are the same stage. */
const stageKey = (stage?: string): string => (stage ?? '').replace(/\s+/g, '').toLowerCase();

/** Filters about how a Pokémon plays, which only the full text of the card tells. */
const playFilters = (f: CardFilters): boolean => f.costs.length > 0 || !!f.ability || f.retreats.length > 0 || f.weak.length > 0 || f.hp.length > 0;

/** Filters that only a Pokémon can pass. */
const pokemonOnly = (f: CardFilters): boolean => f.types.length > 0 || f.stages.length > 0 || f.mega || f.ex || playFilters(f);

/**
 * Filters the database cannot answer for sure (it is not asked, or only for a rough cut): with
 * one of them on, a card is only listed after its own details were read.
 */
export const readsCards = (f: CardFilters): boolean => playFilters(f) || f.rarities.length > 0;

/** Whether the app kept how a Pokémon plays (attack costs, Ability, retreat, weakness, HP). */
export const knowsPlay = (card: Card): boolean => !!card.costs && card.retreat !== undefined;

const special = (card: Card): boolean => (card.energyType ?? '').toLowerCase() === 'special';

const BASIC_ENERGY = /^(Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal) Energy$/;

/**
 * A basic Energy card. The person does not count the normal ones: there are always enough of
 * them, so a deck never misses one and only the foil ones are worth marking.
 */
export const isBasicEnergy = (card?: Pick<Card, 'name' | 'category' | 'energyType'> & Partial<Pick<Card, 'foil' | 'stamp'>>): boolean =>
  // A foil or stamped print is the one worth counting.
  !!card && !card.foil && !card.stamp && BASIC_ENERGY.test(card.name) && (card.category ?? 'Energy') === 'Energy' && (card.energyType ?? '').toLowerCase() !== 'special';

/** Legal in Standard: a regulation mark of the format, or a basic Energy, which never leaves it. */
export const inStandard = (card: Card): boolean =>
  (!!card.regulationMark && LEGAL_MARKS.includes(card.regulationMark)) || (card.category === 'Energy' && !special(card) && BASIC_ENERGY.test(card.name));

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
  if (f.categories.length || pokemonOnly(f) || f.trainers.length || f.energies.length) {
    if (category) {
      if (f.categories.length && !f.categories.includes(category)) return false;
      if (pokemonOnly(f) && category !== 'Pokemon') return false;
      if (f.trainers.length && category !== 'Trainer') return false;
      if (f.energies.length && category !== 'Energy') return false;
    } else if (detailed) return false;
    else unknown = true;
  }
  if (f.trainers.length) {
    const kind = (card.trainerType ?? '').toLowerCase();
    if (kind) {
      if (!TRAINERS.some((t) => f.trainers.includes(t.key) && kind.includes(t.term))) return false;
    } else if (detailed) return false;
    else unknown = true;
  }
  if (f.energies.length) {
    if (detailed) {
      if (!f.energies.includes(special(card) ? 'special' : 'basic')) return false;
    } else unknown = true;
  }
  if (f.rarities.length) {
    if (card.rarity) {
      if (!f.rarities.includes(rarityOf(card.rarity) ?? '')) return false;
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
  if (playFilters(f)) {
    // Cards saved before the app kept how a Pokémon plays are read again.
    if (knowsPlay(card)) {
      const retreat = Math.min(card.retreat ?? 0, 4);
      if (f.costs.length && !card.costs!.some((t) => f.costs.includes(t))) return false;
      if (f.ability && !!card.ability !== (f.ability === 'with')) return false;
      if (f.retreats.length && !f.retreats.includes(retreat)) return false;
      if (f.weak.length && !(card.weak ?? []).some((t) => f.weak.includes(t))) return false;
      if (f.hp.length && !HP_RANGES.some((r) => f.hp.includes(r.key) && (card.hp ?? -1) >= r.min && (card.hp ?? -1) <= r.max)) return false;
    } else unknown = true;
  }
  return unknown ? undefined : true;
}

/** True when the details of the card have to be read before `passes` can answer. */
/**
 * The filters as the card database takes them ("types=Water|Fire&stage=Stage2"), to narrow a list
 * on its side. The energy of the attacks, the retreat cost and the weakness are not there: the
 * database cannot be asked for them. Ability, HP and rarity go as a rough cut only.
 * Read from the source of the database (tcgdex/cards-database, server/src/libs/QueryEngine) on
 * 2026-12-16: a plain value is a contains test without capitals, `|` is "or", and a list such as
 * `types` is tested as its values joined by commas.
 */
export function filterParams(f: CardFilters, named = false): string {
  const parts: string[] = [];
  const any = (key: string, values: string[]) => parts.push(`${key}=${encodeURIComponent(values.join('|'))}`);
  const implied = [...(pokemonOnly(f) ? ['Pokemon'] : []), ...(f.trainers.length ? ['Trainer'] : []), ...(f.energies.length ? ['Energy'] : [])];
  const categories = f.categories.length ? f.categories : implied;
  if (categories.length) any('category', categories);
  if (f.types.length) any('types', f.types);
  if (f.stages.length) any('stage', f.stages);
  // A basic Energy is legal with any mark, or with none, so a list of them is not narrowed by it.
  if (f.standard && f.energies.join() !== 'basic') any('regulationMark', LEGAL_MARKS);
  if (f.trainers.length) any('trainerType', TRAINERS.filter((t) => f.trainers.includes(t.key)).map((t) => t.term));
  if (f.energies.length === 1) any('energyType', [f.energies[0] === 'special' ? 'special' : 'not:special']);
  if (f.rarities.length) any('rarity', RARITIES.filter((r) => f.rarities.includes(r.key)).map((r) => r.term));
  // A Pokémon without an Ability may come with an empty list or with none: only "with" is asked.
  if (f.ability === 'with') any('abilities', ['notnull:']);
  if (f.hp.length) {
    // One bound only: the other end is checked on the card.
    const ranges = HP_RANGES.filter((r) => f.hp.includes(r.key));
    const min = Math.min(...ranges.map((r) => r.min));
    const max = Math.max(...ranges.map((r) => r.max));
    if (min > 0) any('hp', [`gte:${min}`]);
    else if (max < 9999) any('hp', [`lte:${max}`]);
  }
  // Only a rough cut ("mega" is also in Meganium): `passes` reads the name again.
  if (!named && (f.mega || f.ex)) any('name', [f.mega ? 'mega' : 'ex']);
  return parts.join('&');
}
