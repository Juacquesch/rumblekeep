import test from 'node:test';
import assert from 'node:assert/strict';
import {
  specFrom, toLoadout, buildRoom, tearDown, setPerk, placeHero, setHeroLevel, toggleBeam, perkIn,
  newBench, repairBench, keepSetup, measureShot, tallyShot,
} from '../web/js/core/bench.js';
import { createBattle, fire, resolveAll, skip } from '../web/js/core/battle.js';
import { buildSpots, block, isLegal, crewLimit, MAX_ROOMS } from '../web/js/core/shape.js';
import { MAX_ROUNDS } from '../web/js/core/config.js';
import { loadoutOf, defaultProfile } from '../web/js/core/profile.js';
import { packState, validState } from '../web/js/net/snapshot.js';

const real = () => loadoutOf(defaultProfile());
const duel = (mine, foe, rules, seed = 11) => createBattle({
  seed, biomeId: 'vale', first: 0, rules,
  sides: [{ name: 'You', loadout: toLoadout(mine) }, { name: 'Opponent', loadout: toLoadout(foe) }],
});
const quiet = { endless: true, rings: false, events: false, wind: 0 };

/** Any shot from the first hero that lands on the other keep. */
function hitting(state) {
  for (let angle = -1.2; angle < -0.2; angle += 0.05) {
    for (let power = 0.3; power <= 1; power += 0.02) {
      const move = { crew: 0, angle, power, t: state.ringT };
      const got = measureShot(state, move);
      if (got && got.roomDamage > 0) return move;
    }
  }
  throw new Error('no shot lands');
}

test('a bench keep can be built to the largest size and stays within the rules', () => {
  const spec = specFrom(real());
  for (let i = 0; i < 100; i++) {
    const spots = buildSpots(spec.rooms);
    if (!spots.length) break;
    assert.ok(buildRoom(spec, spots[0].c, spots[0].r));
    assert.ok(isLegal(spec.rooms));
    assert.equal(spec.crew.length, crewLimit(spec.rooms.length));
  }
  assert.equal(spec.rooms.length, MAX_ROOMS);
  assert.equal(new Set(spec.crew.map((m) => m.type)).size, spec.crew.length);
  assert.equal(toLoadout(spec).rooms.length, MAX_ROOMS);
  assert.ok(tearDown(spec, spec.rooms.at(-1).c, spec.rooms.at(-1).r));
});

test('perks, foundations and heroes keep to the places a keep has', () => {
  const spec = specFrom({ rooms: block(2, 2), crew: [{ type: 'cannoneer' }] });
  assert.ok(setPerk(spec, 'powder', 9));
  assert.equal(spec.perks.powder, 5);
  assert.equal(perkIn(spec, 'offense'), 'powder');
  assert.equal(perkIn(spec, 'defense'), null);
  assert.ok(setPerk(spec, 'drums', 2), 'the newcomer takes the spot');
  assert.deepEqual(spec.perks, { drums: 2 });
  assert.ok(setPerk(spec, 'wool', 3));
  assert.ok(setPerk(spec, 'drums', 0));
  assert.deepEqual(spec.perks, { wool: 3 }, 'the other spot is left alone');
  assert.ok(!toggleBeam(spec, 0, 1), 'no foundations before six rooms');
  assert.ok(placeHero(spec, 'cannoneer', 1, 1));
  assert.deepEqual([spec.crew[0].col, spec.crew[0].row], [1, 1]);
  setHeroLevel(spec, 'cannoneer', 40);
  assert.equal(spec.crew[0].level, 15);
});

test('the bench starts as a copy of the real keep and survives a bad file', () => {
  const profile = defaultProfile();
  const bench = newBench(loadoutOf(profile));
  assert.equal(bench.mine.rooms.length, profile.castle.rooms.length);
  buildRoom(bench.mine, buildSpots(bench.mine.rooms)[0].c, buildSpots(bench.mine.rooms)[0].r);
  assert.notEqual(bench.mine.rooms.length, profile.castle.rooms.length, 'the real keep is not the bench keep');
  assert.ok(keepSetup(bench, ' Big one ', bench.mine));
  assert.ok(!keepSetup(bench, '   ', bench.mine));
  const again = repairBench(JSON.parse(JSON.stringify(bench)), loadoutOf(profile));
  assert.deepEqual(again, bench);
  for (const bad of [null, 5, {}, { mine: { rooms: 'no' }, saved: [null, {}], setup: { foe: 'x', wind: 'y' } }]) {
    const repaired = repairBench(bad, loadoutOf(profile));
    assert.ok(isLegal(repaired.mine.rooms) && isLegal(repaired.foe.rooms));
    assert.equal(repaired.setup.foe, 'still');
    assert.equal(repaired.setup.wind, null);
  }
});

test('a bench match has no round limit, no rings and the wind it was given', () => {
  const bench = newBench(real());
  const state = duel(bench.mine, bench.foe, { ...quiet, wind: 40 });
  for (let i = 0; i < MAX_ROUNDS + 6; i++) {
    assert.equal(state.phase, 'aim');
    assert.equal(state.wind, 40);
    assert.equal(state.fields.length + state.pickups.length + state.balloons.length, 0);
    assert.ok(skip(state).ok);
    resolveAll(state);
  }
  assert.ok(state.round > MAX_ROUNDS);
  assert.equal(state.omen, null);
  assert.ok(validState(packState(state)));
});

test('a match without rules still ends on the round limit', () => {
  const bench = newBench(real());
  const state = duel(bench.mine, bench.foe);
  assert.equal(state.rules, undefined);
  assert.ok(state.fields.length >= 2);
});

test('measuring a shot matches what the shot then does', () => {
  const bench = newBench(real());
  const state = duel(bench.mine, bench.foe, quiet);
  const move = hitting(state);
  const before = structuredClone(state);
  const predicted = measureShot(state, move);
  assert.deepEqual(state, before, 'measuring leaves the match alone');
  assert.ok(fire(state, move).ok);
  resolveAll(state);
  const actual = tallyShot(before, state, 0);
  assert.equal(actual.roomDamage, predicted.roomDamage);
  assert.equal(actual.heroDamage, predicted.heroDamage);
  assert.equal(actual.roomsBroken, predicted.roomsBroken);
});

test('a higher level never does less with the same throw', () => {
  const bench = newBench(real());
  const state = duel(bench.mine, bench.foe, quiet);
  const move = hitting(state);
  let last = 0;
  for (let level = 1; level <= 15; level++) {
    const got = measureShot(state, move, level);
    assert.equal(got.level, level);
    assert.ok(got.roomDamage + got.heroDamage >= last, `level ${level}`);
    last = got.roomDamage + got.heroDamage;
  }
  assert.ok(last > measureShot(state, move, 1).roomDamage);
});
