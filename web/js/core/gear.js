// The contraptions under a keep that shoot on their own: they load, take aim and loose
// a real projectile, which walls, hills, wards and gargoyles can stop like any other.
import { GRAVITY, DT } from './config.js';
import { toLocal, mountPos, heroPos, cellCentre, halfSpan, castleWidth } from './castle.js';
import { makeProjectile } from './projectiles.js';
import { flightOf, fly } from './flight.js';
import { heightAt } from './terrain.js';
import { pick, chance } from './rng.js';

export const GEAR_SHOTS = {
  ballista: {
    kind: 'siegebolt', every: 3, gravity: 0.9, radius: 0, crater: 0,
    times: [1.1, 1.35, 1.6, 1.9, 2.3, 2.8, 3.4], // flat if it can, lobbed if it must
    dmg: (level) => 12 + 6 * level,
    charDmg: (level) => 12 + 6 * level,
  },
  mortar: {
    kind: 'bombard', every: 4, gravity: 1, radius: 46, crater: 14,
    times: [2.6, 3.0, 3.5, 4.1], // always high, to come down on the roof
    dmg: (level) => 16 + 6 * level,
    charDmg: (level) => 10 + 4 * level,
  },
};

/** Gear that works its mischief without loosing anything you could stop. */
export const GEAR_WORKS = {
  sapper: { every: 3, depth: (level) => 10 + 4 * level, dmg: (level) => 4 + 3 * level },
  stormrod: { every: 4, dmg: (level) => 12 + 5 * level, charDmg: (level) => 8 + 3 * level },
};

/** How many of the owner's turns until this gear next acts: 0 means this one. */
export function turnsToShot(id, turns) {
  const { every } = GEAR_SHOTS[id] || GEAR_WORKS[id];
  return (every - (turns % every)) % every;
}

/** The sapper and the storm rod: what they do arrives a moment later. */
function workGear(state, side, events) {
  const me = state.sides[side];
  const enemy = state.sides[1 - side].castle;
  let worked = false;
  for (const [id, gear] of Object.entries(GEAR_WORKS)) {
    const level = me.castle.perks[id] || 0;
    if (!level || turnsToShot(id, me.turns) !== 0) continue;
    const standing = enemy.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.hp > 0);
    if (!standing.length) continue;
    const mount = me.castle.mounts.find((m) => m.id === id);
    const from = mount ? mountPos(me.castle, mount) : { x: me.castle.x, y: me.castle.y - 20 };
    let x;
    if (id === 'sapper') {
      // To one side of the middle, so that the keep is left leaning.
      x = enemy.x + (chance(state.rng, 0.5) ? -1 : 1) * castleWidth(enemy) * 0.3;
      state.delayed.push({ t: 0.9, type: 'sap', side, x, depth: gear.depth(level), dmg: gear.dmg(level) });
    } else {
      const top = Math.max(...standing.map(({ c }) => c.r));
      x = cellCentre(enemy, pick(state.rng, standing.filter(({ c }) => c.r === top)).i).x;
      state.delayed.push({ t: 0.8, type: 'lightning', x, side, dmg: gear.dmg(level), charDmg: gear.charDmg(level) });
    }
    events.push({ type: 'gearwork', side, id, x: from.x, y: from.y, to: { x, y: heightAt(state.h, x) } });
    worked = true;
  }
  return worked;
}

/** Does a throw from `from` taking `time` seconds reach the enemy keep over the ground between? */
function clear(state, spec, from, velocity, enemy, time) {
  const p = flightOf(spec, from.x, from.y, velocity.angle, velocity.speed);
  for (let t = 0; t < time; t += DT) {
    fly(state, p);
    if (Math.abs(toLocal(enemy, p.x, p.y).x) <= halfSpan(enemy)) return true;
    if (p.y >= heightAt(state.h, p.x)) return false;
  }
  return true;
}

/** The throw that lands on `to`: the first of the gear's flight times with nothing in the way. */
function aimAt(state, spec, from, to, enemy) {
  const fall = GRAVITY * state.gravityMult * spec.gravity;
  let velocity = null;
  for (const time of spec.times) {
    const vx = (to.x - from.x) / time;
    // Stepped frame by frame, gravity has pulled for one frame more than the plain sum.
    const vy = (to.y - from.y) / time - (fall * (time + DT)) / 2;
    velocity = { angle: Math.atan2(vy, vx), speed: Math.hypot(vx, vy) };
    if (clear(state, spec, from, velocity, enemy, time)) break;
  }
  return velocity;
}

/** Looses whatever is due at the start of this side's turn. True if anything flew. */
export function fireGear(state, side, events) {
  const me = state.sides[side];
  const enemy = state.sides[1 - side];
  let fired = workGear(state, side, events);
  for (const [id, gear] of Object.entries(GEAR_SHOTS)) {
    const level = me.castle.perks[id] || 0;
    if (!level || turnsToShot(id, me.turns) !== 0) continue;
    // Someone left in the open comes first; otherwise any room still standing.
    const exposed = enemy.crew.filter((h) => h.alive && enemy.castle.cells[h.cell].hp <= 0);
    const rooms = enemy.castle.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.hp > 0);
    if (!exposed.length && !rooms.length) continue;
    const to = exposed.length
      ? heroPos(enemy.castle, pick(state.rng, exposed))
      : cellCentre(enemy.castle, pick(state.rng, rooms).i);

    const mount = me.castle.mounts.find((m) => m.id === id);
    const from = mount ? mountPos(me.castle, mount) : { x: me.castle.x, y: me.castle.y - 20 };
    const spec = {
      kind: gear.kind, gravity: gear.gravity, wind: 0, radius: gear.radius, crater: gear.crater,
      dmg: gear.dmg(level), charDmg: gear.charDmg(level), times: gear.times,
    };
    const velocity = aimAt(state, spec, from, to, enemy.castle);
    const p = makeProjectile(state, side, spec, from.x, from.y, velocity.angle, velocity.speed);
    p.gear = true; // no rings or buffs for a machine
    state.projectiles.push(p);
    events.push({ type: 'gearshot', side, id, x: from.x, y: from.y });
    fired = true;
  }
  return fired;
}
