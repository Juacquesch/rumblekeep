// How a shot moves. The real thing, the computer's search and the aim line all use this,
// so that what one of them expects is what another does.
import { GRAVITY, DT, CELL_W, WORLD_W, clamp } from './config.js';
import { heightAt } from './terrain.js';
import { castleWidth, castleHeight, keepSpan, heroPos, cellCentre } from './castle.js';
import { cover } from './walls.js';

const BURROW_SPEED = 430;
const BURROW_DEPTH = 16;
const LOOP_RATE = 15; // radians a second, for a shot that loops the loop
const PLUNGE_PACE = 260; // how fast an anchor is already falling as it lets go
const SPRING = 0.68; // how much speed a springy shot keeps off the ground
const ROLL_REACH = 1100;
const DRAKE_CLIMB = 420;
const DRAKE_HEIGHT = 80; // above the roof it means to strafe
export const SNOWBALL = 9; // radius of a fresh snowball
export const DRAKE_SPEED = 380;
export const KEG_FUSE = 1.2; // seconds a powder keg sizzles after it first touches anything
const KEG_SPRING = 0.48;
export const HOVER_LIFT = 175; // how high over a roof a lantern hangs, clear of the name above it
export const LANTERN_CATCH = 200; // how far beyond its walls a keep still draws a lantern to it
export const LANTERN_SETTLE = 0.4; // seconds for a drawn lantern to reach its beat
export const HOVER_SPEED = 250; // how fast a lantern sweeps to and fro
export const HOVER_MAX = 6; // seconds it waits for the word before firing by itself
const CROUCH = 0.28; // seconds a pouncing star gathers itself
export const POUNCE_REACH = 460; // how far it can leap
const POUNCE_SPEED = 1250;
const BLINK_EVERY = 0.24; // seconds between a ghost's vanishings
const OWL_GLIDE = 0.34; // seconds an owl's throw rides level before it stoops
const OWL_DIVE = 640;
export const PUFF_SOONEST = 0.18; // no puffing up in the thrower's face

/** The flight numbers of a new shot. */
export const flightOf = (spec, x, y, angle, speed) => {
  const vx = Math.cos(angle) * speed;
  return {
    kind: spec.kind, x, y, vx, vy: Math.sin(angle) * speed, age: 0,
    gravity: spec.gravity,
    windMult: spec.wind,
    fuel: spec.fuel || 0, // a rocket flies dead straight while it lasts
    pull: spec.returns ? -Math.sign(vx) * spec.returns : 0, // a boomerang is drawn back
    loop: spec.loop || 0,
    plunge: spec.plunge || 0,
    springs: spec.skips || 0,
    hops: spec.hops || 0,
    fuse: 0,
    // Shapes of flight that belong to one hero each.
    drag: spec.drag || 0, // the air takes its speed, so it slumps or floats at the end
    weave: spec.weave || 0, // an eel's wriggle
    zigzag: spec.zigzag || 0, // a bolt's jagged line
    pulse: spec.pulse || 0, // a jellyfish's bob
    leaf: spec.leaf || 0, // rocking on the way down
    blink: spec.blink || 0, // how far a ghost skips, in seconds of flight
    stoop: spec.stoop || 0, // level at the top, then a dive
    pounce: spec.pounce || 0, // stops, gathers itself and leaps
    split: spec.split || 0, // comes apart at the top of its arc
    puffs: spec.puffs || 0, // puffs up when told to
    braid: 0, // set for each of the three that twine
    phase: 0,
    ox: 0, // how far off its arc it is drawn just now
    oy: 0,
    dir: Math.sign(vx) || 1,
  };
};

/** At the top of its arc: a pouncing shot stops, gathers itself, then leaps at what it sees. */
function pounce(state, p) {
  if (p.pounce === 1) {
    if (!(p.vy >= 0 && p.age > 0.2)) return false;
    Object.assign(p, { pounce: 2, crouch: CROUCH, dir: Math.sign(p.vx) || p.dir, vx: 0, vy: 0 });
    return true;
  }
  if (p.pounce !== 2) return false;
  p.crouch -= DT;
  if (p.crouch > 0) return true;
  const prey = state.sides[p.foe] && pounceAt(state.sides[p.foe], p);
  const aim = prey ? Math.atan2(prey.y - p.y, prey.x - p.x) : Math.atan2(1, p.dir);
  Object.assign(p, { pounce: 0, vx: Math.cos(aim) * POUNCE_SPEED, vy: Math.sin(aim) * POUNCE_SPEED, gravity: 0.15, windMult: 0 });
  return true;
}

/** The nearest hero it can see within reach, or else the nearest room still standing. */
export function pounceAt({ castle, crew }, from) {
  const near = (points) => points
    .map((at) => ({ at, d: Math.hypot(at.x - from.x, at.y - from.y) }))
    .filter((q) => q.d < POUNCE_REACH)
    .sort((a, b) => a.d - b.d)[0]?.at;
  return near(crew.filter((h) => h.alive && cover(castle.cells[h.cell]) < 0.7).map((h) => heroPos(castle, h)))
    || near(castle.cells.map((c, i) => (c.hp > 0 ? cellCentre(castle, i) : null)).filter(Boolean));
}

/** Takes back one frame of a plain arc, for a word that arrives late from a friend's screen. */
export function unfly(state, p) {
  p.x -= p.vx * DT;
  p.y -= p.vy * DT;
  p.vx -= p.pull * DT + state.wind * p.windMult * DT;
  p.vy -= GRAVITY * state.gravityMult * p.gravity * DT;
  p.age -= DT;
}

/** A pufferfish told to puff up stops dead in the air and drops like a stone. */
export function puffUp(p) {
  Object.assign(p, { puffed: true, puffs: 0, vx: 0, vy: 150, gravity: 2.4, windMult: 0, drag: 0 });
}

/** Lays the wriggle, bob or rocking of a shot over its arc: it moves it without bending its course. */
function sway(p) {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  let off = 0;
  if (p.weave) off = p.weave * Math.sin(p.age * 11);
  else if (p.zigzag) off = p.zigzag * (2 / Math.PI) * Math.asin(Math.sin(p.age * 17));
  else if (p.braid) off = p.braid * (Math.sin(p.age * 12 + p.phase) - Math.sin(p.phase));
  let ox = (-p.vy / speed) * off;
  let oy = (p.vx / speed) * off;
  if (p.pulse) oy -= p.pulse * Math.abs(Math.sin(p.age * 6.5));
  if (p.leafAt !== undefined) ox += p.leaf * Math.sin((p.age - p.leafAt) * 6.5);
  p.x += ox - p.ox;
  p.y += oy - p.oy;
  p.ox = ox;
  p.oy = oy;
}

/** One frame in the air. */
export function fly(state, p) {
  p.age += DT;
  if (p.fuse > 0) p.fuse -= DT;
  if (p.resting) return;
  // (The first frame after the word, on whichever screen it is heard.)
  if (p.puffs && ((p.markAt !== undefined && p.age > p.markAt + DT / 2)
    || (p.markX !== undefined && (p.x - p.markX) * p.dir >= 0))) puffUp(p);
  if (p.pounce && pounce(state, p)) return;
  if (p.stoop === 2) {
    p.glideFor -= DT;
    if (p.glideFor <= 0) Object.assign(p, { stoop: 0, vx: p.vx * 0.45, vy: OWL_DIVE });
  } else if (p.age > p.fuel) {
    p.vy += GRAVITY * state.gravityMult * p.gravity * DT;
    p.vx += state.wind * p.windMult * DT;
  }
  if (p.drag) {
    const keep = 1 - p.drag * DT;
    p.vx *= keep;
    p.vy *= keep;
  }
  p.vx += p.pull * DT;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  // Over the top: an owl's throw levels out, and a leaf begins to rock.
  if (p.stoop === 1 && p.vy >= 0 && p.age > 0.2) Object.assign(p, { stoop: 2, glideFor: OWL_GLIDE, vy: 0 });
  if (p.leaf && p.leafAt === undefined && p.vy >= 0 && p.age > 0.2) {
    Object.assign(p, { leafAt: p.age, vx: p.vx * 0.7, gravity: p.gravity * 0.5 });
  }
  if (p.weave || p.zigzag || p.braid || p.pulse || p.leafAt !== undefined) sway(p);
  // A ghost is here, then a little further on, with nothing in between.
  if (p.blink && p.age > 0.2 && Math.floor(p.age / BLINK_EVERY) !== Math.floor((p.age - DT) / BLINK_EVERY)) {
    p.x += p.vx * p.blink;
    p.y += p.vy * p.blink;
  }
  // A loop is laid over the arc: it moves the shot without bending its course.
  if (p.loop) {
    const now = p.age * LOOP_RATE;
    const before = (p.age - DT) * LOOP_RATE;
    p.x += (Math.sign(p.vx) || 1) * p.loop * (Math.sin(now) - Math.sin(before));
    p.y += p.loop * (Math.cos(now) - Math.cos(before));
  }
  // At the top of its arc an anchor stops going anywhere but down.
  if (p.plunge && p.vy >= 0 && p.age > 0.15) {
    Object.assign(p, { plunge: 0, plunging: true, vx: 0, vy: PLUNGE_PACE, windMult: 0, gravity: p.gravity * 2.2 });
  }
}

/** Reflects velocity about a normal if the shot is moving into the surface. */
export function bounceOff(p, nx, ny, keep) {
  const len = Math.hypot(nx, ny) || 1;
  const ux = nx / len;
  const uy = ny / len;
  const dot = p.vx * ux + p.vy * uy;
  if (dot >= 0) return false;
  p.vx = (p.vx - 2 * dot * ux) * keep;
  p.vy = (p.vy - 2 * dot * uy) * keep;
  return true;
}

/** Its first knock lights a keg; later ones leave the fuse burning. */
export function lightKeg(p) {
  if (!p.lit) Object.assign(p, { lit: true, fuse: KEG_FUSE });
}

/** A keg that has all but stopped stays where it is and waits for its fuse. */
export function settleKeg(p) {
  if (Math.hypot(p.vx, p.vy) < 70) Object.assign(p, { resting: true, vx: 0, vy: 0 });
}

/**
 * What a shot does on meeting the ground: says how it carries on ('bounce', 'hop',
 * 'roll' or 'burrow'), or null when that is the end of it.
 */
export function touchGround(state, p) {
  const ground = heightAt(state.h, p.x);
  const spring = (keep) => {
    const slope = (heightAt(state.h, p.x + 8) - heightAt(state.h, p.x - 8)) / 16;
    p.y = ground - 2;
    return bounceOff(p, slope, -1, keep);
  };
  if (p.springs > 0 && spring(SPRING)) {
    p.springs--;
    return 'bounce';
  }
  if (p.kind === 'keg') {
    lightKeg(p);
    spring(KEG_SPRING);
    settleKeg(p);
    return 'bounce';
  }
  if (p.kind === 'hopper' && p.hops > 0) {
    p.hops--;
    p.y = ground - 6;
    p.vy = -Math.max(430, Math.abs(p.vy) * 0.55);
    p.vx *= 0.82;
    return 'hop';
  }
  p.y = ground;
  if (p.kind === 'roller' || p.kind === 'saw') {
    startRoll(p, p.vx);
    return 'roll';
  }
  if (p.kind === 'worm') {
    startBurrow(p, p.vx);
    return 'burrow';
  }
  return null;
}

/** A snowball that has just touched down sets off the way it was flying. */
export function startRoll(ball, vx) {
  ball.rolling = true;
  ball.dir = Math.sign(vx) || 1;
  ball.speed = clamp(Math.abs(vx) * 0.8, 280, 720);
  ball.rolled = 0;
  ball.base = ball.size ?? 1;
  ball.size = ball.base;
  if (ball.kind === 'saw') Object.assign(ball, { steady: true, reach: 560 });
}

/** One frame of a snowball on the ground: quicker downhill, slower up, bigger all the way. */
export function rollStep(h, ball) {
  const drop = heightAt(h, ball.x + ball.dir * 12) - heightAt(h, ball.x); // positive is downhill
  ball.speed += ((drop / 12) * GRAVITY * 0.55 - 70) * DT;
  ball.x += ball.dir * ball.speed * DT;
  ball.rolled += ball.speed * DT;
  ball.size = ball.base * (ball.steady ? 1 : Math.min(2.3, 1 + ball.rolled / 360));
  ball.y = heightAt(h, ball.x) - SNOWBALL * ball.size;
  return ball.speed > 45 && ball.rolled < (ball.reach || ROLL_REACH) && ball.x > 0 && ball.x < WORLD_W;
}

/** A worm that has met the ground carries on underneath it, the way it was flying. */
export function startBurrow(ball, vx) {
  ball.burrow = true;
  ball.dir = Math.sign(vx) || 1;
  ball.dug = 0;
}

/** One frame underground. True once it is time to come up: under a keep, or worn out. */
export function burrowStep(state, ball, owner, reach) {
  ball.x += ball.dir * BURROW_SPEED * DT;
  ball.dug += BURROW_SPEED * DT;
  ball.y = heightAt(state.h, ball.x) + BURROW_DEPTH;
  const under = state.sides.findIndex(({ castle }, side) => side !== owner
    && Math.abs(ball.x - castle.x) <= castleWidth(castle) / 2 - CELL_W * 0.4);
  return under >= 0 || ball.dug >= reach;
}

/** An egg hatches at the top of its arc: what flies on from there is the hatchling. */
export const hatches = (p) => p.kind === 'egg' && p.vy >= 0 && p.age > 0.2;
/** So does whatever comes apart there. */
export const splits = (p) => p.split > 0 && p.vy >= 0 && p.age > 0.2;
/** How far apart, sideways, the pieces of a split shot are sent. */
export const SPLIT_APART = 120;

/** One frame of a hatchling: level flight, climbing to clear the other keep's roof. */
export function glide(state, p, owner) {
  const foe = state.sides[1 - owner].castle;
  const cruise = foe.y - castleHeight(foe) - DRAKE_HEIGHT;
  p.y += clamp(cruise - p.y, -DRAKE_CLIMB * DT, DRAKE_CLIMB * DT);
  p.x += p.dir * DRAKE_SPEED * DT;
  p.vx = p.dir * DRAKE_SPEED;
  p.vy = 0;
}

/** Whether `x` is within `beyond` of the walls of a keep. */
export function byKeep(castle, x, beyond = LANTERN_CATCH) {
  const span = keepSpan(castle);
  return Math.abs(x - span.x) <= span.half + beyond;
}

/** Whether a lantern in the air has got far enough to take up its beat over `foe`. */
export const lanternArrived = (foe, x, y, vy) => byKeep(foe, x, 0)
  || (vy > 0 && y >= foe.y - castleHeight(foe) - HOVER_LIFT && byKeep(foe, x));

/**
 * Where a sweeping lantern is `t` seconds after it began: to and fro at an even pace,
 * `reach` to each side of `x`. `from` is how far through a lap it set off.
 */
export function sweepX({ x, reach, dir, from }, t) {
  const lap = 4 * reach;
  const along = (from + t * HOVER_SPEED) % lap;
  const off = along < reach ? along : along < 3 * reach ? 2 * reach - along : along - lap;
  return x + dir * off;
}
