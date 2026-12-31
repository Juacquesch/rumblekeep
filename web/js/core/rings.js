// Power rings that drift through the air, and the sigils on the ground: each one is
// for one side and one turn, and raises a ring in front of that keep if it drives on.
//
// A ring rambles about its own patch of sky. Its place depends only on its own
// numbers and the ring clock, so two machines (and the computer opponent) agree on
// where it is at any moment.
import { clamp } from './config.js';
import { range, int, chance, weighted } from './rng.js';
import { heightAt } from './terrain.js';
import { castleWidth, halfSpan, driveCastle } from './castle.js';
import { FIELDS, FIELD_R } from './data/fields.js';
import { BIOME_BY_ID } from './data/biomes.js';

const RING_ROUNDS = 6; // an unused ring drifts away after this long
const SIGIL_CHANCE = 0.45;
const COVER = 12; // a keep stands on a sigil once it is this far inside the wheels

/** A fixed, scattered number in -1..1 for waypoint `k`, leaning towards the ends. */
function waypoint(seed, k, axis) {
  let n = Math.imul(seed ^ Math.imul(k + 1, 0x27d4eb2d), 0x85ebca6b) ^ Math.imul(axis + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 13), 0x297a2d39);
  const u = ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  return Math.sign(u) * Math.sqrt(Math.abs(u));
}

/** A smooth ramble past those waypoints (a cubic B-spline), which never leaves -1..1. */
function wander(seed, axis, s) {
  const k = Math.floor(s);
  const f = s - k;
  return (waypoint(seed, k, axis) * (1 - f) ** 3
    + waypoint(seed, k + 1, axis) * (3 * f ** 3 - 6 * f * f + 4)
    + waypoint(seed, k + 2, axis) * (-3 * f ** 3 + 3 * f * f + 3 * f + 1)
    + waypoint(seed, k + 3, axis) * f ** 3) / 6;
}

/** Where a ring is at time `t` on the ring clock. */
export function ringAt(state, ring, t) {
  let { x, y } = ring;
  if (ring.side !== undefined) {
    // A ring raised by a sigil stays just ahead of its own keep.
    const castle = state.sides[ring.side].castle;
    x = castle.x + castle.facing * (halfSpan(castle) + 105);
    y = castle.y - 175;
  }
  const s = t / ring.beat;
  return { x: x + wander(ring.seed, 0, s) * ring.ax, y: y + wander(ring.seed, 1, s) * ring.ay };
}

/** The ring clock runs on while a shot is in the air. */
export const ringClock = (state) => state.ringT + (state.phase === 'resolve' ? state.resolveTime : 0);

/**
 * A new ring with a patch of sky to itself, so that a cloud never sits on top of a
 * ring worth hitting. Returns null if there is no clear patch and none was demanded.
 */
function makeRing(state, good, must) {
  const [a, b] = state.sides.map((s) => s.castle.x);
  const gap = Math.abs(b - a);
  const lo = Math.min(a, b) + gap * 0.17;
  const hi = Math.max(a, b) - gap * 0.17;
  const others = state.fields.filter((f) => f.side === undefined);
  let best = null;
  for (let tries = 0; tries < 24 && !(best?.clear >= 0); tries++) {
    const shrink = 1 - tries / 60;
    const ax = clamp(gap * 0.11, 60, 125) * range(state.rng, 0.8, 1) * shrink;
    const ay = range(state.rng, 50, 80) * shrink;
    const x = lo + ax < hi - ax ? range(state.rng, lo + ax, hi - ax) : (lo + hi) / 2;
    const y = clamp(Math.min(heightAt(state.h, x), 1100) - range(state.rng, 240, 400), 320, 820);
    const clear = Math.min(Infinity, ...others.map((f) => Math.max(
      Math.abs(f.x - x) - f.ax - ax, Math.abs(f.y - y) - f.ay - ay,
    ) - FIELD_R * 2));
    if (!best || clear > best.clear) best = { x, y, ax, ay, clear };
  }
  if (!must && best.clear < 0) return null;
  const pool = Object.keys(FIELDS).filter((type) => FIELDS[type].good === good);
  return {
    id: state.nextId++,
    type: weighted(state.rng, pool, (type) => FIELDS[type].weight),
    x: best.x,
    y: best.y,
    ax: best.ax,
    ay: best.ay,
    seed: int(state.rng, 1, 1e9),
    beat: range(state.rng, 1.3, 1.8), // seconds between waypoints
    until: state.round + RING_ROUNDS,
    spent: false,
  };
}

/** Keeps two or three rings in the sky: something to aim for, and one cloud to dodge. */
export function refreshRings(state) {
  state.fields = state.fields.filter((f) => f.side !== undefined || f.until > state.round);
  const free = () => state.fields.filter((f) => f.side === undefined);
  const add = (must) => {
    const has = (good) => free().some((f) => FIELDS[f.type].good === good);
    const ring = makeRing(state, !has(true) || has(false), must);
    if (ring) state.fields.push(ring);
  };
  while (free().length < 2) add(true);
  if (free().length < 3 && (state.round === 1 || chance(state.rng, 0.6))) add(false);
}

/** One buff to a volley: true if this ring is a gift and the volley already has another. */
export const secondHelping = (state, ring) => FIELDS[ring.type].good
  && state.fields.some((other) => other !== ring && other.spent && FIELDS[other.type].good);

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
  // Always a gift: a curse that binds only its owner, for one turn, would never be trodden on.
  const pool = Object.keys(FIELDS).filter((type) => FIELDS[type].good);
  const type = weighted(state.rng, pool, (t) => FIELDS[t].weight);
  state.pickups.push({ id: state.nextId++, type, x, side, until: state.round + 1 });
  events.push({ type: 'sigil', ring: type, side, x, y });
  return true;
}

/**
 * At the start of a turn a sigil may appear for that side, and it is gone when the turn
 * is over. Whenever one does, the other side is owed one on their next turn, so neither
 * gets ahead by luck. A side whose wheels are stuck is not offered what it cannot reach.
 */
export function offerSigils(state, side, events) {
  state.pickups = state.pickups.filter((p) => p.until > state.round);
  const castle = state.sides[side].castle;
  if (castle.frozen > 0 || castle.rooted > 0) return;
  if (state.owed === side) {
    state.owed = null;
    laySigil(state, side, events);
  } else if (state.owed === null && state.round >= 2 && chance(state.rng, SIGIL_CHANCE)) {
    if (laySigil(state, side, events)) state.owed = 1 - side;
  }
}

/** A sigil's ring is up exactly while its owner stands on it. Call after anything moves. */
export function syncSigils(state, events = []) {
  state.fields = state.fields.filter((f) => f.side === undefined
    || state.pickups.some((p) => p.id === f.pickup && standsOn(state.sides[f.side].castle, p.x)));
  for (const p of state.pickups) {
    const { side } = p;
    if (state.fields.some((f) => f.pickup === p.id) || !standsOn(state.sides[side].castle, p.x)) continue;
    state.fields.push({
      id: state.nextId++, pickup: p.id, side, type: p.type, x: 0, y: 0,
      ax: 16, ay: 120, beat: 1.4, seed: p.id * 7919 + 1, spent: false,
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
