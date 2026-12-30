// Castle geometry, construction, settling on terrain and driving.
import {
  CELL_W, CELL_H, BASE_H, CHAR_HP, WORLD_W, MIN_GAP, MAX_GAP, LIQUID_Y, MAX_FOUNDATIONS, clamp,
} from './config.js';
import { heightAt, pave } from './terrain.js';
import { HERO_BY_ID, MAX_HERO_LEVEL, heroToughness } from './data/heroes.js';
import { wheelStats } from './data/wheels.js';
import { PERKS, MAX_PERK_LEVEL } from './data/perks.js';
import { clampWall, wallHealth } from './walls.js';

export const MAX_CASTLE_LEVEL = 20;

export function castleSize(level) {
  if (level >= 16) return { cols: 4, rows: 4, crew: 6 };
  if (level >= 12) return { cols: 4, rows: 3, crew: 5 };
  if (level >= 8) return { cols: 3, rows: 3, crew: 5 };
  if (level >= 5) return { cols: 3, rows: 3, crew: 4 };
  if (level >= 3) return { cols: 3, rows: 2, crew: 3 };
  return { cols: 2, rows: 2, crew: 3 };
}

export const GRID_COLS = 4; // the war room grid at its largest
export const GRID_SLOTS = GRID_COLS * GRID_COLS;

/** The places in the war room grid that a castle of this level has rooms in. */
export function builtSlots(level) {
  const { cols, rows } = castleSize(level);
  return Array.from({ length: cols * rows }, (_, i) => Math.floor(i / cols) * GRID_COLS + (i % cols));
}

export function perkSlots(level) {
  return {
    offense: level >= 10 ? 3 : level >= 4 ? 2 : 1,
    defense: level >= 12 ? 3 : level >= 6 ? 2 : 1,
  };
}

/** Keeps the foundations that sit under a room of this castle, no more than are owned. */
export const fitBeams = (slots, level, owned) => [...new Set(slots)]
  .filter((slot) => slot >= GRID_COLS && builtSlots(level).includes(slot))
  .slice(0, owned);

/** Keeps the perks that are owned and have a slot to go in. */
export function fitPerks(ids, owned, level) {
  const slots = perkSlots(level);
  const count = { offense: 0, defense: 0 };
  return [...new Set(ids)].filter((id) => {
    const perk = PERKS.find((x) => x.id === id);
    if (!perk || !owned[id] || count[perk.side] >= slots[perk.side]) return false;
    count[perk.side]++;
    return true;
  });
}

const int = (v, lo, hi, dflt) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : dflt);

/**
 * Turns anything that claims to be a loadout (including one received from a friend)
 * into a valid one: levels in range, known heroes, unique slots inside the castle.
 */
export function sanitizeLoadout(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const castleLevel = int(src.castleLevel, 1, MAX_CASTLE_LEVEL, 1);
  const size = castleSize(castleLevel);
  const slots = perkSlots(castleLevel);
  const used = new Set();
  const crew = [];
  const freeSlot = () => {
    for (let row = 0; row < size.rows; row++) {
      for (let col = size.cols - 1; col >= 0; col--) {
        if (!used.has(`${col},${row}`)) return { col, row };
      }
    }
    return null;
  };
  for (const m of Array.isArray(src.crew) ? src.crew : []) {
    if (crew.length >= size.crew) break;
    if (!m || !HERO_BY_ID[m.type]) continue;
    let col = int(m.col, 0, size.cols - 1, 0);
    let row = int(m.row, 0, size.rows - 1, 0);
    if (used.has(`${col},${row}`)) {
      const free = freeSlot();
      if (!free) break;
      ({ col, row } = free);
    }
    used.add(`${col},${row}`);
    crew.push({ type: m.type, level: int(m.level, 1, MAX_HERO_LEVEL, 1), col, row });
  }
  if (!crew.length) crew.push({ type: 'cannoneer', level: 1, col: 0, row: 0 });

  const perks = {};
  const count = { offense: 0, defense: 0 };
  for (const p of PERKS) {
    const lvl = int(src.perks && src.perks[p.id], 0, MAX_PERK_LEVEL, 0);
    if (lvl > 0 && count[p.side] < slots[p.side]) {
      perks[p.id] = lvl;
      count[p.side]++;
    }
  }
  // Foundations go under upper rooms, one to a spot.
  const beams = [];
  for (const b of Array.isArray(src.beams) ? src.beams : []) {
    if (beams.length >= MAX_FOUNDATIONS) break;
    if (!Number.isInteger(b?.col) || !Number.isInteger(b?.row)) continue;
    if (b.col < 0 || b.col >= size.cols || b.row < 1 || b.row >= size.rows) continue;
    if (!beams.some((x) => x.col === b.col && x.row === b.row)) beams.push({ col: b.col, row: b.row });
  }

  const wheels = wheelStats(src.wheels && src.wheels.id, src.wheels && src.wheels.level);
  return {
    name: String(src.name || 'Castellan').replace(/[<>\u0000-\u001f]/g, '').slice(0, 20) || 'Castellan',
    castleLevel,
    // One wall level per room, row by row, columns counted from the back.
    walls: Array.from({ length: size.cols * size.rows }, (_, i) => clampWall(Array.isArray(src.walls) ? src.walls[i] : 1)),
    beams,
    wheels: { id: wheels.id, level: wheels.level },
    perks,
    crew,
    paint: String(src.paint || 'classic').slice(0, 20),
    banner: String(src.banner || 'lion').slice(0, 20),
  };
}

export function buildCastle(loadout, side, x) {
  const size = castleSize(loadout.castleLevel);
  const facing = side === 0 ? 1 : -1;
  const bulwark = loadout.perks.bulwark || 0;
  const cells = [];
  for (let r = 0; r < size.rows; r++) {
    for (let c = 0; c < size.cols; c++) {
      const col = facing > 0 ? c : size.cols - 1 - c; // loadouts count from the back
      const wall = loadout.walls[r * size.cols + col];
      const hp = wallHealth(wall, loadout.castleLevel);
      const max = r === 0 ? Math.round(hp * (1 + 0.1 * bulwark)) : hp;
      const beam = (loadout.beams || []).some((b) => b.col === col && b.row === r);
      cells.push({ c, r, hp: max, max, burn: 0, acid: 0, wall, broken: 0, beam });
    }
  }
  const ward = loadout.perks.ward || 0;
  return {
    side,
    facing,
    x,
    y: 0,
    tilt: 0,
    cols: size.cols,
    rows: size.rows,
    level: loadout.castleLevel,
    cells,
    wheels: wheelStats(loadout.wheels.id, loadout.wheels.level),
    perks: { ...loadout.perks },
    paint: loadout.paint,
    banner: loadout.banner,
    ward: ward ? Math.ceil(ward / 2) : 0,
    driveLeft: 0,
    rooted: 0,
    frozen: 0,
    travel: 0,
  };
}

export function buildCrew(loadout, castle, side) {
  return loadout.crew.map((m, i) => {
    const def = HERO_BY_ID[m.type];
    // Loadout columns count from the back of the castle, so both sides can share them.
    const c = castle.facing > 0 ? m.col : castle.cols - 1 - m.col;
    const max = Math.round(CHAR_HP * heroToughness(m.level));
    return {
      id: `${side}-${i}`, type: def.id, level: m.level, hp: max, max,
      cell: m.row * castle.cols + c, nudge: 0, alive: true, stun: 0, burn: 0, revealed: false,
    };
  });
}

export const castleWidth = (castle) => castle.cols * CELL_W;
export const castleHeight = (castle) => BASE_H + castle.rows * CELL_H;

export function toWorld(castle, lx, ly) {
  const cos = Math.cos(castle.tilt);
  const sin = Math.sin(castle.tilt);
  return { x: castle.x + lx * cos - ly * sin, y: castle.y + lx * sin + ly * cos };
}

export function toLocal(castle, x, y) {
  const cos = Math.cos(castle.tilt);
  const sin = Math.sin(castle.tilt);
  const dx = x - castle.x;
  const dy = y - castle.y;
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

export function cellRect(castle, cell) {
  const x0 = -castleWidth(castle) / 2 + cell.c * CELL_W;
  const y1 = -(BASE_H + cell.r * CELL_H);
  return { x0, x1: x0 + CELL_W, y0: y1 - CELL_H, y1 };
}

export function cellCentre(castle, index) {
  const cell = castle.cells[index];
  const r = cellRect(castle, cell);
  return toWorld(castle, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
}

/** Position of a hero's body (a little below the centre of the room). */
export function heroPos(castle, member) {
  const cell = castle.cells[member.cell];
  const r = cellRect(castle, cell);
  return toWorld(castle, (r.x0 + r.x1) / 2 + (member.nudge || 0), r.y1 - 21);
}

export function castleHealth(castle) {
  let hp = 0;
  let max = 0;
  for (const c of castle.cells) {
    hp += c.hp;
    max += c.max;
  }
  return max ? hp / max : 0;
}

const WHEEL_INSET = 16;

/** Rests the castle on the ground. Returns how far it fell (negative if it rose). */
export function settle(castle, heights) {
  const half = castleWidth(castle) / 2;
  const before = castle.y;
  const xl = castle.x - half + WHEEL_INSET;
  const xr = castle.x + half - WHEEL_INSET;
  if (castle.wheels.hover) {
    let top = Infinity;
    for (let sx = xl; sx <= xr; sx += 12) top = Math.min(top, heightAt(heights, sx));
    castle.tilt = 0;
    castle.y = Math.min(top, LIQUID_Y) - 12;
    return before ? castle.y - before : 0;
  }
  const floor = LIQUID_Y + 26;
  const yl = Math.min(heightAt(heights, xl), floor);
  const yr = Math.min(heightAt(heights, xr), floor);
  castle.tilt = clamp(Math.atan2(yr - yl, xr - xl), -0.5, 0.5);
  let y = (yl + yr) / 2;
  const slope = Math.tan(castle.tilt);
  for (let sx = xl; sx <= xr; sx += 10) {
    const ground = Math.min(heightAt(heights, sx), floor);
    y = Math.min(y, ground + 8 - (sx - castle.x) * slope);
  }
  castle.y = y;
  return before ? castle.y - before : 0;
}

export const inLiquid = (castle) => castle.y >= LIQUID_Y - 6 && !castle.wheels.hover;

const DRIVE_STEP = 3;

/**
 * Drives up to `distance` world units (sign gives direction) within this turn's fuel.
 * Returns { moved, blocked } where blocked explains why the castle stopped early.
 */
export function driveCastle(castle, other, heights, distance, biome) {
  const dir = Math.sign(distance);
  let remaining = Math.abs(distance);
  let moved = 0;
  let blocked = null;
  if (!dir) return { moved, blocked };
  if (castle.rooted > 0) return { moved, blocked: 'rooted' };
  if (castle.frozen > 0) return { moved, blocked: 'frozen' };
  const half = castleWidth(castle) / 2;
  const w = castle.wheels;
  let friction = w.allTerrain || w.hover ? Math.min(1, biome.friction) : biome.friction;
  if (biome.slick && w.slickBonus > 1) friction = 1 / w.slickBonus;

  while (remaining > 0.01) {
    const step = Math.min(DRIVE_STEP, remaining);
    const nx = castle.x + dir * step;
    if (nx - half < 24 || nx + half > WORLD_W - 24) {
      blocked = 'edge';
      break;
    }
    const gapNow = Math.abs(other.x - castle.x);
    const gapNext = Math.abs(other.x - nx);
    if (gapNext < MIN_GAP && gapNext < gapNow) {
      blocked = 'too close';
      break;
    }
    if (gapNext > MAX_GAP && gapNext > gapNow) {
      blocked = 'too far';
      break;
    }
    const lead = castle.x + dir * (half - WHEEL_INSET);
    const ahead = lead + dir * 18;
    const groundAhead = heightAt(heights, ahead);
    const rise = (heightAt(heights, lead) - groundAhead) / 18;
    let cost = step * friction * (1 + Math.max(0, rise) * 0.8);
    if (!w.hover) {
      if (groundAhead > LIQUID_Y - 4 && rise < 0) {
        blocked = 'liquid';
        break;
      }
      if (rise > w.grip) {
        if (!w.hop || rise > 3.5) {
          blocked = 'too steep';
          break;
        }
        cost = step * friction * 2.4;
      }
    }
    if (cost > castle.driveLeft) {
      blocked = 'out of fuel';
      break;
    }
    castle.driveLeft -= cost;
    castle.x = nx;
    castle.travel += dir * step;
    moved += step;
    remaining -= step;
    if (w.paves) pave(heights, castle.x + dir * (half - 8), 24, 0.35);
    settle(castle, heights);
  }
  return { moved: dir * moved, blocked };
}
