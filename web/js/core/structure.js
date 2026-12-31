// What holds a room up.
//
// A room is grounded when it stands on a solid column all the way down, or on a
// foundation laid under it. A room that has lost that can still hang from a grounded
// room right beside it. With neither, it caves in. A room whose wall is cut right
// through still stands as a stump, but holds nothing up.

import { isCut } from './walls.js';

/** Whether others can rest on this room, or hang from it. */
export const holds = (cell) => cell.hp > 0 && !isCut(cell);

/** Which standing rooms have their own way down to the ground, by cell index. */
export function grounded(castle) {
  const { cells, cols } = castle;
  const out = [];
  // Rooms are stored floor by floor from the bottom, so the one below is already known.
  cells.forEach((cell, i) => {
    out.push(cell.hp > 0 && (cell.r === 0 || !!cell.beam || (out[i - cols] && holds(cells[i - cols]))));
  });
  return out;
}

/** Standing rooms that nothing holds up any more. */
export function unsupported(castle) {
  const firm = grounded(castle);
  return castle.cells
    .map((cell, i) => (cell.hp > 0 && !firm[i]
      && !(cell.c > 0 && firm[i - 1] && holds(castle.cells[i - 1]))
      && !(cell.c < castle.cols - 1 && firm[i + 1] && holds(castle.cells[i + 1])) ? i : -1))
    .filter((i) => i >= 0);
}

/** Whether a room has a floor to be on: the ground, a foundation, or a room below it. */
export const hasFloor = (castle, index) => {
  const cell = castle.cells[index];
  return cell.r === 0 || !!cell.beam || holds(castle.cells[index - castle.cols]);
};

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
