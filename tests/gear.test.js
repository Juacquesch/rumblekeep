// The contraptions under the keep: what they shoot, and what the quieter ones change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, resolveAll, skip } from '../web/js/core/battle.js';
import { damageCell, damageHero } from '../web/js/core/damage.js';
import { turnsToShot } from '../web/js/core/gear.js';
import { block } from '../web/js/core/shape.js';
import { BIOMES } from '../web/js/core/data/biomes.js';
import { validState, packState } from '../web/js/net/snapshot.js';

const keep = (perks = {}) => ({
  castleLevel: 14,
  rooms: block(4, 3),
  perks,
  crew: [{ type: 'cannoneer', level: 1, col: 0, row: 0 }, { type: 'bowyer', level: 1, col: 3, row: 1 }],
});

function duel(mine, theirs, seed = 11, biomeId = 'vale') {
  const st = createBattle({ seed, biomeId, first: 0, sides: [{ loadout: mine }, { loadout: theirs }] });
  resolveAll(st);
  return st;
}

/** Passes turns until side 0 starts its `turn`-th one, returning everything that happened then. */
function skipTo(st, turn) {
  let events = [];
  while (st.phase !== 'over' && !(st.active === 0 && st.sides[0].turns >= turn)) {
    events = [];
    skip(st, events);
    if (st.active === 0 && st.sides[0].turns >= turn) break;
    resolveAll(st, events);
  }
  return events;
}

const health = (castle) => castle.cells.reduce((n, c) => n + c.hp, 0) + 0;

test('a crossbow shoots a real bolt on every third turn, and it lands', () => {
  for (const biome of BIOMES) {
    let landed = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const st = duel(keep({ ballista: 3 }), keep(), seed, biome.id);
      const events = skipTo(st, 3);
      assert.ok(events.some((e) => e.type === 'gearshot' && e.id === 'ballista'), 'loosed on turn three');
      assert.equal(st.phase, 'resolve');
      assert.equal(st.resolveKind, 'gear');
      assert.equal(st.projectiles[0].kind, 'siegebolt');
      assert.ok(validState(packState(st)), 'a friend can be shown it in the air');
      const before = health(st.sides[1].castle);
      const turn = st.sides[0].turns;
      resolveAll(st);
      assert.equal(st.phase, 'aim');
      assert.equal(st.active, 0, 'it costs no turn');
      assert.equal(st.sides[0].turns, turn);
      if (health(st.sides[1].castle) < before) landed++;
    }
    assert.ok(landed >= 4, `${biome.id}: only ${landed} of 6 bolts hit`);
  }
});

test('the mortar waits for the fourth turn and bursts over more than one room', () => {
  const st = duel(keep({ mortar: 5 }), keep());
  assert.ok(!skipTo(st, 3).some((e) => e.type === 'gearshot'));
  resolveAll(st);
  const events = skipTo(st, 4);
  assert.ok(events.some((e) => e.type === 'gearshot' && e.id === 'mortar'));
  const before = health(st.sides[1].castle);
  const hits = [];
  resolveAll(st, hits);
  assert.ok(health(st.sides[1].castle) < before);
  assert.ok(hits.filter((e) => e.type === 'damage' && e.target === 'room').length >= 2);
});

test('a ward swallows a bolt like any other shot', () => {
  const st = duel(keep({ ballista: 1 }), keep({ ward: 1 }));
  skipTo(st, 3);
  const events = [];
  resolveAll(st, events);
  assert.ok(events.some((e) => e.type === 'ward'));
  assert.equal(st.sides[1].castle.ward, 0);
});

test('turnsToShot counts down to the turn a gear looses', () => {
  assert.deepEqual([1, 2, 3, 4].map((t) => turnsToShot('ballista', t)), [2, 1, 0, 2]);
  assert.deepEqual([3, 4, 5].map((t) => turnsToShot('mortar', t)), [1, 0, 3]);
});

test('shields soften enemy blows only, and wool protects the heroes', () => {
  const bare = duel(keep(), keep());
  const clad = duel(keep(), keep({ shields: 4 }));
  const woolly = duel(keep(), keep({ wool: 5 }));
  const room = (st) => st.sides[1].castle.cells.findIndex((c, i) => !c.void && i > st.sides[1].castle.cols);
  const plain = damageCell(bare, 1, room(bare), 50, 0, []);
  const softened = damageCell(clad, 1, room(clad), 50, 0, []);
  assert.equal(softened, Math.round(plain * 0.8));
  assert.equal(damageCell(clad, 1, room(clad) + 1, 50, 1, []), 50, 'their own falls are not an enemy blow');
  assert.equal(damageHero(bare, 1, 0, 40, 0, []), 40);
  assert.equal(damageHero(woolly, 1, 0, 40, 0, []), 26);
});

test('the pitch cauldron sets alight what a shot hurt most, more often the higher it is', () => {
  const lit = (level) => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const st = duel(keep({ pitch: level }), keep(), seed);
      st.phase = 'resolve';
      st.resolveKind = 'shot';
      st.shot = { side: 0, crew: 0, damage: 0, kills: 0, rooms: {} };
      const target = st.sides[1].castle.cells.findIndex((c) => !c.void);
      damageCell(st, 1, target, 20, 0, []);
      const events = [];
      resolveAll(st, events);
      if (events.some((e) => e.type === 'gear' && e.id === 'pitch')) n++;
    }
    return n;
  };
  assert.equal(lit(0), 0);
  const [low, high] = [lit(1), lit(5)];
  assert.ok(low > 0 && low < 25, `level 1 lit ${low} of 60`);
  assert.ok(high > 30, `level 5 lit ${high} of 60`);
});
