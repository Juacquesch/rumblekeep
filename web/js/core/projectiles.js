// Flight, collisions, rings and what each kind of shot does on impact.
import {
  GRAVITY, DT, WORLD_W, WORLD_H, CELL_W, CELL_H, BASE_H, CHAR_R, MAX_PROJECTILES,
  MIN_GAP, MAX_GAP, clamp,
} from './config.js';
import { toLocal, toWorld, heroPos, castleWidth, castleHeight } from './castle.js';
import {
  explode, damageCell, damageHero, eachInBlast, popBalloons, settleCastle, mendCell,
} from './damage.js';
import { heightAt, mound, pit, carve } from './terrain.js';
import { HERO_BY_ID, MAX_HERO_LEVEL, heroPower } from './data/heroes.js';
import { fieldRadius } from './data/fields.js';
import { ringAt } from './rings.js';
import { MAX_WALL, cover, isBroken, pieceAt } from './walls.js';
import { canStand } from './structure.js';
import { chance, range } from './rng.js';

const SNOWBALL = 9; // radius of a fresh snowball
const ROLL_REACH = 1100;
const BEE_SPEED = 310;
const BEE_TURN = 9; // radians a second
const BEE_LIFE = 2.6;

const BEAM_SECONDS = 0.8; // how long a beam holds at full draw
const BEAM_TICK = 0.05; // how often it bites
const BEAM_SAMPLE = 6;
const BEAM_REACH = 2600;
// What a full beam does when shooter and target are evenly matched.
const BEAM_HEAT = 0.8; // of one room's health, all of it into the one room
const BEAM_HERO = 0.42; // of a hero's health, for one standing in its way the whole time

// Hero and wall levels are each read as a share of their own ladder, so a keep upgraded
// alongside the hero holds up just as well, and a veteran cuts clean through timber.
const lead = (heroLevel, wallLevel) => (heroLevel - 1) / (MAX_HERO_LEVEL - 1) - (wallLevel - 1) / (MAX_WALL - 1);

/** The health a full beam burns out of walls of this level, counted in rooms. */
export const beamHeat = (heroLevel, wallLevel) => clamp(BEAM_HEAT * 2 ** (2.4 * lead(heroLevel, wallLevel)), 0.2, 1.7);

/** How many rooms deep it can get: one, unless the shooter is well ahead of the wall. */
export function beamDepth(heroLevel, wallLevel) {
  const ahead = lead(heroLevel, wallLevel);
  return ahead >= 0.4 ? Infinity : ahead >= 0.2 ? 2 : 1;
}

/** The share of their health a hero loses to it: more the further the shooter out-levels them. */
export const beamHurt = (shooterLevel, heroLevel) => BEAM_HERO * clamp(1 + 0.1 * (shooterLevel - heroLevel), 0.45, 2.4);

export function makeProjectile(state, side, spec, x, y, angle, speed) {
  const p = {
    id: state.nextId++,
    side,
    kind: spec.kind,
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    gravity: spec.gravity,
    windMult: spec.wind,
    dmg: spec.dmg,
    charDmg: spec.charDmg,
    radius: spec.radius,
    crater: spec.crater || 0,
    burn: spec.burn || 0,
    corrode: spec.corrode || 0,
    freeze: spec.freeze || 0,
    shove: spec.shove || 0,
    root: spec.root || 0,
    heal: spec.heal || 0,
    repair: spec.repair || 0,
    mound: spec.mound || 0,
    pitWidth: spec.pitWidth || 0,
    pitDepth: spec.pitDepth || 0,
    bounces: spec.bounces || 0,
    pierce: spec.pierce || 0,
    bursts: spec.bursts || 0,
    fury: !!spec.fury,
    size: spec.fury ? 1.35 : 1,
    rings: [],
    skip: [],
    seen: [],
    bumps: 0,
    leftOwn: false,
    age: 0,
    dead: false,
  };
  if (spec.kind === 'beam') {
    p.life = BEAM_SECONDS * (0.4 + 0.6 * (spec.draw ?? 1)) * (spec.fury ? 1.15 : 1);
    p.tick = 0;
    p.aimed = false;
    p.legs = [];
    p.hurt = [];
    p.felled = []; // those knocked out by it still stand in its way
    p.bored = []; // the rooms it has bitten into, the last one and where
    p.level = spec.level || 1;
    // The strength of a plain shot at this level, so that rings and fury can be read against it.
    const plain = HERO_BY_ID[spec.hero]?.shot || spec;
    p.dmgPlain = plain.dmg * heroPower(p.level);
    p.charPlain = plain.charDmg * heroPower(p.level);
  }
  return p;
}

function rotate(p, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const vx = p.vx * cos - p.vy * sin;
  p.vy = p.vx * sin + p.vy * cos;
  p.vx = vx;
}

function addChild(state, child) {
  const live = state.projectiles.reduce((n, q) => n + (q.dead ? 0 : 1), 0);
  if (live >= MAX_PROJECTILES) return false;
  state.projectiles.push(child);
  return true;
}

const copy = (state, p) => ({
  ...p, id: state.nextId++, rings: [...p.rings], skip: [...p.skip], seen: [...p.seen],
  // A beam split by a ring remembers the way it came.
  ...(p.legs ? { legs: p.legs.map((leg) => ({ ...leg })), hurt: [], felled: [...p.felled], bored: [...p.bored] } : {}),
});

function applyRing(state, p, ring, events) {
  const deg = Math.PI / 180;
  switch (ring.type) {
    case 'multiply2': {
      const child = copy(state, p);
      rotate(child, 4 * deg);
      if (addChild(state, child)) rotate(p, -4 * deg);
      break;
    }
    case 'multiply3': {
      for (const a of [-7, 7]) {
        const child = copy(state, p);
        rotate(child, a * deg);
        addChild(state, child);
      }
      break;
    }
    case 'power':
      p.dmg *= 1.5;
      p.charDmg *= 1.5;
      p.repair *= 1.5;
      p.heal *= 1.5;
      break;
    case 'giant':
      p.dmg *= 1.2;
      p.charDmg *= 1.2;
      p.radius *= 1.45;
      p.crater *= 1.3;
      p.size *= 1.6;
      break;
    case 'swift':
      p.vx *= 1.3;
      p.vy *= 1.3;
      break;
    case 'blaze':
      p.burn = Math.max(p.burn, 2);
      break;
    case 'weaken':
      p.dmg *= 0.5;
      p.charDmg *= 0.5;
      p.repair *= 0.5;
      p.heal *= 0.5;
      break;
    case 'heavy':
      p.gravity *= 1.9;
      break;
    case 'jinx':
      rotate(p, range(state.rng, -20, 20) * deg);
      break;
    case 'mirror':
      p.vx = -p.vx;
      break;
    default:
      return;
  }
  if (p.side === 0 || p.side === 1) state.sides[p.side].tally.fields++;
  events.push({ type: 'ring', ring: ring.type, x: ring.x, y: ring.y });
}

function statusInBlast(state, p, x, y, radius, events) {
  if (p.burn > 0 || p.corrode > 0 || p.freeze > 0) {
    const chilled = new Set();
    eachInBlast(state, x, y, radius * 0.9, (side, i) => {
      const cell = state.sides[side].castle.cells[i];
      chilled.add(side);
      if (cell.hp <= 0) return;
      if (p.burn > 0) cell.burn = Math.max(cell.burn, p.burn);
      if (p.corrode > 0) cell.acid = Math.max(cell.acid, p.corrode);
    }, (side, i, d, shelter) => {
      const exposed = shelter < 0.5;
      if (!exposed && d > 10) return;
      const hero = state.sides[side].crew[i];
      if (p.burn > 0 && exposed) hero.burn = Math.max(hero.burn, p.burn - 1);
      if (p.freeze > 0 && side !== p.side) {
        hero.stun = Math.max(hero.stun, 1);
        events.push({ type: 'text', x, y: y - 30, text: 'Frozen!', color: '#bfeaff' });
      }
    });
    if (p.freeze > 0) {
      for (const side of chilled) {
        if (side === p.side) continue;
        state.sides[side].castle.frozen = Math.max(state.sides[side].castle.frozen, 2);
        events.push({ type: 'freeze', side });
      }
    }
  }
}

/** Moves a castle sideways, respecting the map edges and the distance rules. */
function shoveCastle(state, side, push, source, events) {
  const castle = state.sides[side].castle;
  const other = state.sides[1 - side].castle;
  const half = castleWidth(castle) / 2;
  const dir = Math.sign(push);
  let left = Math.abs(push);
  let moved = 0;
  while (left > 0) {
    const step = Math.min(6, left);
    const nx = castle.x + dir * step;
    const gap = Math.abs(other.x - nx);
    if (nx - half < 24 || nx + half > WORLD_W - 24) break;
    if ((gap < MIN_GAP && gap < Math.abs(other.x - castle.x))
      || (gap > MAX_GAP && gap > Math.abs(other.x - castle.x))) break;
    castle.x = nx;
    castle.travel += dir * step;
    moved += step;
    left -= step;
  }
  if (moved) {
    events.push({ type: 'shove', side, x: castle.x, y: castle.y, dir });
    settleCastle(state, side, source, events);
  }
}

const RAMPART_REACH = 280;

const nearCastle = (castle, x, y, margin) => {
  const local = toLocal(castle, x, y);
  return Math.abs(local.x) <= castleWidth(castle) / 2 + margin
    && local.y >= -castleHeight(castle) - margin && local.y <= margin;
};

function blastOf(p) {
  return {
    radius: p.radius, dmg: p.dmg, charDmg: p.charDmg, crater: p.crater, source: p.side, kind: p.kind,
  };
}

function impact(state, p, hit, events) {
  p.dead = true;
  const { x, y } = p;
  const own = (p.side === 0 || p.side === 1) ? state.sides[p.side].castle : null;
  switch (p.kind) {
    case 'drill': {
      if (hit.type === 'terrain') {
        pit(state.h, x, p.pitWidth, p.pitDepth);
        events.push({ type: 'drill', x, y });
        explode(state, x, y, { ...blastOf(p), radius: p.radius + p.pitWidth / 2 }, events);
      } else {
        explode(state, x, y, blastOf(p), events);
      }
      return;
    }
    case 'mortar': {
      // How far in front of its own wheels the glob came down.
      const ahead = own ? (x - own.x) * own.facing - castleWidth(own) / 2 : -1;
      if (own && nearCastle(own, x, y, 95)) {
        repairCastle(state, p.side, x, y, p.repair, events);
      } else if (hit.type === 'terrain' && ahead > 0 && ahead < RAMPART_REACH) {
        mound(state.h, x, 70, p.mound);
        events.push({ type: 'mound', x, y });
        events.push({ type: 'text', x, y: y - p.mound - 20, text: 'Rampart!', color: '#e8d3a0' });
      } else {
        explode(state, x, y, blastOf(p), events);
      }
      return;
    }
    case 'bloom': {
      if (own && nearCastle(own, x, y, 130)) {
        healCrew(state, p.side, p.heal, events);
        repairCastle(state, p.side, x, y, p.heal * 0.6, events);
        return;
      }
      explode(state, x, y, blastOf(p), events);
      for (let side = 0; side < 2; side++) {
        const c = state.sides[side].castle;
        if (side !== p.side && nearCastle(c, x, y, 80)) {
          c.rooted = Math.max(c.rooted, p.root);
          events.push({ type: 'root', side });
        }
      }
      return;
    }
    case 'gust': {
      explode(state, x, y, blastOf(p), events);
      events.push({ type: 'gust', x, y, radius: p.radius });
      for (let side = 0; side < 2; side++) {
        if (side === p.side) continue;
        const c = state.sides[side].castle;
        if (!nearCastle(c, x, y, p.radius * 0.8)) continue;
        const resist = clamp(1 - c.wheels.stability, 0.2, 1.6) * (1 - 0.15 * (c.perks.anchor || 0));
        const away = own ? Math.sign(c.x - own.x) || 1 : 1;
        shoveCastle(state, side, away * p.shove * resist, p.side, events);
      }
      return;
    }
    case 'roller': {
      // The further it rolled, the bigger it got and the harder it lands.
      const heft = 0.7 + 0.35 * p.size;
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * heft, charDmg: p.charDmg * heft, radius: p.radius * heft }, events);
      return;
    }
    case 'hive': {
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 1.5 }, events);
      releaseBees(state, p, events);
      return;
    }
    case 'bee': {
      if (hit.type === 'hero') damageHero(state, hit.side, hit.index, p.charDmg, p.side, events);
      else if (hit.type === 'room') damageCell(state, hit.side, hit.index, p.dmg * 0.6, p.side, events, p);
      events.push({ type: 'sting', x, y });
      return;
    }
    case 'starfall': {
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 0.5, charDmg: p.charDmg * 0.5 }, events);
      events.push({ type: 'wish', x, y });
      for (let i = 0; i < p.bursts; i++) {
        state.delayed.push({
          t: 0.3 + i * 0.16, type: 'wish', side: p.side,
          x: x + (i - (p.bursts - 1) / 2) * 38 + range(state.rng, -14, 14), y,
          dmg: p.dmg, charDmg: p.charDmg, radius: p.radius, crater: p.crater,
        });
      }
      return;
    }
    case 'storm': {
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 0.3, charDmg: p.charDmg * 0.3 }, events);
      state.delayed.push({ t: 0.28, type: 'lightning', x, side: p.side, dmg: p.dmg, charDmg: p.charDmg });
      return;
    }
    default: {
      explode(state, x, y, blastOf(p), events);
      statusInBlast(state, p, x, y, p.radius, events);
    }
  }
}

export function repairCastle(state, side, x, y, amount, events) {
  const { castle } = state.sides[side];
  let total = 0;
  eachInBlast(state, x, y, 110, (s, i) => {
    if (s !== side) return;
    const cell = castle.cells[i];
    // Rooms are visited from the ground up, so a fallen column is rebuilt in order.
    if (cell.hp <= 0 && !canStand(castle, i)) return;
    total += mendCell(cell, amount);
    cell.burn = 0;
    cell.acid = 0;
  });
  events.push({ type: 'repair', x, y, side, amount: total });
  return total;
}

export function healCrew(state, side, amount, events) {
  const s = state.sides[side];
  let total = 0;
  for (const hero of s.crew) {
    if (!hero.alive) continue;
    const before = hero.hp;
    hero.hp = Math.min(hero.max, hero.hp + Math.round(amount));
    hero.burn = 0;
    hero.stun = 0;
    total += hero.hp - before;
    const p = heroPos(s.castle, hero);
    events.push({ type: 'heal', x: p.x, y: p.y, amount: hero.hp - before, side });
  }
  return total;
}

export function lightningStrike(state, strike, events) {
  const { x, side: source } = strike;
  let top = heightAt(state.h, x);
  let struck = false;
  for (let side = 0; side < 2; side++) {
    const { castle, crew } = state.sides[side];
    const half = castleWidth(castle) / 2;
    const lx = x - castle.x;
    if (Math.abs(lx) > half) continue;
    struck = true;
    const col = clamp(Math.floor((lx + half) / CELL_W), 0, castle.cols - 1);
    top = Math.min(top, toWorld(castle, lx, -castleHeight(castle)).y);
    let hits = 0;
    const weights = [1, 0.8, 0.62];
    for (let row = castle.rows - 1; row >= 0 && hits < 3; row--) {
      const index = row * castle.cols + col;
      if (castle.cells[index].hp <= 0) continue;
      damageCell(state, side, index, strike.dmg * weights[hits], source, events);
      hits++;
    }
    crew.forEach((hero, i) => {
      if (!hero.alive || hero.cell % castle.cols !== col) return;
      damageHero(state, side, i, strike.charDmg * (1 - 0.65 * cover(castle.cells[hero.cell])), source, events);
    });
  }
  if (!struck) carve(state.h, x, heightAt(state.h, x), 22);
  events.push({ type: 'lightning', x, y: top });
}

function ellipseHit(o, x, y, pad) {
  const dx = (x - o.x) / (o.rx + pad);
  const dy = (y - o.y) / (o.ry + pad);
  return dx * dx + dy * dy <= 1;
}

/** Reflects velocity about a normal if the shot is moving into the surface. */
function bounceOff(p, nx, ny, keep) {
  const len = Math.hypot(nx, ny) || 1;
  const ux = nx / len;
  const uy = ny / len;
  const dot = p.vx * ux + p.vy * uy;
  if (dot >= 0) return false;
  p.vx = (p.vx - 2 * dot * ux) * keep;
  p.vy = (p.vy - 2 * dot * uy) * keep;
  return true;
}

/** Is there still a piece of wall at this spot of a room? Gaps let shots through. */
export function solidAt(castle, cell, local) {
  if (cell.hp <= 0) return false;
  const { i, j } = pieceAt(local.x + castleWidth(castle) / 2 - cell.c * CELL_W, local.y + BASE_H + (cell.r + 1) * CELL_H);
  return !isBroken(cell, i, j);
}

function hitCastles(state, p, events) {
  const pad = 5 * p.size;
  for (let side = 0; side < 2; side++) {
    const { castle, crew } = state.sides[side];
    const local = toLocal(castle, p.x, p.y);
    const half = castleWidth(castle) / 2;
    const top = -castleHeight(castle);
    const inside = Math.abs(local.x) <= half + pad && local.y >= top - pad && local.y <= 2;

    if (side === p.side && !p.leftOwn) {
      if (!inside) p.leftOwn = true;
      continue;
    }

    if (side !== p.side) {
      const reach = Math.hypot(half, castleHeight(castle) / 2) + 30;
      const centre = toWorld(castle, 0, top / 2);
      const d = Math.hypot(p.x - centre.x, p.y - centre.y);
      if (d < reach && castle.ward > 0) {
        castle.ward--;
        p.dead = true;
        events.push({ type: 'ward', side, x: p.x, y: p.y, cx: centre.x, cy: centre.y, r: reach });
        return true;
      }
      const gargoyle = castle.perks.gargoyle || 0;
      if (gargoyle && d < reach + 40 && !p.seen.includes(side)) {
        p.seen.push(side);
        if (chance(state.rng, 0.06 * gargoyle)) {
          p.dead = true;
          events.push({ type: 'gargoyle', side, x: p.x, y: p.y });
          return true;
        }
      }
    }

    if (!inside) continue;
    const col = clamp(Math.floor((local.x + half) / CELL_W), 0, castle.cols - 1);
    const row = clamp(Math.floor((-local.y - BASE_H) / CELL_H), 0, castle.rows - 1);
    const index = row * castle.cols + col;
    const cell = castle.cells[index];
    // Two can share a room once a floor has fallen in.
    const here = crew.map((_, i) => i).filter((i) => crew[i].alive && crew[i].cell === index);

    if (solidAt(castle, cell, local)) {
      const key = `${side}:${index}`;
      if (p.skip.includes(key)) continue;
      if (p.pierce > 0) {
        p.pierce--;
        p.skip.push(key);
        damageCell(state, side, index, p.dmg, p.side, events, p);
        if (p.burn > 0 && cell.hp > 0) cell.burn = Math.max(cell.burn, p.burn);
        for (const i of here) {
          p.skip.push(crew[i].id);
          damageHero(state, side, i, p.charDmg * 0.45, p.side, events);
        }
        p.dmg *= 0.55;
        p.charDmg *= 0.7;
        events.push({ type: 'pierce', x: p.x, y: p.y });
        continue;
      }
      impact(state, p, { type: 'room', side, index }, events);
      return true;
    }
    const touched = here.find((i) => {
      const at = heroPos(castle, crew[i]);
      return !p.skip.includes(crew[i].id) && Math.hypot(p.x - at.x, p.y - at.y) <= CHAR_R + pad;
    });
    if (touched !== undefined) {
      impact(state, p, { type: 'hero', side, index: touched }, events);
      return true;
    }
  }
  return false;
}

/**
 * Lays out where a beam goes: straight legs, bent or split by whatever rings it meets
 * on the way. Rings are met once, the instant the beam is lit.
 */
function aimBeam(state, p, events) {
  let angle = Math.atan2(p.vy, p.vx);
  let { x, y } = p.legs.length ? p.legs[p.legs.length - 1] : p;
  if (!p.legs.length) p.legs.push({ x, y, a: angle });
  p.aimed = true;
  const clock = state.ringT + state.resolveTime;
  const rings = p.side === 0 || p.side === 1 ? state.fields : [];
  for (let d = 0; d < BEAM_REACH; d += BEAM_SAMPLE) {
    x += Math.cos(angle) * BEAM_SAMPLE;
    y += Math.sin(angle) * BEAM_SAMPLE;
    if (x < -250 || x > WORLD_W + 250 || y > WORLD_H || y < -500) break;
    if (x >= 0 && x <= WORLD_W && y >= heightAt(state.h, x)) break;
    for (const ring of rings) {
      if (p.rings.includes(ring.id) || (ring.side !== undefined && ring.side !== p.side)) continue;
      const at = ringAt(state, ring, clock);
      if (Math.hypot(x - at.x, y - at.y) > fieldRadius(ring.type) + 3 * p.size) continue;
      p.rings.push(ring.id);
      ring.spent = true;
      const before = state.projectiles.length;
      applyRing(state, p, { type: ring.type, ...at }, events);
      if (ring.type === 'swift') p.life *= 1.3;
      if (ring.type === 'heavy') p.life *= 0.6;
      // Any new halves set off from the ring, and so does this one if it was turned.
      for (const child of state.projectiles.slice(before)) {
        child.legs.push({ x, y, a: Math.atan2(child.vy, child.vx) });
        child.aimed = false;
      }
      const turned = Math.atan2(p.vy, p.vx);
      if (turned !== angle) {
        angle = turned;
        p.legs.push({ x, y, a: angle });
      }
    }
  }
}

/** One bite of a beam: into the first thing on its way, be it wall, hero, rock or ground. */
function burnAlong(state, p, events) {
  const share = BEAM_TICK / BEAM_SECONDS;
  const found = [];
  let outside = false; // clear of the keep it was fired from

  p.end = null;
  trace: for (let n = 0; n < p.legs.length; n++) {
    const leg = p.legs[n];
    const next = p.legs[n + 1];
    const length = next ? Math.hypot(next.x - leg.x, next.y - leg.y) : BEAM_REACH;
    for (let d = 0; d <= length; d += BEAM_SAMPLE) {
      const x = leg.x + Math.cos(leg.a) * d;
      const y = leg.y + Math.sin(leg.a) * d;
      p.end = { x, y, leg: n, on: 'air' };
      if (x < -250 || x > WORLD_W + 250 || y > WORLD_H || y < -500) break trace;

      for (let side = 0; side < 2; side++) {
        const { castle, crew } = state.sides[side];
        const local = toLocal(castle, x, y);
        const half = castleWidth(castle) / 2;
        const top = -castleHeight(castle);
        const inside = Math.abs(local.x) <= half && local.y >= top && local.y <= 0;
        if (side === p.side && !outside) {
          if (!inside) outside = true;
          continue;
        }
        if (side !== p.side && shielded(state, p, side, x, y, found)) {
          p.end.on = 'ward';
          break trace;
        }
        if (!inside) continue;
        const col = clamp(Math.floor((local.x + half) / CELL_W), 0, castle.cols - 1);
        const row = clamp(Math.floor((-local.y - BASE_H) / CELL_H), 0, castle.rows - 1);
        const index = row * castle.cols + col;
        const cell = castle.cells[index];
        if (-local.y >= BASE_H && solidAt(castle, cell, local)) {
          p.end.on = 'wall';
          let room = { side, index, x, y };
          if (!p.bored.some((b) => b.side === side && b.index === index)) {
            // Too tough to get any deeper: the heat stays in the last room it opened.
            if (p.bored.length >= beamDepth(p.level, cell.wall)) room = p.bored[p.bored.length - 1];
            else p.bored.push(room);
          }
          const target = state.sides[room.side].castle.cells[room.index];
          const bite = target.max * beamHeat(p.level, target.wall) * (p.dmg / p.dmgPlain);
          damageCell(state, room.side, room.index, bite * share, p.side, found, { x: room.x, y: room.y });
          if (p.burn > 0 && target.hp > 0) target.burn = Math.max(target.burn, p.burn);
          break trace;
        }
        // Anyone in the way takes it full on, and it goes no further.
        const struck = crew.findIndex((hero, i) => {
          if (hero.cell !== index || (!hero.alive && !p.felled.includes(`${side}:${i}`))) return false;
          const at = heroPos(castle, hero);
          return Math.hypot(x - at.x, y - at.y) <= CHAR_R;
        });
        if (struck >= 0) {
          p.end.on = 'hero';
          const hero = crew[struck];
          const harm = hero.max * beamHurt(p.level, hero.level) * (p.charDmg / p.charPlain);
          damageHero(state, side, struck, harm * share, p.side, found);
          if (p.burn > 0 && hero.alive) hero.burn = Math.max(hero.burn, p.burn);
          if (!hero.alive && !p.felled.includes(`${side}:${struck}`)) p.felled.push(`${side}:${struck}`);
          break trace;
        }
      }

      popBalloons(state, x, y, 5 * p.size, p.side, found);
      const block = state.obstacles.find((o) => ellipseHit(o, x, y, 4 * p.size));
      if (block) {
        p.end.on = 'obstacle';
        block.hp -= p.dmg * share;
        if (block.hp <= 0) {
          found.push({ type: 'obstacleBreak', x: block.x, y: block.y, kind: block.type });
          state.obstacles = state.obstacles.filter((o) => o !== block);
        }
        break trace;
      }
      const ground = heightAt(state.h, x);
      if (y >= state.liquidY && ground > y) {
        p.end.on = 'liquid';
        break trace;
      }
      if (y >= ground && x >= 0 && x <= WORLD_W) {
        // The ground gives too, a little at a time.
        p.end.on = 'ground';
        carve(state.h, x, y, p.crater * 0.8);
        break trace;
      }
    }
  }

  // Damage numbers are added up and shown once, when the beam goes out.
  for (const event of found) {
    if (event.type !== 'damage') {
      events.push(event);
      continue;
    }
    const same = p.hurt.find((e) => e.side === event.side && e.target === event.target
      && Math.hypot(e.x - event.x, e.y - event.y) < 4);
    if (same) same.amount += event.amount;
    else p.hurt.push({ ...event });
  }
  if (p.end) events.push({ type: 'sear', x: p.end.x, y: p.end.y, on: p.end.on });
}

/** A war ward or a gargoyle can stop a beam, as they would anything else. */
function shielded(state, p, side, x, y, events) {
  const { castle } = state.sides[side];
  const top = -castleHeight(castle);
  const centre = toWorld(castle, 0, top / 2);
  const reach = Math.hypot(castleWidth(castle) / 2, castleHeight(castle) / 2) + 30;
  const d = Math.hypot(x - centre.x, y - centre.y);
  if (p.stoppedBy === side) return d < reach;
  if (d >= reach) return false;
  if (castle.ward > 0) {
    castle.ward--;
    p.stoppedBy = side;
    events.push({ type: 'ward', side, x, y, cx: centre.x, cy: centre.y, r: reach });
    return true;
  }
  const gargoyle = castle.perks.gargoyle || 0;
  if (gargoyle && !p.seen.includes(side)) {
    p.seen.push(side);
    if (chance(state.rng, 0.06 * gargoyle)) {
      p.stoppedBy = side;
      events.push({ type: 'gargoyle', side, x, y });
      return true;
    }
  }
  return false;
}

function stepBeam(state, p, events) {
  if (!p.aimed) aimBeam(state, p, events);
  p.age += DT;
  p.tick -= DT;
  if (p.tick <= 0) {
    p.tick += BEAM_TICK;
    burnAlong(state, p, events);
  }
  if (p.age >= p.life) {
    p.dead = true;
    for (const event of p.hurt) events.push(event);
  }
}

/** One frame of a snowball on the ground: quicker downhill, slower up, bigger all the way. */
export function rollStep(h, ball) {
  const drop = heightAt(h, ball.x + ball.dir * 12) - heightAt(h, ball.x); // positive is downhill
  ball.speed += ((drop / 12) * GRAVITY * 0.55 - 70) * DT;
  ball.x += ball.dir * ball.speed * DT;
  ball.rolled += ball.speed * DT;
  ball.size = ball.base * Math.min(2.3, 1 + ball.rolled / 360);
  ball.y = heightAt(h, ball.x) - SNOWBALL * ball.size;
  return ball.speed > 45 && ball.rolled < ROLL_REACH && ball.x > 0 && ball.x < WORLD_W;
}

/** A snowball that has just touched down sets off the way it was flying. */
export function startRoll(ball, vx) {
  ball.rolling = true;
  ball.dir = Math.sign(vx) || 1;
  ball.speed = clamp(Math.abs(vx) * 0.8, 280, 720);
  ball.rolled = 0;
  ball.base = ball.size;
}

function stepRoller(state, p, events) {
  const going = rollStep(state.h, p);
  p.vx = p.dir * p.speed;
  p.vy = 0;
  p.age += DT;
  if (state.balloons.length) popBalloons(state, p.x, p.y, SNOWBALL * p.size, p.side, events);
  if (heightAt(state.h, p.x) >= state.liquidY) {
    p.dead = true;
    events.push({ type: 'splash', x: p.x, y: state.liquidY });
    return;
  }
  if (hitCastles(state, p, events)) return;
  if (!going || state.obstacles.some((o) => ellipseHit(o, p.x, p.y, 5 * p.size))) impact(state, p, { type: 'terrain' }, events);
}

/** A burst hive: bees spill up and out, each with a hero in mind. */
function releaseBees(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const prey = state.sides[1 - p.side].crew.filter((hero) => hero.alive)
    .sort((a, b) => distanceTo(state, 1 - p.side, a, p) - distanceTo(state, 1 - p.side, b, p));
  events.push({ type: 'swarm', x: p.x, y: p.y });
  const back = -(Math.sign(p.vx) || 1);
  for (let i = 0; i < p.bursts; i++) {
    const a = -Math.PI / 2 + (i - (p.bursts - 1) / 2) * 0.55;
    const bee = copy(state, p);
    Object.assign(bee, {
      kind: 'bee', dead: false, age: 0, size: 0.6, bursts: 0, prey: prey.length ? prey[i % Math.min(prey.length, 3)].id : '',
      x: p.x + back * 14, y: p.y - 8, vx: Math.cos(a) * BEE_SPEED, vy: Math.sin(a) * BEE_SPEED,
    });
    addChild(state, bee);
  }
}

const distanceTo = (state, side, hero, from) => {
  const at = heroPos(state.sides[side].castle, hero);
  return Math.hypot(at.x - from.x, at.y - from.y);
};

function stepBee(state, p, events) {
  const foe = state.sides[1 - p.side];
  const alive = foe.crew.filter((hero) => hero.alive);
  const prey = alive.find((hero) => hero.id === p.prey) || alive[0];
  p.age += DT;
  if (!prey || p.age > BEE_LIFE) {
    p.dead = true;
    return;
  }
  if (p.age > 0.14) {
    const at = heroPos(foe.castle, prey);
    const want = Math.atan2(at.y - p.y, at.x - p.x) + Math.sin(p.age * 13 + p.id * 2) * 0.4;
    const have = Math.atan2(p.vy, p.vx);
    const turn = Math.atan2(Math.sin(want - have), Math.cos(want - have));
    rotate(p, clamp(turn, -BEE_TURN * DT, BEE_TURN * DT));
  }
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  if (hitCastles(state, p, events)) return;
  if (p.y >= heightAt(state.h, p.x)) p.dead = true;
}

/** One of the stars a wish brings down, falling a little towards the enemy. */
export function dropStar(state, d) {
  const toward = d.side === 0 ? 1 : -1;
  const fall = { kind: 'star', gravity: 0.55, wind: 0, dmg: d.dmg, charDmg: d.charDmg, radius: d.radius, crater: d.crater };
  const star = makeProjectile(state, d.side, fall, d.x - toward * 62, Math.max(-420, d.y - 560), 0, 0);
  star.vx = toward * 75;
  star.vy = 520;
  star.leftOwn = true;
  star.rings = state.fields.map((ring) => ring.id); // it drops past every ring
  if (state.projectiles.reduce((n, q) => n + (q.dead ? 0 : 1), 0) < MAX_PROJECTILES) state.projectiles.push(star);
}

export function stepProjectile(state, p, events) {
  if (p.kind === 'beam') {
    stepBeam(state, p, events);
    return;
  }
  if (p.kind === 'bee') {
    stepBee(state, p, events);
    return;
  }
  if (p.rolling) {
    stepRoller(state, p, events);
    return;
  }
  p.vy += GRAVITY * state.gravityMult * p.gravity * DT;
  p.vx += state.wind * p.windMult * DT;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  p.age += DT;

  if (p.kind === 'egg' && p.vy >= 0 && p.age > 0.2) {
    p.dead = true;
    events.push({ type: 'split', x: p.x, y: p.y });
    for (const dv of [-130, 0, 130]) {
      const child = copy(state, p);
      child.kind = 'fire';
      child.dead = false;
      child.vx += dv;
      child.vy -= Math.abs(dv) * 0.25;
      child.size = p.size * 0.8;
      addChild(state, child);
    }
    return;
  }

  if (p.x < -250 || p.x > WORLD_W + 250 || p.y > WORLD_H || p.age > 12) {
    p.dead = true;
    return;
  }

  // Only players' shots use rings, and a ring raised by a sigil only serves its own side.
  for (const ring of p.side === 0 || p.side === 1 ? state.fields : []) {
    if (p.rings.includes(ring.id) || (ring.side !== undefined && ring.side !== p.side)) continue;
    const at = ringAt(state, ring, state.ringT + state.resolveTime);
    if (Math.hypot(p.x - at.x, p.y - at.y) <= fieldRadius(ring.type) + 3 * p.size) {
      p.rings.push(ring.id);
      ring.spent = true; // the rest of this volley may still use it; then it is gone
      applyRing(state, p, { type: ring.type, ...at }, events);
    }
  }

  if (state.balloons.length) popBalloons(state, p.x, p.y, 4 * p.size, p.side, events);

  if (hitCastles(state, p, events)) return;

  for (const o of state.obstacles) {
    if (!ellipseHit(o, p.x, p.y, 5 * p.size)) continue;
    if (o.type === 'mushroom' || o.type === 'crystal') {
      const nx = (p.x - o.x) / (o.rx * o.rx);
      const ny = (p.y - o.y) / (o.ry * o.ry);
      if (bounceOff(p, nx, ny, o.type === 'mushroom' ? 0.86 : 0.97)) {
        p.bumps++;
        events.push({ type: 'bounce', x: p.x, y: p.y, kind: o.type });
        if (p.bumps > 4) impact(state, p, { type: 'obstacle' }, events);
        return;
      }
    } else {
      impact(state, p, { type: 'obstacle' }, events);
      return;
    }
  }

  const ground = heightAt(state.h, p.x);
  if (p.y >= state.liquidY && ground > p.y) {
    p.dead = true;
    events.push({ type: 'splash', x: p.x, y: state.liquidY });
    return;
  }
  if (p.y >= ground && p.x >= 0 && p.x <= WORLD_W) {
    if (p.kind === 'bomb' && p.bounces > 0) {
      const slope = (heightAt(state.h, p.x + 8) - heightAt(state.h, p.x - 8)) / 16;
      p.y = ground - 2;
      if (bounceOff(p, slope, -1, 0.56)) {
        p.bounces--;
        events.push({ type: 'bounce', x: p.x, y: p.y, kind: 'ground' });
        return;
      }
    }
    p.y = ground;
    if (p.kind === 'roller') {
      startRoll(p, p.vx);
      events.push({ type: 'bounce', x: p.x, y: p.y, kind: 'snow' });
      return;
    }
    impact(state, p, { type: 'terrain' }, events);
  }
}
