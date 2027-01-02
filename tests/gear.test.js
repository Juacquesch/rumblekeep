// The contraptions under the keep: what they shoot, and what the quieter ones change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, resolveAll, skip, fire, previewGear } from '../web/js/core/battle.js';
import { damageCell, damageHero } from '../web/js/core/damage.js';
import { turnsToShot, launchGear } from '../web/js/core/gear.js';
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

/** Looses only what is loaded, at this many degrees above level, without the hero's own throw. */
function weapons(st, elevation) {
  const sim = structuredClone(st);
  Object.assign(sim, { phase: 'resolve', resolveKind: 'shot', resolveTime: 0, simulate: true });
  sim.shot = { side: 0, crew: 0, damage: 0, kills: 0, rooms: {}, boons: [] };
  const events = [];
  launchGear(sim, 0, -(elevation * Math.PI) / 180, events);
  resolveAll(sim, events);
  return { sim, events };
}

/** The first aim, from flat to steep, at which the weapons hurt the other keep. */
function aimThatLands(st) {
  for (let e = 10; e <= 78; e += 2) {
    const shot = weapons(st, e);
    if (health(shot.sim.sides[1].castle) < health(st.sides[1].castle)) return shot;
  }
  return null;
}

test('a crossbow loads on every third turn and waits for the throw', () => {
  const st = duel(keep({ ballista: 3 }), keep());
  const events = skipTo(st, 3);
  assert.ok(events.some((e) => e.type === 'gearready' && e.id === 'ballista'), 'loaded on turn three');
  assert.ok(!events.some((e) => e.type === 'gearshot'), 'and holds it');
  assert.equal(st.phase, 'aim');
  assert.deepEqual(st.sides[0].loaded, ['ballista']);
  assert.ok(validState(packState(st)));
  assert.ok(fire(st, { crew: 0, angle: -0.8, power: 0.9 }).ok);
  assert.deepEqual(st.sides[0].loaded, []);
  const flown = [];
  resolveAll(st, flown);
  assert.equal(flown.filter((e) => e.type === 'gearshot' && e.id === 'ballista').length, 1);
});

test('a weapon that was not used stays loaded', () => {
  const st = duel(keep({ ballista: 1 }), keep());
  skipTo(st, 4);
  assert.deepEqual(st.sides[0].loaded, ['ballista']);
});

test('the bolt follows the aim, and always has the strength to reach', () => {
  for (const biome of BIOMES) {
    let landed = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const st = duel(keep({ ballista: 3 }), keep(), seed, biome.id);
      skipTo(st, 3);
      const [low, high] = [-0.5, -1].map((angle) => previewGear(st, angle)[0].points.at(-1));
      assert.ok(high.y < low.y, 'a steeper aim sends it higher');
      if (aimThatLands(st)) landed++;
    }
    assert.ok(landed >= 5, `${biome.id}: an aim that lands in only ${landed} of 6 sieges`);
  }
});

test('the mortar loads on the fourth turn and bursts over more than one room', () => {
  const st = duel(keep({ mortar: 5 }), keep());
  assert.ok(!skipTo(st, 3).some((e) => e.type === 'gearready'));
  resolveAll(st);
  assert.ok(skipTo(st, 4).some((e) => e.type === 'gearready' && e.id === 'mortar'));
  const aims = [...Array(35).keys()].map((i) => weapons(st, 10 + i * 2));
  assert.ok(aims.every((shot) => shot.events.some((e) => e.type === 'gearshot' && e.id === 'mortar')));
  const most = Math.max(...aims.map((shot) => shot.events.filter((e) => e.type === 'damage' && e.target === 'room').length));
  assert.ok(most >= 2, `the best aim broke into only ${most} room(s)`);
});

test('a ward swallows a bolt like any other shot', () => {
  const st = duel(keep({ ballista: 1 }), keep({ ward: 1 }));
  skipTo(st, 3);
  st.sides[1].castle.ward = 1;
  let swallowed = null;
  for (let e = 10; e <= 78 && !swallowed; e += 2) {
    const shot = weapons(st, e);
    if (shot.events.some((ev) => ev.type === 'ward')) swallowed = shot;
  }
  assert.ok(swallowed);
  assert.equal(swallowed.sim.sides[1].castle.ward, 1, 'one shot does not use it up');
});

test('turnsToShot counts down to the turn a gear loads', () => {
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
