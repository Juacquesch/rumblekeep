// Power rings that drift through the air, and the sigils on the ground that raise
// one in front of whichever keep drives onto them.
//
// A ring's place depends only on its own numbers and the ring clock, so two
// machines (and the computer opponent) agree on where it is at any moment.
import { clamp } from './config.js';
import { range, int, chance, weighted } from './rng.js';
import { heightAt } from './terrain.js';
import { castleWidth, driveCastle } from './castle.js';
import { FIELDS } from './data/fields.js';
import { BIOME_BY_ID } from './data/biomes.js';

const PATHS = ['sway', 'bob', 'orbit', 'eight'];
const RING_ROUNDS = 6; // an unused ring drifts away after this long
const SIGIL_ROUNDS = 6;
const SIGIL_CHANCE = 0.45;
const COVER = 12; // a keep stands on a sigil once it is this far inside the wheels

/** Where a ring is at time `t` on the ring clock. */
export function ringAt(state, ring, t) {
  let { x, y } = ring;
  if (ring.side !== undefined) {
    // A ring raised by a sigil stays just ahead of its own keep.
    const castle = state.sides[ring.side].castle;
    x = castle.x + castle.facing * (castleWidth(castle) / 2 + 105);
    y = castle.y - 175;
  }
  const a = (Math.PI * 2 * t) / ring.period + ring.phase;
  switch (ring.path) {
    case 'sway': return { x: x + Math.sin(a) * ring.ax, y };
    case 'bob': return { x, y: y + Math.sin(a) * ring.ay };
    case 'orbit': return { x: x + Math.cos(a) * ring.ax, y: y + Math.sin(a) * ring.ay };
    default: return { x: x + Math.sin(a) * ring.ax, y: y + Math.sin(a * 2) * ring.ay * 0.6 };
  }
}

/** The ring clock runs on while a shot is in the air. */
export const ringClock = (state) => state.ringT + (state.phase === 'resolve' ? state.resolveTime : 0);

function makeRing(state, good) {
  const [a, b] = state.sides.map((s) => s.castle.x);
  const lo = Math.min(a, b) + Math.abs(b - a) * 0.22;
  const hi = Math.max(a, b) - Math.abs(b - a) * 0.22;
  const pool = Object.keys(FIELDS).filter((type) => good === undefined || FIELDS[type].good === good);
  const path = PATHS[int(state.rng, 0, PATHS.length - 1)];
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 12; tries++) {
    x = range(state.rng, lo, hi);
    y = clamp(Math.min(heightAt(state.h, x), 1100) - range(state.rng, 240, 400), 320, 820);
    if (state.fields.every((f) => f.side !== undefined || Math.hypot(f.x - x, f.y - y) > 190)) break;
  }
  return {
    id: state.nextId++,
    type: weighted(state.rng, pool, (type) => FIELDS[type].weight),
    x,
    y,
    path,
    ax: path === 'bob' ? 0 : range(state.rng, 70, 140),
    ay: path === 'sway' ? 0 : range(state.rng, 45, 90),
    period: range(state.rng, 3.4, 5.6),
    phase: range(state.rng, 0, 6.28),
    until: state.round + RING_ROUNDS,
    spent: false,
  };
}

/** Keeps two or three rings in the sky, with something to aim for and something to dodge. */
export function refreshRings(state) {
  state.fields = state.fields.filter((f) => f.side !== undefined || f.until > state.round);
  const free = () => state.fields.filter((f) => f.side === undefined);
  const add = () => {
    const has = (good) => free().some((f) => FIELDS[f.type].good === good);
    state.fields.push(makeRing(state, !has(true) ? true : !has(false) ? false : undefined));
  };
  while (free().length < 2) add();
  if (free().length < 3 && (state.round === 1 || chance(state.rng, 0.6))) add();
}

export const standsOn = (castle, x) => Math.abs(x - castle.x) <= castleWidth(castle) / 2 - COVER + 0.5;

/** How far a keep could get this turn in one direction, without moving it. */
function reach(state, side, dir) {
  const castle = structuredClone(state.sides[side].castle);
  Object.assign(castle, { driveLeft: castle.wheels.drive, rooted: 0, frozen: 0 });
  const other = state.sides[1 - side].castle;
  return Math.abs(driveCastle(castle, other, state.h.slice(), dir * castle.wheels.drive, BIOME_BY_ID[state.biomeId]).moved);
}

/** Lays a sigil where this side can drive to it. False when there is nowhere to put one. */
function laySigil(state, side, events) {
  const castle = state.sides[side].castle;
  const options = [-1, 1].map((dir) => ({ dir, far: reach(state, side, dir) })).filter((o) => o.far >= 45);
  if (!options.length) return false;
  const { dir, far } = options[int(state.rng, 0, options.length - 1)];
  const x = castle.x + dir * (castleWidth(castle) / 2 - COVER + range(state.rng, 30, far * 0.9));
  const y = heightAt(state.h, x);
  if (y > state.liquidY - 20) return false;
  const good = chance(state.rng, 0.78);
  // A mirror at your own door would be no fun at all, so that one stays in the sky.
  const pool = Object.keys(FIELDS).filter((type) => type !== 'mirror' && FIELDS[type].good === good);
  const type = weighted(state.rng, pool, (t) => FIELDS[t].weight);
  state.pickups.push({ id: state.nextId++, type, x, until: state.round + SIGIL_ROUNDS });
  events.push({ type: 'sigil', ring: type, side, x, y });
  return true;
}

/**
 * At the start of a turn a sigil may appear for that side. Whenever one does, the
 * other side is owed one on the very next turn, so neither gets ahead by luck.
 */
export function offerSigils(state, side, events) {
  state.pickups = state.pickups.filter((p) => p.until > state.round);
  if (state.owed === side) {
    state.owed = null;
    laySigil(state, side, events);
  } else if (state.owed === null && state.round >= 2 && state.pickups.length < 2 && chance(state.rng, SIGIL_CHANCE)) {
    if (laySigil(state, side, events)) state.owed = 1 - side;
  }
}

/** A sigil's ring is up exactly while a keep stands on it. Call after anything moves. */
export function syncSigils(state, events = []) {
  state.fields = state.fields.filter((f) => f.side === undefined
    || state.pickups.some((p) => p.id === f.pickup && standsOn(state.sides[f.side].castle, p.x)));
  for (const p of state.pickups) {
    if (state.fields.some((f) => f.pickup === p.id)) continue;
    const side = [state.active, 1 - state.active].find((s) => standsOn(state.sides[s].castle, p.x));
    if (side === undefined) continue;
    state.fields.push({
      id: state.nextId++, pickup: p.id, side, type: p.type, x: 0, y: 0,
      path: 'bob', ax: 0, ay: 105, period: 4.2, phase: -Math.PI / 2, spent: false,
    });
    events.push({ type: 'claim', ring: p.type, side, x: p.x, y: heightAt(state.h, p.x) });
  }
  return events;
}

/** Once a shot has been through a ring it is gone, along with the sigil that raised it. */
export function clearSpent(state) {
  const used = new Set(state.fields.filter((f) => f.spent && f.pickup !== undefined).map((f) => f.pickup));
  state.pickups = state.pickups.filter((p) => !used.has(p.id));
  state.fields = state.fields.filter((f) => !f.spent);
}
