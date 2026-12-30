import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ROUNDS, MIN_GAP, MAX_GAP, BEDROCK_Y, FURY_MAX } from '../web/js/core/config.js';
import { carve, mound, pit, heightAt, TERRAIN_COLS } from '../web/js/core/terrain.js';
import {
  sanitizeLoadout, buildCastle, castleSize, toWorld, toLocal, castleHealth, heroPos, driveCastle, cellCentre,
} from '../web/js/core/castle.js';
import { createBattle, fire, skip, resolveAll, step, drive, forfeit, previewPath, practiceAgain } from '../web/js/core/battle.js';
import { damageCell, damageHero, explode, mendCell } from '../web/js/core/damage.js';
import { generateMap } from '../web/js/core/mapgen.js';
import { BIOMES, BIOME_BY_ID } from '../web/js/core/data/biomes.js';
import { ringAt, syncSigils, standsOn } from '../web/js/core/rings.js';
import { brokenCount, missingPieces, isBroken } from '../web/js/core/walls.js';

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
    name: '<img onerror=x>', castleLevel: 999, walls: [-3, 99, 'x'],
    crew: [{ type: 'nobody' }, { type: 'cannoneer', level: 99, col: 0, row: 0 }, { type: 'bowyer', col: 0, row: 0 }],
    perks: { powder: 40, watchtower: 3, drums: 3, ballista: 3 },
    wheels: { id: 'rocket', level: 50 },
  });
  assert.equal(l.castleLevel, 20);
  assert.equal(l.walls.length, 16);
  assert.deepEqual(l.walls.slice(0, 3), [1, 11, 1]);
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

function resolveStep(st, events) {
  step(st, events);
}

/** A still ring right in the path of a level shot from the first keep's cannoneer. */
function ringInTheWay(st, type) {
  const castle = st.sides[0].castle;
  return { id: 999, type, x: castle.x + 190, y: castle.y - 120, path: 'bob', ax: 0, ay: 0, period: 4, phase: 0, until: 99, spent: false };
}

test('a ring works for the whole volley and is gone afterwards', () => {
  const st = battle();
  st.h.fill(1000);
  st.wind = 0;
  st.obstacles = [];
  st.balloons = [];
  st.fields = [ringInTheWay(st, 'multiply2')];
  const hero = heroPos(st.sides[0].castle, st.sides[0].crew[0]);
  const ring = st.fields[0];
  const angle = Math.atan2(ring.y - hero.y, ring.x - hero.x);
  assert.ok(fire(st, { crew: 0, angle, power: 1 }).ok);
  const events = [];
  let most = 1;
  while (st.phase === 'resolve') {
    step(st, events);
    most = Math.max(most, st.projectiles.length);
  }
  assert.ok(events.some((e) => e.type === 'ring'), 'the shot should pass through');
  assert.equal(most, 2);
  assert.ok(!st.fields.some((f) => f.id === 999), 'used rings disappear');
});

test('rings move, and a shot meets them where they were when it was let go', () => {
  const st = battle();
  const ring = { id: 1, type: 'power', x: 900, y: 600, path: 'sway', ax: 100, ay: 0, period: 4, phase: 0 };
  assert.equal(ringAt(st, ring, 0).x, 900);
  assert.equal(Math.round(ringAt(st, ring, 1).x), 1000);
  const a = structuredClone(st);
  const b = structuredClone(st);
  b.ringT = 77;
  for (const copy of [a, b]) {
    fire(copy, { crew: 1, angle: -0.6, power: 0.9, t: 12.5 });
    resolveAll(copy);
  }
  assert.deepEqual(a, b, 'two screens with different clocks agree once the shot is sent');
});

test('a sigil raises its ring only while its keep stands on it, and only for that side', () => {
  const st = battle();
  st.h.fill(1000);
  const castle = st.sides[0].castle;
  st.fields = [];
  st.pickups = [{ id: 50, type: 'multiply2', x: castle.x + 110, until: 99 }];
  assert.deepEqual(syncSigils(st), [], "the friend's screen plays back what this returns");
  assert.equal(st.fields.length, 0);
  const res = drive(st, 70);
  assert.ok(standsOn(castle, st.pickups[0].x));
  assert.ok(res.events.some((e) => e.type === 'claim'));
  assert.equal(st.fields[0].side, 0);
  const at = ringAt(st, st.fields[0], 0);
  assert.ok(at.x > castle.x + 100, 'the ring hangs in front of the keep');
  drive(st, -70);
  assert.equal(st.fields.length, 0, 'driving off lowers it');
  assert.equal(st.pickups.length, 1, 'but the sigil stays');
});

test('whenever one side is offered a sigil, the other gets one on the next turn', () => {
  let offers = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const st = battle(seed);
    let owed = null;
    for (let turn = 0; turn < 20 && st.phase === 'aim'; turn++) {
      const before = new Set(st.pickups.map((p) => p.id));
      const side = st.active;
      skip(st);
      resolveAll(st);
      const fresh = st.pickups.filter((p) => !before.has(p.id));
      if (st.phase !== 'aim') break;
      assert.equal(st.active, 1 - side);
      if (owed === st.active && st.sides[st.active].castle.frozen === 0) {
        assert.equal(fresh.length, 1, `seed ${seed} turn ${turn}: the second sigil of the pair`);
      }
      owed = st.owed;
      offers += fresh.length;
    }
  }
  assert.ok(offers > 100, `sigils should turn up often, saw ${offers}`);
});

test('a wall loses pieces in step with its health and gets them back when mended', () => {
  const st = battle();
  const castle = st.sides[1].castle;
  const cell = castle.cells[0];
  let last = 0;
  for (let i = 0; i < 4; i++) {
    damageCell(st, 1, 0, cell.max * 0.2, 0, []);
    assert.equal(brokenCount(cell), missingPieces(cell));
    assert.ok(brokenCount(cell) > last);
    last = brokenCount(cell);
  }
  assert.equal(brokenCount(cell), 13, 'at a fifth of its health, four fifths of the wall is gone');
  mendCell(cell, cell.max * 0.5);
  assert.equal(brokenCount(cell), missingPieces(cell));
  assert.ok(brokenCount(cell) < last);
  damageCell(st, 1, 0, 9999, 0, []);
  assert.equal(brokenCount(cell), 16);
});

test('shots fly through a gap and reach whoever is behind it', () => {
  const st = battle();
  st.h.fill(1000);
  st.wind = 0;
  st.obstacles = [];
  st.balloons = [];
  st.fields = [];
  st.pickups = [];
  const castle = st.sides[1].castle;
  const hero = st.sides[1].crew.find((h) => h.cell === 0) || st.sides[1].crew[0];
  hero.cell = 0;
  const cell = castle.cells[0];
  const events = [];
  // Blow out the side facing the enemy.
  const face = { x: castle.x + castle.facing * 80, y: castle.y - 50 };
  damageCell(st, 1, 0, cell.max * 0.7, 0, events, face);
  const facing = castle.facing > 0 ? 3 : 0;
  assert.ok(isBroken(cell, facing, 1) && isBroken(cell, facing, 2), 'the gap opens on the side that was hit');
  assert.ok(cell.hp > 0, 'the room still stands');
});

test('on the practice range the same side keeps shooting', () => {
  const st = battle();
  st.simulate = true;
  st.active = 0;
  for (let i = 0; i < 6; i++) {
    assert.ok(fire(st, { crew: 0, angle: -0.7, power: 0.8 }).ok);
    resolveAll(st);
    practiceAgain(st);
    assert.equal(st.phase, 'aim');
    assert.equal(st.active, 0);
    assert.equal(st.round, 1);
  }
});

test('mortar dents the ground, except just ahead of its own keep where it raises a rampart', () => {
  const drop = (offset) => {
    const st = battle();
    st.h.fill(1000);
    st.wind = 0;
    st.obstacles = [];
    st.balloons = [];
    st.fields = [];
    st.pickups = [];
    st.simulate = true;
    const castle = st.sides[0].castle;
    const x = castle.x + castle.facing * offset;
    st.sides[0].crew[0].type = 'mason';
    fire(st, { crew: 0, angle: -1.2, power: 0.5 });
    const [p] = st.projectiles;
    Object.assign(p, { x, y: 960, vx: 0, vy: 600, leftOwn: true });
    resolveAll(st);
    return heightAt(st.h, x);
  };
  assert.ok(drop(250) < 985, 'a rampart just ahead');
  assert.ok(drop(520) > 1010, 'a dent anywhere else');
});

test('a blast hits the room it lands on harder than the rooms around it', () => {
  const st = battle();
  st.obstacles = [];
  st.balloons = [];
  const { castle } = st.sides[0];
  const at = cellCentre(castle, 0);
  const before = castle.cells.map((c) => c.hp);
  explode(st, at.x, at.y, { radius: 60, dmg: 60, charDmg: 0 }, []);
  const lost = castle.cells.map((c, i) => before[i] - c.hp);
  assert.equal(lost[0], Math.max(...lost));
  const around = lost.filter((n, i) => i && n > 0);
  assert.ok(around.length, 'neighbours feel it');
  assert.ok(around.every((n) => n < lost[0] * 0.7), 'but much less');
});
