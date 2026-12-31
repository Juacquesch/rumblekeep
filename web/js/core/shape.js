// The shape of a castle: which rooms it has, and where another may go.
//
// A room is { c, r, w }: its column, its floor (0 is the ground) and how well it is
// walled. Columns are counted from the back and may be any whole number, so that a
// keep can be widened at either end without renumbering what is already there.
//
// The ground floor is one unbroken run, the base. A column of the base may stand
// three rooms high at either end of it and one higher for each step inwards, up to
// six. Outside the base there is room for just one thing: a single room hanging off
// each side of the second floor.

export const MIN_BASE = 2;
export const MAX_BASE = 8;
export const MAX_FLOORS = 6;
export const MIN_ROOMS = 4;
export const MAX_ROOMS = 38; // a base of eight, built as high as it goes
export const MAX_CREW = 10;

export const spotKey = (c, r) => `${c},${r}`;
export const roomAt = (rooms, c, r) => rooms.find((x) => x.c === c && x.r === r);

/** The ground floor: its first and last columns, and how many rooms wide it is. */
export function baseOf(rooms) {
  let from = Infinity;
  let to = -Infinity;
  for (const x of rooms) {
    if (x.r !== 0) continue;
    from = Math.min(from, x.c);
    to = Math.max(to, x.c);
  }
  return from <= to ? { from, to, width: to - from + 1 } : { from: 0, to: -1, width: 0 };
}

/** How many floors a column of this base may reach. */
export const columnLimit = (c, from, to) => Math.min(MAX_FLOORS, 3 + Math.min(c - from, to - c));

/** Whether a room at this spot obeys the rules, given the rooms there are. */
function fits(set, { from, to }, c, r) {
  if (r === 0) return c >= from && c <= to;
  if (c >= from && c <= to) return r < columnLimit(c, from, to) && set.has(spotKey(c, r - 1));
  return r === 1 && ((c === from - 1 && set.has(spotKey(from, 1))) || (c === to + 1 && set.has(spotKey(to, 1))));
}

export function isLegal(rooms) {
  if (rooms.length < MIN_ROOMS || rooms.length > MAX_ROOMS) return false;
  if (!rooms.every((x) => Number.isInteger(x.c) && Number.isInteger(x.r) && x.r >= 0)) return false;
  const set = new Set(rooms.map((x) => spotKey(x.c, x.r)));
  if (set.size !== rooms.length) return false;
  const base = baseOf(rooms);
  if (base.width < MIN_BASE || base.width > MAX_BASE) return false;
  if (rooms.filter((x) => x.r === 0).length !== base.width) return false;
  return rooms.every((x) => fits(set, base, x.c, x.r));
}

/** Every empty spot where a room could be built next. */
export function buildSpots(rooms) {
  const { from, to } = baseOf(rooms);
  const taken = new Set(rooms.map((x) => spotKey(x.c, x.r)));
  const tries = [{ c: from - 1, r: 0 }, { c: to + 1, r: 0 }, { c: from - 1, r: 1 }, { c: to + 1, r: 1 }];
  for (let c = from; c <= to; c++) {
    let r = 1;
    while (taken.has(spotKey(c, r))) r++;
    tries.push({ c, r });
  }
  return tries.filter((s) => !taken.has(spotKey(s.c, s.r)) && isLegal([...rooms, s]));
}

export const canBuild = (rooms, c, r) => buildSpots(rooms).some((s) => s.c === c && s.r === r);

/** A room can come down only if what is left still obeys the rules. */
export const canDemolish = (rooms, c, r) => !!roomAt(rooms, c, r)
  && isLegal(rooms.filter((x) => x.c !== c || x.r !== r));

/**
 * The base columns that wear a tower top: the two ends, and the middle one (or two)
 * once it rises above the column beside it.
 */
export function towerColumns(rooms) {
  const { from, to, width } = baseOf(rooms);
  const tall = (c) => rooms.filter((x) => x.c === c).length;
  const out = new Set([from, to]);
  const low = from + Math.floor((width - 1) / 2);
  const high = from + Math.ceil((width - 1) / 2);
  if (tall(low) > tall(low - 1)) out.add(low);
  if (tall(high) > tall(high + 1)) out.add(high);
  return out;
}

/** A plain rectangle of rooms. */
export function block(wide, high, w = 1) {
  const rooms = [];
  for (let r = 0; r < high; r++) {
    for (let c = 0; c < wide; c++) rooms.push({ c, r, w });
  }
  return rooms;
}

/**
 * Makes a list of rooms obey the rules, leaving out whatever does not. A keep with
 * too little left becomes the smallest one there is.
 */
export function legalise(list) {
  const seen = new Set();
  const rooms = [];
  for (const x of Array.isArray(list) ? list.slice(0, 100) : []) {
    if (!x || !Number.isInteger(x.c) || !Number.isInteger(x.r) || Math.abs(x.c) > 1000) continue;
    if (x.r < 0 || x.r >= MAX_FLOORS || seen.has(spotKey(x.c, x.r))) continue;
    seen.add(spotKey(x.c, x.r));
    rooms.push({ c: x.c, r: x.r, w: x.w });
  }
  // The longest unbroken stretch of ground rooms is the base.
  let best = [];
  let run = [];
  for (const room of rooms.filter((x) => x.r === 0).sort((a, b) => a.c - b.c)) {
    run = run.length && room.c === run[run.length - 1].c + 1 ? [...run, room] : [room];
    if (run.length > best.length) best = run;
  }
  const kept = best.slice(0, MAX_BASE);
  if (kept.length < MIN_BASE) return block(2, 2);
  const base = { from: kept[0].c, to: kept[kept.length - 1].c };
  const set = new Set(kept.map((x) => spotKey(x.c, 0)));
  const outside = (x) => (x.c < base.from || x.c > base.to ? 1 : 0);
  // Floor by floor, and what stands on the base before what hangs off it.
  for (const room of rooms.filter((x) => x.r > 0).sort((a, b) => a.r - b.r || outside(a) - outside(b))) {
    if (!fits(set, base, room.c, room.r)) continue;
    set.add(spotKey(room.c, room.r));
    kept.push(room);
  }
  // In the order they were given, so that a good list comes back unchanged.
  return kept.length >= MIN_ROOMS ? rooms.filter((x) => kept.includes(x)) : block(2, 2);
}

/** Heroes a keep holds: three, then one more for every three rooms past six. */
export const crewLimit = (rooms) => Math.max(3, Math.min(MAX_CREW, 3 + Math.floor((rooms - 6) / 3)));

/** The number of rooms that brings the next hero, or null when the crew is as big as it gets. */
export const nextCrewAt = (rooms) => (crewLimit(rooms) >= MAX_CREW ? null : 9 + 3 * (crewLimit(rooms) - 3));

/** Foundations can be put to use as the keep grows: at 6, 12 and 18 rooms. */
export const BEAM_ROOMS = [6, 12, 18];
export const beamLimit = (rooms) => BEAM_ROOMS.filter((n) => rooms >= n).length;
