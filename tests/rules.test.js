import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ROUNDS, MIN_GAP, MAX_GAP, BEDROCK_Y, FURY_MAX } from '../web/js/core/config.js';
import { carve, mound, pit, heightAt, TERRAIN_COLS, REPOSE } from '../web/js/core/terrain.js';
import {
  sanitizeLoadout, buildCastle, toWorld, toLocal, castleHealth, heroPos, driveCastle, cellCentre, halfSpan,
} from '../web/js/core/castle.js';
import { createBattle, favouriteCrew, fire, skip, resolveAll, step, drive, forfeit, previewPath, practiceAgain } from '../web/js/core/battle.js';
import { damageCell, damageHero, explode, mendCell } from '../web/js/core/damage.js';
import { repairCastle, makeProjectile } from '../web/js/core/projectiles.js';
import { generateMap } from '../web/js/core/mapgen.js';
import { HERO_BY_ID } from '../web/js/core/data/heroes.js';
import { BIOMES, BIOME_BY_ID } from '../web/js/core/data/biomes.js';
import { ringAt, syncSigils, standsOn, RING_ROUNDS } from '../web/js/core/rings.js';
import { brokenCount, missingPieces, isBroken, isCut, reshape, cover, PIECE_COUNT, PIECES_X, PIECES_Y, WHOLE } from '../web/js/core/walls.js';
import { makeRng, range } from '../web/js/core/rng.js';
import { FIELDS } from '../web/js/core/data/fields.js';
import { HEROES, KINDS } from '../web/js/core/data/heroes.js';
import { validState, packState } from '../web/js/net/snapshot.js';
import { block, isLegal } from '../web/js/core/shape.js';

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

test('craters dig down, never below bedrock, and raise no wall around themselves', () => {
  const h = flat();
  carve(h, 800, 1000, 50);
  assert.ok(heightAt(h, 800) > 1020);
  assert.ok(Math.min(...h) >= 999.9, 'nothing stands higher than the ground did');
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
    name: '<img onerror=x>', castleLevel: 999,
    rooms: [{ c: 5, r: 0, w: -3 }, { c: 6, r: 0, w: 99 }, { c: 5, r: 1, w: 'x' }, { c: 6, r: 1, w: 2 }, { c: 40, r: 3, w: 1 }],
    crew: [{ type: 'nobody' }, { type: 'cannoneer', level: 99, col: 5, row: 0 }, { type: 'bowyer', col: 5, row: 0 }],
    perks: { powder: 40, watchtower: 3, drums: 3, ballista: 3 },
    wheels: { id: 'rocket', level: 50 },
  });
  assert.equal(l.castleLevel, 45);
  assert.ok(isLegal(l.rooms), 'the stray room is gone');
  assert.deepEqual(l.rooms.map((x) => [x.c, x.r, x.w]), [[0, 0, 1], [1, 0, 11], [0, 1, 1], [1, 1, 2]], 'counted from the back of the base');
  assert.ok(!l.name.includes('<'));
  assert.equal(l.crew.length, 2);
  assert.equal(l.crew[0].level, 15);
  assert.notDeepEqual([l.crew[0].col, l.crew[0].row], [l.crew[1].col, l.crew[1].row]);
  assert.deepEqual(Object.keys(l.perks), ['powder'], 'one spot for attack');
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
  st.sides[0].castle.cells[1].hp -= 10;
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
  assert.equal(st.projectiles.length, HERO_BY_ID.bowyer.shot.count + 2);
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
  return { id: 999, type, x: castle.x + 190, y: castle.y - 120, ax: 0, ay: 0, seed: 1, beat: 1, until: 99, spent: false };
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

/** A still shot through rings stacked on one spot; returns the state as the last ring is met. */
function throughAll(types) {
  const st = battle();
  st.h.fill(1000);
  st.wind = 0;
  st.obstacles = [];
  st.balloons = [];
  const first = ringInTheWay(st, types[0]);
  const hero = heroPos(st.sides[0].castle, st.sides[0].crew[0]);
  st.fields = types.map((type, i) => ({ ...first, id: 900 + i, type }));
  assert.ok(fire(st, { crew: 0, angle: Math.atan2(first.y - hero.y, first.x - hero.x), power: 1 }).ok);
  const events = [];
  while (st.phase === 'resolve' && events.filter((e) => e.type === 'ring').length < types.length) step(st, events);
  return st;
}

test('a shot keeps every ring it flies through', () => {
  const plain = throughAll(['multiply2']).projectiles[0].dmg;
  const stacked = throughAll(['power', 'multiply2', 'multiply2']);
  assert.equal(stacked.projectiles.length, 4, 'two, then each in two again');
  for (const p of stacked.projectiles) assert.ok(Math.abs(p.dmg - plain * 1.5) < 1e-9, 'and all of them are mighty');
  const giant = throughAll(['giant', 'power']).projectiles[0];
  assert.ok(Math.abs(giant.dmg - plain * 1.8) < 1e-9);
});

test('a ring marked ALL blesses every shot of the throw, whichever one went through it', () => {
  const st = throughAll(['multiply3']);
  const [one, two, three] = st.projectiles;
  const plain = one.dmg;
  // A Might Ring in the path of one of the three alone.
  st.fields = [{ id: 999, type: 'power', x: two.x, y: two.y, ax: 0, ay: 0, seed: 1, beat: 1, until: 99, spent: false }];
  Object.assign(one, { x: two.x - 400 });
  Object.assign(three, { x: two.x + 400 });
  step(st, []);
  for (const p of st.projectiles) assert.ok(Math.abs(p.dmg - plain * 1.5) < 1e-9, `${p.dmg} of ${plain * 1.5}`);
});

test('one shot can win the whole throw two ALL rings, and the state stays fit to send', () => {
  const st = throughAll(['multiply3']);
  const two = st.projectiles[1];
  const ring = (id, type) => ({ id, type, x: two.x, y: two.y, ax: 0, ay: 0, seed: 1, beat: 1, until: 99, spent: false });
  st.fields = [ring(998, 'power'), ring(999, 'blaze')];
  step(st, []);
  for (const p of st.projectiles) {
    assert.deepEqual([...p.rings].filter((id) => id >= 998).sort(), [998, 999]);
    assert.ok(p.kindled, 'alight');
  }
  assert.ok(validState(packState(st)));
});

test('a springy shot bounces once off the ground before it lands', () => {
  const st = throughAll(['bounce']);
  Object.assign(st.projectiles[0], { vx: 240, vy: 0 }); // dropped well short of the other keep
  const events = [];
  while (st.phase === 'resolve') step(st, events);
  assert.equal(events.filter((e) => e.type === 'bounce' && e.kind === 'ground').length, 1);
});

test('a cluster shot scatters bomblets, and a storm shot calls lightning', () => {
  const st = throughAll(['cluster', 'thunder']);
  const events = [];
  let most = 0;
  while (st.phase === 'resolve') {
    step(st, events);
    // The wrecking ball that carries on down through the floors is not one of them.
    most = Math.max(most, st.projectiles.filter((p) => p.kind === 'bomb').length);
  }
  assert.equal(most, 3);
  assert.ok(events.some((e) => e.type === 'lightning'));
});

test('every kind of ring can be flown through and the shot still ends', () => {
  for (const type of Object.keys(FIELDS)) {
    const st = throughAll([type]);
    const events = [];
    resolveAll(st, events);
    assert.notEqual(st.phase, 'resolve', type);
    assert.ok(validState(packState(st)), type);
  }
});

test('rings move, and a shot meets them where they were when it was let go', () => {
  const st = battle();
  const ring = { id: 1, type: 'power', x: 900, y: 600, ax: 100, ay: 60, seed: 4242, beat: 1.5 };
  let last = ringAt(st, ring, 0);
  let widest = 0;
  let fastest = 0;
  for (let t = 0.05; t < 600; t += 0.05) {
    const at = ringAt(st, ring, t);
    assert.ok(Math.abs(at.x - ring.x) <= ring.ax && Math.abs(at.y - ring.y) <= ring.ay, 'it keeps to its own patch');
    widest = Math.max(widest, Math.abs(at.x - ring.x));
    fastest = Math.max(fastest, Math.hypot(at.x - last.x, at.y - last.y) / 0.05);
    last = at;
  }
  assert.ok(widest > 60, `it roams most of the patch, saw ${widest}`);
  assert.ok(fastest < 120, `it drifts gently, peaked at ${fastest}`);
  assert.deepEqual(ringAt(st, ring, 33.3), ringAt(st, structuredClone(ring), 33.3));
  const a = structuredClone(st);
  const b = structuredClone(st);
  b.ringT = 77;
  for (const copy of [a, b]) {
    fire(copy, { crew: 1, angle: -0.6, power: 0.9, t: 12.5 });
    resolveAll(copy);
  }
  assert.deepEqual(a, b, 'two screens with different clocks agree once the shot is sent');
});

test('the sky holds rings in patches of their own and never more than one cloud', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const st = battle(seed);
    const free = st.fields.filter((f) => f.side === undefined);
    assert.equal(free.length, 2, 'one to aim for and one to dodge');
    assert.equal(free.filter((f) => !FIELDS[f.type].good).length, 1, `seed ${seed}`);
    for (const a of free) {
      for (const b of free) {
        if (a.id >= b.id) continue;
        const apart = Math.abs(a.x - b.x) >= a.ax + b.ax || Math.abs(a.y - b.y) >= a.ay + b.ay;
        assert.ok(apart, `seed ${seed}: two patches overlap`);
      }
    }
  }
});

test('an unused ring is gone after two rounds and the sky never fills up', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const st = battle(seed);
    const born = new Map();
    let turns = 0;
    while (st.phase === 'aim' && turns++ < 24) {
      for (const f of st.fields) if (f.side === undefined && !born.has(f.id)) born.set(f.id, st.round);
      const free = st.fields.filter((f) => f.side === undefined);
      assert.ok(free.length >= 1 && free.length <= 3, `seed ${seed}: ${free.length} rings`);
      for (const f of free) assert.ok(st.round - born.get(f.id) < RING_ROUNDS, 'it has outstayed its welcome');
      skip(st);
      resolveAll(st);
    }
  }
});

test('a sigil raises its ring only while its keep stands on it, and only for that side', () => {
  const st = battle();
  st.h.fill(1000);
  const castle = st.sides[0].castle;
  st.fields = [];
  st.pickups = [{ id: 50, type: 'multiply2', x: castle.x + 110, side: 1, until: 99 }];
  drive(st, 70);
  assert.equal(st.fields.length, 0, 'the other side cannot use it');
  drive(st, -70);
  castle.driveLeft = castle.wheels.drive; // that used up the fuel
  st.pickups = [{ id: 50, type: 'multiply2', x: castle.x + 110, side: 0, until: 99 }];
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
      assert.ok(st.pickups.length <= 1 && st.pickups.every((p) => p.side === st.active), 'one circle, for the side to play');
      assert.ok(st.pickups.every((p) => !before.has(p.id)), 'a circle is gone after its turn');
      assert.ok(st.fields.filter((f) => f.side !== undefined).length <= 1, 'and so is its ring');
      const { frozen, rooted } = st.sides[st.active].castle;
      if (owed === st.active && !frozen && !rooted) {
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
  const cell = castle.cells[1];
  let last = 0;
  for (let i = 0; i < 4; i++) {
    damageCell(st, 1, 1, cell.max * 0.2, 0, []);
    assert.equal(brokenCount(cell), missingPieces(cell));
    assert.ok(brokenCount(cell) > last);
    last = brokenCount(cell);
  }
  assert.ok(brokenCount(cell) >= 24, 'at a fifth of its health, four fifths of the wall is gone');
  mendCell(cell, cell.max * 0.5);
  assert.equal(brokenCount(cell), missingPieces(cell));
  assert.ok(brokenCount(cell) < last);
  damageCell(st, 1, 1, 9999, 0, []);
  assert.equal(brokenCount(cell), PIECE_COUNT);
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
  const hero = st.sides[1].crew.find((h) => h.cell === 1) || st.sides[1].crew[0];
  hero.cell = 1;
  const cell = castle.cells[1];
  const events = [];
  // Blow out the side facing the enemy.
  const face = { x: castle.x + castle.facing * 80, y: castle.y - 50 };
  damageCell(st, 1, 1, cell.max * 0.7, 0, events, face);
  const facing = castle.facing > 0 ? PIECES_X - 1 : 0;
  assert.ok(isBroken(cell, facing, 2) && isBroken(cell, facing, 3), 'the gap opens on the side that was hit');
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
  const at = cellCentre(castle, 1);
  const before = castle.cells.map((c) => c.hp);
  explode(st, at.x, at.y, { radius: 60, dmg: 60, charDmg: 0 }, []);
  const lost = castle.cells.map((c, i) => before[i] - c.hp);
  assert.equal(lost[1], Math.max(...lost));
  const around = lost.filter((n, i) => i !== 1 && n > 0);
  assert.ok(around.length, 'neighbours feel it');
  assert.ok(around.every((n) => n < lost[1] * 0.7), 'but much less');
});

/** A three-wide, two-high keep to knock about, with a hero upstairs at the back. */
function tallBattle(extra = {}) {
  const keep = loadout({ rooms: block(3, 2), crew: [{ type: 'cannoneer', level: 1, col: 0, row: 1 }, { type: 'bowyer', level: 1, col: 1, row: 0 }], ...extra });
  const st = createBattle({ seed: 9, biomeId: 'vale', first: 0, sides: [{ loadout: loadout() }, { loadout: keep }] });
  resolveAll(st);
  const { castle, crew } = st.sides[1];
  const at = (c, r) => castle.cells.findIndex((cell) => cell.c === c + 1 && cell.r === r); // past the spare column
  const smash = (c, r, events = []) => damageCell(st, 1, at(c, r), 9999, 0, events);
  return { st, castle, crew, at, smash, standing: (c, r) => castle.cells[at(c, r)].hp > 0 };
}

test('a room with no column under it hangs from a solid neighbour, or caves in', () => {
  const { castle, at, smash, standing } = tallBattle();
  // Heroes sit where the loadout put them; columns here are counted across the screen.
  smash(1, 0);
  assert.ok(standing(1, 1), 'held from both sides');
  const events = [];
  smash(0, 0, events);
  assert.ok(!standing(0, 1), 'its only neighbour is itself only hanging');
  assert.ok(standing(1, 1), 'still held by the solid column beside it');
  assert.ok(events.some((e) => e.type === 'collapse' && e.rooms.some((r) => r.index === at(0, 1))));
  assert.equal(castle.cells[at(0, 1)].broken, WHOLE);
});

test('taking out the whole bottom row brings the keep down', () => {
  const { st, castle, smash } = tallBattle();
  for (const c of [0, 1, 2]) smash(c, 0);
  assert.equal(castleHealth(castle), 0);
  assert.equal(st.sides[0].tally.roomsSmashed, 6);
  skip(st);
  assert.equal(st.result.winner, 0);
});

test('whoever is upstairs stays there when the walls come down, shaken and in plain view', () => {
  const { castle, crew, at, smash } = tallBattle();
  const upstairs = crew.find((h) => castle.cells[h.cell].r === 1);
  const room = upstairs.cell;
  const column = castle.cells[room].c - 1;
  const before = upstairs.hp;
  // The ground floor under the hero's column and under the one beside it.
  smash(column, 0);
  smash(column === 0 ? 1 : column - 1, 0);
  assert.equal(upstairs.cell, room, 'nobody moves');
  assert.equal(castle.cells[room].hp, 0);
  assert.equal(before - upstairs.hp, 30);
  assert.equal(cover(castle.cells[room]), 0, 'nothing in front of them');
  assert.ok(at(column, 0) !== room);
});

test('a foundation keeps everything above it standing', () => {
  const { castle, at, smash, standing } = tallBattle();
  castle.cells[at(0, 1)].beam = true;
  for (const c of [0, 1, 2]) smash(c, 0);
  assert.ok(standing(0, 1), 'resting on its foundation');
  assert.ok(!standing(1, 1), 'but a post carries nothing beside it');
  assert.ok(!standing(2, 1));
});

/** A bite of a blade into the middle of a ground floor room, from its left. */
function slice(st, column, share) {
  const castle = st.sides[1].castle;
  const spot = cellCentre(castle, column);
  const events = [];
  damageCell(st, 1, column, castle.cells[column].max * share, 0, events, { x: spot.x - 28, y: spot.y }, 'beam');
  return events;
}

test('a wall sliced right through drops everything on the cut and keeps what was under it', () => {
  const { st, castle, at, smash, standing } = tallBattle();
  smash(1, 0);
  assert.ok(standing(0, 1));
  const events = slice(st, at(0, 0), 0.6);
  const cell = castle.cells[at(0, 0)];
  assert.ok(isCut(cell) && cell.hp > 0, 'a stump is left');
  for (let i = 0; i < PIECES_X; i++) {
    assert.ok(isBroken(cell, i, 0), 'nothing above the cut');
    assert.ok(isBroken(cell, i, 1));
    assert.ok(!isBroken(cell, i, PIECES_Y - 1), 'the foot of the wall stays');
  }
  assert.equal(brokenCount(cell), missingPieces(cell));
  assert.ok(!standing(0, 1), 'the room on it came down');
  assert.ok(events.some((e) => e.type === 'sever'));
  assert.ok(events.some((e) => e.type === 'collapse'));
});

test('cutting the last prop also brings down the room that hung from it', () => {
  const { st, at, smash, standing } = tallBattle();
  smash(0, 0);
  smash(1, 0);
  assert.ok(standing(2, 1) && standing(1, 1), 'the middle room hangs from the last column');
  slice(st, at(2, 0), 0.6);
  assert.ok(standing(2, 0), 'the stump stays');
  assert.ok(!standing(2, 1) && !standing(1, 1));
});

test('a shallow slice does not get through', () => {
  const { st, castle, at, standing } = tallBattle();
  slice(st, at(0, 0), 0.4);
  assert.ok(!isCut(castle.cells[at(0, 0)]));
  assert.ok(standing(0, 1));
});

test('blasts leave a way up to the ceiling until a wall is nearly gone', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rng = makeRng(seed);
    const cell = { c: seed % 3, r: seed % 2, hp: 100, max: 100, broken: 0 };
    while (cell.hp > 30) {
      cell.hp -= 5 + Math.floor(range(rng, 0, 12));
      if (cell.hp < 25) cell.hp = 25;
      reshape(cell, range(rng, -10, 70), range(rng, -10, 64));
      assert.ok(!isCut(cell), `seed ${seed} at ${cell.hp}`);
    }
  }
});

test('mending a stump builds it back up to the ceiling first', () => {
  const { st, castle, at, smash } = tallBattle();
  smash(1, 0);
  slice(st, at(0, 0), 0.6);
  const cell = castle.cells[at(0, 0)];
  mendCell(cell, cell.max * 0.25);
  assert.ok(!isCut(cell));
});

test('mortar rebuilds a fallen column only from the ground up', () => {
  const { st, castle, at, smash, standing } = tallBattle();
  smash(0, 0);
  smash(1, 0);
  const upper = at(0, 1);
  const spot = cellCentre(castle, upper);
  repairCastle(st, 1, spot.x, spot.y, 40, []);
  assert.ok(standing(0, 0) && standing(0, 1), 'ground floor first, then the room on it');
});

/** One full-draw beam, dead level, into the middle floor of a four-wide keep. */
function beamShot({ shooter = 1, wall = 1, guard = null } = {}) {
  const keep = (crew) => ({ castleLevel: 12, rooms: block(4, 3, wall), crew });
  const st = createBattle({ seed: 3, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type: 'sharpshooter', level: shooter, col: 3, row: 1 }]) },
    { loadout: keep([{ type: 'cannoneer', level: 1, col: 0, row: 2 }]) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], wind: 0, simulate: true });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1800 + i * 760, y: 1000 }));
  const { castle, crew } = st.sides[1];
  // Columns are counted across the screen, so 0 is the one facing the shooter.
  if (guard !== null) Object.assign(crew[0], { cell: castle.cols + 1 + guard });
  assert.ok(fire(st, { crew: 0, angle: 0, power: 1, t: 0 }).ok);
  resolveAll(st);
  const floor = (r) => castle.cells.filter((c) => c.r === r && !c.void);
  const row = floor(1);
  return {
    touched: row.filter((c) => c.broken).length, broken: row.map((c) => brokenCount(c)), hurt: crew[0].max - crew[0].hp,
    below: floor(0).map((c) => c.max - c.hp), above: floor(2).map((c) => c.hp / c.max),
  };
}

test('an evenly matched beam burns through one room and into the next, not the whole row', () => {
  for (const [shooter, wall] of [[1, 1], [8, 6], [15, 11]]) {
    const { touched, broken } = beamShot({ shooter, wall });
    assert.equal(broken[0], PIECE_COUNT, `level ${shooter} opens the first room of wall ${wall}: ${broken}`);
    assert.ok(broken[1] > 0 && broken[1] < PIECE_COUNT, `level ${shooter} bites into the one behind: ${broken}`);
    assert.equal(touched, 2, `level ${shooter} gets no further against wall ${wall}: ${broken}`);
  }
});

test('a beam hurts only the rooms it crosses', () => {
  const { below, above } = beamShot({ shooter: 8, wall: 6 });
  assert.deepEqual(below, [0, 0, 0, 0], 'nothing below it is touched');
  // Rooms above are either untouched or down for want of support, never scorched.
  assert.ok(above.every((share) => share === 1 || share === 0), `${above}`);
});

test('a veteran beam cuts clean through timber', () => {
  assert.equal(beamShot({ shooter: 12, wall: 1 }).touched, 4);
  assert.equal(beamShot({ shooter: 12, wall: 9 }).touched <= 2, true, 'the same hero against a keep upgraded to match');
});

test('a hero in the way stops the beam and is hurt more by a higher level shooter', () => {
  const rookie = beamShot({ shooter: 1, wall: 1, guard: 1 });
  const veteran = beamShot({ shooter: 12, wall: 1, guard: 1 });
  assert.equal(veteran.touched, 2, `nothing behind the hero is touched: ${veteran.broken}`);
  assert.ok(rookie.hurt < veteran.hurt, `${rookie.hurt} < ${veteran.hurt}`);
  assert.ok(veteran.hurt > 40);
});

/** One hero shooting from a level field, with everything that happened. */
function shot(type, elevation, power = 1) {
  const keep = (crew) => ({ castleLevel: 8, rooms: block(3, 3), crew });
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type, level: 1, col: 2, row: 1 }]) },
    { loadout: keep([{ type: 'cannoneer', level: 1, col: 1, row: 2 }]) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], wind: 0, simulate: true });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1800 + i * 700, y: 1000 }));
  const events = [];
  assert.ok(fire(st, { crew: 0, angle: (-elevation * Math.PI) / 180, power, t: 0 }, events).ok);
  for (let n = 0; n < 4000 && st.phase === 'resolve'; n++) step(st, events);
  assert.notEqual(st.phase, 'resolve', `${type} finishes its shot`);
  return { st, events, foe: st.sides[1] };
}

test('every hero can take a shot and the turn moves on', async () => {
  const { HEROES } = await import('../web/js/core/data/heroes.js');
  for (const def of HEROES) shot(def.id, 30, 0.7);
});

test('a snowball lands short, rolls on and hits the foot of the keep', () => {
  const { events, foe } = shot('penguin', 8, 0.6);
  assert.ok(events.some((e) => e.type === 'bounce' && e.kind === 'snow'), 'it touched down first');
  const hurt = foe.castle.cells.filter((c) => c.hp < c.max);
  assert.ok(hurt.length && hurt.every((c) => c.r <= 1), 'only the lower floors are struck');
  assert.ok(hurt.some((c) => c.r === 0));
});

test('a hive bursts into bees and a thrown star bounces about inside', () => {
  const aim = (type) => {
    for (let elevation = 20; elevation <= 60; elevation += 2) {
      const result = shot(type, elevation, 0.75);
      if (result.foe.castle.cells.some((c) => c.hp < c.max)) return result;
    }
    return assert.fail(`${type} never reached the keep`);
  };
  const hive = aim('beekeeper');
  assert.ok(hive.events.some((e) => e.type === 'swarm'));
  assert.ok(hive.events.some((e) => e.type === 'sting'), 'at least one bee finds something');
  const star = aim('starcaller');
  assert.ok(star.events.some((e) => e.type === 'ricochet'));
  assert.ok(star.events.filter((e) => e.type === 'bounce' && e.kind === 'crystal').length >= 2, 'it goes from room to room');
});

test('every hero has a kind and tags that match what their shot does', () => {
  const says = { repair: 'Repairs', heal: 'Heals', shield: 'Shields', burn: 'Burns', corrode: 'Acid', freeze: 'Freezes', root: 'Roots', drain: 'Heals self' };
  for (const def of HEROES) {
    assert.ok(KINDS[def.kind], def.id);
    assert.ok(def.tags.length >= 1 && def.tags.length <= 2, `${def.id} has one or two tags besides the kind`);
    for (const [effect, tag] of Object.entries(says)) {
      if (def.tags.includes(tag)) assert.ok(def.shot[effect], `${def.id} is tagged ${tag}`);
    }
    if (def.shot.repair || def.shot.heal || def.shot.shield) assert.equal(def.kind, 'healer', def.id);
  }
});

test('a shot that comes down short of a keep only digs the ground', () => {
  const st = battle();
  st.h.fill(1000);
  st.obstacles = [];
  st.balloons = [];
  st.fields = [];
  st.wind = 0;
  const { castle } = st.sides[1];
  const edge = castle.x - halfSpan(castle);
  const health = castleHealth(castle);
  const crew = st.sides[1].crew.map((h) => h.hp);
  st.phase = 'resolve';
  st.shot = { side: 0, crew: 0, damage: 0, kills: 0, rooms: {}, boons: [] };
  // A fat bomb coming straight down, its blast far wider than the gap.
  const spec = { kind: 'ball', gravity: 1, wind: 0, dmg: 80, charDmg: 80, radius: 90, crater: 0 };
  st.projectiles = [makeProjectile(st, 0, spec, edge - 30, 900, Math.PI / 2, 300)];
  const events = [];
  resolveAll(st, events);
  assert.ok(events.some((e) => e.type === 'explosion'), 'it went off');
  assert.equal(castleHealth(st.sides[1].castle), health);
  assert.deepEqual(st.sides[1].crew.map((h) => h.hp), crew);
});

test('the hull and the wheels are part of the keep', () => {
  const st = battle();
  st.h.fill(1000);
  st.obstacles = [];
  st.balloons = [];
  st.fields = [];
  st.wind = 0;
  const { castle } = st.sides[1];
  Object.assign(castle, { y: 1000, tilt: 0 }); // stand it on the flattened ground
  const health = castleHealth(castle);
  st.phase = 'resolve';
  st.shot = { side: 0, crew: 0, damage: 0, kills: 0, rooms: {}, boons: [] };
  const spec = { kind: 'ball', gravity: 0, wind: 0, dmg: 60, charDmg: 60, radius: 50, crater: 0 };
  st.projectiles = [makeProjectile(st, 0, spec, castle.x - halfSpan(castle) - 80, castle.y - 15, 0, 400)];
  resolveAll(st);
  assert.ok(castleHealth(st.sides[1].castle) < health, 'a shot into the wheels tells');
});

test('a battle starts on the hero you throw with most, by lot between equals', () => {
  const st = battle(); // cannoneer, bowyer, mason
  assert.equal(favouriteCrew(st, 0, { bowyer: 9, cannoneer: 2, someoneElse: 50 }), 1);
  const tie = { bowyer: 4, mason: 4 };
  assert.equal(favouriteCrew(st, 0, tie, () => 0), 1);
  assert.equal(favouriteCrew(st, 0, tie, () => 0.99), 2);
  assert.equal(favouriteCrew(st, 0, {}, () => 0.5), 1, 'nobody used yet: any of them');
  st.sides[0].crew[1].stun = 1;
  assert.equal(favouriteCrew(st, 0, { bowyer: 9, cannoneer: 2 }), 0, 'not one who is frozen');
  for (const h of st.sides[0].crew) h.alive = false;
  assert.equal(favouriteCrew(st, 0, {}), -1);
});

test('a crater slides in until plain wheels can drive out of it, and a spot only goes so deep', () => {
  const base = new Array(TERRAIN_COLS).fill(1000);
  const h = base.slice();
  for (let i = 0; i < 40; i++) carve(h, 800, heightAt(h, 800), 60, base);
  assert.ok(Math.max(...h) <= 1000 + 130 + 0.01, 'never deeper than the limit');
  assert.ok(heightAt(h, 800) > 1040, 'and still a crater worth the name');
  for (let i = 1; i < h.length; i++) assert.ok(Math.abs(h[i] - h[i - 1]) <= REPOSE * 4 + 0.3, `too steep at column ${i}`);
});
