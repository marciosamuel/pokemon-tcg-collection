// Moving pockets of a binder. Run: npm test -- pockets
import assert from 'node:assert/strict';
import { movePocket, pocketAt, pocketCorner, type PageGrid } from '../src/features/binders/pockets';

const check = (name: string, fn: () => void) => {
  fn();
  console.log(`ok ${name}`);
};
const show = (order: string[]) => order.map((id) => (id.startsWith('blank:') ? '_' : id)).join('');
const abc = [...'abcdef'];

check('move forward and back, the ones in between shift', () => {
  assert.equal(show(movePocket(abc, 0, 3, 'move')), 'bcdaef');
  assert.equal(show(movePocket(abc, 4, 1, 'move')), 'aebcdf');
});
check('swap leaves the others where they are', () => assert.equal(show(movePocket(abc, 1, 4, 'swap')), 'aecdbf'));
check('past the end the card lands on the pocket it was left on', () => {
  const moved = movePocket(abc, 0, 8, 'move');
  assert.equal(show(moved), 'bcdef___a');
  assert.equal(show(movePocket(abc, 0, 7, 'swap')), '_bcdef_a');
  assert.equal(new Set(moved).size, moved.length);
});
check('the pocket right after the last one', () => {
  assert.equal(show(movePocket(abc, 0, 6, 'move')), 'bcdef_a');
  assert.equal(show(movePocket(abc, 5, 6, 'move')), 'abcde_f');
});
check('the same place changes nothing', () => assert.equal(movePocket(abc, 2, 2, 'move'), abc));

const page: PageGrid = { columns: 4, pockets: 12, pocketW: 70, pocketH: 98, gap: 6, pad: 13 };
check('every pocket is found by its middle', () => {
  for (let i = 0; i < 12; i++) {
    const { x, y } = pocketCorner(i, page);
    assert.equal(pocketAt(x + 35, y + 49, page), i);
  }
});
check('outside the page counts for the nearest pocket', () => {
  assert.equal(pocketAt(-50, -50, page), 0);
  assert.equal(pocketAt(900, 900, page), 11);
});
