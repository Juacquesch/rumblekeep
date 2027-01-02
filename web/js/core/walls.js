// What a room is built from, and how it comes apart.
//
// Every room is raised on its own along one ladder: a material, then that material
// braced with the next one, then the next one outright. A room's wall is drawn as
// thirty pieces that fall away in step with its health, and a gap where a piece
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

export const PIECES_X = 6; // across
export const PIECES_Y = 5; // down
export const PIECE_COUNT = PIECES_X * PIECES_Y;
// The pieces as bits, a row at a time from the top.
export const WHOLE = (1 << PIECE_COUNT) - 1;
const TOP_ROW = (1 << PIECES_X) - 1;
const FLOOR_ROW = TOP_ROW << (PIECE_COUNT - PIECES_X);
const COLUMN = Array.from({ length: PIECES_Y }, (_, j) => 1 << (j * PIECES_X)).reduce((a, b) => a | b, 0);
const NOT_FIRST = WHOLE & ~COLUMN; // every column but the first
const NOT_LAST = WHOLE & ~(COLUMN << (PIECES_X - 1));

/** The pieces sharing an edge with any of these. */
const beside = (bits) => (((bits << 1) & NOT_FIRST) | ((bits >>> 1) & NOT_LAST) | (bits << PIECES_X) | (bits >>> PIECES_X)) & WHOLE;

/** The pieces still standing on the floor: those joined to the bottom row, edge to edge. */
function footing(broken) {
  const solid = ~broken & WHOLE;
  let on = solid & FLOOR_ROW;
  for (let before = -1; before !== on;) {
    before = on;
    on |= beside(on) & solid;
  }
  return on;
}

const severed = (broken) => !(footing(broken) & TOP_ROW);

/** Whether one straight stack of pieces still runs from floor to ceiling. */
const upright = (broken) => Array.from({ length: PIECES_X }, (_, i) => i).some((i) => !(broken & (COLUMN << i)));

/** Cut right through: some wall may be left, but none of it reaches the ceiling. */
export const isCut = (cell) => severed(cell.broken);

export const isBroken = (cell, i, j) => (cell.broken >> (j * PIECES_X + i) & 1) === 1;

/** The piece under a point given in room coordinates (0,0 is the top left). */
export const pieceAt = (lx, ly) => ({
  i: clamp(Math.floor((lx / CELL_W) * PIECES_X), 0, PIECES_X - 1),
  j: clamp(Math.floor((ly / CELL_H) * PIECES_Y), 0, PIECES_Y - 1),
});

/** How many pieces a room of this health is missing. A standing room keeps at least one. */
export function missingPieces(cell) {
  if (cell.hp <= 0) return PIECE_COUNT;
  if (cell.hp >= cell.max) return 0;
  return clamp(Math.round((1 - cell.hp / cell.max) * PIECE_COUNT), 1, PIECE_COUNT - 1);
}

export function brokenCount(cell) {
  let n = 0;
  for (let k = 0; k < PIECE_COUNT; k++) n += cell.broken >> k & 1;
  return n;
}

// How each way of hitting takes a wall apart. `x` and `y` weigh how far a piece is across
// and down from where the shot struck (the smaller, the further the hole runs that way),
// `ragged` how torn its edge is, and `from` moves the start to the top or the bottom.
const SHAPES = {
  blast: { x: 1, y: 1, ragged: 0.9 }, // a crater
  smash: { x: 0.9, y: 1.15, ragged: 0.5 }, // a clean round hole
  pierce: { x: 0.45, y: 2.4, ragged: 0.4 }, // bored in along the flight
  above: { x: 2.2, y: 0.5, ragged: 1, from: -0.5 }, // split from the roof down
  below: { x: 2.2, y: 0.5, ragged: 1, from: PIECES_Y - 0.5 },
  slash: { x: 3, y: 0.35, ragged: 0.2 }, // one upright cut
  shatter: { x: 1, y: 1, ragged: 2.6 }, // ice breaks into shards
  melt: { x: 1.7, y: 0.65, ragged: 1.9 }, // runs and drips
  beam: { x: 1, y: 1, ragged: 0.9 },
};

// What each kind of shot does to a wall: the shape of the hole, and the mark it leaves
// on what is still standing.
const IMPACTS = {
  ball: ['smash', 'crack'], mortar: ['smash', 'crack'], pinball: ['smash', 'crack'], star: ['smash', 'crack'], bombard: ['blast', 'scorch'],
  bomb: ['blast', 'scorch'], rocket: ['blast', 'scorch'], cracker: ['blast', 'scorch'], hopper: ['blast', 'scorch'], acorn: ['blast', 'crack'],
  arrow: ['pierce', 'hole'], quill: ['pierce', 'hole'], pixie: ['pierce', 'hole'], siegebolt: ['pierce', 'hole'], spike: ['pierce', 'hole'], bee: ['pierce', 'hole'],
  phoenix: ['pierce', 'scorch'], ashbird: ['blast', 'scorch'], boomerang: ['slash', 'gash'], saw: ['slash', 'gash'], anchor: ['above', 'crack'],
  storm: ['above', 'scorch'], comet: ['above', 'scorch'], meteor: ['above', 'scorch'], chain: ['shatter', 'scorch'],
  drill: ['below', 'crack'], worm: ['below', 'crack'],
  frost: ['shatter', 'frost'], roller: ['shatter', 'frost'],
  fire: ['melt', 'scorch'], ember: ['melt', 'scorch'], acid: ['melt', 'acid'], spore: ['melt', 'acid'], drip: ['melt', 'acid'],
  beam: ['beam', 'scorch'],
};
export const impactOf = (kind) => IMPACTS[kind] || ['blast', 'crack'];

/** A small fixed wobble per piece so breaks look ragged without being random. */
const wobble = (cell, k) => ((Math.imul(k + 1, 2654435761) ^ Math.imul(cell.c * 7 + cell.r * 13 + 1, 40503)) >>> 0) % 100 / 110;

/**
 * Makes the missing pieces match the health. New damage knocks out the pieces around
 * where (lx, ly) was struck, in the shape that kind of shot makes, but leaves one
 * upright from floor to ceiling for as long as there is anything else to take. A beam
 * slices along the row it shines on instead, and gets through once half the wall is
 * gone. Repairs fill the gaps with the most wall around them, and build a cut wall back
 * up from the floor.
 */
export function reshape(cell, lx = CELL_W / 2, ly = 0, kind = 'ball') {
  const want = missingPieces(cell);
  const [name] = impactOf(kind);
  const shape = SHAPES[name];
  const blade = name === 'beam';
  const bx = (lx / CELL_W) * PIECES_X - 0.5;
  const by = shape.from ?? (ly / CELL_H) * PIECES_Y - 0.5;
  const slice = clamp(Math.floor((ly / CELL_H) * PIECES_Y), 1, PIECES_Y - 2); // through the middle
  const through = blade && want >= PIECE_COUNT / 2;
  for (let have = brokenCount(cell); have < want; have++) {
    let best = -1;
    let score = Infinity;
    for (let k = 0; k < PIECE_COUNT; k++) {
      if (cell.broken >> k & 1) continue;
      const i = k % PIECES_X;
      const j = Math.floor(k / PIECES_X);
      let d = Math.hypot((i - bx) * shape.x, (j - by) * shape.y) + wobble(cell, k) * shape.ragged;
      // After the row itself, what is above the cut goes before what is under it.
      if (blade) d = j === slice ? Math.abs(i - bx) / PIECE_COUNT : d + PIECE_COUNT * (j < slice ? 1 : 2);
      if (!through) {
        const next = cell.broken | (1 << k);
        if (severed(next)) d += PIECE_COUNT * 8;
        else if (!blade && !upright(next)) d += PIECE_COUNT * 4;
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
    const reach = cut ? beside(footing(cell.broken)) | FLOOR_ROW : WHOLE;
    let best = -1;
    let score = -Infinity;
    for (let k = 0; k < PIECE_COUNT; k++) {
      if (!(cell.broken >> k & 1) || !(reach >> k & 1)) continue;
      const i = k % PIECES_X;
      const j = Math.floor(k / PIECES_X);
      let solid = wobble(cell, k) + (cut ? (PIECES_Y - j) * 10 : 0);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = i + dx;
        const y = j + dy;
        if (x < 0 || y < 0 || x >= PIECES_X || y >= PIECES_Y || !isBroken(cell, x, y)) solid += 1;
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
  cell.broken = ~footing(cell.broken) & WHOLE;
  const left = Math.round((cell.max * (PIECE_COUNT - brokenCount(cell))) / PIECE_COUNT);
  const lost = Math.max(0, cell.hp - left);
  cell.hp -= lost;
  return lost;
}

// The hero stands in the middle of the lower part of the room.
const SHELTER = [[2, 1], [3, 1], [2, 2], [3, 2], [2, 3], [3, 3], [2, 4], [3, 4]];

/** How much of the wall in front of a room's occupant is still there, 0 to 1. */
export const cover = (cell) => (cell.hp <= 0 ? 0 : SHELTER.filter(([i, j]) => !isBroken(cell, i, j)).length / SHELTER.length);
