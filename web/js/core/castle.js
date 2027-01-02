// Castle geometry, construction, settling on terrain and driving.
import {
  CELL_W, CELL_H, BASE_H, CHAR_HP, WORLD_W, MIN_GAP, MAX_GAP, LIQUID_Y, MAX_FOUNDATIONS, clamp,
} from './config.js';
import { heightAt, pave } from './terrain.js';
import { HERO_BY_ID, MAX_HERO_LEVEL, heroToughness } from './data/heroes.js';
import { wheelStats } from './data/wheels.js';
import { PERKS, PERK_BY_ID, maxPerkLevel } from './data/perks.js';
import { clampWall, wallHealth } from './walls.js';
import { baseOf, roomAt, legalise, crewLimit, beamLimit } from './shape.js';

const MOUNT_HEALTH = 0.9; // of the room above a spot in the hull
/** The two arched spots in the hull, where gear stands: one for attack, one for defence. */
export const PORT_W = 40;
export const PORT_H = 34;
export const BASE_PORT_Y = 4; // how far above the ground a spot begins
const MOUNT_HEIGHT = 20; // the middle of what stands in one

/** A spot's place along the hull from the middle of the keep, positive towards the enemy. */
export const portX = (base, side) => (side === 'offense' ? 1 : -1) * (base === 2 ? 23 : 32);
const CLEAR_GROUND = 300; // the least open ground between two keeps

export const MAX_CASTLE_LEVEL = 45;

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

/** Keeps the perks that are owned, the first for attack and the first for defence. */
export function fitPerks(ids, owned) {
  const taken = new Set();
  return ids.filter((id) => {
    const side = PERK_BY_ID[id]?.side;
    if (!side || !owned[id] || taken.has(side)) return false;
    taken.add(side);
    return true;
  });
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

  const legal = legalise(src.rooms);
  const { from } = baseOf(legal);
  const rooms = legal.map((x) => ({ c: x.c - from, r: x.r, w: clampWall(x.w) })).sort((a, b) => a.r - b.r || a.c - b.c);
  const shifted = (list) => (Array.isArray(list) ? list : []).map((x) => (Number.isInteger(x?.col) ? { ...x, col: x.col - from } : x));

  let crew = fitCrew(shifted(src.crew), rooms);
  if (!crew.length) crew = fitCrew([{ type: 'cannoneer' }], rooms);

  const level = Object.fromEntries(PERKS.map((p) => [p.id, int(src.perks && src.perks[p.id], 0, maxPerkLevel(p.id), 0)]));
  const perks = Object.fromEntries(fitPerks(PERKS.map((p) => p.id), level).map((id) => [id, level[id]]));

  const wheels = wheelStats(src.wheels && src.wheels.id, src.wheels && src.wheels.level);
  return {
    name: String(src.name || 'Castellan').replace(/[<>\u0000-\u001f]/g, '').slice(0, 20) || 'Castellan',
    castleLevel,
    rooms,
    beams: fitBeams(shifted(src.beams), rooms, MAX_FOUNDATIONS),
    wheels: { id: wheels.id, level: wheels.level },
    perks,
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
    ward: 0, // 1 while the Ward Stone's shield stands
    luck: loadout.perks.horseshoe ? 1 : 0,
    driveLeft: 0,
    rooted: 0,
    frozen: 0,
    iced: 0, // turns left with ice on the base
    flak: 0, // shots the air defence can still bring down
    travel: 0,
  };
  // What stands in a spot wears down along with the ground room above it. The Bulwark
  // Base is the footing itself, so there is nothing of it to knock out.
  castle.mounts = Object.keys(loadout.perks).filter((id) => id !== 'bulwark').map((id) => {
    const { side: kind } = PERK_BY_ID[id];
    const x = portX(base, kind) * facing;
    const col = Math.floor((x + (cols * CELL_W) / 2) / CELL_W);
    const max = Math.round(cells[col].max * MOUNT_HEALTH);
    return { id, side: kind, x, col, hp: max, max };
  });
  return castle;
}

export function buildCrew(loadout, castle, side) {
  return loadout.crew.map((m, i) => {
    const def = HERO_BY_ID[m.type];
    const max = Math.round(CHAR_HP * heroToughness(m.level));
    return {
      id: `${side}-${i}`, type: def.id, level: m.level, hp: max, max,
      cell: m.row * castle.cols + gridCol(castle, m.col), alive: true, stun: 0, burn: 0, venom: 0, mark: 0, revealed: false,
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
const HULL_REACH = 10; // how far the deck and wheels stick out past the walls

/**
 * The ground-floor room a shot into the hull or the wheels counts against, or -1 if it
 * is not on them (or nothing is left standing above that spot).
 */
export function hullRoom(castle, local, pad) {
  if (local.y < -BASE_H || local.y > 2 || Math.abs(local.x) > castleWidth(castle) / 2 + HULL_REACH + pad) return -1;
  const col = clamp(Math.floor((local.x + gridWidth(castle) / 2) / CELL_W), 1, castle.cols - 2);
  return castle.cells[col].hp > 0 ? col : -1;
}

/**
 * The keep as it was built: where its middle is, and how far its walls reach to either
 * side of it. A keep on a slope leans, so the middle is taken half way up.
 */
export function keepSpan(castle) {
  const built = castle.cells.filter((cell) => !cell.void).map((cell) => cell.c);
  const first = Math.min(...built);
  const past = Math.max(...built) + 1;
  const middle = ((first + past) * CELL_W - gridWidth(castle)) / 2;
  return { x: toWorld(castle, middle, -(BASE_H + (castle.rows * CELL_H) / 2)).x, half: ((past - first) * CELL_W) / 2 };
}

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

/** Where what stands in a spot is. */
export const mountPos = (castle, mount) => toWorld(castle, mount.x, -MOUNT_HEIGHT);

export function cellCentre(castle, index) {
  const cell = castle.cells[index];
  const r = cellRect(castle, cell);
  return toWorld(castle, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
}

/** Position of a hero's body (a little below the centre of the room). */
export function heroPos(castle, member) {
  const cell = castle.cells[member.cell];
  const r = cellRect(castle, cell);
  return toWorld(castle, (r.x0 + r.x1) / 2, r.y1 - 21);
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
  // A keep leans with the ground, but never so far that it looks like toppling.
  castle.tilt = clamp(Math.atan2(yr - yl, xr - xl), -0.34, 0.34);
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
