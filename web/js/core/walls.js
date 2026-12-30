// What a room is built from, and how it comes apart.
//
// Every room is raised on its own along one ladder: a material, then that material
// braced with the next one, then the next one outright. A room's wall is drawn as
// sixteen pieces that fall away in step with its health, and a gap where a piece
// used to be is a real gap: shots fly through it to whoever is inside. A wall with
// no way left from floor to ceiling is cut through, and holds nothing up.
import { CELL_W, CELL_H, clamp } from './config.js';

export const MATERIALS = ['Timber', 'Stone', 'Iron', 'Steel', 'Mithril', 'Adamant'];
const BRACES = ['', 'stone', 'iron', 'steel', 'mithril', 'adamant'];

export const MAX_WALL = MATERIALS.length * 2 - 1;

/** Which material a wall level is built of, and which braces it (if any). */
export function wallMaterial(level) {
  const base = Math.floor((level - 1) / 2);
  return { base, brace: level % 2 === 0 ? base + 1 : null };
}

export function wallName(level) {
  const { base, brace } = wallMaterial(level);
  return brace === null ? MATERIALS[base] : `${MATERIALS[base]} & ${BRACES[brace]}`;
}

export const wallHealth = (level, castleLevel) => Math.round(100 * (1 + 0.16 * (level - 1)) * (1 + 0.015 * (castleLevel - 1)));

export const clampWall = (level) => (Number.isFinite(level) ? clamp(Math.round(level), 1, MAX_WALL) : 1);

export const PIECES = 4; // across and down
const COUNT = PIECES * PIECES;
// The pieces as bits, a row at a time from the top.
const ALL = (1 << COUNT) - 1;
const TOP_ROW = (1 << PIECES) - 1;
const FLOOR_ROW = TOP_ROW << (COUNT - PIECES);
const NOT_FIRST = 0xeeee; // every column but the first
const NOT_LAST = 0x7777;

/** The pieces sharing an edge with any of these. */
const beside = (bits) => (((bits << 1) & NOT_FIRST) | ((bits >> 1) & NOT_LAST) | (bits << PIECES) | (bits >> PIECES)) & ALL;

/** The pieces still standing on the floor: those joined to the bottom row, edge to edge. */
function footing(broken) {
  const solid = ~broken & ALL;
  let on = solid & FLOOR_ROW;
  for (let before = -1; before !== on;) {
    before = on;
    on |= beside(on) & solid;
  }
  return on;
}

const severed = (broken) => !(footing(broken) & TOP_ROW);

const COLUMN = 0x1111;
/** Whether one straight stack of pieces still runs from floor to ceiling. */
const upright = (broken) => [0, 1, 2, 3].some((i) => !(broken & (COLUMN << i)));

/** Cut right through: some wall may be left, but none of it reaches the ceiling. */
export const isCut = (cell) => severed(cell.broken);

export const isBroken = (cell, i, j) => (cell.broken >> (j * PIECES + i) & 1) === 1;

/** The piece under a point given in room coordinates (0,0 is the top left). */
export const pieceAt = (lx, ly) => ({
  i: clamp(Math.floor((lx / CELL_W) * PIECES), 0, PIECES - 1),
  j: clamp(Math.floor((ly / CELL_H) * PIECES), 0, PIECES - 1),
});

/** How many pieces a room of this health is missing. A standing room keeps at least one. */
export function missingPieces(cell) {
  if (cell.hp <= 0) return COUNT;
  if (cell.hp >= cell.max) return 0;
  return clamp(Math.round((1 - cell.hp / cell.max) * COUNT), 1, COUNT - 1);
}

export function brokenCount(cell) {
  let n = 0;
  for (let k = 0; k < COUNT; k++) n += cell.broken >> k & 1;
  return n;
}

/** A small fixed wobble per piece so breaks look ragged without being random. */
const wobble = (cell, k) => ((Math.imul(k + 1, 2654435761) ^ Math.imul(cell.c * 7 + cell.r * 13 + 1, 40503)) >>> 0) % 100 / 110;

/**
 * Makes the missing pieces match the health. New damage knocks out the pieces
 * nearest to (lx, ly), but leaves one upright from floor to ceiling for as long
 * as there is anything else to take. A blade slices along the row it shines on
 * instead, and gets through once half the wall is gone. Repairs fill the gaps
 * with the most wall around them, and build a cut wall back up from the floor.
 */
export function reshape(cell, lx = CELL_W / 2, ly = 0, blade = false) {
  const want = missingPieces(cell);
  const bx = (lx / CELL_W) * PIECES - 0.5;
  const by = (ly / CELL_H) * PIECES - 0.5;
  const slice = clamp(Math.floor((ly / CELL_H) * PIECES), 1, PIECES - 2); // through the middle
  const through = blade && want >= COUNT / 2;
  for (let have = brokenCount(cell); have < want; have++) {
    let best = -1;
    let score = Infinity;
    for (let k = 0; k < COUNT; k++) {
      if (cell.broken >> k & 1) continue;
      const i = k % PIECES;
      const j = Math.floor(k / PIECES);
      let d = Math.hypot(i - bx, j - by) + wobble(cell, k);
      // After the row itself, what is above the cut goes before what is under it.
      if (blade) d = j === slice ? Math.abs(i - bx) / COUNT : d + PIECES * (j < slice ? 2 : 4);
      if (!through) {
        const next = cell.broken | (1 << k);
        if (severed(next)) d += COUNT * 8;
        else if (!blade && !upright(next)) d += COUNT * 4;
      }
      if (d < score) {
        score = d;
        best = k;
      }
    }
    cell.broken |= 1 << best;
  }
  for (let have = brokenCount(cell); have > want; have--) {
    const cut = isCut(cell);
    const reach = cut ? beside(footing(cell.broken)) | FLOOR_ROW : ALL;
    let best = -1;
    let score = -Infinity;
    for (let k = 0; k < COUNT; k++) {
      if (!(cell.broken >> k & 1) || !(reach >> k & 1)) continue;
      const i = k % PIECES;
      const j = Math.floor(k / PIECES);
      let solid = wobble(cell, k) + (cut ? (PIECES - j) * 10 : 0);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = i + dx;
        const y = j + dy;
        if (x < 0 || y < 0 || x >= PIECES || y >= PIECES || !isBroken(cell, x, y)) solid += 1;
      }
      if (solid > score) {
        score = solid;
        best = k;
      }
    }
    cell.broken &= ~(1 << best);
  }
}

/** Drops whatever of a cut wall no longer stands on the floor. Returns the health that went with it. */
export function shear(cell) {
  if (cell.hp <= 0 || !isCut(cell)) return 0;
  cell.broken = ~footing(cell.broken) & ALL;
  const left = Math.round((cell.max * (COUNT - brokenCount(cell))) / COUNT);
  const lost = Math.max(0, cell.hp - left);
  cell.hp -= lost;
  return lost;
}

// The hero stands in the middle of the lower part of the room.
const SHELTER = [[1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3]];

/** How much of the wall in front of a room's occupant is still there, 0 to 1. */
export const cover = (cell) => (cell.hp <= 0 ? 0 : SHELTER.filter(([i, j]) => !isBroken(cell, i, j)).length / SHELTER.length);
