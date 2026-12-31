import { TYPE_COLORS } from '../../ui/colors';

const LETTERS: Record<string, string> = { G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal', N: 'Dragon', Y: 'Fairy', C: 'Colorless' };

/** The Energy symbols of a card text, which the database writes as "{L}", in words, in the language of the text: "Lightning" or "Elétrico". */
export function energyWords(text: string): string {
  const english = /\b(Energy|your|this|the)\b/i.test(text);
  return text.replace(/\{([A-Z])\}/g, (whole, letter: string) => {
    const type = LETTERS[letter];
    if (!type) return whole;
    return english ? type : TYPE_COLORS.find((t) => t.key === type)?.label ?? type;
  });
}
