// Checks that a card that brings nothing new leaves the catalog untouched: npx tsx scripts/upsert-test.ts
import { addsNothing } from '../src/store/cardMerge';
import type { Card } from '../src/types';

const assert = (ok: boolean, what: string) => { if (!ok) { console.log('FAIL ' + what); process.exitCode = 1; } else console.log('ok ' + what); };
const card = (extra: Partial<Card> = {}): Card => ({ id: 'dlr-69', name: 'Umbreon', number: '69', setId: 'dlr', setName: 'Delta Reign', ...extra }) as Card;

assert(addsNothing(card(), card()), 'the same card adds nothing');
assert(addsNothing(card({ types: ['Darkness'], detailed: true }), card()), 'a brief of a card already read adds nothing');
assert(addsNothing(card({ types: ['Darkness'] }), card({ types: ['Darkness'] })), 'equal lists are equal');
assert(!addsNothing(card(), card({ types: ['Darkness'] })), 'a new field is news');
assert(!addsNothing(card({ name: 'Umbreon' }), card({ name: 'Umbreon ex' })), 'a changed field is news');
assert(!addsNothing(card(), card({ detailed: true })), 'details read for the first time are news');
assert(addsNothing(card({ detailed: true }), card({ detailed: false })), 'a brief does not take the details away');
assert(addsNothing(card({ hp: 110 }), card({ hp: undefined })), 'an undefined field is ignored');
