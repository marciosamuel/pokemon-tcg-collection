import { fold } from './text';

/**
 * Names of the Energy cards at Liga Pokémon, where the type is one letter: "Magnetic Metal Energy"
 * is "Magnetic M Energy" there, and "Energia M Magnética" in Portuguese (seen on 2026-12-31).
 */

const TYPE_LETTERS: Record<string, string> = { Grass: 'G', Fire: 'R', Water: 'W', Lightning: 'L', Psychic: 'P', Fighting: 'F', Darkness: 'D', Metal: 'M', Fairy: 'Y', Colorless: 'C' };

// "Double Colorless Energy", "Dark Metal Energy" and "Nitro Fire Energy" write the type in full at the store too.
const TYPED = new RegExp(`^(?!(?:Basic|Double|Dark|Nitro) )(\\S+) (${Object.keys(TYPE_LETTERS).join('|')}) Energy$`);

/** The English name of an Energy card at Liga Pokémon. Any other name is given back as it came. */
export const ligaEnergyName = (name: string): string =>
  name
    .replace(/^Basic (?=.+ Energy$)/, '')
    // The store spells this one its own way.
    .replace(/^Spiky Energy$/, 'Spike Energy')
    .replace(TYPED, (_, word: string, type: string) => `${word} ${TYPE_LETTERS[type]} Energy`);

/**
 * Portuguese names by the English name of the store, each one as it was seen there. No rule gives
 * them: "E" is Escuridão in one card and Elétrico in another, so the type is never read off the letter.
 */
const PORTUGUESE: Record<string, string> = {
  'Grass Energy': 'Energia de Grama',
  'Fire Energy': 'Energia de Fogo',
  'Water Energy': 'Energia de Água',
  'Lightning Energy': 'Energia de Raio',
  'Psychic Energy': 'Energia Psíquica',
  'Fighting Energy': 'Energia de Luta',
  'Darkness Energy': 'Energia de Escuridão',
  'Metal Energy': 'Energia de Metal',
  'Fairy Energy': 'Energia de Fada',
  'Growing G Energy': 'Energia G Crescente',
  'Rocky F Energy': 'Energia L Rochosa',
  'Telepathic P Energy': 'Energia P Telepática',
  'Bubbly W Energy': 'Energia A Borbulhante',
  'Magnetic M Energy': 'Energia M Magnética',
  'Shadowy D Energy': 'Energia E Sombria',
  'Nitro Fire Energy': 'Energia F Nitro',
  'Voltaic L Energy': 'Energia E Voltaica',
  'Speed L Energy': 'Energia E Acelerada',
  'Horror P Energy': 'Energia P Horripilante',
  'Heat R Energy': 'Energia Fogo Incandescente',
  'Powerful C Energy': 'Energia Incolor Poderosa',
  'Stone F Energy': 'Energia Lutador Pétrea',
  'Wash W Energy': 'Energia Água Banhada',
  'Double Colorless Energy': 'Energia Incolor Dupla',
  'Prism Energy': 'Energia de Prisma',
  'Ignition Energy': 'Energia de Ignição',
  "Team Rocket's Energy": 'Energia da Equipe Rocket',
  'Spike Energy': 'Energia Espinhosa',
  'Enriching Energy': 'Energia Enriquecedora',
  'Boomerang Energy': 'Energia Bumerangue',
  'Legacy Energy': 'Energia Legado',
  'Neo Upper Energy': 'Energia Neossuperior',
  'Mist Energy': 'Energia Nebulosa',
  'Jet Energy': 'Energia a Jato',
  'Luminous Energy': 'Energia Luminosa',
};

/** The name of an Energy card in Portuguese, as Liga Pokémon writes it. Undefined for other cards and languages. */
export const energyNameIn = (lang: string, name: string): string | undefined =>
  lang === 'PT' && name.endsWith(' Energy') ? PORTUGUESE[ligaEnergyName(name)] : undefined;

/** The Energy cards, by the English name of the store, whose Portuguese name has the text. */
export const energiesNamed = (query: string): string[] => {
  const q = fold(query.trim());
  return q.length < 2 ? [] : Object.keys(PORTUGUESE).filter((name) => fold(PORTUGUESE[name]).includes(q));
};

const TYPE_WORDS = Object.fromEntries(Object.entries(TYPE_LETTERS).map(([word, letter]) => [letter, word]));

/**
 * The name the card database uses for an Energy written as the store does, in English or in
 * Portuguese: "Magnetic M Energy" and "Energia M Magnética" are "Magnetic Metal Energy" there.
 * Any other name is given back as it came.
 */
export const databaseEnergyName = (name: string): string => {
  const typed = fold(name.trim());
  const english = Object.keys(PORTUGUESE).find((key) => fold(PORTUGUESE[key]) === typed) ?? name;
  return english.replace(/^Spike Energy$/, 'Spiky Energy')
    // The store has prints of this one under the letter of Fogo, which in English is Fighting.
    .replace(/^Nitro F Energy$/, 'Nitro Fire Energy')
    .replace(/^(\S+) ([A-Z]) Energy$/, (whole, word: string, letter: string) => (TYPE_WORDS[letter] ? `${word} ${TYPE_WORDS[letter]} Energy` : whole));
};
