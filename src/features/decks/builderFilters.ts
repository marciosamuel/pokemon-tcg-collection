import { noCardFilters, type CardFilters } from '../cards/cardFilters';

/** The deck builder opens on what can be played: the cards of the format, newest first. */
export const builderFilters: CardFilters = { ...noCardFilters, standard: true };

/** The kinds of card a deck is made of, one tap each. */
export const KINDS = [
  { key: 'pokemon', label: 'Pokémon', set: { categories: ['Pokemon'] } },
  { key: 'item', label: 'Item', set: { trainers: ['item'] } },
  { key: 'supporter', label: 'Apoiador', set: { trainers: ['supporter'] } },
  { key: 'stadium', label: 'Estádio', set: { trainers: ['stadium'] } },
  { key: 'tool', label: 'Ferramenta', set: { trainers: ['tool'] } },
  { key: 'basic', label: 'Energia básica', set: { energies: ['basic'] } },
  { key: 'special', label: 'Energia especial', set: { energies: ['special'] } },
] as const satisfies readonly { key: string; label: string; set: Partial<CardFilters> }[];

export type Kind = (typeof KINDS)[number]['key'];

const kindFields = (f: CardFilters) => JSON.stringify([f.categories, f.trainers, f.energies]);

/** The kind the filters are on, or none when they say something the row has no button for. */
export const kindOf = (f: CardFilters): Kind | undefined => KINDS.find((k) => kindFields({ ...noCardFilters, ...k.set } as CardFilters) === kindFields(f))?.key;

/**
 * The filters after a tap on a kind: it takes the place of the one before, and a second tap lets it
 * go. What only a Pokémon can pass leaves with it, or a list of Items by type would always be empty.
 */
export function toggleKind(f: CardFilters, kind: Kind): CardFilters {
  const none = { categories: [], trainers: [], energies: [] };
  if (kindOf(f) === kind) return { ...f, ...none };
  const { set } = KINDS.find((k) => k.key === kind)!;
  if (kind === 'pokemon') return { ...f, ...none, categories: ['Pokemon'] };
  return { ...noCardFilters, standard: f.standard, rarities: f.rarities, ...(set as Partial<CardFilters>) };
}

/** The filters after a tap on a type. Only Pokémon have one, so another kind gives way to it. */
export function toggleType(f: CardFilters, type: string): CardFilters {
  const types = f.types.includes(type) ? f.types.filter((t) => t !== type) : [...f.types, type];
  const kind = kindOf(f);
  return kind && kind !== 'pokemon' ? { ...f, categories: [], trainers: [], energies: [], types } : { ...f, types };
}

/**
 * The first `cap` of a list too long to draw whole, in its own order. The cards the person has are
 * kept before the others, so they are never the ones cut off.
 */
export function capMineFirst<T extends { id: string }>(list: T[], cap: number, mine: (id: string) => boolean): T[] {
  if (list.length <= cap) return list;
  const kept = new Set([...list.filter((x) => mine(x.id)), ...list.filter((x) => !mine(x.id))].slice(0, cap).map((x) => x.id));
  return list.filter((x) => kept.has(x.id));
}
