// Checks of the search without accents.
// Run: npx tsx scripts/text-test.ts
import { accentedForms, englishAccents, fileName, fold, hasText, byText } from '../src/lib/text';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

eq('accents and capitals fold away', fold('Poção de Energia DE ÁGUA'), 'pocao de energia de agua');
eq('a folded text keeps its length', fold('Flabébé').length, 'Flabébé'.length);
eq('a name written apart from its accents folds the same', fold('Poção'), 'pocao');
eq('a title as the name of a file', [fileName('Lista de torneio Poção/ex!'), fileName('★')], ['lista-de-torneio-pocao-ex', 'pokedeck']);
eq('found without the accent', [hasText('Energia de Água', 'agua'), hasText('Pokémon Catcher', 'POKEMON'), hasText('Ultra Ball', 'bóla'), hasText(undefined, 'a')], [true, true, false, false]);

const names = ['Energia de Água', 'Energia de Água Básica', 'Poção', 'Ordens do Chefe', 'Bola Rápida', 'Água Borbulhante', 'Aguav Berry'];
eq('how a text typed without accents is written', accentedForms('energia de agua', names), ['Energia de Água']);
eq('the form most names have comes first', accentedForms('agua', names), ['Água']);
eq('nothing to change when the names have no accent there', accentedForms('ordens', names), []);
eq('typed with the accent already', accentedForms('Poção', names), []);
eq('one letter is not a search', accentedForms('a', names), []);
eq('part of a word', accentedForms('rapid', names), ['Rápid']);

eq('pokemon', englishAccents('pokemon catcher'), 'pokémon catcher');
eq('poke ball, capitals kept', englishAccents('Poke Ball'), 'Poké Ball');
eq('flabebe', englishAccents('flabebe'), 'flabébé');
eq('nothing to change', [englishAccents('Ultra Ball'), englishAccents('Pokémon Center')], [undefined, undefined]);

eq('names in order, whatever the accents and the capitals', ['Zubat', 'Évoli', 'eevee', 'Abra', 'Pokémon Catcher', 'Poke Pad'].sort(byText).join(), 'Abra,eevee,Évoli,Poke Pad,Pokémon Catcher,Zubat');

if (failed) process.exit(1);
