// What holds a room up.
//
// A room stands on walls that run unbroken to the ground, or on a foundation, which
// carries the rooms straight above it and nothing else. A room that has lost both can
// still lean on a walled room right beside it (and carry whatever stands on it). With
// none of these it crumbles. A room whose wall is cut right through still stands as a
// stump, but holds nothing up.
//
// A crumbled room loses its walls, not its floor: what was inside stays where it was,
// in plain view.

import { isCut } from './walls.js';

/** Whether others can rest on this room, or lean on it. */
export const holds = (cell) => cell.hp > 0 && !isCut(cell);

/**
 * How each room is held, by cell index: 'wall' for one on walls all the way down,
 * 'post' for one carried straight up from a foundation, 'side' for one leaning on the
 * room beside it, 'stacked' for one standing on such a leaner, or null for none.
 */
export function footholds(castle) {
  const { cells, cols } = castle;
  const out = cells.map(() => null);
  // Floor by floor from the bottom, so that what is below is always already known.
  for (let first = 0; first < cells.length; first += cols) {
    for (let i = first; i < first + cols; i++) {
      const cell = cells[i];
      if (!(cell.hp > 0)) continue;
      const on = first && holds(cells[i - cols]) ? out[i - cols] : null;
      if (!first || on === 'wall') out[i] = 'wall';
      else if (cell.beam || on === 'post') out[i] = 'post';
      else if (on) out[i] = 'stacked';
    }
    // Only a wall that reaches the ground can be leaned on.
    const firm = (i) => out[i] === 'wall' && holds(cells[i]);
    for (let i = first; i < first + cols; i++) {
      if (!(cells[i].hp > 0) || out[i]) continue;
      const c = i - first;
      if ((c > 0 && firm(i - 1)) || (c < cols - 1 && firm(i + 1))) out[i] = 'side';
    }
  }
  return out;
}

/** Standing rooms that nothing holds up any more. */
export function unsupported(castle) {
  const held = footholds(castle);
  return castle.cells.map((cell, i) => (cell.hp > 0 && !held[i] ? i : -1)).filter((i) => i >= 0);
}

/** Whether a room would hold if it stood (a fallen one can only be rebuilt where it would). */
export function canStand(castle, index) {
  const cell = castle.cells[index];
  if (cell.void) return false;
  const { hp } = cell;
  cell.hp = hp > 0 ? hp : 1;
  const held = !unsupported(castle).includes(index);
  cell.hp = hp;
  return held;
}
