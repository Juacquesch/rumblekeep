// Castle geometry, construction, settling on terrain and driving.
import {
  CELL_W, CELL_H, BASE_H, CHAR_HP, WORLD_W, MIN_GAP, MAX_GAP, LIQUID_Y, MAX_FOUNDATIONS, clamp,
} from './config.js';
import { heightAt, pave } from './terrain.js';
import { HERO_BY_ID, MAX_HERO_LEVEL, heroToughness } from './data/heroes.js';
import { wheelStats } from './data/wheels.js';
import { PERKS, MAX_PERK_LEVEL } from './data/perks.js';
import { clampWall, wallHealth } from './walls.js';
import { baseOf, roomAt, legalise, crewLimit, beamLimit } from './shape.js';

const MOUNT_HEALTH = 0.6; // of the room a perk hangs under
export const MOUNT_DROP = 14; // how far under the ground floor a perk hangs
const CLEAR_GROUND = 300; // the least open ground between two keeps

export const MAX_CASTLE_LEVEL = 45;

export function perkSlots(level) {
  return {
    offense: level >= 10 ? 3 : level >= 4 ? 2 : 1,
    defense: level >= 12 ? 3 : level >= 6 ? 2 : 1,
  };
}

const int = (v, lo, hi, dflt) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : dflt);

/** Keeps the foundations that sit under an upper room, no more than are owned and unlocked. */
export function fitBeams(beams, rooms, owned) {
  const out = [];
  const most = Math.min(owned, beamLimit(rooms.length));
  for (const b of Array.isArray(beams) ? beams : []) {
    if (out.length >= most) break;
    if (!b || b.row < 1 || !roomAt(rooms, b.col, b.row)) continue;
    if (!out.some((x) => x.col === b.col && x.row === b.row)) out.push({ col: b.col, row: b.row });
  }
  return out;
}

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

/** Every perk hangs under a ground-floor room, except the one that is the floor's own strength. */
export const mountable = (id) => id !== 'bulwark';

/**
 * Which ground-floor column each of these perks hangs under. A choice already made is
 * kept while that column is still part of the base; the rest are spread out from the middle.
 */
export function fitMounts(mounts, ids, rooms) {
  const { from, to } = baseOf(rooms);
  const middle = (from + to) / 2;
  const load = new Map();
  for (let c = from; c <= to; c++) load.set(c, 0);
  const out = {};
  const put = (id, c) => {
    out[id] = c;
    load.set(c, load.get(c) + 1);
  };
  const unplaced = [];
  for (const id of ids.filter(mountable)) {
    if (load.has(mounts?.[id])) put(id, mounts[id]);
    else unplaced.push(id);
  }
  for (const id of unplaced) {
    put(id, [...load.keys()].sort((a, b) => load.get(a) - load.get(b) || Math.abs(a - middle) - Math.abs(b - middle) || b - a)[0]);
  }
  return out;
}

/**
 * Puts a crew into the rooms of a keep: known heroes, one to a room, no more than a
 * keep of that size holds. Whoever has no room of their own takes a free one, the
 * ground floor first and from the front back.
 */
export function fitCrew(crew, rooms) {
  const order = [...rooms].sort((a, b) => a.r - b.r || b.c - a.c);
  const used = new Set();
  const out = [];
  for (const m of Array.isArray(crew) ? crew : []) {
    if (out.length >= crewLimit(rooms.length)) break;
    if (!m || !HERO_BY_ID[m.type]) continue;
    let room = roomAt(rooms, m.col, m.row);
    if (!room || used.has(room)) room = order.find((x) => !used.has(x));
    if (!room) break;
    used.add(room);
    out.push({ type: m.type, level: int(m.level, 1, MAX_HERO_LEVEL, 1), col: room.c, row: room.r });
  }
  return out;
}

/**
 * Turns anything that claims to be a loadout (including one received from a friend)
 * into a valid one: levels in range, a legal shape, known heroes in rooms that exist.
 * Columns come out counted from the back of the base, which is column 0.
 */
export function sanitizeLoadout(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const castleLevel = int(src.castleLevel, 1, MAX_CASTLE_LEVEL, 1);
  const slots = perkSlots(castleLevel);

  const legal = legalise(src.rooms);
  const { from } = baseOf(legal);
  const rooms = legal.map((x) => ({ c: x.c - from, r: x.r, w: clampWall(x.w) })).sort((a, b) => a.r - b.r || a.c - b.c);
  const shifted = (list) => (Array.isArray(list) ? list : []).map((x) => (Number.isInteger(x?.col) ? { ...x, col: x.col - from } : x));

  let crew = fitCrew(shifted(src.crew), rooms);
  if (!crew.length) crew = fitCrew([{ type: 'cannoneer' }], rooms);

  const perks = {};
  const count = { offense: 0, defense: 0 };
  for (const p of PERKS) {
    const lvl = int(src.perks && src.perks[p.id], 0, MAX_PERK_LEVEL, 0);
    if (lvl > 0 && count[p.side] < slots[p.side]) {
      perks[p.id] = lvl;
      count[p.side]++;
    }
  }
  const mounts = Object.fromEntries(Object.entries(src.mounts || {}).map(([id, c]) => [id, c - from]));

  const wheels = wheelStats(src.wheels && src.wheels.id, src.wheels && src.wheels.level);
  return {
    name: String(src.name || 'Castellan').replace(/[<>\u0000-\u001f]/g, '').slice(0, 20) || 'Castellan',
    castleLevel,
    rooms,
    beams: fitBeams(shifted(src.beams), rooms, MAX_FOUNDATIONS),
    wheels: { id: wheels.id, level: wheels.level },
    perks,
    mounts: fitMounts(mounts, Object.keys(perks), rooms),
    crew,
    paint: String(src.paint || 'classic').slice(0, 20),
    banner: String(src.banner || 'lion').slice(0, 20),
  };
}

// In battle the rooms are a full grid, with a column to spare at each end of the base
// for overhangs. Spots with no room in them are "void": nothing stands there.
const gridCol = (castle, col) => (castle.facing > 0 ? col + 1 : castle.cols - 2 - col);

export function buildCastle(loadout, side, x) {
  const facing = side === 0 ? 1 : -1;
  const base = baseOf(loadout.rooms).width;
  const cols = base + 2;
  const rows = 1 + Math.max(...loadout.rooms.map((room) => room.r));
  const bulwark = loadout.perks.bulwark || 0;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const col = facing > 0 ? c - 1 : cols - 2 - c; // loadouts count from the back
      const room = roomAt(loadout.rooms, col, r);
      if (!room) {
        cells.push({ c, r, hp: 0, max: 0, burn: 0, acid: 0, wall: 1, broken: 0, beam: false, void: true });
        continue;
      }
      const hp = wallHealth(room.w, loadout.castleLevel);
      const max = r === 0 ? Math.round(hp * (1 + 0.1 * bulwark)) : hp;
      const beam = (loadout.beams || []).some((b) => b.col === col && b.row === r);
      cells.push({ c, r, hp: max, max, burn: 0, acid: 0, wall: room.w, broken: 0, beam });
    }
  }
  const ward = loadout.perks.ward || 0;
  const castle = {
    side,
    facing,
    x,
    y: 0,
    tilt: 0,
    cols,
    rows,
    base,
    overhang: loadout.rooms.some((room) => room.c < 0 || room.c >= base),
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
  // A perk wears down along with the room it hangs under.
  castle.mounts = Object.entries(loadout.mounts || {}).map(([id, col]) => {
    const c = gridCol(castle, col);
    const max = Math.round(cells[c].max * MOUNT_HEALTH);
    return { id, col: c, hp: max, max };
  });
  return castle;
}

export function buildCrew(loadout, castle, side) {
  return loadout.crew.map((m, i) => {
    const def = HERO_BY_ID[m.type];
    const max = Math.round(CHAR_HP * heroToughness(m.level));
    return {
      id: `${side}-${i}`, type: def.id, level: m.level, hp: max, max,
      cell: m.row * castle.cols + gridCol(castle, m.col), nudge: 0, alive: true, stun: 0, burn: 0, revealed: false,
    };
  });
}

/** The width the keep stands on: its wheels, its footing and how it drives. */
export const castleWidth = (castle) => castle.base * CELL_W;
/** The width of the grid of rooms, spare columns and all: for finding the room at a point. */
export const gridWidth = (castle) => castle.cols * CELL_W;
export const castleHeight = (castle) => BASE_H + castle.rows * CELL_H;
/** How far the keep reaches out to either side of its middle. */
export const halfSpan = (castle) => castleWidth(castle) / 2 + (castle.overhang ? CELL_W : 0);
/** As near as two keeps may come, middle to middle. */
export const minGap = (a, b) => Math.max(MIN_GAP, halfSpan(a) + halfSpan(b) + CLEAR_GROUND);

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
  const x0 = -gridWidth(castle) / 2 + cell.c * CELL_W;
  const y1 = -(BASE_H + cell.r * CELL_H);
  return { x0, x1: x0 + CELL_W, y0: y1 - CELL_H, y1 };
}

/** Where the perk under a ground-floor column hangs. */
export const mountPos = (castle, col) => toWorld(castle, -gridWidth(castle) / 2 + (col + 0.5) * CELL_W, -MOUNT_DROP);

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
    if (nx - halfSpan(castle) < 24 || nx + halfSpan(castle) > WORLD_W - 24) {
      blocked = 'edge';
      break;
    }
    const gapNow = Math.abs(other.x - castle.x);
    const gapNext = Math.abs(other.x - nx);
    if (gapNext < minGap(castle, other) && gapNext < gapNow) {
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
