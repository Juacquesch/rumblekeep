// Keeps of any shape in battle: perks under the base, rooms on the sides, and big ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCastle, sanitizeLoadout, minGap, halfSpan } from '../web/js/core/castle.js';
import { createBattle, resolveAll, drive } from '../web/js/core/battle.js';
import { damageCell } from '../web/js/core/damage.js';
import { repairCastle } from '../web/js/core/projectiles.js';
import { block, crewLimit } from '../web/js/core/shape.js';
import { validState, packState } from '../web/js/net/snapshot.js';
import { HEROES } from '../web/js/core/data/heroes.js';

/** Three wide, with a second floor that has a room out on each side. */
const winged = [...block(3, 2), { c: -1, r: 1, w: 1 }, { c: 3, r: 1, w: 1 }];

const keep = (extra = {}) => ({
  castleLevel: 6,
  rooms: winged,
  crew: [{ type: 'cannoneer', level: 1, col: 0, row: 0 }],
  ...extra,
});

function duel(mine = keep(), theirs = keep()) {
  const st = createBattle({ seed: 11, biomeId: 'vale', first: 0, sides: [{ loadout: mine }, { loadout: theirs }] });
  resolveAll(st);
  return st;
}

/** Where a room of the loadout (counted from the back) sits among a castle's cells. */
const indexOf = (castle, c, r) => {
  const col = castle.facing > 0 ? c + 1 : castle.cols - 2 - c;
  return r * castle.cols + col;
};

test('a keep is laid out on its base with a spare column at each end', () => {
  const castle = buildCastle(sanitizeLoadout(keep()), 0, 0);
  assert.deepEqual([castle.base, castle.cols, castle.rows, castle.overhang], [3, 5, 2, true]);
  assert.equal(castle.cells.filter((c) => !c.void).length, 8);
  assert.equal(castle.cells[indexOf(castle, -1, 0)].void, true, 'nothing under the room on the side');
  assert.equal(castle.cells[indexOf(castle, -1, 1)].void, undefined);
  assert.ok(halfSpan(castle) > (castle.base * 60) / 2, 'the side rooms reach past the base');
});

test('what stands in a spot wears down with the room above it and then stops working', () => {
  const st = duel(keep(), keep({ perks: { powder: 3, ward: 1 } }));
  const { castle } = st.sides[1];
  assert.deepEqual(castle.mounts.map((m) => [m.id, m.side]), [['powder', 'offense'], ['ward', 'defense']]);
  // The base is three wide: attack stands under the front room, defence under the back one.
  const under = indexOf(castle, 2, 0);
  const powder = castle.mounts.find((m) => m.id === 'powder');
  assert.equal(powder.col, under % castle.cols);
  assert.equal(castle.ward, 0, 'it has to charge first');
  castle.ward = 1;

  const events = [];
  damageCell(st, 1, under, Math.round(powder.max / 2), 0, events);
  assert.ok(powder.hp > 0 && powder.hp < powder.max, 'worn, still working');
  assert.equal(castle.perks.powder, 3);
  assert.ok(!events.some((e) => e.type === 'perkdown'));

  damageCell(st, 1, under, 9999, 0, events);
  assert.equal(powder.hp, 0);
  assert.equal(castle.perks.powder, undefined, 'off for the rest of the battle');
  assert.equal(castle.ward, 1, 'the ward stands elsewhere');
  assert.equal(events.filter((e) => e.type === 'perkdown').length, 1);

  damageCell(st, 1, indexOf(castle, 0, 0), 9999, 0, events);
  assert.equal(castle.ward, 0);
  assert.equal(events.filter((e) => e.type === 'perkdown').length, 2);
  assert.ok(validState({ ...packState(st), phase: 'aim' }), 'a friend can be told about it');
});

test('a keep has one spot for attack and one for defence', () => {
  const st = duel(keep(), keep({ perks: { powder: 3, drums: 2, bulwark: 2, ward: 1 } }));
  const { castle } = st.sides[1];
  assert.deepEqual(Object.keys(castle.perks), ['powder', 'bulwark']);
  assert.deepEqual(castle.mounts.map((m) => m.id), ['powder'], 'the bulwark is the ground floor itself');
});

test('a hit upstairs leaves the perks alone', () => {
  const st = duel(keep(), keep({ perks: { powder: 1 } }));
  const { castle } = st.sides[1];
  damageCell(st, 1, indexOf(castle, 2, 1), 9999, 0, []);
  assert.equal(castle.mounts[0].hp, castle.mounts[0].max);
});

test('a room on the side falls with the one that carries it, unless a foundation holds it', () => {
  for (const beams of [[], [{ col: -1, row: 1 }]]) {
    const st = duel(keep(), keep({ beams }));
    const { castle } = st.sides[1];
    damageCell(st, 1, indexOf(castle, 0, 0), 9999, 0, []);
    damageCell(st, 1, indexOf(castle, 0, 1), 9999, 0, []);
    const wing = castle.cells[indexOf(castle, -1, 1)];
    assert.equal(wing.hp > 0, beams.length > 0, beams.length ? 'resting on its foundation' : 'nothing left to hang from');
  }
});

test('nobody can mend a room into a place where none was built', () => {
  const st = duel();
  const { castle } = st.sides[1];
  const before = castle.cells.map((c) => c.hp);
  for (let i = 0; i < 6; i++) repairCastle(st, 1, castle.x, castle.y - 60, 80, []);
  castle.cells.forEach((cell, i) => {
    if (cell.void) assert.deepEqual([cell.hp, before[i]], [0, 0]);
  });
});

test('more rooms bring more heroes into the fight', () => {
  const crew = HEROES.slice(0, 10).map((h) => ({ type: h.id, level: 1 }));
  for (const [rooms, heroes] of [[block(3, 2), 3], [block(4, 3), 5], [block(7, 3), 8], [block(8, 4), 10]]) {
    assert.equal(crewLimit(rooms.length), heroes);
    assert.equal(sanitizeLoadout(keep({ rooms, crew })).crew.length, heroes);
  }
});

test('the widest keeps still start apart and cannot be driven into each other', () => {
  const huge = [...block(8, 3), { c: -1, r: 1, w: 1 }, { c: 8, r: 1, w: 1 }];
  for (let seed = 1; seed <= 25; seed++) {
    const st = createBattle({ seed, sides: [{ loadout: keep({ rooms: huge }) }, { loadout: keep({ rooms: huge }) }] });
    resolveAll(st);
    const [a, b] = st.sides.map((s) => s.castle);
    assert.ok(b.x - a.x >= minGap(a, b) - 1, `seed ${seed}: gap ${b.x - a.x}`);
    for (let i = 0; i < 40; i++) drive(st, 1);
    resolveAll(st);
    assert.ok(b.x - a.x >= minGap(a, b) - 1, `seed ${seed} after driving: gap ${b.x - a.x}`);
    assert.ok(validState({ ...packState(st), phase: 'aim' }));
  }
});

test('a cut across a whole floor crumbles everything above, but for the column on a foundation', () => {
  const crew = [{ type: 'cannoneer', level: 5, col: 0, row: 2 }, { type: 'bowyer', level: 5, col: 3, row: 2 }];
  const rooms = [...block(4, 3), { c: -1, r: 1, w: 1 }, { c: 4, r: 1, w: 1 }];
  const st = createBattle({ seed: 4, biomeId: 'vale', first: 0, sides: [
    { loadout: { castleLevel: 8, rooms, crew } },
    { loadout: { castleLevel: 8, rooms, crew, beams: [{ col: 2, row: 1 }] } },
  ] });
  const { castle, crew: heroes } = st.sides[1];
  const where = heroes.map((h) => h.cell);
  const post = castle.cells.findIndex((c) => c.beam);
  for (let c = 0; c < 4; c++) damageCell(st, 1, indexOf(castle, c, 0), 9999, 0, []);
  const left = castle.cells.map((c, i) => (c.hp > 0 ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual(left, [post, post + castle.cols], 'the post and what stands straight on it');
  assert.deepEqual(heroes.map((h) => h.cell), where, 'the crew keep their floors');
  assert.ok(heroes.every((h) => h.alive));
});
