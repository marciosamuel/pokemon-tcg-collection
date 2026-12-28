// Checks of the proxy sheet and of the deck cover: `npx tsx scripts/proxy-test.ts`.
import assert from 'node:assert/strict';
import type { Card } from '../src/types';
import { deckCoverCards } from '../src/features/decks/deckCover';
import { CARD_H, CARD_W, PAGE_H, PAGE_W, proxySheetHtml, sheetGeometry } from '../src/features/proxy/proxySheet';

const imgs = Array.from({ length: 10 }, (_, i) => ({ src: `https://x/${i}.png`, rest: [], name: `Card "${i}"` }));
const html = proxySheetHtml(imgs, 'Test');

// Three columns of real-size cards, 1 mm apart by default.
assert.ok(html.includes(`grid-template-columns: repeat(3, ${CARD_W}mm)`));
assert.ok(html.includes(`grid-auto-rows: ${CARD_H}mm`));
assert.ok(html.includes('gap: 1mm'));
assert.ok(html.includes(`.g { width: ${3 * CARD_W + 2}mm; height: ${3 * CARD_H + 2}mm;`));
// Nothing as wide or as tall as the paper, or the print engine shrinks the sheet.
for (const gapMm of [0, 1, 2]) {
  for (const m of proxySheetHtml(imgs, 'Test', { gapMm }).matchAll(/(width|height): ?([\d.]+)mm/g)) assert.ok(Number(m[2]) < (m[1] === 'width' ? 209 : 296), `${m[0]} with a gap of ${gapMm} mm`);
}
// Cut marks at the six edges of the columns and of the rows, on both sides: none over a card.
assert.equal(html.split('class="m"').length - 1, 2 * (6 + 6) * 2);
assert.ok(!html.includes(`width: ${PAGE_W}mm`));
// Ten cards: nine on the first sheet, one on the second.
assert.equal(html.split('<section class="p">').length - 1, 2);
assert.ok(html.includes('alt="Card &quot;0&quot;"'));
assert.ok(proxySheetHtml(imgs, 'Test', { gapMm: 2 }).includes('gap: 2mm'));
assert.ok(proxySheetHtml(imgs, 'Test', { gray: true }).includes('filter: grayscale(1)'));
assert.ok(!html.includes('grayscale'));

// The preview draws from the same numbers: three columns, 1 mm apart, centred on the paper.
const geo = sheetGeometry(1);
assert.deepEqual(geo.cards.slice(0, 4).map((c) => [c.x, c.y]), [[9.5, 15.5], [73.5, 15.5], [137.5, 15.5], [9.5, 104.5]]);
assert.equal(geo.cards.length, 9);
assert.equal(geo.marks.length, 24);
assert.ok(geo.cards.every((c) => c.x >= 0 && c.x + CARD_W <= PAGE_W && c.y >= 0 && c.y + CARD_H <= PAGE_H));

// The cover of a deck: the Pokémon with the most copies, two prints of one counting together.
const card = (id: string, name: string, category: Card['category']) => ({ id, name, category }) as Card;
const cards = Object.fromEntries(
  [card('a', 'Ralts', 'Pokemon'), card('b', 'Mega Gallade ex', 'Pokemon'), card('c', 'Solrock', 'Pokemon'), card('c2', 'Solrock', 'Pokemon'), card('d', 'Ultra Ball', 'Trainer')].map((c) => [c.id, c]),
);
const list = [
  { cardId: 'd', qty: 4 },
  { cardId: 'b', qty: 3 },
  { cardId: 'a', qty: 3 },
  { cardId: 'c', qty: 2 },
  { cardId: 'c2', qty: 2 },
];
assert.deepEqual(deckCoverCards({ cards: list }, cards).map((c) => c.id), ['c', 'b']);
// The card picked for the cover comes first, and is not repeated.
assert.deepEqual(deckCoverCards({ cards: list, coverCardId: 'b' }, cards).map((c) => c.id), ['b', 'c']);
// A second card picked by hand, after the first, whichever that is.
assert.deepEqual(deckCoverCards({ cards: list, coverCardId2: 'a' }, cards).map((c) => c.id), ['c', 'a']);
assert.deepEqual(deckCoverCards({ cards: list, coverCardId: 'b', coverCardId2: 'd' }, cards).map((c) => c.id), ['b', 'd']);
assert.deepEqual(deckCoverCards({ cards: list, coverCardId2: 'c' }, cards).map((c) => c.id), ['b', 'c']);
// Kinds not known yet: the first card of the list.
assert.deepEqual(deckCoverCards({ cards: [{ cardId: 'x', qty: 4 }] }, { x: { id: 'x', name: 'X' } as Card }).map((c) => c.id), ['x']);
assert.deepEqual(deckCoverCards({ cards: [] }, {}), []);

console.log('proxy-test ok');
