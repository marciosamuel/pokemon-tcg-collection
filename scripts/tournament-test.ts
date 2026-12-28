// Checks of the tournament deck list: `npx tsx scripts/tournament-test.ts`.
// With a folder as argument, it also writes the two pages there to be looked at.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Card, Category } from '../src/types';
import { DECK_LIST_FORM } from '../src/features/decks/deckListFormImage';
import { birthUS, byName, divisionOf, FORM, listTotal, maskDate, tournamentFormHtml, tournamentListHtml, tournamentRows, tournamentText, validBirth } from '../src/features/decks/tournament';

const card = (name: string, setCode: string, number: string, category: Category, regulationMark?: string, extra: Partial<Card> = {}): Card => ({ id: `${setCode}-${number}${extra.foil ?? ''}`, name, setId: setCode.toLowerCase(), setCode, number, category, regulationMark, ...extra });

const deck = [
  { card: card("Team Rocket's Murkrow", 'DRI', '127', 'Pokemon', 'I'), qty: 3 },
  { card: card("Team Rocket's Murkrow", 'DRI', '127', 'Pokemon', 'I', { foil: 'reverse' }), qty: 1 },
  { card: card("Team Rocket's Honchkrow", 'DLR', '68', 'Pokemon', 'J'), qty: 3 },
  { card: card('Mew ex', 'MEW', '151', 'Pokemon', 'G'), qty: 1 },
  { card: card('Pikachu', 'MEP', '7', 'Pokemon'), qty: 1 },
  { card: card('Ultra Ball', 'MEG', '131', 'Trainer', 'J'), qty: 2 },
  { card: card('Ultra Ball', 'SVI', '196', 'Trainer', 'G'), qty: 2 },
  { card: card("Boss's Orders", 'MEG', '114', 'Trainer', 'J'), qty: 3 },
  { card: card('Basic Darkness Energy', 'MEE', '7', 'Energy'), qty: 8 },
];
const list = tournamentRows(deck);

// A reverse foil copy is the same print: one row. Two prints of one Trainer stay apart in the list.
assert.deepEqual(list.Pokemon[0], { qty: 4, name: "Team Rocket's Murkrow", set: 'DRI', number: '127', mark: 'I' });
assert.equal(list.Pokemon.length, 4);
assert.equal(list.Trainer.length, 3);
assert.equal(listTotal(list), 24);
// The form asks Trainers by name: the two Ultra Ball prints are one row there.
assert.deepEqual(byName(list.Trainer).map((r) => [r.qty, r.name]), [[4, 'Ultra Ball'], [3, "Boss's Orders"]]);
assert.equal(list.Trainer[0].qty, 2, 'adding up by name leaves the list as it was');

// Dates: typed the Brazilian way, written on the form the American way.
assert.equal(maskDate('24121990'), '24/12/1990');
assert.equal(maskDate('2412'), '24/12');
assert.ok(validBirth('29/02/2012') && !validBirth('31/02/2012') && !validBirth('24/12/90'));
assert.equal(birthUS('24/12/1990'), '12/24/1990');
assert.equal(birthUS('24/12'), '');
assert.equal(divisionOf('01/01/2014'), 'Junior');
assert.equal(divisionOf('31/12/2013'), 'Senior');
assert.equal(divisionOf('31/12/2009'), 'Masters');
assert.equal(divisionOf(''), undefined);

const player = { name: 'Ash <Ketchum>', id: '1234567', birth: '24/12/1990', division: 'Masters' as const };
const text = tournamentText('Honchkrow', player, list);
assert.ok(text.startsWith('Lista de deck: Honchkrow\nJogador: Ash <Ketchum>\nPlayer ID: 1234567\nNascimento: 24/12/1990\nDivisão: Master\nFormato: Standard\n\nPokémon: 9\n4 Team Rocket\'s Murkrow DRI 127\n3 Team Rocket\'s Honchkrow DLR 68\n'));
assert.ok(text.includes('Trainer: 7\n2 Ultra Ball MEG 131\n2 Ultra Ball SVI 196\n'));
assert.ok(text.endsWith('Energy: 8\n8 Basic Darkness Energy MEE 7\n\nTotal Cards: 24'));
// Nothing about the player that was not filled in.
assert.ok(!tournamentText('X', {}, list).includes('Jogador'));

const form = tournamentFormHtml(player, list, 'form.png');
assert.ok(form.includes('Ash &lt;Ketchum&gt;'));
assert.ok(form.includes('>12<') && form.includes('>24<') && form.includes('>1990<'));
// Two crosses: Standard and the age division.
assert.equal(form.split('>X<').length - 1, 2);
assert.equal(tournamentFormHtml({ birth: '02/03/2011' }, list, 'form.png').split('>X<').length - 1, 2, 'the division follows the year of birth');
assert.equal(tournamentFormHtml({}, list, 'form.png').split('>X<').length - 1, 1);
// Set and number only on the Pokémon; the Trainer is written once, with its 4 copies.
assert.ok(form.includes('>DRI<') && form.includes('>127<') && !form.includes('>SVI<') && !form.includes('>MEE<'));
assert.equal(form.split('>Ultra Ball<').length - 1, 1);
// A list that fits takes the rows of the form; a longer one is squeezed into the same space.
const top = (html: string, name: string) => Number(html.match(new RegExp(`top:([\\d.]+)pt[^>]*>${name}<`))?.[1]);
assert.equal(top(form, 'Mew ex'), Number((FORM.rows.Pokemon.y + 2 * FORM.rowH).toFixed(2)));
const many = tournamentRows(Array.from({ length: 15 }, (_, i) => ({ card: card(`Mon ${i}`, 'DLR', String(i + 1), 'Pokemon', 'J'), qty: 1 })));
const tight = tournamentFormHtml({}, many, 'form.png');
assert.ok(top(tight, 'Mon 14') + (FORM.rowH * 10) / 15 <= FORM.rows.Pokemon.y + FORM.rowH * FORM.rows.Pokemon.n + 0.01);
assert.ok(top(tight, 'Mon 14') > top(tight, 'Mon 13'));

const plain = tournamentListHtml('Honchkrow', player, list);
assert.ok(plain.includes('>SVI<') && plain.includes('>196<') && plain.includes('Total: 24 cartas'));
// The picture of the form is a PNG the page can show without the network.
assert.ok(DECK_LIST_FORM.startsWith('data:image/png;base64,iVBOR'));

const out = process.argv[2];
if (out) {
  fs.writeFileSync(`${out}/form.html`, tournamentFormHtml(player, list, DECK_LIST_FORM));
  fs.writeFileSync(`${out}/form-tight.html`, tournamentFormHtml(player, many, DECK_LIST_FORM));
  fs.writeFileSync(`${out}/list.html`, plain);
}
console.log('tournament ok');
