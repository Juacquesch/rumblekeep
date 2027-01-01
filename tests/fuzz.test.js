// Plays many whole battles (random shots and the computer opponent) and checks
// that nothing impossible ever happens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ROUNDS, WORLD_W } from '../web/js/core/config.js';
import { createBattle, fire, skip, resolveAll, drive, usableHeroes } from '../web/js/core/battle.js';
import { planShotNow, planDrive, applyDrive, aiLoadout } from '../web/js/core/ai.js';
import { DIFFICULTIES } from '../web/js/core/data/difficulties.js';
import { makeRng, int, range, chance, pick } from '../web/js/core/rng.js';
import { BIOMES } from '../web/js/core/data/biomes.js';
import { HEROES } from '../web/js/core/data/heroes.js';
import { PERKS } from '../web/js/core/data/perks.js';
import { WHEELS } from '../web/js/core/data/wheels.js';
import { crewLimit, MAX_ROOMS } from '../web/js/core/shape.js';
import { randomShape } from '../web/js/core/ai.js';

function randomLoadout(rng) {
  const rooms = randomShape(int(rng, 4, MAX_ROOMS), rng).map((room) => ({ ...room, w: int(rng, 1, 11) }));
  const spots = [...rooms];
  const pool = [...HEROES];
  const crew = [];
  for (let i = 0; i < crewLimit(rooms.length); i++) {
    const hero = pool.splice(int(rng, 0, pool.length - 1), 1)[0];
    const spot = spots.splice(int(rng, 0, spots.length - 1), 1)[0];
    crew.push({ type: hero.id, level: int(rng, 1, 15), col: spot.c, row: spot.r });
  }
  const perks = {};
  for (const p of PERKS) if (chance(rng, 0.6)) perks[p.id] = int(rng, 1, 5);
  return { castleLevel: int(rng, 1, 45), rooms, crew, perks, wheels: { id: pick(rng, WHEELS).id, level: int(rng, 1, 10) } };
}

function check(st) {
  for (const s of st.sides) {
    const c = s.castle;
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.tilt), 'castle position');
    assert.ok(c.x > 0 && c.x < WORLD_W, 'castle inside the world');
    for (const cell of c.cells) assert.ok(cell.hp >= 0 && cell.hp <= cell.max, 'room health');
    for (const h of s.crew) {
      assert.ok(h.hp >= 0 && h.hp <= h.max, 'hero health');
      assert.equal(h.alive, h.hp > 0, 'alive matches health');
    }
    assert.ok(s.fury >= 0 && s.fury <= 100, 'fury range');
    assert.ok(Number.isFinite(s.tally.dmgDealt), 'tally');
  }
  assert.ok(st.h.every(Number.isFinite), 'terrain');
  assert.ok(st.round <= MAX_ROUNDS);
  assert.ok(st.phase === 'aim' || st.phase === 'over', `phase ${st.phase}`);
}

test('300 battles of random shots end cleanly', () => {
  const rng = makeRng(123);
  let longest = 0;
  for (let m = 0; m < 300; m++) {
    const st = createBattle({
      seed: int(rng, 1, 1e9), biomeId: BIOMES[m % BIOMES.length].id,
      sides: [{ loadout: randomLoadout(rng) }, { loadout: randomLoadout(rng) }],
    });
    resolveAll(st);
    check(st);
    let turns = 0;
    while (st.phase === 'aim') {
      assert.ok(turns++ <= MAX_ROUNDS, 'battle must end');
      if (chance(rng, 0.5)) drive(st, range(rng, -200, 200));
      const usable = usableHeroes(st, st.active);
      if (!usable.length || chance(rng, 0.05)) skip(st);
      else {
        st.sides[st.active].fury = chance(rng, 0.2) ? 100 : st.sides[st.active].fury;
        const facing = st.sides[st.active].castle.facing;
        const e = range(rng, -0.3, 1.55);
        const res = fire(st, { crew: pick(rng, usable), angle: facing > 0 ? -e : -Math.PI + e, power: range(rng, 0.15, 1), fury: true });
        assert.ok(res.ok, res.error);
      }
      resolveAll(st);
      check(st);
      // The state must survive being saved or sent to a friend.
      if (turns === 3) assert.deepEqual(JSON.parse(JSON.stringify(st.sides)), st.sides);
    }
    longest = Math.max(longest, st.round);
    assert.ok([0, 1, null].includes(st.result.winner));
  }
  assert.ok(longest > 10);
});

test('the computer opponent finishes battles at every difficulty', () => {
  const rng = makeRng(9);
  const rounds = [];
  for (let m = 0; m < 12; m++) {
    const level = 1 + m * 3;
    const player = { level, castleLevel: Math.min(35, level), rooms: Math.min(MAX_ROOMS, 4 + m * 3), walls: [Math.min(11, 1 + Math.floor(level / 2))], crew: Array.from({ length: 10 }, (_, i) => ({ type: HEROES[(m * 6 + i) % HEROES.length].id, level: 1 + Math.floor(level / 4) })), perkLevels: level };
    const { id, skill, hand } = DIFFICULTIES[m % DIFFICULTIES.length];
    const st = createBattle({ seed: 900 + m, sides: [{ loadout: aiLoadout(player, rng, id) }, { loadout: aiLoadout(player, rng, id) }] });
    resolveAll(st);
    let turns = 0;
    while (st.phase === 'aim') {
      assert.ok(turns++ <= MAX_ROUNDS);
      applyDrive(st, planDrive(st, { skill, rng }));
      const action = planShotNow(st, { skill, hand, rng });
      if (action) assert.ok(fire(st, action).ok);
      else skip(st);
      resolveAll(st);
      check(st);
    }
    rounds.push(st.round);
  }
  const average = rounds.reduce((a, b) => a + b, 0) / rounds.length;
  assert.ok(average > 7 && average <= 28, `average ${average}`);
});
