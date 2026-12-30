// What a room is built from, and how it comes apart.
//
// Every room is raised on its own along one ladder: a material, then that material
// braced with the next one, then the next one outright. A room's wall is drawn as
// sixteen pieces that fall away in step with its health, and a gap where a piece
// used to be is a real gap: shots fly through it to whoever is inside.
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
 * nearest to (lx, ly); repairs fill gaps that have the most wall around them.
 */
export function reshape(cell, lx = CELL_W / 2, ly = 0) {
  const want = missingPieces(cell);
  const bx = (lx / CELL_W) * PIECES - 0.5;
  const by = (ly / CELL_H) * PIECES - 0.5;
  for (let have = brokenCount(cell); have < want; have++) {
    let best = -1;
    let score = Infinity;
    for (let k = 0; k < COUNT; k++) {
      if (cell.broken >> k & 1) continue;
      const d = Math.hypot((k % PIECES) - bx, Math.floor(k / PIECES) - by) + wobble(cell, k);
      if (d < score) {
        score = d;
        best = k;
      }
    }
    cell.broken |= 1 << best;
  }
  for (let have = brokenCount(cell); have > want; have--) {
    let best = -1;
    let score = -Infinity;
    for (let k = 0; k < COUNT; k++) {
      if (!(cell.broken >> k & 1)) continue;
      const i = k % PIECES;
      const j = Math.floor(k / PIECES);
      let solid = wobble(cell, k);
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

// The hero stands in the middle of the lower part of the room.
const SHELTER = [[1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3]];

/** How much of the wall in front of a room's occupant is still there, 0 to 1. */
export const cover = (cell) => (cell.hp <= 0 ? 0 : SHELTER.filter(([i, j]) => !isBroken(cell, i, j)).length / SHELTER.length);
