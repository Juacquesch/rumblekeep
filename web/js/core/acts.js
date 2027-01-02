// Second acts: what some shots turn into once they arrive. Each is a thing in flight like
// any other, with a step of its own, so the camera, the computer and online play follow
// it without knowing what it is.
import { DT, CELL_W, clamp } from './config.js';
import { cellCentre, heroPos, castleHeight, keepSpan, toLocal, toWorld, cellRect } from './castle.js';
import { damageCell, damageHero, explode, strikeRoom, strikeSpot, popBalloons } from './damage.js';
import { heightAt, carve } from './terrain.js';
import { cover } from './walls.js';
import { spawn } from './spawn.js';
import { sweepX, HOVER_MAX, HOVER_LIFT, LANTERN_SETTLE } from './flight.js';
import { noHealing } from './verdict.js';
import { int, range } from './rng.js';

const FALL_PACE = 0.24; // seconds the wrecking ball takes from floor to floor
const GROW_SPEED = 440; // how fast a thorn creeps across a floor
const THORN_HOLD = 0.35; // stretched out from wall to wall, before it draws back
const BURST_PACE = 0.36;
const DRAW_BACK = 260; // how fast its ends pull in
const REEL_PACE = 0.17; // seconds the anchor takes up a floor
const TWIST_SPEED = 260;
const BORE_STEP = 40; // how far the drill gets between two bites
const BORE_SPEED = 250;
const MAW_PACE = 0.22; // seconds the worm's head takes from floor to floor
const ANT_SPEED = 105; // a steady walk
const ANT_PATIENCE = 2.6; // seconds: a long way is taken at a trot, so nobody is kept waiting
const ANT_FILE = 0.16; // between one climbing out of the jar and the next
const ANT_SETTLE = 0.35; // on its spot before it goes off
const ANT_APART = 0.3; // between one going off and the next
const ANT_REACH = 26;
const BITE_PACE = 0.22;
const SHIP_RISE = 0.6;
const SHIP_SALVO = 0.2; // between its cannons
const LANCE_STEP = 6;
const LANCE_FALLOFF = [1, 0.85, 0.72, 0.62, 0.55, 0.5];

/** Which room of a keep a point is in, or -1. */
export function roomAt(castle, x, y) {
  const local = toLocal(castle, x, y);
  return castle.cells.findIndex((cell) => {
    if (cell.void) return false;
    const r = cellRect(castle, cell);
    return local.x >= r.x0 && local.x < r.x1 && local.y >= r.y0 && local.y < r.y1;
  });
}

/** Bats bring home part of the harm they did, to whoever needs it most. */
export function drain(state, side, amount, from, events) {
  const s = state.sides[side];
  const worst = s.crew.filter((h) => h.alive && h.hp < h.max).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
  if (!worst || amount < 1 || noHealing(state)) return;
  const gain = Math.min(worst.max - worst.hp, Math.round(amount));
  worst.hp += gain;
  events.push({ type: 'drain', from, to: heroPos(s.castle, worst), amount: gain, side });
}

// ---- The wrecking ball ----

/** Sends it on to the floor below, if there is one and it has the weight left. */
function fallFrom(state, p) {
  const { castle } = state.sides[p.host];
  const below = p.index - castle.cols;
  if (p.left <= 0 || below < 0 || castle.cells[below].void) return false;
  const at = cellCentre(castle, below);
  Object.assign(p, { index: below, fx: p.x, fy: p.y, tx: at.x, ty: at.y, wait: FALL_PACE, vx: 0, vy: (at.y - p.y) / FALL_PACE });
  return true;
}

export function startWreck(state, p, host, index) {
  const ball = spawn(state, p, { kind: 'wreck', host, index, left: 2, share: 0.72, size: 1 });
  if (ball && !fallFrom(state, ball)) ball.dead = true;
}

function stepWreck(state, p, events) {
  p.age += DT;
  p.wait -= DT;
  const k = clamp(1 - p.wait / FALL_PACE, 0, 1);
  p.x = p.fx + (p.tx - p.fx) * k;
  p.y = p.fy + (p.ty - p.fy) * k * k;
  if (p.wait > 0) return;
  strikeRoom(state, p.host, p.index, p.dmg * p.share, p.charDmg * p.share, p.side, events, 'ball');
  events.push({ type: 'crush', x: p.tx, y: p.ty });
  p.share *= 0.75;
  p.left--;
  if (!fallFrom(state, p)) p.dead = true;
}

// ---- The thorn ----

/**
 * A rose stem grows across the floor it struck, from the wall it came in by to the wall at
 * the far side. Then it draws back towards the middle from both ends, going off at one end
 * and then the other. `lo` and `hi` say how much of it, from `a` towards `b`, is still there.
 */
export function startThorn(state, p, host, index, events) {
  const { castle } = state.sides[host];
  const row = Math.floor(index / castle.cols);
  const line = castle.cells.map((_, i) => i)
    .filter((i) => Math.floor(i / castle.cols) === row && !castle.cells[i].void);
  if (!line.length) return;
  const first = cellRect(castle, castle.cells[line[0]]);
  const last = cellRect(castle, castle.cells[line[line.length - 1]]);
  const back = p.vx < 0;
  const y = (first.y0 + first.y1) / 2;
  const a = toWorld(castle, back ? last.x1 : first.x0, y);
  const b = toWorld(castle, back ? first.x0 : last.x1, y);
  if (back) line.reverse();
  // One end, then the other, a room further in each time.
  const standing = line.filter((i) => castle.cells[i].hp > 0);
  const order = [];
  for (let lo = 0, hi = standing.length - 1; lo <= hi; lo++, hi--) {
    order.push({ index: standing[lo], end: 0 });
    if (hi !== lo) order.push({ index: standing[hi], end: 1 });
  }
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const along = (i) => Math.abs(cellCentre(castle, i).x - a.x);
  const thorn = spawn(state, p, {
    kind: 'thorn', host, a, b, length, lo: 0, hi: 0, loTo: 0, hiTo: length, done: 0, held: 0, x: a.x, y: a.y,
    order: order.slice(0, Math.round(p.bursts)).map((o) => ({ ...o, at: along(o.index) })),
  });
  if (thorn) events.push({ type: 'vine', x: p.x, y: p.y });
}

function stepThorn(state, p, events) {
  p.age += DT;
  const grown = p.held > 0 || p.hi >= p.length;
  if (!grown) {
    p.hi = Math.min(p.length, p.hi + GROW_SPEED * DT);
  } else {
    p.held += DT;
    p.lo += clamp(p.loTo - p.lo, 0, DRAW_BACK * DT);
    p.hi -= clamp(p.hi - p.hiTo, 0, DRAW_BACK * DT);
    const due = (p.held - THORN_HOLD) / BURST_PACE;
    if (p.done < p.order.length && due >= p.done) {
      const { index, end, at } = p.order[p.done++];
      const centre = cellCentre(state.sides[p.host].castle, index);
      events.push({ type: 'explosion', x: centre.x, y: centre.y, radius: 28, kind: 'thorn' });
      strikeRoom(state, p.host, index, p.dmg, p.charDmg, p.side, events, 'thorn');
      // That end pulls back to where it will go off next, or to the middle if this was its last.
      const next = p.order.slice(p.done).find((o) => o.end === end);
      const middle = (p.loTo + p.hiTo) / 2;
      if (end === 0) p.loTo = next ? next.at : Math.max(p.loTo, Math.min(at + CELL_W / 2, p.hiTo));
      else p.hiTo = next ? next.at : Math.min(p.hiTo, Math.max(at - CELL_W / 2, p.loTo));
      if (p.done === p.order.length) p.loTo = p.hiTo = clamp(middle, p.loTo, p.hiTo);
    }
    if (due >= p.order.length + 0.8) p.dead = true;
  }
  // The camera rides the growing tip, then rests on the middle of what is left.
  const s = grown ? (p.lo + p.hi) / 2 : p.hi;
  p.x = p.a.x + ((p.b.x - p.a.x) * s) / p.length;
  p.y = p.a.y + ((p.b.y - p.a.y) * s) / p.length;
}

// ---- The anchor reeled back ----

/** The crab hauls the anchor back up, through whatever is over the room it broke into. */
export function startReel(state, p, host, index) {
  const { castle } = state.sides[host];
  const reel = spawn(state, p, { kind: 'reel', host, col: index % castle.cols, row: Math.floor(index / castle.cols), wait: REEL_PACE * 1.6 });
  if (reel) Object.assign(reel, cellCentre(castle, index));
}

function stepReel(state, p, events) {
  p.age += DT;
  p.wait -= DT;
  const { castle } = state.sides[p.host];
  const up = p.row + 1;
  const index = up * castle.cols + p.col;
  const open = up < castle.rows && !castle.cells[index].void;
  // It creeps towards the next room, and past the last it comes away into the air.
  const to = open ? cellCentre(castle, index) : { x: cellCentre(castle, p.row * castle.cols + p.col).x, y: p.y - 200 };
  const k = Math.min(1, DT / Math.max(DT, p.wait));
  p.x += (to.x - p.x) * k;
  p.y += (to.y - p.y) * k;
  if (p.wait > 0) return;
  if (!open) {
    p.dead = true;
    return;
  }
  p.row = up;
  p.wait = REEL_PACE;
  events.push({ type: 'crush', x: to.x, y: to.y });
  strikeRoom(state, p.host, index, p.dmg * p.reel, p.charDmg * p.reel, p.side, events, 'ball');
}

// ---- The whirlwind ----

/** Walks the length of a keep, ripping the top room off every column. */
export function startTwister(state, p, host) {
  const { castle } = state.sides[host];
  const dir = Math.sign(p.vx) || 1;
  const stops = [];
  for (let col = 0; col < castle.cols; col++) {
    for (let row = castle.rows - 1; row >= 0; row--) {
      const index = row * castle.cols + col;
      if (castle.cells[index].hp > 0) {
        stops.push({ index, ...cellCentre(castle, index) });
        break;
      }
    }
  }
  stops.sort((a, b) => (a.x - b.x) * dir);
  if (!stops.length) return;
  spawn(state, p, { kind: 'twister', host, stops, dir, x: stops[0].x - dir * CELL_W, y: stops[0].y, next: 0 });
}

function stepTwister(state, p, events) {
  p.age += DT;
  p.x += p.dir * TWIST_SPEED * DT;
  p.vx = p.dir * TWIST_SPEED;
  const stop = p.stops[p.next];
  if (stop) p.y += clamp(stop.y - p.y, -400 * DT, 400 * DT);
  if (stop && (p.x - stop.x) * p.dir >= 0) {
    p.next++;
    events.push({ type: 'twist', x: stop.x, y: stop.y });
    strikeRoom(state, p.host, stop.index, p.dmg, p.charDmg, p.side, events, 'gust');
  }
  const last = p.stops[p.stops.length - 1];
  if ((p.x - last.x) * p.dir > CELL_W) p.dead = true;
}

// ---- The drill ----

/** Carries on into the keep the way it was flying, and goes off deep inside. */
export function startBore(state, p, host) {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  // Steep or not, it keeps working its way inwards.
  const dx = (Math.sign(p.vx) || 1) * Math.max(0.55, Math.abs(p.vx) / speed);
  const dy = clamp(p.vy / speed, -0.55, 0.75);
  const length = Math.hypot(dx, dy);
  spawn(state, p, { kind: 'bore', host, dx: dx / length, dy: dy / length, left: 3, to: 0, bitten: [] });
}

function stepBore(state, p, events) {
  p.age += DT;
  p.vx = p.dx * BORE_SPEED;
  p.vy = p.dy * BORE_SPEED;
  if (p.to > 0) {
    const on = Math.min(p.to, BORE_SPEED * DT);
    p.x += p.dx * on;
    p.y += p.dy * on;
    p.to -= on;
    if (p.to > 0) return;
  }
  const { castle } = state.sides[p.host];
  const index = roomAt(castle, p.x, p.y);
  if (index >= 0 && !p.bitten.includes(index)) {
    p.bitten.push(index);
    strikeRoom(state, p.host, index, p.dmg * 0.35, p.charDmg * 0.3, p.side, events, 'drill');
  }
  events.push({ type: 'bore', x: p.x, y: p.y });
  if (--p.left > 0 && roomAt(castle, p.x + p.dx * BORE_STEP, p.y + p.dy * BORE_STEP) >= 0) {
    p.to = BORE_STEP;
    return;
  }
  p.dead = true;
  explode(state, p.x, p.y, { radius: p.radius, dmg: p.dmg * 0.85, charDmg: p.charDmg, crater: 0, source: p.side, kind: 'drill' }, events);
}

// ---- The worm's head ----

/** Up through the floors of the column it came up under. */
export function startMaw(state, p, host, x) {
  const { castle } = state.sides[host];
  const ground = castle.cells.filter((cell) => cell.r === 0 && !cell.void)
    .map((cell) => castle.cells.indexOf(cell))
    .sort((a, b) => Math.abs(cellCentre(castle, a).x - x) - Math.abs(cellCentre(castle, b).x - x))[0];
  if (ground === undefined) return;
  const at = cellCentre(castle, ground);
  spawn(state, p, { kind: 'maw', host, index: ground, left: 2, x: at.x, y: at.y + CELL_W, wait: MAW_PACE, vx: 0, vy: -300 });
}

function stepMaw(state, p, events) {
  const { castle } = state.sides[p.host];
  p.age += DT;
  p.wait -= DT;
  const target = cellCentre(castle, Math.min(p.index, castle.cells.length - 1));
  // One even climb from floor to floor, arriving as it bites.
  p.y += (target.y - p.y) * Math.min(1, DT / Math.max(DT, p.wait + DT));
  if (p.wait > 0) return;
  p.wait = MAW_PACE;
  events.push({ type: 'erupt', x: target.x, y: target.y });
  strikeRoom(state, p.host, p.index, p.dmg * 0.55, p.charDmg * 0.5, p.side, events, 'worm');
  p.index += castle.cols;
  if (--p.left <= 0 || p.index >= castle.cells.length || castle.cells[p.index].void) p.dead = true;
}

// ---- The latched bat ----

export function startLatch(state, p, host, hero) {
  spawn(state, p, { kind: 'latch', host, hero, left: 3, wait: BITE_PACE });
}

function stepLatch(state, p, events) {
  const side = state.sides[p.host];
  const hero = side.crew[p.hero];
  p.age += DT;
  p.wait -= DT;
  if (!hero?.alive) {
    p.dead = true;
    return;
  }
  const at = heroPos(side.castle, hero);
  Object.assign(p, { x: at.x + Math.sin(p.age * 34) * 7, y: at.y - 14 + Math.cos(p.age * 27) * 4, vx: 1, vy: 0 });
  if (p.wait > 0) return;
  p.wait = BITE_PACE;
  events.push({ type: 'sting', x: at.x, y: at.y - 12 });
  const dealt = damageHero(state, p.host, p.hero, p.charDmg * 0.4, p.side, events);
  if (p.side === 0 || p.side === 1) drain(state, p.side, dealt * p.drain, at, events);
  if (--p.left <= 0) p.dead = true;
}

// ---- The ants ----

/** Spots anywhere over what still stands of a keep, each as far from the others as may be. */
function antSpots(state, castle, count) {
  const rooms = castle.cells.filter((cell) => cell.hp > 0);
  const spots = [];
  while (rooms.length && spots.length < count) {
    let best = null;
    let room = -1;
    for (let tries = 0; tries < 6; tries++) {
      const r = cellRect(castle, rooms[int(state.rng, 0, rooms.length - 1)]);
      const at = toWorld(castle, range(state.rng, r.x0, r.x1), range(state.rng, r.y0, r.y1));
      const near = Math.min(999, ...spots.map((s) => Math.hypot(s.x - at.x, s.y - at.y)));
      if (near > room) [best, room] = [at, near];
    }
    spots.push(best);
  }
  return spots;
}

/**
 * Out of the jar one behind another and over the walls. Each makes for a spot of its own,
 * anywhere on the keep (the joins between rooms and floors too), and goes off there.
 */
export function startAnts(state, p, host, events) {
  const trips = antSpots(state, state.sides[host].castle, Math.round(p.bursts)).map((spot, nth) => {
    const far = Math.hypot(spot.x - p.x, spot.y - p.y);
    const speed = Math.max(ANT_SPEED, far / ANT_PATIENCE);
    const wait = nth * ANT_FILE;
    return { spot, nth, speed, wait, there: wait + far / speed };
  });
  if (!trips.length) return;
  events.push({ type: 'antsout', x: p.x, y: p.y });
  let last = 0.8;
  for (const { spot, nth, speed, wait, there } of trips.sort((a, b) => a.there - b.there)) {
    last = Math.max(there + ANT_SETTLE, last + ANT_APART);
    spawn(state, p, {
      kind: 'ant', host, nth, speed, wait, bx: p.x, by: p.y, tx: spot.x, ty: spot.y,
      head: Math.atan2(spot.y - p.y, spot.x - p.x), popAt: last, size: 1,
    });
  }
}

function stepAnt(state, p, events) {
  p.age += DT;
  const wasX = p.x;
  const wasY = p.y;
  if (p.age >= p.wait) {
    const dx = p.tx - p.bx;
    const dy = p.ty - p.by;
    const left = Math.hypot(dx, dy);
    if (left <= p.speed * DT) {
      [p.bx, p.by, p.x, p.y] = [p.tx, p.ty, p.tx, p.ty];
    } else {
      p.bx += (dx / left) * p.speed * DT;
      p.by += (dy / left) * p.speed * DT;
      // Ants do not walk ruled lines: it sways, less and less as its spot comes near.
      const out = p.age - p.wait;
      const sway = Math.sin(out * 7 + p.nth * 2.1) * 7 * Math.min(1, left / 50, out * 3);
      p.x = p.bx - (dy / left) * sway;
      p.y = p.by + (dx / left) * sway;
    }
  }
  p.vx = (p.x - wasX) / DT;
  p.vy = (p.y - wasY) / DT;
  if (Math.hypot(p.vx, p.vy) > 20) p.head = Math.atan2(p.vy, p.vx);
  if (p.age < p.popAt) return;
  p.dead = true;
  events.push({ type: 'explosion', x: p.x, y: p.y, radius: ANT_REACH, kind: 'ant' });
  strikeSpot(state, p.host, p.x, p.y, ANT_REACH, p.dmg, p.charDmg, p.side, events, 'ant');
}

// ---- The sky galleon ----

/** Rises out of the broken bottle and fires straight down through whatever is under it. */
export function startGalleon(state, p, events) {
  const foe = state.sides[1 - p.side].castle;
  const roof = foe.y - castleHeight(foe);
  const dir = Math.sign(p.vx) || 1;
  const x = p.x + dir * 40;
  const ship = spawn(state, p, {
    kind: 'galleon', dir, x, y: p.y, from: p.y, to: Math.min(p.y - 90, roof - 180), fired: 0,
    guns: 3 + Math.max(0, Math.round(p.bursts) - 3),
  });
  if (ship) events.push({ type: 'summon', x, y: p.y });
}

function stepGalleon(state, p, events) {
  p.age += DT;
  const k = Math.min(1, p.age / SHIP_RISE);
  p.y = p.from + (p.to - p.from) * k * (2 - k);
  p.vx = p.dir * 8;
  p.vy = 0;
  p.x += p.vx * DT;
  if (p.fired < p.guns && p.age >= SHIP_RISE + 0.15 + p.fired * SHIP_SALVO) {
    const off = (p.fired % 3 - 1) * 46 * p.dir + Math.floor(p.fired / 3) * 20;
    spawn(state, p, {
      kind: 'cannonball', x: p.x + off, y: p.y + 24, vx: 0, vy: 560, gravity: 1, windMult: 0, fuel: 0, pull: 0,
      pierce: 2, radius: 34, crater: 12, size: 0.9, bursts: 0, skip: [], rings: state.fields.map((ring) => ring.id),
    });
    events.push({ type: 'broadside', x: p.x + off, y: p.y + 24 });
    p.fired++;
  }
  if (p.age >= SHIP_RISE + 0.15 + p.guns * SHIP_SALVO + 0.5) p.dead = true;
}

// ---- The sweeping lantern ----

/** The lantern leaves its course and starts to and fro over the other keep. */
export function startHover(state, p, events) {
  const foe = state.sides[1 - p.side].castle;
  const span = keepSpan(foe);
  const dir = Math.sign(p.vx) || 1;
  // Wall to wall, the same distance to either side of the keep's middle.
  const reach = span.half - 4;
  // Over the keep already, it carries on from there; otherwise it makes for the nearer wall.
  const off = clamp((p.x - span.x) * dir, -reach, reach);
  Object.assign(p, {
    hovering: true, held: 0, vx: 0, vy: 0,
    sweep: { x: span.x, reach, dir, from: (off + 4 * reach) % (4 * reach) },
    entry: p.x - (span.x + off * dir),
    hoverY: foe.y - castleHeight(foe) - HOVER_LIFT,
    from: p.y,
  });
  events.push({ type: 'hover', x: p.x, y: p.y, side: p.side });
}

/** The beam: straight down from where it hangs, through every floor under it. */
function lance(state, p, events) {
  p.dead = true;
  const rooms = [[], []];
  const top = p.y + 12;
  let y = top;
  for (; y < heightAt(state.h, p.x); y += LANCE_STEP) {
    for (let side = 0; side < 2; side++) {
      const index = roomAt(state.sides[side].castle, p.x, y);
      if (index >= 0 && !rooms[side].includes(index)) rooms[side].push(index);
    }
    popBalloons(state, p.x, y, 8, p.side, events);
  }
  events.push({ type: 'lance', x: p.x, y0: top, y1: y, side: p.side, id: p.id, at: p.markAt ?? p.held });
  let struck = false;
  rooms.forEach((list, side) => {
    const { castle, crew } = state.sides[side];
    list.forEach((index, i) => {
      struck = true;
      const share = LANCE_FALLOFF[Math.min(i, LANCE_FALLOFF.length - 1)];
      if (castle.cells[index].hp > 0) damageCell(state, side, index, p.dmg * share, p.side, events, { x: p.x, y: cellCentre(castle, index).y }, 'lance');
      crew.forEach((hero, n) => {
        if (hero.alive && hero.cell === index) damageHero(state, side, n, p.charDmg * (1 - 0.4 * cover(castle.cells[index])), p.side, events);
      });
    });
  });
  for (const o of state.obstacles) if (Math.abs(o.x - p.x) < o.rx && o.y > top) o.hp -= p.dmg;
  state.obstacles = state.obstacles.filter((o) => o.hp > 0);
  if (!struck && p.crater > 0 && carve(state.h, p.x, y, p.crater, state.base)) events.push({ type: 'terrain', x: p.x, y, radius: p.crater });
}

export function stepLantern(state, p, events) {
  p.age += DT;
  p.held += DT;
  const before = p.x;
  // Word came by the clock: it fires from exactly where it was at that moment.
  const at = p.markAt !== undefined && p.held >= p.markAt ? p.markAt : p.held;
  const settle = Math.max(0, 1 - at / LANTERN_SETTLE);
  p.x = sweepX(p.sweep, at) + p.entry * settle;
  p.y = p.from + clamp(p.hoverY - p.from, -430 * at, 430 * at);
  p.vx = (p.x - before) / DT;
  if (at === p.markAt) {
    lance(state, p, events);
    return;
  }
  // The computer names a spot rather than a moment.
  if (p.markX !== undefined && p.held > 0.5) {
    // Short of the very walls, where it turns about and might never quite cross.
    const aim = clamp(p.markX, p.sweep.x - p.sweep.reach + 6, p.sweep.x + p.sweep.reach - 6);
    if ((before - aim) * (p.x - aim) <= 0) {
      p.x = aim;
      lance(state, p, events);
      return;
    }
  }
  // A friend's lantern waits longer for the word, which has to cross the network.
  if (p.held >= HOVER_MAX + (state.shot?.remote ? 5 : 0)) lance(state, p, events);
}

export const ACTS = {
  wreck: stepWreck,
  thorn: stepThorn,
  twister: stepTwister,
  bore: stepBore,
  maw: stepMaw,
  latch: stepLatch,
  ant: stepAnt,
  galleon: stepGalleon,
  reel: stepReel,
};