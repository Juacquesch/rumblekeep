import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ROUNDS, SUDDEN_DEATH_ROUND } from '../web/js/core/config.js';
import { createBattle, skip, resolveAll } from '../web/js/core/battle.js';
import { damageCell, damageHero } from '../web/js/core/damage.js';
import { repairCastle, healCrew } from '../web/js/core/projectiles.js';
import { standing, noHealing } from '../web/js/core/verdict.js';
import { MODES, DEFAULT_MODE, cleanMode } from '../web/js/core/data/modes.js';
import { packState, validState } from '../web/js/net/snapshot.js';
import { heroPos, cellCentre } from '../web/js/core/castle.js';

const loadout = () => ({
  name: 'Tester',
  castleLevel: 3,
  crew: [{ type: 'cannoneer', level: 1, col: 1, row: 0 }, { type: 'bowyer', level: 1, col: 1, row: 1 }, { type: 'mason', level: 1, col: 0, row: 0 }],
});

const battle = (mode) => {
  const st = createBattle({ seed: 11, biomeId: 'vale', first: 0, mode, sides: [{ loadout: loadout() }, { loadout: loadout() }] });
  resolveAll(st);
  return st;
};

/** Ends the match on the clock by letting the last round pass. */
const ringTheBell = (st) => {
  st.round = MAX_ROUNDS;
  skip(st);
  assert.equal(st.phase, 'over');
  assert.equal(st.result.reason, 'rounds');
  return st.result;
};

/** A hard fight: side 0 did far more harm, side 1 mended and ends healthier. */
const healedAtTheLast = (mode) => {
  const st = battle(mode);
  const hit = (target, source, share) => {
    const cell = st.sides[target].castle.cells.find((c) => c.hp > 0 && c.r > 0);
    for (const c of st.sides[target].castle.cells) if (c.hp > 0) c.hp = Math.round(c.max * share);
    st.sides[source].tally.dmgDealt += cell.max;
  };
  st.sides[0].tally.dmgDealt = 1200;
  st.sides[1].tally.dmgDealt = 400;
  hit(0, 1, 0.5);
  hit(1, 0, 0.7);
  damageHero(st, 1, 0, 999, 0, []);
  return st;
};

test('an unknown mode falls back to the default', () => {
  assert.equal(cleanMode('nonsense'), DEFAULT_MODE);
  assert.equal(cleanMode('toString'), DEFAULT_MODE);
  assert.equal(battle(undefined).mode, DEFAULT_MODE);
  for (const mode of MODES) assert.equal(battle(mode.id).mode, mode.id);
});

test('conquest: the greater destroyer wins, however healthy the other keep ends', () => {
  const result = ringTheBell(healedAtTheLast('conquest'));
  assert.equal(result.winner, 0);
});

test('last stand: the healthier keep wins', () => {
  assert.equal(ringTheBell(healedAtTheLast('laststand')).winner, 1);
});

test('three crowns: two of the three take it', () => {
  const st = healedAtTheLast('crowns');
  const now = standing(st);
  assert.deepEqual(now.crowns, { castle: 1, crew: 0, destroyed: 0 });
  assert.equal(ringTheBell(st).winner, 0);
});

test('destruction is what was done against what the other side started with', () => {
  const st = battle('conquest');
  const pool = st.sides[1].pool;
  const cell = st.sides[1].castle.cells.findIndex((c) => c.hp > 0);
  damageCell(st, 1, cell, 40, 0, []);
  assert.ok(Math.abs(standing(st).destroyed[0] - 40 / pool) < 1e-9);
  assert.equal(standing(st).destroyed[1], 0);
});

test('last stand: nothing heals or repairs once sudden death sets in', () => {
  const st = battle('laststand');
  const { castle, crew } = st.sides[0];
  const index = castle.cells.findIndex((c) => c.hp > 0);
  const at = cellCentre(castle, index);
  damageCell(st, 0, index, 30, 1, []);
  damageHero(st, 0, 0, 30, 1, []);
  const [wall, health] = [castle.cells[index].hp, crew[0].hp];

  st.round = SUDDEN_DEATH_ROUND;
  assert.ok(noHealing(st));
  repairCastle(st, 0, at.x, at.y, 100, []);
  healCrew(st, 0, 100, []);
  assert.equal(castle.cells[index].hp, wall);
  assert.equal(crew[0].hp, health);

  st.round = SUDDEN_DEATH_ROUND - 1;
  repairCastle(st, 0, at.x, at.y, 100, []);
  healCrew(st, 0, 100, []);
  assert.ok(castle.cells[index].hp > wall);
  assert.ok(crew[0].hp > health);
  assert.ok(heroPos(castle, crew[0]));
});

test('other modes keep healing to the end', () => {
  const st = battle('conquest');
  st.round = MAX_ROUNDS - 1;
  assert.equal(noHealing(st), false);
});

test('a battle in any mode can be sent to a friend', () => {
  for (const mode of MODES) assert.ok(validState(packState(battle(mode.id))), mode.id);
  const odd = packState(battle('conquest'));
  odd.mode = 'bogus';
  assert.equal(validState(odd), false);
});
