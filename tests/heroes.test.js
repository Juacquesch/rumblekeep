// The newer heroes' tricks, and the computer bringing a fair team.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, fire, step, resolveAll, practiceAgain } from '../web/js/core/battle.js';
import { aiLoadout } from '../web/js/core/ai.js';
import { HEROES, HERO_BY_ID, RARITIES } from '../web/js/core/data/heroes.js';
import { flightOf, fly } from '../web/js/core/flight.js';
import { block, crewLimit } from '../web/js/core/shape.js';
import { makeRng } from '../web/js/core/rng.js';
import { packState, validState } from '../web/js/net/snapshot.js';
import { WHOLE } from '../web/js/core/walls.js';

/** Two keeps on a level field, with `type` shooting from the first. */
function range(type) {
  const keep = (crew) => ({ castleLevel: 8, rooms: block(3, 3, 2), crew });
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type, level: 1, col: 2, row: 1 }]) },
    { loadout: keep([{ type: 'cannoneer', level: 1, col: 1, row: 2 }]) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], wind: 0, simulate: true });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1800 + i * 700, y: 1000 }));
  return st;
}

function play(st, elevation, power) {
  const events = [];
  assert.ok(fire(st, { crew: 0, angle: (-elevation * Math.PI) / 180, power, t: 0 }, events).ok);
  for (let n = 0; n < 4000 && st.phase === 'resolve'; n++) step(st, events);
  assert.notEqual(st.phase, 'resolve');
  return events;
}

/** Tries aims until the shot does what is asked of it. */
function findShot(type, wanted) {
  for (let elevation = 8; elevation <= 60; elevation += 4) {
    for (const power of [0.6, 0.7, 0.8, 0.9]) {
      const st = range(type);
      const events = play(st, elevation, power);
      if (wanted(st, events)) return { st, events };
    }
  }
  return assert.fail(`${type} never did it`);
}

const saw = (type) => (st, events) => events.some((e) => e.type === type);
const roomsHurt = (side) => side.castle.cells.filter((c) => c.hp < c.max).length;

test('an acorn waits for its owner and then goes off', () => {
  const { st } = findShot('squirrel', (s) => s.hazards.length && s.hazards[0].host === 1);
  assert.equal(roomsHurt(st.sides[1]), 0, 'nothing yet');
  assert.ok(validState({ ...packState(st), phase: 'aim' }), 'a friend can be told about it');
  practiceAgain(st);
  assert.ok(roomsHurt(st.sides[1]) > 0);
  assert.equal(st.hazards.length, 0);
});

test('spores keep biting for a few turns and then thin away', () => {
  const { st } = findShot('myconid', (s, e) => s.hazards.length && e.some((x) => x.type === 'damage'));
  const hp = () => st.sides[1].castle.cells.reduce((a, c) => a + c.hp, 0);
  const before = hp();
  for (let turn = 0; turn < 3; turn++) {
    practiceAgain(st);
    st.phase = 'done';
  }
  assert.ok(hp() < before);
  assert.equal(st.hazards.length, 0);
});

test('a bubble on your own keep soaks up harm', () => {
  const st = range('turtle');
  // Straight up, and back down onto the roof it came from.
  let events = play(st, 90, 0.3);
  assert.ok(events.some((e) => e.type === 'shield'));
  assert.ok(st.sides[0].castle.cells.some((c) => c.shield > 0));
  assert.equal(roomsHurt(st.sides[0]), 0, 'it does its own keep no harm');
});

test('the worm comes up under the enemy keep', () => {
  findShot('worm', (s, e) => e.some((x) => x.type === 'dig') && roomsHurt(s.sides[1]) > 0);
});

test('the other new tricks each happen', () => {
  for (const [type, event] of [['puffer', 'spikes'], ['crab', 'yank'], ['ghost', 'boo'], ['eel', 'arc'], ['beaver', 'sawcut'], ['stargazer', 'flare'], ['voidjelly', 'vortex'], ['bunny', 'bounce']]) {
    findShot(type, saw(event));
  }
});

test('meteors do more than the flare that calls them', () => {
  const flare = HERO_BY_ID.stargazer.shot;
  assert.ok(flare.bursts * flare.dmg > flare.dmg * 0.35 * 4);
});

test('the computer brings a team as rare as yours and never better trained', () => {
  const rng = makeRng(3);
  const teams = [
    [['cannoneer', 1], ['bowyer', 1], ['mason', 1]],
    [['voidjelly', 9], ['squirrel', 4], ['ghost', 7], ['joey', 2], ['turtle', 3]],
    [['stargazer', 15], ['stormcaller', 15], ['phoenix', 12], ['drakekeeper', 12], ['voidjelly', 1], ['druid', 6]],
  ];
  for (const team of teams) {
    for (let n = 0; n < 40; n++) {
      const level = 1 + (n % 20);
      const crew = team.map(([type, lv]) => ({ type, level: lv }));
      const [castleLevel, rooms] = team.length > 5 ? [17, 16] : team.length > 3 ? [9, 12] : [3, 6];
      const foe = aiLoadout({ level, castleLevel, rooms, walls: [2], crew, perkLevels: 0, wheelLevel: 1 }, rng);
      assert.equal(foe.crew.length, Math.min(team.length, crewLimit(foe.rooms.length)));
      assert.equal(foe.crew.length, team.length);
      foe.crew.forEach((member, i) => {
        assert.equal(HERO_BY_ID[member.type].rarity, HERO_BY_ID[team[i][0]].rarity);
        assert.ok(member.level <= team[i][1] && member.level >= team[i][1] - 1);
      });
      assert.equal(foe.wheels.level, 1);
    }
  }
});

test('there are plenty of heroes of every rarity, each with its own shot', () => {
  for (const rarity of Object.keys(RARITIES)) assert.ok(HEROES.filter((h) => h.rarity === rarity).length >= 5, rarity);
  assert.equal(new Set(HEROES.map((h) => h.id)).size, HEROES.length);
  assert.equal(new Set(HEROES.map((h) => h.name)).size, HEROES.length);
});

test('every hero can fight a turn against the real rules without leaving the game broken', () => {
  for (const def of HEROES) {
    const st = range(def.id);
    st.simulate = false;
    resolveAll(st);
    play(st, 34, 0.75);
    assert.ok(validState(packState(st)), def.id);
  }
});

/** The path a hero's shot takes through empty air, point by point. */
function path(type, elevation, seconds, changes = {}) {
  const spec = { ...HERO_BY_ID[type].shot, ...changes };
  const a = (-elevation * Math.PI) / 180;
  const p = flightOf(spec, 0, 0, a, spec.speed * 0.6);
  const sky = { wind: 0, gravityMult: 1 };
  const points = [];
  for (let n = 0; n < seconds * 60; n++) {
    fly(sky, p);
    points.push({ x: p.x, y: p.y });
  }
  return points;
}

test('quills leave one after another and all take the same path', () => {
  const st = range('porcupine');
  st.wind = 0;
  fire(st, { crew: 0, angle: -0.8, power: 0.6 });
  const motes = [...st.projectiles];
  assert.equal(motes.length, HERO_BY_ID.porcupine.shot.count);
  const paths = motes.map(() => []);
  for (let i = 0; i < 40; i++) {
    step(st, []);
    motes.forEach((p, n) => { if (!(p.hold > 0) && !p.dead) paths[n].push([Math.round(p.x), Math.round(p.y)]); });
  }
  assert.ok(paths[0].length > paths.at(-1).length, 'the last sets off later');
  assert.deepEqual(paths.at(-1), paths[0].slice(0, paths.at(-1).length), 'and flies where the first flew');
});

test('a whirlwind loops: for a moment it is going backwards', () => {
  const points = path('gale', 35, 1.2);
  assert.ok(points.some((p, i) => i > 0 && p.x < points[i - 1].x));
  assert.ok(points.at(-1).x > 300, 'and still gets where it was going');
});

test('an anchor drops straight down from the top of its arc', () => {
  const points = path('crab', 50, 2);
  const top = points.reduce((best, p, i) => (p.y < points[best].y ? i : best), 0);
  assert.ok(points.slice(top + 2).every((p) => Math.abs(p.x - points[top + 2].x) < 1e-6));
});

test('an iron ball carries on into the room below', () => {
  findShot('cannoneer', saw('crush'));
});

test('a dead hit with an arrow is a bullseye', () => {
  for (let elevation = 2; elevation <= 40; elevation += 1) {
    for (const power of [0.6, 0.7, 0.8, 0.9]) {
      const st = range('fox');
      // The wall in front of them has already been knocked through.
      for (const cell of st.sides[1].castle.cells) cell.broken = WHOLE;
      if (play(st, elevation, power).some((e) => e.text === 'Bullseye!')) return;
    }
  }
  assert.fail('never hit anyone square');
});

test('a firework throws off crackers that pop after it', () => {
  findShot('raccoon', (s, e) => e.some((x) => x.type === 'crackers') && e.filter((x) => x.type === 'explosion').length >= 3);
});

test('acid eats down a floor on each of the thrower’s turns', () => {
  const { st } = findShot('alchemist', (s) => s.hazards.some((z) => z.type === 'drip' && z.row >= 2));
  assert.ok(validState({ ...packState(st), phase: 'aim' }), 'a friend can be told about it');
  const row = st.hazards[0].row;
  const events = [];
  practiceAgain(st, events);
  assert.ok(events.some((e) => e.type === 'drip'));
  assert.equal(st.hazards[0].row, row - 1);
  st.phase = 'done';
  practiceAgain(st);
  assert.equal(st.hazards.length, 0);
});

test('a wildfire climbs into the room above', () => {
  const { st } = findShot('pyromancer', (s) => s.sides[1].castle.cells.some((c, i) => c.wild && s.sides[1].castle.cells[i + s.sides[1].castle.cols]?.hp > 0));
  const events = [];
  practiceAgain(st, events);
  assert.ok(events.some((e) => e.text === 'Spreads!'));
  assert.ok(st.sides[1].castle.cells.every((c) => !c.wild), 'it only jumps once');
});

test('ice lances skip off the ground', () => {
  // Thrown short and low, so that they meet the ground before they meet anything else.
  const events = play(range('frostweaver'), -4, 0.4);
  assert.ok(events.some((x) => x.type === 'bounce' && x.kind === 'ground'));
});

test('a hatchling flies on from its egg and rains fire on the roof', () => {
  findShot('drakekeeper', (s, e) => e.some((x) => x.type === 'split') && e.filter((x) => x.type === 'explosion').length >= 2 && roomsHurt(s.sides[1]) >= 2);
});

test('a phoenix comes round for a second strike', () => {
  findShot('phoenix', (s, e) => e.some((x) => x.type === 'rise') && e.filter((x) => x.type === 'explosion').length >= 2);
});

// Heroes whose one good shot reads far from what they win (about half of whole matches, like
// the rest). The meter counts all a shot brings down: Sela can cut a keep off at the foot and
// Thora can drop its upper floors, while Bodil's bees are worth more against a moving match.
const READS = { sharpshooter: [95, 360], stormcaller: [95, 250], beekeeper: [80, 220] };

test('every hero has been through the balance meter, and none has run away from the rest', () => {
  for (const def of HEROES) {
    assert.equal(def.rating?.length, 2, `${def.id}: run node tests/balance.mjs`);
    const worth = def.rating[0] + 1.5 * def.rating[1];
    const [least, most] = READS[def.id] ?? [95, 220];
    assert.ok(worth >= least && worth <= most, `${def.id} is worth ${worth} a shot`);
  }
});
