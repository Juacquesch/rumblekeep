// The turn-based match. All state is plain data so it can be cloned, saved and sent
// to a friend. Screens call drive(), fire(), skip() and step(), and react to events.
import {
  DT, MAX_ROUNDS, SUDDEN_DEATH_ROUND, OMEN_ROUNDS, FURY_MAX, WORLD_W, CELL_W, clamp,
} from './config.js';
import { makeRng, next, range, int, chance, pick } from './rng.js';
import { loadGear, launchGear, loadedGear, gearThrow, GEAR_SHOTS, GEAR_GUARDS } from './gear.js';
import { generateMap } from './mapgen.js';
import { baseOf } from './shape.js';
import { BIOME_BY_ID } from './data/biomes.js';
import { HERO_BY_ID, heroPower } from './data/heroes.js';
import { heightAt, carve, mound, fill } from './terrain.js';
import {
  sanitizeLoadout, buildCastle, buildCrew, settle, driveCastle, heroPos, cellCentre,
  castleHealth, inLiquid, castleWidth,
} from './castle.js';
import { newTally, damageCell, damageHero, settleCastle, mendCell } from './damage.js';
import { makeProjectile, stepProjectile, stepDelayed, tickHazards } from './projectiles.js';
import { flightOf, fly, touchGround, rollStep, burrowStep, hatches, glide, splits, unfly, LANTERN_SETTLE, PUFF_SOONEST } from './flight.js';
import { refreshRings, offerSigils, syncSigils, clearSpent } from './rings.js';
import { cleanMode } from './data/modes.js';
import { standing, noHealing, poolOf } from './verdict.js';

export const OMENS = {
  meteors: { name: 'Meteor Shower', desc: 'Burning rocks fall across the field.' },
  gale: { name: 'Great Gale', desc: 'The wind roars for two turns each.' },
  lowmoon: { name: 'Low Moon', desc: 'Everything flies lighter for two turns each.' },
  fog: { name: 'Witching Fog', desc: 'Aim lines shrink for two turns each.' },
  blessing: { name: 'Royal Blessing', desc: 'Heroes and rooms recover a little.' },
  quake: { name: 'Deep Tremor', desc: 'The ground heaves and cracks.' },
  drake: { name: 'Treasure Drake', desc: 'A hoard-laden drake crosses the sky. Hit it!' },
};
const OMEN_LENGTH = 4;

/** Sudden death, omens and drifting balloons: the things a test may want out of the way. */
export const worldEvents = (state) => !state.rules || state.rules.events;
export const suddenDeath = (state) => worldEvents(state) && state.round >= SUDDEN_DEATH_ROUND;

export const omenActive = (state, id) => !!state.omen && state.omen.id === id && state.round < state.omen.until;

/** The stretch of sky over the middle ground, where rings and balloons turn up. */
function fieldRegion(state) {
  const a = state.sides[0].castle.x;
  const b = state.sides[1].castle.x;
  const lo = Math.min(a, b) + (Math.abs(b - a)) * 0.2;
  const hi = Math.max(a, b) - (Math.abs(b - a)) * 0.2;
  return { lo, hi };
}

function makeBalloon(state, kind) {
  const { lo, hi } = fieldRegion(state);
  const rich = kind === 'drake' ? 4 : 1;
  const loot = {
    coins: int(state.rng, 30, 70) * rich,
    wood: int(state.rng, 15, 40) * rich,
    stone: int(state.rng, 10, 30) * rich,
    diamonds: kind === 'drake' ? int(state.rng, 2, 4) : (chance(state.rng, 0.12) ? 1 : 0),
  };
  return {
    id: state.nextId++,
    kind,
    r: kind === 'drake' ? 40 : 26,
    x: range(state.rng, lo, hi),
    y: range(state.rng, 260, 520),
    dx: range(state.rng, 40, 80) * (next(state.rng) < 0.5 ? -1 : 1),
    loot,
  };
}

/**
 * `rules` is for the test bench only: no round limit, and buff rings, world events and
 * the wind set as asked. A real match passes none and plays by the full rules.
 */
export function createBattle({ seed, biomeId, sides, first, rules, mode }) {
  const loadouts = sides.map((s) => sanitizeLoadout(s.loadout));
  // Wide keeps get wide building plots.
  const map = generateMap(seed >>> 0, biomeId, loadouts.map((l) => (baseOf(l.rooms).width * CELL_W) / 2));
  const biome = BIOME_BY_ID[map.biomeId];
  const rng = makeRng((seed ^ 0x2545f491) >>> 0);
  const state = {
    v: 1,
    seed: seed >>> 0,
    rng,
    biomeId: map.biomeId,
    mode: cleanMode(mode),
    h: map.heights,
    base: map.heights.slice(), // the ground as it began; never changed
    liquidY: map.liquidY,
    obstacles: map.obstacles,
    fields: [], // power rings in the air
    pickups: [], // sigils on the ground
    owed: null, // the side due a sigil next, to even things up
    ringT: 0, // the clock the rings move by
    balloons: [],
    wind: 0,
    gravityMult: biome.gravity,
    round: 1,
    active: 0,
    phase: 'aim',
    resolveKind: null,
    resolveTime: 0,
    result: null,
    projectiles: [],
    delayed: [],
    hazards: [], // ticking acorns, toadstools and thunderclouds left on the field
    nextId: 1,
    omen: null,
    shot: null,
    simulate: false,
    sides: [],
  };
  if (rules) {
    state.rules = {
      endless: !!rules.endless,
      rings: rules.rings !== false,
      events: rules.events !== false,
      wind: Number.isFinite(rules.wind) ? Math.round(rules.wind) : null,
    };
  }
  for (let i = 0; i < 2; i++) {
    const loadout = loadouts[i];
    const castle = buildCastle(loadout, i, map.spawns[i]);
    settle(castle, state.h);
    state.sides.push({
      name: String(sides[i].name || loadout.name).replace(/[<>\u0000-\u001f]/g, '').slice(0, 20),
      isAI: !!sides[i].isAI,
      castle,
      crew: buildCrew(loadout, castle, i),
      fury: 0,
      turns: 0,
      loaded: [], // castle weapons waiting for the next throw
      tally: newTally(),
    });
    state.sides[i].pool = poolOf(state.sides[i]);
  }
  state.active = first === 0 || first === 1 ? first : int(rng, 0, 1);
  // Going second is a disadvantage, so that side starts with some Royal Fury banked.
  state.sides[1 - state.active].fury = 35;
  const events = [];
  startTurn(state, events);
  state.openingEvents = events;
  return state;
}

/** A wildfire climbs: once, into the room above, or along the floor where there is none. */
function spreadWildfire(state, side, events) {
  const { castle } = state.sides[side];
  const alight = castle.cells.map((cell, i) => (cell.wild && cell.burn > 0 ? i : -1)).filter((i) => i >= 0);
  for (const i of alight) {
    castle.cells[i].wild = 0;
    const col = i % castle.cols;
    const next = [i + castle.cols, col > 0 ? i - 1 : -1, col < castle.cols - 1 ? i + 1 : -1]
      .find((n) => castle.cells[n] && castle.cells[n].hp > 0 && !(castle.cells[n].burn > 0));
    if (next === undefined) continue;
    castle.cells[next].burn = 2;
    const p = cellCentre(castle, next);
    events.push({ type: 'text', x: p.x, y: p.y - 20, text: 'Spreads!', color: '#ff9d3c' });
  }
}

function burnAndRecover(state, side, events) {
  const s = state.sides[side];
  const { castle, crew } = s;
  const soften = 1 - 0.18 * (castle.perks.buckets || 0);
  if (castle.perks.buckets && (castle.cells.some((c) => c.burn > 0 || c.acid > 0) || crew.some((h) => h.alive && h.burn > 0))) {
    events.push({ type: 'gear', side, id: 'buckets' });
  }
  spreadWildfire(state, side, events);
  castle.cells.forEach((cell, i) => {
    if (cell.burn > 0) {
      cell.burn--;
      const p = cellCentre(castle, i);
      events.push({ type: 'burn', x: p.x, y: p.y });
      damageCell(state, side, i, 12 * soften, 1 - side, events, p, 'fire');
    }
  });
  crew.forEach((hero, i) => {
    if (hero.alive && hero.burn > 0) {
      hero.burn--;
      damageHero(state, side, i, 9 * soften, 1 - side, events);
    }
  });
  for (const cell of castle.cells) {
    if (cell.acid > 0) cell.acid--;
    if (cell.shieldFor > 0 && --cell.shieldFor === 0) cell.shield = 0;
  }

  const earth = castle.perks.groundworks || 0;
  if (earth && !castle.wheels.hover && fill(state.h, castle.x, castleWidth(castle) / 2 + 60, 8 + 5 * earth)) {
    settleCastle(state, side, side, events);
    events.push({ type: 'gear', side, id: 'groundworks' });
  }
  const repair = noHealing(state) ? 0 : castle.perks.crew || 0;
  if (repair) {
    let worst = null;
    let index = -1;
    castle.cells.forEach((cell, i) => {
      if (cell.hp > 0 && cell.hp < cell.max && (!worst || cell.max - cell.hp > worst.max - worst.hp)) {
        worst = cell;
        index = i;
      }
    });
    if (worst) {
      const amount = mendCell(worst, 7 * repair);
      const p = cellCentre(castle, index);
      events.push({ type: 'repair', x: p.x, y: p.y, side, amount });
      events.push({ type: 'gear', side, id: 'crew' });
    }
  }

  if (inLiquid(castle)) {
    const lava = BIOME_BY_ID[state.biomeId].liquid.type === 'lava';
    events.push({ type: 'text', x: castle.x, y: castle.y - 80, text: lava ? 'Scorching!' : 'Flooding!', color: lava ? '#ff9a3d' : '#9fd8ff' });
    for (let i = 0; i < castle.cols; i++) damageCell(state, side, i, lava ? 26 : 12, 1 - side, events);
  }
}

/** Pitch Cauldron: after a shot, the room it hurt most may go up in flames. */
function ignite(state, events) {
  const { side, rooms } = state.shot;
  const level = state.sides[side].castle.perks.pitch || 0;
  if (!level) return;
  const enemy = state.sides[1 - side].castle;
  const worst = Object.keys(rooms)
    .map(Number)
    .filter((i) => enemy.cells[i].hp > 0)
    .sort((a, b) => rooms[b] - rooms[a] || a - b)[0];
  if (worst === undefined || !chance(state.rng, 0.15 * level)) return;
  enemy.cells[worst].burn = Math.max(enemy.cells[worst].burn, 2);
  const p = cellCentre(enemy, worst);
  events.push({ type: 'gear', side, id: 'pitch' });
  events.push({ type: 'text', x: p.x, y: p.y - 30, text: 'Alight!', color: '#ff9a3d' });
}

function startOmen(state, events) {
  const options = Object.keys(OMENS).filter((id) => id !== (state.omen && state.omen.id));
  const id = pick(state.rng, options);
  state.omen = { id, until: state.round + OMEN_LENGTH };
  events.push({ type: 'omen', id });
  const { lo, hi } = fieldRegion(state);
  if (id === 'meteors') {
    const left = Math.min(state.sides[0].castle.x, state.sides[1].castle.x) - 120;
    const right = Math.max(state.sides[0].castle.x, state.sides[1].castle.x) + 120;
    for (let i = 0; i < 4; i++) {
      const spec = { kind: 'meteor', gravity: 0.5, wind: 0.2, dmg: 34, charDmg: 26, radius: 58, crater: 32, burn: 1 };
      const x = range(state.rng, left, right);
      const p = makeProjectile(state, -1, spec, x, -80 - i * 170, Math.PI / 2 + range(state.rng, -0.18, 0.18), 420);
      state.projectiles.push(p);
    }
    state.phase = 'resolve';
    state.resolveKind = 'omen';
    state.resolveTime = 0;
  } else if (id === 'blessing') {
    state.sides.forEach((s, side) => {
      for (const hero of s.crew) {
        if (!hero.alive) continue;
        const gain = Math.min(20, hero.max - hero.hp);
        hero.hp += gain;
        const p = heroPos(s.castle, hero);
        if (gain) events.push({ type: 'heal', x: p.x, y: p.y, amount: gain, side });
      }
      for (const cell of s.castle.cells) if (cell.hp > 0) mendCell(cell, 15);
    });
  } else if (id === 'quake') {
    for (let i = 0; i < 7; i++) {
      const x = range(state.rng, lo - 160, hi + 160);
      if (next(state.rng) < 0.5) carve(state.h, x, heightAt(state.h, x), range(state.rng, 30, 55), state.base);
      else mound(state.h, x, range(state.rng, 40, 80), range(state.rng, 28, 60));
      events.push({ type: 'terrain', x, y: heightAt(state.h, x), radius: 40 });
    }
    settleCastle(state, 0, -1, events);
    settleCastle(state, 1, -1, events);
  } else if (id === 'drake') {
    state.balloons.push(makeBalloon(state, 'drake'));
  }
}

function startTurn(state, events) {
  const side = state.active;
  const me = state.sides[side];
  const biome = BIOME_BY_ID[state.biomeId];
  me.turns++;

  if (!state.rules || state.rules.rings) {
    refreshRings(state);
    offerSigils(state, side, events);
    syncSigils(state, events);
  }
  if (state.round > 1) {
    for (const b of state.balloons) b.x += b.dx;
    state.balloons = state.balloons.filter((b) => b.x > 100 && b.x < WORLD_W - 100);
  }
  if (worldEvents(state) && state.round > 2 && state.balloons.length === 0 && chance(state.rng, 0.22)) {
    state.balloons.push(makeBalloon(state, 'balloon'));
  }

  me.castle.driveLeft = me.castle.wheels.drive;
  events.push({ type: 'turn', side, round: state.round });
  burnAndRecover(state, side, events);
  if (tickHazards(state, side, events)) {
    settleCastle(state, 0, side, events);
    settleCastle(state, 1, side, events);
  }
  if (worldEvents(state) && state.round === SUDDEN_DEATH_ROUND) events.push({ type: 'sudden' });
  if (checkOver(state, events)) return;
  if (worldEvents(state) && OMEN_ROUNDS.includes(state.round)) startOmen(state, events);

  state.gravityMult = biome.gravity * (omenActive(state, 'lowmoon') ? 0.66 : 1);
  const wind = biome.windMax * (omenActive(state, 'gale') ? 1.9 : 1);
  state.wind = state.rules?.wind ?? Math.round(range(state.rng, -wind, wind));
  loadGear(state, side, events);
  if (state.phase !== 'resolve') checkOver(state, events);
}

const defeated = (s) => {
  if (!s.crew.some((h) => h.alive)) return 'heroes';
  if (castleHealth(s.castle) <= 0) return 'castle';
  return null;
};

function end(state, winner, reason, events) {
  state.phase = 'over';
  state.result = { winner, reason, rounds: state.round, standing: standing(state) };
  state.projectiles = [];
  state.delayed = [];
  state.hazards = [];
  events.push({ type: 'over', winner, reason });
}

function checkOver(state, events) {
  if (state.phase === 'over') return true;
  const a = defeated(state.sides[0]);
  const b = defeated(state.sides[1]);
  if (!a && !b) return false;
  if (a && b) end(state, null, 'both', events);
  else end(state, a ? 1 : 0, a || b, events);
  return true;
}

/** The rounds are spent: the mode's rule says who has it. */
const judge = (state, events) => end(state, standing(state).leader, 'rounds', events);

export const usableHeroes = (state, side) => state.sides[side].crew
  .map((h, i) => (h.alive && h.stun <= 0 ? i : -1))
  .filter((i) => i >= 0);

/**
 * The hero to start a battle on: of those who can throw, the one thrown with most often
 * (`uses` counts throws by hero type), settled by lot between equals. -1 if nobody can.
 */
export function favouriteCrew(state, side, uses, random = Math.random) {
  const ready = usableHeroes(state, side);
  const count = (i) => uses[state.sides[side].crew[i].type] || 0;
  const most = Math.max(...ready.map(count));
  const tied = ready.filter((i) => count(i) === most);
  return tied.length ? tied[Math.floor(random() * tied.length)] : -1;
}

/** A weathercock takes some of the wind out of its keep's shots. */
const windShare = (castle) => 1 - 0.15 * (castle.perks.vane || 0);

/** The exact numbers a hero will fire with right now, perks and boosts included. */
export function shotSpec(state, side, member, fury) {
  const def = HERO_BY_ID[member.type];
  const castle = state.sides[side].castle;
  const power = heroPower(member.level);
  const boost = power * (1 + 0.05 * (castle.perks.powder || 0)) * (suddenDeath(state) ? 1.3 : 1);
  const spec = { ...def.shot };
  spec.wind *= windShare(castle);
  spec.dmg *= boost;
  spec.charDmg *= boost;
  if (spec.repair) spec.repair *= power;
  if (spec.heal) spec.heal *= power;
  if (spec.shield) spec.shield *= power;
  if (fury) {
    spec.fury = true;
    spec.dmg *= 1.5;
    spec.charDmg *= 1.5;
    spec.radius *= 1.3;
    spec.crater = (spec.crater || 0) * 1.2;
    if (spec.count > 1) spec.count += 2; // a fuller volley for those who fire one
    if (spec.repair) spec.repair *= 1.8;
    if (spec.heal) spec.heal *= 1.8;
    if (spec.mound) spec.mound *= 1.3;
    if (spec.shove) spec.shove *= 1.5;
    if (spec.pitDepth) spec.pitDepth *= 1.35;
    if (spec.burn) spec.burn += 1;
    if (spec.corrode) spec.corrode += 1;
    if (spec.pierce) spec.pierce += 1;
    if (spec.bursts) spec.bursts += 2;
    if (spec.hops) spec.hops += 1;
    if (spec.shield) spec.shield *= 1.6;
    if (spec.haul) spec.haul *= 1.5;
    if (spec.fungus) spec.fungus += 1;
    if (spec.drain) spec.drain += 0.2;
    if (spec.tunnel) spec.tunnel *= 1.3;
    if (spec.harden) spec.harden += 1;
    if (spec.steal) spec.steal *= 1.5;
    if (spec.split) spec.split += 1;
  }
  // Poison in the blood: everything it does comes out at half strength.
  if (member.venom > 0) for (const key of ['dmg', 'charDmg', 'repair', 'heal', 'shield']) if (spec[key]) spec[key] *= 0.5;
  return spec;
}

export function muzzle(state, side, member, angle) {
  const castle = state.sides[side].castle;
  const p = heroPos(castle, member);
  // A beam comes straight out of the eyes.
  if (HERO_BY_ID[member.type].shot.kind === 'beam') return { x: p.x + 8 * castle.facing, y: p.y - 9 };
  return { x: p.x + Math.cos(angle) * 20, y: p.y - 4 + Math.sin(angle) * 20 };
}

/** How long a stretch of flight the aim line shows: smoke and fog shorten it. */
function sight(state, side, seconds) {
  const { perks } = state.sides[side].castle;
  const smoke = state.sides[1 - side].castle.perks.smoke || 0;
  const clear = seconds * (1 + 0.12 * (perks.watchtower || 0)) * (1 - 0.12 * smoke);
  return omenActive(state, 'fog') ? clear * 0.45 : clear;
}

/** Points along the first `seconds` of a flight, stopping at the ground. */
function trace(state, p, seconds) {
  const points = [{ x: p.x, y: p.y }];
  const steps = Math.round(seconds / DT);
  for (let i = 1; i <= steps; i++) {
    fly(state, p);
    if (p.y >= heightAt(state.h, p.x)) break;
    if (i % 4 === 0) points.push({ x: p.x, y: p.y });
  }
  return points;
}

const DOT_NEAR = 14; // between two aim dots at the softest pull, in world pixels
const DOT_FAR = 38; // and at the hardest
const DOTS_A_SECOND = 30; // a hero's `preview` seconds buy this many dots

/**
 * Dots laid along a flight, `gap` apart, until there are `count` or it has landed. They
 * go wherever the shot would: off a bounce, along the ground, under it, or level once an
 * egg has hatched.
 */
function dotted(state, p, gap, count, side, tunnel) {
  const dots = [];
  let next = gap / 2;
  let gone = 0;
  for (let i = 0; i < 4 / DT && dots.length < count; i++) {
    const { x, y } = p;
    if (p.rolling) {
      if (!rollStep(state.h, p)) break;
    } else if (p.burrow) {
      if (burrowStep(state, p, side, tunnel)) break;
    } else if (p.gliding) {
      glide(state, p, side);
    } else {
      fly(state, p);
      if (hatches(p)) Object.assign(p, { gliding: true, dir: Math.sign(p.vx) || 1 });
      else if (p.y >= heightAt(state.h, p.x) && !touchGround(state, p)) break;
    }
    // Where one shot becomes several, there is no one path left to show.
    if ((p.lit && p.fuse <= 0) || splits(p)) break;
    const length = Math.hypot(p.x - x, p.y - y);
    while (dots.length < count && next <= gone + length) {
      const u = (next - gone) / length;
      dots.push({ x: x + (p.x - x) * u, y: y + (p.y - y) * u });
      next += gap;
    }
    gone += length;
  }
  return dots;
}

/**
 * The aim line: dots along the start of the flight. How far apart they lie tells the
 * strength of the pull; how many there are depends on the hero and on smoke and fog.
 */
export function previewPath(state, crewIndex, angle, power, side = state.active) {
  const member = state.sides[side].crew[crewIndex];
  if (!member) return [];
  const castle = state.sides[side].castle;
  const def = HERO_BY_ID[member.type].shot;
  const spec = { ...def, wind: def.wind * windShare(castle) };
  const draw = clamp(power, 0.15, 1);
  // A beam reaches as far however hard it is drawn: the draw only holds it longer.
  const speed = spec.speed * (spec.kind === 'beam' ? 1 : draw);
  const origin = muzzle(state, side, member, angle);
  const gap = DOT_NEAR + ((draw - 0.15) / 0.85) * (DOT_FAR - DOT_NEAR);
  const count = Math.max(3, Math.round(sight(state, side, spec.preview) * DOTS_A_SECOND));
  return dotted(state, { ...flightOf(spec, origin.x, origin.y, angle, speed), foe: 1 - side }, gap, count, side, spec.tunnel);
}

const GEAR_SIGHT = 0.5; // seconds of a castle weapon's flight that are shown

/** The same for each loaded weapon, which will follow the throw at this angle. */
export function previewGear(state, angle, side = state.active) {
  return loadedGear(state, side).filter((id) => GEAR_SHOTS[id]).map((id) => {
    const { from, speed } = gearThrow(state, side, id);
    const p = flightOf({ gravity: GEAR_SHOTS[id].gravity, wind: 0 }, from.x, from.y, angle, speed);
    return { id, points: trace(state, p, sight(state, side, GEAR_SIGHT)) };
  });
}

export function drive(state, distance) {
  if (state.phase !== 'aim' || !Number.isFinite(distance)) return { moved: 0, blocked: null };
  const side = state.active;
  const result = driveCastle(
    state.sides[side].castle, state.sides[1 - side].castle, state.h, distance,
    BIOME_BY_ID[state.biomeId],
  );
  state.sides[side].tally.distance += Math.abs(result.moved);
  const events = [];
  if (result.moved) syncSigils(state, events);
  return { ...result, events };
}

export function fire(state, action, events = []) {
  if (state.phase !== 'aim') return { ok: false, error: 'Wait for the dust to settle.' };
  const side = state.active;
  const me = state.sides[side];
  const member = me.crew[action && action.crew];
  if (!member || !member.alive) return { ok: false, error: 'That hero cannot act.' };
  if (member.stun > 0) return { ok: false, error: 'That hero is frozen this turn.' };
  if (!Number.isFinite(action.angle) || !Number.isFinite(action.power)) {
    return { ok: false, error: 'Bad aim.' };
  }
  // The rings are where they were when the shooter let go.
  if (Number.isFinite(action.t) && action.t >= 0 && action.t < 1e7) state.ringT = action.t;
  const power = clamp(action.power, 0.15, 1);
  const fury = !!action.fury && me.fury >= FURY_MAX;
  const spec = shotSpec(state, side, member, fury);
  spec.draw = power; // how long a beam is held
  Object.assign(spec, { hero: member.type, level: member.level });
  const origin = muzzle(state, side, member, action.angle);
  const spread = (spec.spread || 0) * (Math.PI / 180);
  state.projectiles = [];
  for (let i = 0; i < spec.count; i++) {
    const angle = action.angle + (i - (spec.count - 1) / 2) * spread;
    const p = makeProjectile(state, side, spec, origin.x, origin.y, angle, spec.speed * power);
    p.hold = i * (spec.stream || 0); // a stream leaves one after another
    // The last of a barbed volley is the great one, which drives on through what the rest opened.
    if (spec.barb && i === spec.count - 1) {
      Object.assign(p, { dmg: p.dmg * spec.barb, charDmg: p.charDmg * spec.barb, radius: p.radius * 1.5, crater: p.crater * 1.5, size: p.size * 2.1, pierce: 2 });
      p.hold += 0.12;
    }
    // Twined ones are spaced round the same line, so that they cross and part as they go.
    if (spec.braid) Object.assign(p, { braid: spec.braid, phase: (i / spec.count) * Math.PI * 2 });
    // The computer says beforehand where its lantern is to strike, or its fish to puff up; a player says when.
    if ((spec.kind === 'lantern' || spec.puffs) && Number.isFinite(action.mark)) p.markX = action.mark;
    state.projectiles.push(p);
  }
  member.revealed = true;
  if (fury) {
    me.fury = 0;
    me.tally.furies++;
  }
  me.tally.shots++;
  me.tally.heroShots[member.type] = (me.tally.heroShots[member.type] || 0) + 1;
  state.shot = { side, crew: action.crew, angle: action.angle, power: action.power, damage: 0, kills: 0, rooms: {}, boons: [] };
  state.phase = 'resolve';
  state.resolveKind = 'shot';
  state.resolveTime = 0;
  events.push({ type: 'fire', side, x: origin.x, y: origin.y, hero: member.type, kind: spec.kind, fury });
  launchGear(state, side, action.angle, events);
  return { ok: true };
}

/** Brittle stone thaws, and faerie light dims, a step with every turn that passes. */
function fade(state) {
  for (const { castle, crew } of state.sides) {
    for (const cell of castle.cells) {
      if (cell.brittle > 0) cell.brittle--;
      if (cell.mark > 0) cell.mark--;
    }
    for (const hero of crew) if (hero.mark > 0) hero.mark--;
  }
}

function finishTurn(state, events) {
  const side = state.active;
  const me = state.sides[side];
  if (state.shot) {
    if (state.shot.damage > 0) me.tally.hits++;
    me.tally.biggestHit = Math.max(me.tally.biggestHit, Math.round(state.shot.damage));
  }
  for (const hero of me.crew) {
    if (hero.stun > 0) hero.stun--;
    if (hero.venom > 0) hero.venom--;
  }
  if (me.castle.rooted > 0) me.castle.rooted--;
  if (me.castle.frozen > 0) me.castle.frozen--;
  if (me.castle.iced > 0) me.castle.iced--;
  fade(state);
  // A guard holds for one turn of the other side's, used or not, and then stands down.
  for (const { key } of Object.values(GEAR_GUARDS)) state.sides[1 - side].castle[key] = 0;
  state.shot = null;
  if (checkOver(state, events)) return;
  if (state.round >= MAX_ROUNDS && !state.rules?.endless) {
    judge(state, events);
    return;
  }
  state.round++;
  state.active = 1 - side;
  state.phase = 'aim';
  startTurn(state, events);
}

function finishResolution(state, events) {
  const source = state.shot ? state.shot.side : -1;
  settleCastle(state, 0, source, events);
  settleCastle(state, 1, source, events);
  if (state.resolveKind === 'shot' && state.shot) ignite(state, events);
  if (state.simulate) {
    state.phase = 'done';
    return;
  }
  state.ringT += state.resolveTime;
  clearSpent(state);
  syncSigils(state, events);
  if (state.resolveKind === 'omen') {
    state.phase = 'aim';
    state.resolveKind = null;
    checkOver(state, events);
    return;
  }
  finishTurn(state, events);
}

/** Advances a shot in flight by one fixed time step. */
export function step(state, events) {
  if (state.phase !== 'resolve') return events;
  state.resolveTime += DT;
  for (const d of state.delayed) {
    d.t -= DT;
    if (d.t <= 0) stepDelayed(state, d, events);
  }
  state.delayed = state.delayed.filter((d) => d.t > 0);
  // Children appended during the loop are stepped in the same pass.
  for (let i = 0; i < state.projectiles.length; i++) {
    const p = state.projectiles[i];
    if (!p.dead) stepProjectile(state, p, events);
  }
  state.projectiles = state.projectiles.filter((p) => !p.dead);
  if (state.resolveTime > 16) {
    state.projectiles = [];
    state.delayed = [];
  }
  if (!state.projectiles.length && !state.delayed.length) finishResolution(state, events);
  return events;
}

/**
 * The practice range: after a shot (run with `simulate` on) the same side goes again.
 * Fires and acid left on the target still take their toll, so their worth can be seen.
 */
export function practiceAgain(state, events = []) {
  if (state.phase !== 'done') return events;
  state.ringT += state.resolveTime;
  state.resolveTime = 0;
  for (const ring of state.fields) ring.spent = false;
  burnAndRecover(state, 1, events);
  fade(state);
  tickHazards(state, 0, events); // acorns go off and clouds strike, as they would next turn
  tickHazards(state, 1, events); // and mushrooms creep, as on the target's own
  for (const hero of state.sides[1].crew) Object.assign(hero, { stun: 0, venom: 0 });
  state.active = 0;
  state.phase = 'aim';
  state.resolveKind = null;
  return events;
}

/** Runs a shot to completion without animation (tests and the AI). */
export function resolveAll(state, events = []) {
  let guard = 0;
  while (state.phase === 'resolve' && guard++ < 3000) step(state, events);
  return events;
}

export function skip(state, events = []) {
  if (state.phase !== 'aim') return { ok: false };
  state.shot = null;
  finishTurn(state, events);
  return { ok: true };
}

/** A shot in the air that a click or Space would still speak to, if there is one. */
export const waitingShot = (state) => state.projectiles.find((p) => !p.dead && p.markAt === undefined
  && (p.hovering || (p.puffs && p.markX === undefined && p.age > PUFF_SOONEST)));

/**
 * The word to a shot that waits for one: a sweeping lantern strikes from where it is,
 * a pufferfish puffs up. From a friend's screen it names shot `id` and the moment `at`
 * which it was said, in that shot's own time. True if heard.
 */
export function strikeNow(state, at, id) {
  let heard = false;
  for (const p of state.projectiles) {
    // The same word tells a pufferfish to puff up.
    if (p.puffs && !p.dead && p.markAt === undefined && (id === undefined || p.id === id)
      && (at !== undefined || p.age > PUFF_SOONEST)) {
      // Heard late: back along its arc to where it was when the word was given.
      while (at !== undefined && p.age > at + DT / 2) unfly(state, p);
      p.markAt = at ?? p.age;
      heard = true;
    }
    if (p.kind !== 'lantern' || p.dead || p.markAt !== undefined || (id !== undefined && p.id !== id)) continue;
    // Not while it is still on its way to the keep: the beam is only ever let off over it.
    if (at === undefined && (!p.hovering || (p.entry && p.held < LANTERN_SETTLE))) continue;
    p.markAt = at ?? p.held;
    heard = true;
  }
  return heard;
}

export function forfeit(state, side, events = []) {
  if (state.phase === 'over') return;
  end(state, 1 - side, 'forfeit', events);
}
