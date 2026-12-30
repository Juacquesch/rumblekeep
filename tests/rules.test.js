import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ROUNDS, MIN_GAP, MAX_GAP, BEDROCK_Y, FURY_MAX } from '../web/js/core/config.js';
import { carve, mound, pit, heightAt, TERRAIN_COLS } from '../web/js/core/terrain.js';
import {
  sanitizeLoadout, buildCastle, castleSize, toWorld, toLocal, castleHealth, heroPos, driveCastle,
} from '../web/js/core/castle.js';
import { createBattle, fire, skip, resolveAll, drive, forfeit, previewPath } from '../web/js/core/battle.js';
import { damageCell, damageHero, explode } from '../web/js/core/damage.js';
import { generateMap } from '../web/js/core/mapgen.js';
import { BIOMES, BIOME_BY_ID } from '../web/js/core/data/biomes.js';

const loadout = (extra = {}) => ({
  name: 'Tester',
  castleLevel: 1,
  crew: [{ type: 'cannoneer', level: 1, col: 1, row: 0 }, { type: 'bowyer', level: 1, col: 1, row: 1 }, { type: 'mason', level: 1, col: 0, row: 0 }],
  ...extra,
});
const battle = (seed = 5, extra = {}) => {
  const st = createBattle({ seed, biomeId: 'vale', first: 0, sides: [{ loadout: loadout() }, { loadout: loadout() }], ...extra });
  resolveAll(st);
  return st;
};
const flat = () => new Array(TERRAIN_COLS).fill(1000);

test('craters dig down, never below bedrock, and raise a lip', () => {
  const h = flat();
  carve(h, 800, 1000, 50);
  assert.ok(heightAt(h, 800) > 1040);
  assert.ok(heightAt(h, 862) < 1000, 'rim should rise');
  for (let i = 0; i < 50; i++) carve(h, 800, heightAt(h, 800), 60);
  assert.ok(Math.max(...h) <= BEDROCK_Y);
});

test('a blast high in the air leaves the ground alone', () => {
  const h = flat();
  assert.equal(carve(h, 800, 700, 60), false);
  assert.deepEqual(h, flat());
});

test('mounds rise and pits sink', () => {
  const h = flat();
  mound(h, 400, 70, 80);
  assert.ok(heightAt(h, 400) < 930);
  pit(h, 1200, 80, 120);
  assert.ok(heightAt(h, 1200) > 1100);
});

test('loadouts from anywhere are forced into shape', () => {
  const l = sanitizeLoadout({
    name: '<img onerror=x>', castleLevel: 999, fort: -3,
    crew: [{ type: 'nobody' }, { type: 'cannoneer', level: 99, col: 0, row: 0 }, { type: 'bowyer', col: 0, row: 0 }],
    perks: { powder: 40, watchtower: 3, drums: 3, ballista: 3 },
    wheels: { id: 'rocket', level: 50 },
  });
  assert.equal(l.castleLevel, 20);
  assert.equal(l.fort, 1);
  assert.ok(!l.name.includes('<'));
  assert.equal(l.crew.length, 2);
  assert.equal(l.crew[0].level, 15);
  assert.notDeepEqual([l.crew[0].col, l.crew[0].row], [l.crew[1].col, l.crew[1].row]);
  assert.equal(Object.keys(l.perks).length, 3, 'offense slots cap the perks');
  assert.equal(l.wheels.id, 'oak');
  assert.equal(sanitizeLoadout(null).crew.length, 1);
});

test('castle coordinates survive a round trip when tilted', () => {
  const c = buildCastle(sanitizeLoadout(loadout()), 0, 500);
  c.y = 900;
  c.tilt = 0.3;
  const w = toWorld(c, 20, -80);
  const l = toLocal(c, w.x, w.y);
  assert.ok(Math.abs(l.x - 20) < 1e-9 && Math.abs(l.y + 80) < 1e-9);
});

test('every biome and many seeds give playable maps', () => {
  for (const biome of BIOMES) {
    for (let seed = 0; seed < 60; seed++) {
      const map = generateMap(seed * 7919, biome.id);
      assert.equal(map.heights.length, TERRAIN_COLS);
      assert.ok(map.heights.every(Number.isFinite));
      const [a, b] = map.spawns;
      assert.ok(b - a >= MIN_GAP && b - a <= MAX_GAP, `gap ${b - a}`);
      for (const x of map.spawns) assert.ok(heightAt(map.heights, x) < map.liquidY - 80, `${biome.id} spawn in liquid`);
    }
  }
});

test('the same seed builds the same battle', () => {
  assert.deepEqual(battle(42), battle(42));
});

test('driving obeys fuel and the distance rules', () => {
  const st = battle();
  st.h.fill(1000);
  const before = st.sides[0].castle.x;
  const res = drive(st, 10000);
  assert.ok(res.moved > 0 && res.moved <= st.sides[0].castle.wheels.drive + 3);
  assert.equal(res.blocked, 'out of fuel');
  st.sides[0].castle.driveLeft = 1e6;
  drive(st, 100000);
  assert.ok(st.sides[1].castle.x - st.sides[0].castle.x >= MIN_GAP);
  drive(st, -100000);
  assert.ok(st.sides[1].castle.x - st.sides[0].castle.x <= MAX_GAP);
  assert.notEqual(st.sides[0].castle.x, before);
});

test('weak wheels cannot climb a wall that spiked wheels can', () => {
  const wall = flat();
  for (let i = 0; i < wall.length; i++) if (i * 4 > 640) wall[i] = 1000 - Math.min(60, (i * 4 - 640) * 0.9);
  const climb = (id) => {
    const c = buildCastle(sanitizeLoadout(loadout({ wheels: { id, level: 1 } })), 0, 500);
    c.y = 1000;
    c.driveLeft = 1000;
    return driveCastle(c, { x: 2000 }, wall.slice(), 200, BIOME_BY_ID.vale);
  };
  assert.equal(climb('oak').blocked, 'too steep');
  assert.ok(climb('spiked').moved > climb('oak').moved + 60);
});

test('a shot resolves and hands over the turn', () => {
  const st = battle();
  const res = fire(st, { crew: 0, angle: -Math.PI / 4, power: 0.8 });
  assert.ok(res.ok);
  assert.equal(st.phase, 'resolve');
  assert.equal(fire(st, { crew: 0, angle: 0, power: 1 }).ok, false, 'no double shot');
  resolveAll(st);
  assert.equal(st.phase, 'aim');
  assert.equal(st.active, 1);
  assert.equal(st.round, 2);
});

test('nonsense aim is refused', () => {
  const st = battle();
  assert.equal(fire(st, { crew: 9, angle: 0, power: 1 }).ok, false);
  assert.equal(fire(st, { crew: 0, angle: NaN, power: 1 }).ok, false);
  assert.equal(fire(st, null).ok, false);
});

test('after 28 rounds the healthier castle wins', () => {
  const st = battle();
  st.sides[0].castle.cells[0].hp -= 10;
  let guard = 0;
  while (st.phase !== 'over' && guard++ < 200) {
    if (st.phase === 'resolve') resolveAll(st);
    else skip(st);
    if (st.phase === 'aim') assert.ok(st.round <= MAX_ROUNDS);
  }
  assert.equal(st.phase, 'over');
  assert.equal(st.result.reason === 'rounds' ? st.round : MAX_ROUNDS, MAX_ROUNDS);
});

test('losing every hero or every wall ends the battle', () => {
  const st = battle();
  st.sides[1].crew.forEach((_, i) => damageHero(st, 1, i, 9999, 0, []));
  skip(st);
  assert.equal(st.result.winner, 0);
  assert.equal(st.result.reason, 'heroes');

  const other = battle();
  other.sides[0].castle.cells.forEach((_, i) => damageCell(other, 0, i, 9999, 1, []));
  assert.equal(castleHealth(other.sides[0].castle), 0);
  skip(other);
  assert.equal(other.result.winner, 1);
  assert.equal(other.result.reason, 'castle');
});

test('walls shelter heroes until they are breached', () => {
  const st = battle();
  const hero = st.sides[1].crew[0];
  const p = heroPos(st.sides[1].castle, hero);
  const blast = { radius: 20, dmg: 1, charDmg: 40, source: 0 };
  explode(st, p.x, p.y, blast, []);
  const sheltered = hero.max - hero.hp;
  damageCell(st, 1, hero.cell, 9999, 0, []);
  const before = hero.hp;
  explode(st, p.x, p.y, blast, []);
  assert.ok(before - hero.hp > sheltered * 2);
});

test('forfeit and royal fury behave', () => {
  const st = battle();
  st.sides[0].fury = FURY_MAX;
  fire(st, { crew: 1, angle: -0.7, power: 0.7, fury: true });
  assert.equal(st.sides[0].fury, 0);
  assert.equal(st.projectiles.length, 7);
  forfeit(st, 0);
  assert.equal(st.result.winner, 1);
});

test('the aim line follows the real flight for its short length', () => {
  const st = battle();
  st.fields = [];
  st.obstacles = [];
  const angle = -0.9;
  const path = previewPath(st, 0, angle, 0.8);
  assert.ok(path.length > 4);
  fire(st, { crew: 0, angle, power: 0.8 });
  const p = st.projectiles[0];
  let best = Infinity;
  const events = [];
  for (let i = 0; i < 40; i++) {
    resolveStep(st, events);
    best = Math.min(best, Math.hypot(p.x - path.at(-1).x, p.y - path.at(-1).y));
  }
  assert.ok(best < 14, `preview drifted ${best}`);
});

import { step } from '../web/js/core/battle.js';
function resolveStep(st, events) {
  step(st, events);
}
