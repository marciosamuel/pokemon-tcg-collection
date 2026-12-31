import { byText } from '../../lib/text';
import type { Card, SortKey } from '../../types';

const TYPE_ORDER = ['Grass', 'Fire', 'Water', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal', 'Fairy', 'Dragon', 'Colorless'];

const RARITY_ORDER = [
  'Common',
  'Uncommon',
  'Rare',
  'Rare Holo',
  'Double Rare',
  'ACE SPEC Rare',
  'Ultra Rare',
  'Illustration Rare',
  'Shiny Rare',
  'Shiny Ultra Rare',
  'Special Illustration Rare',
  'Mega Hyper Rare',
  'Hyper Rare',
];

export const SORT_LABELS: Record<SortKey, string> = {
  pokedex: 'Pokédex',
  type: 'Tipo',
  set: 'Expansão',
  rarity: 'Raridade',
  number: 'Número',
  name: 'Nome',
  custom: 'Personalizada',
};

const catRank = (c: Card) => (c.category === 'Trainer' ? 1 : c.category === 'Energy' ? 2 : 0);
const num = (c: Card) => {
  const m = c.number.match(/\d+/);
  return m ? parseInt(m[0], 10) : 9999;
};
const rarityRank = (c: Card) => {
  const i = RARITY_ORDER.findIndex((r) => r.toLowerCase() === (c.rarity ?? '').toLowerCase());
  return i < 0 ? 50 : i;
};
const typeRank = (c: Card) => {
  const t = c.types?.[0];
  const i = t ? TYPE_ORDER.indexOf(t) : -1;
  return catRank(c) * 100 + (i < 0 ? 99 : i);
};
const dex = (c: Card) => (c.dexId?.length ? Math.min(...c.dexId) : catRank(c) ? 100000 + catRank(c) : 99999);

/** Sort cards. `setOrder` maps TCGdex set id to release position. */
export function sortCards<T extends { card: Card }>(
  items: T[],
  key: SortKey,
  setOrder: Map<string, number>,
  manual?: string[],
): T[] {
  const so = (c: Card) => setOrder.get(c.setId) ?? -1;
  const bySetNum = (a: Card, b: Card) => so(a) - so(b) || num(a) - num(b);
  const cmp: Record<SortKey, (a: Card, b: Card) => number> = {
    pokedex: (a, b) => dex(a) - dex(b) || bySetNum(a, b),
    type: (a, b) => typeRank(a) - typeRank(b) || dex(a) - dex(b) || bySetNum(a, b),
    set: (a, b) => so(b) - so(a) || num(a) - num(b),
    rarity: (a, b) => rarityRank(a) - rarityRank(b) || bySetNum(a, b),
    number: (a, b) => num(a) - num(b) || bySetNum(a, b),
    name: (a, b) => byText(a.name, b.name) || bySetNum(a, b),
    custom: () => 0,
  };
  if (key === 'custom' && manual) {
    const pos = new Map(manual.map((id, i) => [id, i]));
    return [...items].sort((a, b) => (pos.get(a.card.id) ?? 1e9) - (pos.get(b.card.id) ?? 1e9) || bySetNum(a.card, b.card));
  }
  return [...items].sort((a, b) => cmp[key](a.card, b.card));
}

/** Sort keys that need full card detail (types, dex numbers, rarity). */
export const needsDetail = (key: SortKey) => key === 'pokedex' || key === 'type' || key === 'rarity';
