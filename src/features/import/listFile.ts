import type { Accessory, Card, Deck, UserList } from '../../types';
import { tcgLiveLine } from '../../lib/format';
import type { ListAccessory, ListMeta } from './parseList';

/**
 * A binder or a deck written as a file the import reads back whole: its cards, each in the print
 * it is, and the look of it (color, cover, model, sleeves, page titles).
 */

/** Color an accessory gets when the file names it without one. */
const ACCESSORY_COLOR = '#0A0F1F';

/** " (selo: 1st Edition) (reverse)": the marks that tell the print of a card apart from the card itself. */
export function printMark(card: Pick<Card, 'id' | 'foil' | 'stamp' | 'origin'>): string {
  const stamp = card.stamp ? ` (selo: ${card.stamp})` : '';
  // The second reverse of a card goes by the name of its pattern, which already says the finish.
  if (card.id.endsWith('~reverse2')) return stamp;
  // A card printed only in foil is its own foil: the mark is for prints kept apart from their card.
  const foil = card.origin && card.foil ? ` (${card.foil === 'reverse' ? 'reverse' : 'foil'})` : '';
  return stamp + foil;
}

/** "1 Totodile ASC 41 (reverse)": one line of a list, with the print of the card. */
export const cardLine = (qty: number, card: Card) => tcgLiveLine(qty, card) + printMark(card);

// The color is what counts; the name goes along only when the person wrote one.
const accessoryLine = (label: string, a?: Accessory) => (a?.name || a?.color ? [`# ${label}: ${[a.name, a.color].filter(Boolean).join(' | ')}`] : []);
const coverLine = (label: string, card?: Card) => (card ? [`# ${label}: ${cardLine(1, card).replace(/^1 /, '')}`] : []);

/** The header of a binder file. */
export function binderHeader(list: UserList, cards: Record<string, Card>): string[] {
  const columns = list.columns ?? 3;
  const rows = Math.max(1, Math.round((list.pockets ?? 9) / columns));
  return [
    `# Fichário: ${list.name}`,
    `# Bolsos: ${columns}x${rows}`,
    ...(list.color ? [`# Cor: ${list.color}`] : []),
    ...coverLine('Capa', list.coverCardId ? cards[list.coverCardId] : undefined),
    ...accessoryLine('Modelo', list.binder),
    ...accessoryLine('Shield', list.sleeve),
  ];
}

/** The header of a deck file. */
export function deckHeader(deck: Deck, cards: Record<string, Card>): string[] {
  return [
    `# Deck: ${deck.name}`,
    ...(deck.color ? [`# Cor: ${deck.color}`] : []),
    ...coverLine('Capa', deck.coverCardId ? cards[deck.coverCardId] : undefined),
    ...coverLine('Capa 2', deck.coverCardId2 ? cards[deck.coverCardId2] : undefined),
    ...(deck.coverStyle === 'pokemon' ? ['# Estilo da capa: pokemon'] : []),
    ...accessoryLine('Shield', deck.sleeve),
    ...accessoryLine('Deckbox', deck.deckbox),
    // Only a ready deck says so: a file without the line is a deck in testing.
    ...(deck.built === true ? ['# Pronto: sim'] : []),
  ];
}

const toAccessory = (a: ListAccessory | undefined, prev?: Accessory): Accessory | undefined =>
  a ? { name: a.name || prev?.name || '', color: a.color ?? prev?.color ?? ACCESSORY_COLOR } : undefined;

/** Drops what the file did not say, so a patch never erases what the binder or the deck already has. */
function said<T extends object>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  return out;
}

/** What a file says about the look of its binder. `cover`: the card of "# Capa:", when it was found. */
export function binderConfig(meta: ListMeta, cover: Card | null | undefined, prev?: UserList): Partial<Omit<UserList, 'id'>> {
  return said({
    columns: meta.columns && meta.rows ? meta.columns : undefined,
    pockets: meta.columns && meta.rows ? meta.columns * meta.rows : undefined,
    color: meta.color,
    coverCardId: cover?.id,
    binder: toAccessory(meta.model, prev?.binder),
    sleeve: toAccessory(meta.sleeve, prev?.sleeve),
  });
}

/** What a file says about the look of its deck. */
export function deckConfig(meta: ListMeta, cover: Card | null | undefined, cover2: Card | null | undefined, prev?: Deck): Partial<Omit<Deck, 'id' | 'createdAt' | 'cards'>> {
  return said({
    color: meta.color,
    coverCardId: cover?.id,
    coverCardId2: cover2?.id,
    coverStyle: meta.coverStyle,
    sleeve: toAccessory(meta.sleeve, prev?.sleeve),
    deckbox: toAccessory(meta.deckbox, prev?.deckbox),
    built: meta.built,
  });
}

/** "cor, capa, modelo e títulos de 5 páginas": what the file brings besides its cards, for the import screen. */
export function configSummary(meta: ListMeta): string {
  const pages = Object.keys(meta.pages ?? {}).length;
  const parts = [
    meta.columns && meta.rows ? `páginas de ${meta.columns}x${meta.rows}` : '',
    meta.color ? 'cor' : '',
    meta.cover || meta.cover2 ? 'capa' : '',
    meta.coverStyle ? 'estilo da capa' : '',
    meta.model ? 'modelo' : '',
    meta.sleeve ? 'shield' : '',
    meta.deckbox ? 'deckbox' : '',
    meta.built !== undefined ? (meta.built ? 'pronto' : 'em teste') : '',
    pages ? (pages === 1 ? 'título de 1 página' : `títulos de ${pages} páginas`) : '',
  ].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts.join('');
}
