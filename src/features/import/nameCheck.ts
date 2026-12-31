import { LOCAL_PRINTS, localNameBook, localSet, normName } from '../../data/tcgdex';
import { energyNameIn } from '../../lib/energyNames';
import { fold } from '../../lib/text';
import type { Card } from '../../types';

/**
 * A line of a list names its card twice, by the name and by the code with the number. When the two
 * point to different cards ("Totodile SVI 049" is Clauncher), one of them was typed wrong.
 */

// Words that tell the kind or the version of a card, which lists write in many ways or leave out.
const KIND = new Set(['ex', 'gx', 'v', 'vmax', 'vstar', 'mega', 'm', 'break', 'lv', 'lvx', 'x', 'prime', 'star', 'radiant', 'delta', 'species', 'basic']);
const ENERGY = /^(energy|energia|energie|energies)$/;

/** The words of a name, without accents, signs and what is in parentheses ("Boss's Orders (Ghetsis)"). */
const words = (name: string): string[] =>
  fold(name.replace(/\([^)]*\)/g, ' '))
    .replace(/['’`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * True when two names can be the same card. One may say less than the other ("Meowth" and "Alolan
 * Meowth", "Malamar" and "Mega Malamar ex"), but each having a word of its own makes them two cards.
 */
export function namesAgree(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  // A name in letters this cannot read (Japanese, Chinese) says nothing against the code.
  if (!x.length || !y.length || x.join('') === y.join('')) return true;
  // "Switch" is not "Energy Switch", though one name is inside the other.
  if (x.some((w) => ENERGY.test(w)) !== y.some((w) => ENERGY.test(w))) return false;
  const own = (all: string[]) => {
    const rest = all.filter((w) => !KIND.has(w));
    return rest.length ? rest : all;
  };
  const [p, q] = [own(x), own(y)];
  return p.every((w) => q.includes(w)) || q.every((w) => p.includes(w));
}

/**
 * True when the name is the one the card has in a language it was printed in ("Meowth de Alola").
 * Without an answer from the database it is false: the person is then asked about a name that may be right.
 */
export async function isTranslatedName(name: string, card: Pick<Card, 'id' | 'name' | 'setId'>): Promise<boolean> {
  const energy = energyNameIn('PT', card.name);
  if (energy && namesAgree(name, energy)) return true;
  const found = await Promise.all(
    Object.keys(LOCAL_PRINTS).map(async (lang) => {
      const set = await localSet(card.setId, lang).catch(() => null);
      const local = set?.cards?.find((c) => c.id === card.id)?.name;
      return !!local && namesAgree(name, local);
    }),
  );
  if (found.some(Boolean)) return true;
  // A set that was not put into Portuguese: the name the other prints of the card have.
  const other = (await localNameBook('PT').catch(() => ({}) as Record<string, string>))[normName(card.name)];
  return !!other && namesAgree(name, other);
}
