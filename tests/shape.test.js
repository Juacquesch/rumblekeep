import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ROOMS, baseOf, columnLimit, isLegal, buildSpots, canBuild, canDemolish, towerColumns, block, legalise,
  crewLimit, nextCrewAt, beamLimit,
} from '../web/js/core/shape.js';
import { makeRng, pick } from '../web/js/core/rng.js';

/** Builds until there is nowhere left to go. */
function fill(rooms, rng) {
  for (let spots = buildSpots(rooms); spots.length; spots = buildSpots(rooms)) {
    rooms.push({ ...(rng ? pick(rng, spots) : spots[0]), w: 1 });
  }
  return rooms;
}
const heights = (rooms) => {
  const { from, to } = baseOf(rooms);
  return Array.from({ length: to - from + 1 }, (_, i) => rooms.filter((x) => x.c === from + i).length);
};

test('columns may stand 3, 4, 5 then 6 high, counting in from either end of the base', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((c) => columnLimit(c, 0, 4)), [3, 4, 5, 4, 3]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((c) => columnLimit(c, 0, 7)), [3, 4, 5, 6, 6, 5, 4, 3]);
  assert.deepEqual([0, 1].map((c) => columnLimit(c, 0, 1)), [3, 3]);
});

test('a full castle is eight wide, six high and has one overhang a side on the second floor', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rooms = fill(block(2, 2), makeRng(seed));
    assert.ok(isLegal(rooms));
    assert.equal(rooms.length, MAX_ROOMS);
    assert.deepEqual(heights(rooms), [3, 4, 5, 6, 6, 5, 4, 3]);
    const { from, to } = baseOf(rooms);
    const outside = rooms.filter((x) => x.c < from || x.c > to);
    assert.deepEqual(outside.map((x) => [x.c, x.r]).sort((a, b) => a[0] - b[0]), [[from - 1, 1], [to + 1, 1]]);
  }
});

test('an upper room may hang one out from the base, never two, and only on the second floor', () => {
  const rooms = block(3, 2);
  assert.ok(canBuild(rooms, -1, 1), 'one out on the second floor');
  assert.ok(canBuild(rooms, 3, 1), 'on either side');
  assert.ok(canBuild(rooms, -1, 0), 'the ground floor widens the base');
  const hung = [...rooms, { c: -1, r: 1, w: 1 }];
  assert.ok(!canBuild(hung, -2, 1), 'never two out');
  assert.ok(!canBuild(hung, -1, 2), 'nothing is built on an overhang');
  assert.ok(canBuild(rooms, 0, 2), 'and each column can still go up');
});

test('widening the base lets the inner columns go higher', () => {
  const rooms = block(3, 3);
  assert.ok(!canBuild(rooms, 0, 3), 'the end columns stop at three');
  assert.ok(canBuild(rooms, 1, 3), 'the middle one goes to four');
  assert.ok(canBuild([...rooms, { c: -1, r: 0, w: 1 }], 0, 3), 'once it is no longer an end');
});

test('rooms come down only if what is left still stands up to the rules', () => {
  const rooms = block(3, 2);
  assert.ok(canDemolish(rooms, 1, 1));
  assert.ok(!canDemolish(rooms, 1, 0), 'not from under another, nor out of the middle of the base');
  assert.ok(!canDemolish(block(2, 2), 0, 1), 'four rooms at the very least');
  const tall = [...block(3, 3), { c: 1, r: 3, w: 1 }];
  assert.ok(canDemolish(tall, 1, 3));
  assert.ok(canDemolish(tall, 0, 2), 'the end room beside it holds nothing');
});

test('the ends of the base wear towers, and the middle once it rises above its neighbours', () => {
  assert.deepEqual([...towerColumns(block(3, 2))].sort(), [0, 2]);
  assert.deepEqual([...towerColumns([...block(3, 2), { c: 1, r: 2 }])].sort(), [0, 1, 2]);
  const five = [...block(5, 3), { c: 1, r: 3 }, { c: 2, r: 3 }, { c: 3, r: 3 }, { c: 2, r: 4 }];
  assert.deepEqual([...towerColumns(five)].sort(), [0, 2, 4]);
  const four = [...block(4, 3), { c: 1, r: 3 }, { c: 2, r: 3 }];
  assert.deepEqual([...towerColumns(four)].sort(), [0, 1, 2, 3]);
});

test('rooms from anywhere are forced into a legal shape', () => {
  assert.deepEqual(legalise('nonsense'), block(2, 2));
  assert.deepEqual(legalise([{ c: 0, r: 0 }]), block(2, 2));
  const odd = legalise([...block(3, 2), { c: 9, r: 0, w: 1 }, { c: 0, r: 5, w: 1 }, { c: -2, r: 1, w: 1 }, { c: 0, r: 1, w: 9 }]);
  assert.ok(isLegal(odd));
  assert.equal(odd.length, 6);
});

test('heroes and foundations come with rooms', () => {
  assert.deepEqual([4, 6, 8, 9, 12, 16, 21, 27, 38].map(crewLimit), [3, 3, 3, 4, 5, 6, 8, 10, 10]);
  assert.deepEqual([4, 9, 26, 27].map(nextCrewAt), [9, 12, 27, null]);
  assert.deepEqual([4, 6, 11, 12, 18, 38].map(beamLimit), [0, 1, 1, 2, 3, 3]);
});
