// The Ward Stone's shield: when it stands, what it keeps out and what gets past it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, fire, step, resolveAll, skip, strikeNow } from '../web/js/core/battle.js';
import { utilityStatus } from '../web/js/core/gear.js';
import { explode } from '../web/js/core/damage.js';
import { shieldPoint, meetsShield } from '../web/js/core/ward.js';
import { block } from '../web/js/core/shape.js';
import { planShotNow } from '../web/js/core/ai.js';
import { DIFFICULTY_BY_ID } from '../web/js/core/data/difficulties.js';
import { makeRng } from '../web/js/core/rng.js';

/** Two keeps on a level field. The second has a Ward Stone; the first throws `type`. */
function range(type, level = 1, gap = 700) {
  const keep = (crew, perks) => ({ castleLevel: 8, rooms: block(3, 3, 2), crew, perks });
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type, level: 3, col: 2, row: 1 }]) },
    { loadout: keep([{ type: 'cannoneer', level: 3, col: 1, row: 1 }], { ward: level }) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], pickups: [], wind: 0 });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1600 + i * gap, y: 1000 }));
  return st;
}

const aim = (elevation, power) => ({ crew: 0, angle: (-elevation * Math.PI) / 180, power, t: 0 });
const harm = (side) => side.castle.cells.reduce((n, c) => n + (c.max - c.hp), 0)
  + side.crew.reduce((n, h) => n + (h.max - h.hp), 0);

/** Plays one throw without ending the turn. */
function play(st, move, during) {
  st.simulate = true;
  const events = [];
  assert.ok(fire(st, move, events).ok);
  for (let n = 0; n < 4000 && st.phase === 'resolve'; n++) {
    during?.(st);
    step(st, events);
  }
  return events;
}

/** An aim that hurts the far keep when no shield is up, and what it does with one. */
function find(type, wanted = () => true) {
  for (let elevation = 10; elevation <= 78; elevation += 2) {
    for (let power = 0.45; power <= 1; power += 0.025) {
      const bare = range(type);
      const open = play(bare, aim(elevation, power));
      if (harm(bare.sides[1]) <= 0) continue;
      const st = range(type);
      st.sides[1].castle.ward = 1;
      const events = play(st, aim(elevation, power));
      if (wanted(events, st, open)) return { st, events, move: aim(elevation, power) };
    }
  }
  return null;
}

const blocked = (events) => events.some((e) => e.type === 'ward');

test('the shield comes up every fourth, third or second turn of its owner', () => {
  for (const [level, every] of [[1, 4], [2, 3], [3, 2]]) {
    const st = range('cannoneer', level);
    resolveAll(st);
    const up = [];
    for (let n = 0; n < 24 && st.phase === 'aim'; n++) {
      // Looked at while the first side is about to throw: is the shield standing against it?
      if (st.active === 0) up.push(st.sides[1].castle.ward);
      skip(st);
      resolveAll(st);
    }
    const at = up.map((w, i) => (w ? i + 1 : 0)).filter(Boolean);
    assert.ok(at.length >= 2, `level ${level} never came up`);
    for (let i = 1; i < at.length; i++) assert.equal(at[i] - at[i - 1], every, `level ${level}`);
  }
});

test('a shield that had nothing to stop is gone all the same', () => {
  const st = range('cannoneer', 3);
  resolveAll(st);
  while (!(st.active === 0 && st.sides[1].castle.ward > 0)) {
    skip(st);
    resolveAll(st);
  }
  assert.equal(utilityStatus(st, 1).find((u) => u.id === 'ward').ready, true);
  skip(st);
  assert.equal(st.sides[1].castle.ward, 0);
});

test('it stands in front: from ahead is stopped, from behind passes', () => {
  const st = range('cannoneer');
  const { castle } = st.sides[1];
  const at = (angle, out) => shieldPoint(castle, angle, out);
  castle.ward = 1;
  const front = (Math.PI / 180) * 25;
  assert.ok(meetsShield(castle, at(front, 20).x, at(front, 20).y, at(front, -10).x, at(front, -10).y));
  const behind = (Math.PI / 180) * 150;
  assert.ok(!meetsShield(castle, at(behind, 20).x, at(behind, 20).y, at(behind, -10).x, at(behind, -10).y));
  assert.ok(!meetsShield(castle, at(front, -10).x, at(front, -10).y, at(front, 20).x, at(front, 20).y), 'nor on the way out');
  castle.ward = 0;
  assert.ok(!meetsShield(castle, at(front, 20).x, at(front, 20).y, at(front, -10).x, at(front, -10).y));
});

test('it keeps out an ordinary throw, every piece of it', () => {
  const found = find('bowyer', (e, st) => blocked(e) && harm(st.sides[1]) === 0);
  assert.ok(found);
  assert.equal(found.st.sides[1].castle.ward, 1, 'still up for the rest of the turn');
});

test('a blast that goes off outside it does no harm inside', () => {
  for (const ward of [0, 1]) {
    const st = range('cannoneer');
    const { castle } = st.sides[1];
    castle.ward = ward;
    const p = shieldPoint(castle, 0.1, 12);
    explode(st, p.x, p.y, { radius: 110, dmg: 60, charDmg: 60, source: 0 }, []);
    assert.equal(harm(st.sides[1]) === 0, ward === 1);
  }
});

test('a beam goes straight through it, as hard as if it were not there', () => {
  const [bare, warded] = [0, 1].map((ward) => {
    const st = range('sharpshooter');
    st.sides[1].castle.ward = ward;
    const events = play(st, aim(4, 1));
    assert.ok(!blocked(events));
    return harm(st.sides[1]);
  });
  assert.ok(bare > 0);
  assert.equal(warded, bare);
});

test('the lantern sails through and burns from above', () => {
  const st = range('firefly');
  st.sides[1].castle.ward = 1;
  const events = play(st, aim(35, 0.7), (s) => { if (s.projectiles.some((p) => p.held > 1)) strikeNow(s); });
  assert.ok(events.some((e) => e.type === 'lance'));
  assert.ok(!blocked(events));
  assert.ok(harm(st.sides[1]) > 0);
});

test('a ghost drifts through it', () => {
  assert.ok(find('ghost', (e, st) => !blocked(e) && harm(st.sides[1]) > 0));
});

test('a boomerang thrown over it comes home through the back of the keep', () => {
  const found = find('joey', (e, st) => harm(st.sides[1]) > 0 && e.some((x) => x.type === 'sawcut'));
  assert.ok(found, 'no throw gets round behind');
});

test('the worm comes up underneath it', () => {
  assert.ok(find('worm', (e, st) => harm(st.sides[1]) > 0 && e.some((x) => x.type === 'erupt')));
});

// ---- The computer ----

/** What a computer of this level would do with a wrecking ball and a beam to choose from. */
function plan(level, ward) {
  const keep = (crew, perks) => ({ castleLevel: 8, rooms: block(3, 3, 2), crew, perks });
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type: 'cannoneer', level: 3, col: 2, row: 1 }, { type: 'sharpshooter', level: 3, col: 2, row: 2 }]) },
    { loadout: keep([{ type: 'cannoneer', level: 3, col: 1, row: 1 }], { ward: 1 }) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], pickups: [], wind: 0 });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1600 + i * 700, y: 1000 }));
  resolveAll(st);
  st.sides[1].castle.ward = ward;
  const { skill, hand } = DIFFICULTY_BY_ID[level];
  return { st, move: planShotNow(st, { skill, hand, rng: makeRng(9) }) };
}

test('someone new to the game takes no notice of the shield', () => {
  assert.deepEqual(plan('squire', 1).move, plan('squire', 0).move);
});

test('an old hand finds a way past it', () => {
  const { st, move } = plan('legend', 1);
  const events = play(st, move);
  assert.ok(!blocked(events), 'walked into it');
  assert.ok(harm(st.sides[1]) > 0, 'and did nothing');
});
