/**
 * Lower case and without accents, one character for one: "Poção" and "pocao" read the same, and a
 * position in the folded text is the same position in the original.
 */
export const fold = (text: string): string =>
  Array.from(text.normalize('NFC'))
    .map((ch) => ch.normalize('NFD').replace(/[̀-ͯ]/g, '') || ch)
    .join('')
    .toLowerCase();

/** True when `text` has `query` in it, whatever the accents and the capitals. */
export const hasText = (text: string | undefined, query: string): boolean => !!text && fold(text).includes(fold(query));

/**
 * The ways a text typed without accents is written in a list of names: "agua" gives "Água" when a
 * name has it. A database that only finds exact letters is then asked for those.
 */
export function accentedForms(query: string, names: Iterable<string>, max = 3): string[] {
  const typed = query.trim().normalize('NFC');
  const q = fold(typed);
  if (q.length < 2) return [];
  const count = new Map<string, { form: string; n: number }>();
  for (const raw of names) {
    const name = raw.normalize('NFC');
    const folded = fold(name);
    // A letter that folds to two would shift the positions: such a name is left alone.
    if (folded.length !== name.length) continue;
    for (let i = folded.indexOf(q); i >= 0; i = folded.indexOf(q, i + 1)) {
      const form = name.slice(i, i + q.length);
      const key = form.toLowerCase();
      if (key === typed.toLowerCase()) continue;
      const seen = count.get(key);
      if (seen) seen.n++;
      else count.set(key, { form, n: 1 });
    }
  }
  return [...count.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((x) => x.form);
}

/**
 * English card names have one accent, the "é" of Pokémon, Poké Ball, Pokédex and Flabébé: a name
 * typed without it is given back with it, or undefined when there is nothing to change.
 */
export function englishAccents(query: string): string | undefined {
  const out = query.replace(/poke/gi, (m) => `${m.slice(0, 3)}é`).replace(/flabebe/gi, (m) => `${m.slice(0, 4)}é${m[5]}é`);
  return out === query ? undefined : out;
}

/** A title as the name of a file, in letters any app and phone takes: "Ficha Mega Gallade ex" gives "ficha-mega-gallade-ex". */
export const fileName = (title: string): string =>
  fold(title)
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '') || 'pokedeck';

const sortKeys = new Map<string, string>();
const sortKey = (text: string): string => {
  let key = sortKeys.get(text);
  if (key === undefined) sortKeys.set(text, (key = fold(text)));
  return key;
};

/**
 * Alphabetical order whatever the accents and the capitals. In place of `localeCompare`, which on
 * Android leaves the engine at every call: a collection of 2,000 cards asks for 25,000 of them.
 */
export function byText(a: string, b: string): number {
  if (a === b) return 0;
  const x = sortKey(a);
  const y = sortKey(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
