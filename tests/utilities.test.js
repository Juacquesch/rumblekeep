import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, skip, fire, step, resolveAll, shotSpec, previewPath } from '../web/js/core/battle.js';
import { damageHero, damageCell } from '../web/js/core/damage.js';
import { heightAt, carve, fill, TERRAIN_COLS } from '../web/js/core/terrain.js';
import { PERKS } from '../web/js/core/data/perks.js';
import { turnsToShot, utilityStatus, GEAR_WORKS, GEAR_ROLLS, GEAR_GUARDS } from '../web/js/core/gear.js';
import { castleHealth } from '../web/js/core/castle.js';

const loadout = (perks = {}) => ({
  name: 'Tester',
  castleLevel: 3,
  crew: [{ type: 'cannoneer', level: 1, col: 1, row: 0 }, { type: 'bowyer', level: 1, col: 1, row: 1 }, { type: 'mason', level: 1, col: 0, row: 0 }],
  perks,
});

const battle = (mine = {}, theirs = {}, seed = 21) => {
  const st = createBattle({ seed, biomeId: 'vale', first: 0, rules: { events: false, rings: false, wind: 40 }, sides: [{ loadout: loadout(mine) }, { loadout: loadout(theirs) }] });
  resolveAll(st);
  return st;
};

/** Passes turns until side 0 has had `n` of them. */
const turns = (st, n) => {
  while (st.phase !== 'over' && st.sides[0].turns < n) {
    skip(st);
    resolveAll(st);
  }
};

/** A throw straight up, which comes down on nobody: only the gear can do harm. */
const lob = (st) => {
  assert.ok(fire(st, { crew: 0, angle: -Math.PI / 2, power: 0.15 }).ok);
  resolveAll(st);
};

test('each spot has its own choice of gear, with a name and a side', () => {
  assert.equal(PERKS.filter((p) => p.side === 'offense').length, 10);
  assert.equal(PERKS.filter((p) => p.side === 'defense').length, 12);
  assert.equal(new Set(PERKS.map((p) => p.id)).size, PERKS.length);
});

test('a weathercock takes the edge off the wind', () => {
  const plain = battle();
  const vaned = battle({ vane: 4 });
  const [a, b] = [plain, vaned].map((st) => shotSpec(st, 0, st.sides[0].crew[0], false).wind);
  assert.ok(Math.abs(b - a * 0.4) < 1e-9);
});

test('smoke pots shorten the enemy aim line', () => {
  const clear = previewPath(battle(), 0, -0.8, 0.7, 0);
  const smoky = previewPath(battle({}, { smoke: 5 }), 0, -0.8, 0.7, 0);
  assert.ok(smoky.length < clear.length * 0.7, `${smoky.length} of ${clear.length}`);
});

test('the sapper digs under the enemy every third turn', () => {
  const st = battle({ sapper: 5 });
  const before = [...st.h];
  const health = castleHealth(st.sides[1].castle);
  turns(st, GEAR_WORKS.sapper.every);
  assert.equal(castleHealth(st.sides[1].castle), health, 'nothing happens until the throw');
  lob(st);
  const dug = st.h.some((y, i) => y > before[i] + 5);
  assert.ok(dug, 'the ground should have dropped');
  assert.ok(castleHealth(st.sides[1].castle) < health);
  assert.equal(turnsToShot('sapper', 3), 0);
});

test('the storm rod strikes the enemy from above', () => {
  const st = battle({ stormrod: 3 });
  const health = castleHealth(st.sides[1].castle);
  turns(st, GEAR_WORKS.stormrod.every);
  assert.equal(castleHealth(st.sides[1].castle), health);
  lob(st);
  assert.ok(castleHealth(st.sides[1].castle) < health);
});

test('the earth cart fills a hole under its own keep', () => {
  const flat = new Array(TERRAIN_COLS).fill(900);
  carve(flat, 800, 900, 60);
  const deep = heightAt(flat, 800);
  assert.ok(fill(flat, 800, 150, 20));
  assert.ok(heightAt(flat, 800) <= deep - 19);
  assert.ok(heightAt(flat, 800) >= 899);

  const st = battle({ groundworks: 5 });
  const { castle } = st.sides[0];
  carve(st.h, castle.x, heightAt(st.h, castle.x), 55);
  const hole = heightAt(st.h, castle.x);
  turns(st, st.sides[0].turns + 1);
  assert.ok(heightAt(st.h, castle.x) < hole);
});

test('a lucky horseshoe saves one hero, once', () => {
  const st = battle({ horseshoe: 2 });
  const hero = st.sides[0].crew[0];
  damageHero(st, 0, 0, 9999, 1, []);
  assert.equal(hero.alive, true);
  assert.equal(hero.hp, 19);
  damageHero(st, 0, 0, 9999, 1, []);
  assert.equal(hero.alive, false);
});

test('a horseshoe that has been knocked out saves nobody', () => {
  const st = battle({ horseshoe: 2 });
  const { castle, crew } = st.sides[0];
  const mount = castle.mounts.find((m) => m.id === 'horseshoe');
  const under = castle.cells.findIndex((c) => c.r === 0 && c.c === mount.col);
  damageCell(st, 0, under, 9999, 1, []);
  assert.equal(mount.hp, 0);
  damageHero(st, 0, crew.findIndex((h) => h.alive), 9999, 1, []);
  assert.ok(crew.some((h) => !h.alive));
});

test('the frost cannon ices their base, batters what is fitted there and freezes it for two turns', () => {
  const st = battle({ frostcannon: 5 }, { ballista: 2 });
  turns(st, GEAR_ROLLS.frostcannon.every);
  const foe = st.sides[1];
  const mount = foe.castle.mounts[0];
  const floor = () => foe.castle.cells.slice(0, foe.castle.cols).reduce((n, c) => n + c.hp, 0);
  const before = floor();
  const events = [];
  assert.ok(fire(st, { crew: 0, angle: -Math.PI / 2, power: 0.15 }, events).ok);
  resolveAll(st, events);
  assert.ok(events.some((e) => e.type === 'iced' && e.side === 1), 'the ice arrived');
  assert.ok(floor() < before, 'the ground floor cracks with the cold');
  assert.ok(mount.hp <= mount.max * 0.3, `the ballista is badly hurt: ${mount.hp} of ${mount.max}`);
  assert.ok(foe.castle.frozen > 0, 'the wheels are stuck');
  assert.equal(utilityStatus(st, 1)[0].id, 'ice');
  assert.equal(utilityStatus(st, 1)[0].count, 2);
  // Two of their turns go by before the ice is gone.
  for (const left of [1, 0]) {
    skip(st);
    resolveAll(st);
    assert.equal(foe.castle.iced, left);
    skip(st);
    resolveAll(st);
  }
});

test('a ward swallows the ice like any other shot', () => {
  const st = battle({ frostcannon: 3 }, { ward: 3 });
  turns(st, GEAR_ROLLS.frostcannon.every);
  st.sides[1].castle.ward = 1;
  const events = [];
  assert.ok(fire(st, { crew: 0, angle: -Math.PI / 2, power: 0.15 }, events).ok);
  resolveAll(st, events);
  assert.ok(events.some((e) => e.type === 'ward'));
  assert.equal(st.sides[1].castle.iced, 0);
});

/** An aim for the first hero that does land on the other keep, found by trying. */
function onTarget() {
  for (let elevation = 20; elevation <= 70; elevation += 2) {
    for (let power = 0.4; power <= 1; power += 0.04) {
      const st = battle();
      turns(st, GEAR_GUARDS.airdefence.every + 1);
      const events = [];
      fire(st, { crew: 0, angle: (-elevation * Math.PI) / 180, power }, events);
      resolveAll(st, events);
      if (st.sides[1].tally.dmgTaken > 20) return { angle: (-elevation * Math.PI) / 180, power };
    }
  }
  return assert.fail('no shot reaches the other keep');
}

test('air defence arms every third turn and shoots down what comes at the keep', () => {
  const aim = onTarget();
  const st = battle({}, { airdefence: 1 });
  turns(st, 3);
  assert.equal(st.sides[1].castle.flak, 0, 'not yet: they have had two turns');
  turns(st, 4);
  assert.equal(st.sides[1].castle.flak, 1, 'armed for the throw after their third');
  const events = [];
  assert.ok(fire(st, { crew: 0, ...aim }, events).ok);
  for (let n = 0; n < 4000 && st.phase === 'resolve'; n++) step(st, events);
  assert.ok(events.some((e) => e.type === 'intercept'), 'shot down');
  assert.equal(st.sides[1].tally.dmgTaken, 0, 'nothing got through');
  assert.equal(st.sides[1].castle.flak, 0, 'and it stands down');
});

