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
import { FIELD_R } from './data/fields.js';
import { ringAt } from './rings.js';
import { cover, isBroken, pieceAt } from './walls.js';
import { chance, range } from './rng.js';

export function makeProjectile(state, side, spec, x, y, angle, speed) {
  return {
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
    const heroIndex = crew.findIndex((h) => h.alive && h.cell === index);

    if (solidAt(castle, cell, local)) {
      const key = `${side}:${index}`;
      if (p.skip.includes(key)) continue;
      if (p.pierce > 0) {
        p.pierce--;
        p.skip.push(key);
        damageCell(state, side, index, p.dmg, p.side, events, p);
        if (heroIndex >= 0) {
          p.skip.push(crew[heroIndex].id);
          damageHero(state, side, heroIndex, p.charDmg * 0.45, p.side, events);
        }
        p.dmg *= 0.55;
        p.charDmg *= 0.7;
        events.push({ type: 'pierce', x: p.x, y: p.y });
        continue;
      }
      impact(state, p, { type: 'room', side, index }, events);
      return true;
    }
    if (heroIndex >= 0 && !p.skip.includes(crew[heroIndex].id)) {
      const hp = heroPos(castle, crew[heroIndex]);
      if (Math.hypot(p.x - hp.x, p.y - hp.y) <= CHAR_R + pad) {
        impact(state, p, { type: 'hero', side, index: heroIndex }, events);
        return true;
      }
    }
  }
  return false;
}

export function stepProjectile(state, p, events) {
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
    if (Math.hypot(p.x - at.x, p.y - at.y) <= FIELD_R + 3 * p.size) {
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
    impact(state, p, { type: 'terrain' }, events);
  }
}
