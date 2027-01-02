// What sets each hero apart: a mark, a theft, a shove of the keep's own contents.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, fire, step, strikeNow, shotSpec, skip, previewPath } from '../web/js/core/battle.js';
import { tickHazards, repairCastle } from '../web/js/core/projectiles.js';
import { damageCell, damageHero, FAERIE } from '../web/js/core/damage.js';
import { cellCentre } from '../web/js/core/castle.js';
import { DT } from '../web/js/core/config.js';
import { block } from '../web/js/core/shape.js';
import { packState, validState } from '../web/js/net/snapshot.js';

/** Two keeps on a level field, with `type` shooting from the first. */
function range(type, { gap = 900, wall = 1, foes = [[1, 0, 'cannoneer'], [2, 1, 'bowyer']], setup } = {}) {
  const keep = (crew) => ({ castleLevel: 8, rooms: block(4, 3, wall), crew });
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type, level: 3, col: 2, row: 1 }]) },
    { loadout: keep(foes.map(([col, row, t]) => ({ type: t, level: 3, col, row }))) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], pickups: [], wind: 0 });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1600 + i * gap, y: 1000 }));
  setup?.(st);
  return st;
}

/** `elevation` past 90 throws back over the thrower's own keep. */
function aim(elevation, power) {
  const e = elevation > 90 ? 180 - elevation : elevation;
  const angle = elevation > 90 ? -Math.PI + (e * Math.PI) / 180 : (-e * Math.PI) / 180;
  return { crew: 0, angle, power, t: 0 };
}

function play(st, move, during) {
  const events = [];
  assert.ok(fire(st, move, events).ok);
  for (let n = 0; n < 5000 && st.phase === 'resolve'; n++) {
    during?.(st, n * DT);
    step(st, events);
  }
  assert.notEqual(st.phase, 'resolve');
  return events;
}

/** The first throw at which `wanted` holds. */
function find(type, wanted, options = {}, during) {
  const [lowest, highest] = options.own ? [70, 112] : [8, 66];
  for (let elevation = lowest; elevation <= highest; elevation += 2) {
    for (let power = options.own ? 0.2 : 0.4; power <= (options.own ? 0.6 : 0.99); power += 0.02) {
      const st = range(type, options);
      const events = play(st, aim(elevation, power), during);
      if (wanted(events, st)) return { st, events, move: aim(elevation, power) };
    }
  }
  return assert.fail(`${type} never did it`);
}

const has = (type) => (events) => events.some((e) => e.type === type);
const count = (events, type) => events.filter((e) => e.type === type).length;
const tell = (st) => { for (const p of st.projectiles) if (p.puffs && p.x > st.sides[1].castle.x - 40) strikeNow(st); };

test('faerie dust makes what it lights take more from the next throw, and not from its own', () => {
  const { st } = find('bowyer', has('lit'));
  const { cells } = st.sides[1].castle;
  const lit = cells.findIndex((c) => c.mark > 0 && c.hp > 30);
  assert.ok(lit >= 0, 'something is still lit');
  assert.equal(cells[lit].mark, 2);
  const plain = cells.findIndex((c) => !c.mark && c.hp === c.max && c.hp > 30);
  const hurt = (i) => { const before = cells[i].hp; damageCell(st, 1, i, 20, 0, []); return before - cells[i].hp; };
  assert.equal(hurt(plain), 20);
  assert.equal(hurt(lit), Math.round(20 * FAERIE));
});

test('a firework takes Royal Fury from them and hands it to its thrower', () => {
  const setup = (s) => { s.sides[1].fury = 60; };
  const { st, events } = find('raccoon', has('steal'), { setup });
  const taken = events.filter((e) => e.type === 'steal').reduce((sum, e) => sum + e.amount, 0);
  assert.ok(taken > 0 && taken <= 60);
  assert.ok(st.sides[0].fury >= taken);
});

test('three fireballs into one room flash over', () => {
  const { events } = find('pyromancer', has('flashover'));
  assert.equal(count(events, 'flashover'), 1);
});

test('wet cement builds the room it lands on a material stronger', () => {
  const setup = (s) => { for (const c of s.sides[0].castle.cells) c.hp = Math.round(c.max / 2); };
  const { st } = find('mason', has('harden'), { own: true, setup });
  assert.equal(st.sides[0].castle.cells.filter((c) => c.wall === 3).length, 1);
});

test('a great snowball throws the keep up, and every ground-floor room takes the landing', () => {
  const { st, events } = find('penguin', has('heave'));
  assert.equal(count(events, 'heave'), 1);
  assert.ok(st.sides[1].castle.cells.filter((c) => c.r === 0 && !c.void).every((c) => c.hp < c.max));
});

test('a pufferfish puffs up when told and drops straight down, and its venom halves a throw', () => {
  const { st, events } = find('puffer', (e) => has('puff')(e) && has('venom')(e), {}, (s) => {
    tell(s);
    const fish = s.projectiles.find((p) => p.puffed);
    if (fish) assert.equal(fish.vx, 0);
  });
  assert.ok(events.find((e) => e.type === 'puff'));
  const poisoned = st.sides[1].crew.find((h) => h.venom > 0 && h.alive);
  assert.ok(poisoned);
  const weak = shotSpec(st, 1, poisoned, false).dmg;
  poisoned.venom = 0;
  assert.equal(weak * 2, shotSpec(st, 1, poisoned, false).dmg);
});

test('a friend’s screen that hears late still drops the fish in the same place', () => {
  // Told while it is still well on its way.
  const early = (st) => { if (st.projectiles.some((p) => p.puffs && p.age > 0.5)) strikeNow(st); };
  const { move, events } = find('puffer', has('puff'), {}, early);
  const puff = events.find((e) => e.type === 'puff');
  for (const late of [-0.3, 0, 0.12]) {
    const theirs = range('puffer');
    let told = false;
    const seen = play(theirs, move, (st, now) => {
      if (!told && now >= puff.at + late) told = strikeNow(st, puff.at, puff.id);
    });
    const echo = seen.find((e) => e.type === 'puff');
    assert.ok(echo && Math.hypot(echo.x - puff.x, echo.y - puff.y) < 0.01, `heard ${late}s off`);
  }
});

test('an acorn comes apart into three that all wait for your next turn', () => {
  const { st } = find('squirrel', (e) => count(e, 'stuck') === 3);
  assert.equal(st.hazards.filter((z) => z.type === 'acorn').length, 3);
});

test('an anchor is reeled back up through the floors over it', () => {
  const { events } = find('crab', has('crush'));
  assert.ok(count(events, 'crush') >= 1);
});

test('the last of Quill’s volley is the great barbed one', () => {
  const st = range('porcupine');
  assert.ok(fire(st, aim(20, 0.6)).ok);
  const volley = st.projectiles;
  assert.equal(volley.length, 8);
  assert.ok(volley.slice(0, 7).every((p) => !p.pierce && p.dmg === volley[0].dmg));
  assert.equal(volley[7].pierce, 2);
  assert.ok(volley[7].dmg > volley[0].dmg * 1.5 && volley[7].size > volley[0].size);
});

test('a star stops, crouches and pounces', () => {
  let still = 0;
  const { events } = find('starcaller', has('pounce'), {}, (s) => {
    const star = s.projectiles.find((p) => p.pounce === 2);
    if (star && star.vx === 0 && star.vy === 0) still += DT;
  });
  assert.equal(count(events, 'pounce'), 1);
  assert.ok(still > 0.2);
});

test('a ghost’s fright moves a hero somewhere barer or higher', () => {
  const { st, events } = find('ghost', has('flee'), { wall: 3 });
  const flight = events.find((e) => e.type === 'flee');
  assert.ok(Math.hypot(flight.to.x - flight.from.x, flight.to.y - flight.from.y) > 20);
  const cells = st.sides[1].crew.filter((h) => h.alive).map((h) => h.cell);
  assert.equal(new Set(cells).size, cells.length, 'never two to a room');
});

test('a spark hits harder with every jump', () => {
  const { events } = find('eel', (e) => {
    const jumps = [];
    e.forEach((ev, i) => { if (ev.type === 'arc') jumps.push(e.slice(i + 1).find((d) => d.type === 'damage')); });
    return jumps.length === 3 && jumps.every((d) => d?.target === 'room')
      && jumps[0].amount < jumps[1].amount && jumps[1].amount < jumps[2].amount;
  }, { wall: 4 });
  assert.equal(count(events, 'arc'), 3);
});

test('a bubble that bursts on them floats home and shields you', () => {
  const { st } = find('turtle', (e) => has('soap')(e) && has('shield')(e));
  assert.ok(st.sides[0].castle.cells.some((c) => c.shield > 0));
  assert.ok(st.sides[1].castle.cells.some((c) => c.hp < c.max));
});

test('toadstools creep into one more room each turn until they are mended away', () => {
  const { st } = find('myconid', has('fungus'));
  const patch = st.hazards.find((z) => z.type === 'fungus');
  // Their turn has begun since the throw, so it has crept once already.
  assert.equal(patch.rooms.length, 2);
  assert.ok(validState(packState(st)));
  tickHazards(st, 0, []);
  assert.equal(patch.rooms.length, 2, 'only on their own turns');
  tickHazards(st, 1, []);
  assert.equal(patch.rooms.length, 3);
  for (const room of [...patch.rooms]) {
    const at = cellCentre(st.sides[1].castle, room);
    repairCastle(st, 1, at.x, at.y, 200, []);
  }
  assert.ok(!st.hazards.some((z) => z.type === 'fungus' && z.rooms.length));
});

test('dragonfire melts a wall down a material, once per room', () => {
  const { st, events } = find('drakekeeper', has('melt'), { wall: 5 });
  const melted = st.sides[1].castle.cells.filter((c) => c.wall === 3);
  assert.ok(melted.length >= 1 && melted.length === count(events, 'melt'));
  assert.ok(st.sides[1].castle.cells.every((c) => c.void || c.wall === 3 || c.wall === 5));
});

test('a thundercloud stays over their keep and strikes again on your next turn', () => {
  const { st } = find('stormcaller', has('cloud'));
  assert.equal(st.hazards.filter((z) => z.type === 'cloud').length, 1);
  assert.ok(validState(packState(st)));
  const hp = () => st.sides[1].castle.cells.reduce((sum, c) => sum + c.hp, 0);
  const before = hp();
  assert.equal(tickHazards(st, 1, []), false, 'not on theirs');
  assert.equal(tickHazards(st, 0, []), true);
  assert.ok(hp() < before);
  assert.equal(st.hazards.filter((z) => z.type === 'cloud').length, 0);
});

test('Ember rises from its ashes once, and only once', () => {
  const st = range('cannoneer', { foes: [[1, 1, 'phoenix']] });
  const [ember] = st.sides[1].crew;
  const events = [];
  damageHero(st, 1, 0, 9999, 0, events);
  assert.ok(ember.alive && ember.hp > 0 && ember.hp < ember.max);
  assert.equal(count(events, 'ashes'), 1);
  damageHero(st, 1, 0, 9999, 0, events);
  assert.equal(ember.alive, false);
  assert.equal(count(events, 'ashes'), 1);
});

test('the owl’s last comet goes for a hero near the flare', () => {
  const { events } = find('stargazer', has('spotted'));
  assert.equal(count(events, 'spotted'), 1);
});

test('the void swallows a ward before it does anything else', () => {
  const setup = (s) => { s.sides[1].castle.ward = 1; };
  const { st } = find('voidjelly', has('swallow'), { setup });
  assert.equal(st.sides[1].castle.ward, 0);
});

test('faerie light and venom are gone after a few turns', () => {
  const st = range('cannoneer');
  st.sides[1].castle.cells[0].mark = 3;
  st.sides[1].crew[0].venom = 1;
  for (let i = 0; i < 4; i++) assert.ok(skip(st).ok !== false);
  assert.equal(st.sides[1].castle.cells[0].mark, 0);
  assert.equal(st.sides[1].crew[0].venom, 0);
});

test('the aim dots stop where an acorn comes apart', () => {
  const st = range('squirrel');
  const move = aim(40, 0.5);
  const dots = previewPath(st, 0, move.angle, move.power, 0);
  let top = null;
  play(st, move, (s) => {
    const nut = s.projectiles.find((p) => p.split);
    if (nut) top = { x: nut.x, y: nut.y };
  });
  assert.ok(top && dots.length);
  assert.ok(dots.every((d) => d.x <= top.x + 14), 'none past the top of the arc');
});
