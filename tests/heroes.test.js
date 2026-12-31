// The newer heroes' tricks, and the computer bringing a fair team.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, fire, step, resolveAll, practiceAgain } from '../web/js/core/battle.js';
import { aiLoadout } from '../web/js/core/ai.js';
import { HEROES, HERO_BY_ID, RARITIES } from '../web/js/core/data/heroes.js';
import { block, crewLimit } from '../web/js/core/shape.js';
import { makeRng } from '../web/js/core/rng.js';
import { packState, validState } from '../web/js/net/snapshot.js';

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
