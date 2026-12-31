// Creator mode's test bench: castles set exactly as wanted, within the rules a real keep
// obeys, and the same shot thrown again with its hero at other levels. No profile is
// ever touched here.
import {
  sanitizeLoadout, fitCrew, fitBeams, fitPerks, fitMounts, perkSlots, MAX_CASTLE_LEVEL,
} from './castle.js';
import {
  block, roomAt, baseOf, legalise, canBuild, canDemolish, crewLimit, beamLimit, MIN_ROOMS,
} from './shape.js';
import { clampWall } from './walls.js';
import { HEROES, HERO_BY_ID, MAX_HERO_LEVEL, heroToughness } from './data/heroes.js';
import { PERKS, PERK_BY_ID, MAX_PERK_LEVEL } from './data/perks.js';
import { wheelStats } from './data/wheels.js';
import { CHAR_HP, MAX_FOUNDATIONS, clamp } from './config.js';
import { fire, resolveAll } from './battle.js';

export const castleLevelFor = (rooms) => clamp(rooms.length - MIN_ROOMS + 1, 1, MAX_CASTLE_LEVEL);
const heroLevel = (v) => clamp(Math.round(Number(v)) || 1, 1, MAX_HERO_LEVEL);
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Brings a spec back within the rules after any change. Works on it in place. */
export function fitSpec(spec) {
  spec.name = String(spec.name || 'Castle').replace(/[<>\u0000-\u001f]/g, '').slice(0, 20) || 'Castle';
  spec.rooms = legalise(spec.rooms).map((x) => ({ c: x.c, r: x.r, w: clampWall(x.w) }));
  spec.crew = fitCrew(spec.crew, spec.rooms);
  if (!spec.crew.length) spec.crew = fitCrew([{ type: 'cannoneer' }], spec.rooms);
  spec.beams = fitBeams(spec.beams, spec.rooms, MAX_FOUNDATIONS);
  const wanted = spec.perks && typeof spec.perks === 'object' ? spec.perks : {};
  const ids = fitPerks(Object.keys(wanted).filter((id) => wanted[id] > 0), wanted, castleLevelFor(spec.rooms));
  spec.perks = Object.fromEntries(ids.map((id) => [id, clamp(Math.round(wanted[id]), 1, MAX_PERK_LEVEL)]));
  spec.mounts = fitMounts(spec.mounts, ids, spec.rooms);
  const wheels = wheelStats(spec.wheels?.id, spec.wheels?.level);
  spec.wheels = { id: wheels.id, level: wheels.level };
  spec.paint = String(spec.paint || 'classic').slice(0, 20);
  spec.banner = String(spec.banner || 'lion').slice(0, 20);
  return spec;
}

/** A spec of its own from a loadout (the real keep) or another spec. */
export function specFrom(source, name) {
  const s = clone(source && typeof source === 'object' ? source : {});
  return fitSpec({
    name: name || s.name,
    rooms: s.rooms || block(3, 2),
    beams: s.beams || [],
    perks: s.perks || {},
    mounts: s.mounts || {},
    wheels: s.wheels,
    crew: s.crew || [],
    paint: s.paint,
    banner: s.banner,
  });
}

/** What a battle is built from. */
export const toLoadout = (spec) => sanitizeLoadout({ ...spec, castleLevel: castleLevelFor(spec.rooms) });

/** Heroes for any places that have opened up, at the level of the last one in the crew. */
function fillCrew(spec) {
  const have = new Set(spec.crew.map((m) => m.type));
  const level = spec.crew.length ? spec.crew[spec.crew.length - 1].level : 1;
  const spare = Math.max(0, crewLimit(spec.rooms.length) - spec.crew.length);
  const extra = HEROES.filter((h) => !have.has(h.id)).slice(0, spare).map((h) => ({ type: h.id, level }));
  spec.crew = fitCrew([...spec.crew, ...extra], spec.rooms);
}

/** Adds a room, walled like the one it is built against. A new hero place is filled. */
export function buildRoom(spec, c, r) {
  if (!canBuild(spec.rooms, c, r)) return false;
  const near = roomAt(spec.rooms, c, r - 1) || roomAt(spec.rooms, c - 1, r) || roomAt(spec.rooms, c + 1, r);
  const places = crewLimit(spec.rooms.length);
  spec.rooms.push({ c, r, w: near ? near.w : 1 });
  if (crewLimit(spec.rooms.length) > places) fillCrew(spec);
  fitSpec(spec);
  return true;
}

export function tearDown(spec, c, r) {
  if (!canDemolish(spec.rooms, c, r)) return false;
  spec.rooms = spec.rooms.filter((x) => x.c !== c || x.r !== r);
  fitSpec(spec);
  return true;
}

export function setWall(spec, c, r, w) {
  const room = roomAt(spec.rooms, c, r);
  if (room) room.w = clampWall(w);
}

export const setAllWalls = (spec, w) => spec.rooms.forEach((room) => { room.w = clampWall(w); });

export const memberAt = (spec, c, r) => spec.crew.find((m) => m.col === c && m.row === r);

/**
 * Puts a hero in a room. One who is already aboard moves there, swapping places with
 * whoever had it; otherwise the newcomer takes over the room's hero, or an open place.
 */
export function placeHero(spec, type, c, r) {
  if (!HERO_BY_ID[type] || !roomAt(spec.rooms, c, r)) return false;
  const moving = spec.crew.find((m) => m.type === type);
  const there = memberAt(spec, c, r);
  if (moving) {
    if (there && there !== moving) Object.assign(there, { col: moving.col, row: moving.row });
    Object.assign(moving, { col: c, row: r });
  } else if (there) {
    there.type = type;
  } else if (spec.crew.length < crewLimit(spec.rooms.length)) {
    spec.crew.push({ type, level: spec.crew.length ? spec.crew[spec.crew.length - 1].level : 1, col: c, row: r });
  } else {
    return false;
  }
  return true;
}

/** A keep never goes without a hero, so the last one stays. */
export function removeHero(spec, type) {
  if (spec.crew.length < 2) return false;
  spec.crew = spec.crew.filter((m) => m.type !== type);
  return true;
}

export function setHeroLevel(spec, type, level) {
  const member = spec.crew.find((m) => m.type === type);
  if (member) member.level = heroLevel(level);
}

export const setAllHeroLevels = (spec, level) => spec.crew.forEach((m) => { m.level = heroLevel(level); });

/** Lays or lifts the foundation under a room. With all in use, the oldest one moves. */
export function toggleBeam(spec, c, r) {
  const at = spec.beams.findIndex((b) => b.col === c && b.row === r);
  if (at >= 0) {
    spec.beams.splice(at, 1);
    return true;
  }
  const most = beamLimit(spec.rooms.length);
  if (!most || r < 1 || !roomAt(spec.rooms, c, r)) return false;
  while (spec.beams.length >= most) spec.beams.shift();
  spec.beams.push({ col: c, row: r });
  return true;
}

/** Perk places taken and open, per side. */
export function perkUse(spec) {
  const slots = perkSlots(castleLevelFor(spec.rooms));
  const used = { offense: 0, defense: 0 };
  for (const id of Object.keys(spec.perks)) used[PERK_BY_ID[id].side]++;
  return { slots, used };
}

/** Level 0 takes a perk off. False when its side has no place left for another. */
export function setPerk(spec, id, level) {
  const perk = PERKS.find((p) => p.id === id);
  if (!perk) return false;
  const value = clamp(Math.round(Number(level)) || 0, 0, MAX_PERK_LEVEL);
  if (!value) {
    delete spec.perks[id];
    delete spec.mounts[id];
  } else {
    if (!spec.perks[id]) {
      const { slots, used } = perkUse(spec);
      if (used[perk.side] >= slots[perk.side]) return false;
    }
    spec.perks[id] = value;
  }
  fitSpec(spec);
  return true;
}

export function mountPerk(spec, id, c) {
  const { from, to } = baseOf(spec.rooms);
  if (spec.perks[id] && c >= from && c <= to) spec.mounts[id] = c;
}

export function setWheels(spec, id, level) {
  const wheels = wheelStats(id, level);
  spec.wheels = { id: wheels.id, level: wheels.level };
}

// ---- The bench as a whole, as it is saved ----

export const SETUP_DEFAULT = { foe: 'still', world: 'random', wind: null, rings: true, events: false, fury: false, numbers: true };
const MAX_SAVED = 60;

export function newBench(real) {
  return {
    v: 1,
    mine: specFrom(real, 'You'),
    foe: specFrom({ ...real, paint: 'classic', banner: 'wolf' }, 'Opponent'),
    saved: [],
    setup: { ...SETUP_DEFAULT },
  };
}

/** Whatever was read from disk, made whole. `real` fills in anything that is missing. */
export function repairBench(raw, real) {
  const fresh = newBench(real);
  if (!raw || typeof raw !== 'object') return fresh;
  const setup = { ...SETUP_DEFAULT, ...(raw.setup && typeof raw.setup === 'object' ? raw.setup : {}) };
  if (!['still', 'computer', 'you'].includes(setup.foe)) setup.foe = 'still';
  if (!Number.isFinite(setup.wind)) setup.wind = null;
  return {
    v: 1,
    mine: raw.mine?.rooms ? specFrom(raw.mine, 'You') : fresh.mine,
    foe: raw.foe?.rooms ? specFrom(raw.foe, 'Opponent') : fresh.foe,
    saved: (Array.isArray(raw.saved) ? raw.saved : [])
      .filter((s) => s?.spec?.rooms)
      .slice(0, MAX_SAVED)
      .map((s) => ({ name: String(s.name || 'Setup').slice(0, 30), spec: specFrom(s.spec) })),
    setup,
  };
}

/** Stores a setup under a name, replacing one of the same name. */
export function keepSetup(bench, name, spec) {
  const label = String(name || '').trim().slice(0, 30);
  if (!label) return false;
  const entry = { name: label, spec: specFrom(spec) };
  const at = bench.saved.findIndex((s) => s.name === label);
  if (at >= 0) bench.saved[at] = entry;
  else if (bench.saved.length >= MAX_SAVED) return false;
  else bench.saved.push(entry);
  return true;
}

// ---- Measuring a shot ----

/** What a shot by `side` changed between two states. */
export function tallyShot(before, after, side) {
  const out = {
    roomDamage: 0, roomsBroken: 0, roomsAlight: 0, heroDamage: 0, heroesDown: 0, heroesAlight: 0,
    gearDamage: 0, perksBroken: 0, selfDamage: 0, repaired: 0,
  };
  const [mine, theirs] = [side, 1 - side].map((i) => ({ a: before.sides[i], b: after.sides[i] }));
  theirs.a.castle.cells.forEach((cell, i) => {
    const now = theirs.b.castle.cells[i];
    out.roomDamage += Math.max(0, cell.hp - now.hp);
    if (cell.hp > 0 && now.hp <= 0) out.roomsBroken++;
    if (now.hp > 0 && now.burn > 0) out.roomsAlight++;
  });
  theirs.a.crew.forEach((hero, i) => {
    const now = theirs.b.crew[i];
    out.heroDamage += Math.max(0, hero.hp - now.hp);
    if (hero.alive && !now.alive) out.heroesDown++;
    if (now.alive && now.burn > 0) out.heroesAlight++;
  });
  theirs.a.castle.mounts.forEach((mount, i) => {
    const now = theirs.b.castle.mounts[i];
    out.gearDamage += Math.max(0, mount.hp - now.hp);
    if (mount.hp > 0 && now.hp <= 0) out.perksBroken++;
  });
  for (const [list, now] of [[mine.a.castle.cells, mine.b.castle.cells], [mine.a.crew, mine.b.crew]]) {
    list.forEach((x, i) => {
      out.selfDamage += Math.max(0, x.hp - now[i].hp);
      out.repaired += Math.max(0, now[i].hp - x.hp);
    });
  }
  for (const key of ['roomDamage', 'heroDamage', 'gearDamage', 'selfDamage', 'repaired']) out[key] = Math.round(out[key]);
  return out;
}

/**
 * Plays `move` on a copy of the state it was made in, with the shooter at `level`
 * (as they are when none is given). Returns the figures and the state afterwards.
 */
export function measureShot(pre, move, level) {
  const state = structuredClone(pre);
  delete state.openingEvents;
  const side = state.active;
  const member = state.sides[side].crew[move.crew];
  if (!member) return null;
  if (level && level !== member.level) {
    const share = member.hp / member.max;
    member.level = heroLevel(level);
    member.max = Math.round(CHAR_HP * heroToughness(member.level));
    member.hp = Math.max(1, Math.round(member.max * share));
  }
  // The untouched copy to compare against has the hero at the same level.
  const before = structuredClone(state);
  state.simulate = true;
  if (!fire(state, move, []).ok) return null;
  resolveAll(state);
  return { ...tallyShot(before, state, side), level: member.level, state };
}
