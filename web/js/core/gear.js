// The contraptions under a keep. A weapon among them loads every few turns and then
// goes off with its owner's throw: a shooting one along the same aim, so that the
// player lays both at once. What it looses is a real projectile, which walls, hills,
// wards and gargoyles can stop like any other.
import { GRAVITY } from './config.js';
import { mountPos, cellCentre, castleWidth, castleHeight } from './castle.js';
import { heightAt } from './terrain.js';
import { pick, chance } from './rng.js';

export const GEAR_SHOTS = {
  ballista: {
    kind: 'siegebolt', every: 3, gravity: 0.9, radius: 0, crater: 0,
    dmg: (level) => 12 + 6 * level,
    charDmg: (level) => 12 + 6 * level,
  },
  mortar: {
    kind: 'bombard', every: 4, gravity: 1, radius: 46, crater: 14,
    dmg: (level) => 16 + 6 * level,
    charDmg: (level) => 10 + 4 * level,
  },
};

/** Gear that works its mischief without loosing anything you could stop. */
export const GEAR_WORKS = {
  sapper: { every: 3, depth: (level) => 10 + 4 * level, dmg: (level) => 4 + 3 * level },
  stormrod: { every: 4, dmg: (level) => 12 + 5 * level, charDmg: (level) => 8 + 3 * level },
};

const ALL = { ...GEAR_SHOTS, ...GEAR_WORKS };
/** A weapon's throw is this much stronger than the least that would reach: always enough. */
const REACH = 1.12;
const LAG = 0.3; // seconds after the hero that a weapon follows

/** How many of the owner's turns until this gear next loads: 0 means this one. */
export function turnsToShot(id, turns) {
  const { every } = ALL[id];
  return (every - (turns % every)) % every;
}

/** At the start of a turn whatever is due is loaded, and stays so until a throw is made. */
export function loadGear(state, side, events) {
  const me = state.sides[side];
  for (const id of Object.keys(ALL)) {
    if (!me.castle.perks[id] || me.loaded.includes(id) || turnsToShot(id, me.turns) !== 0) continue;
    me.loaded.push(id);
    events.push({ type: 'gearready', side, id });
  }
}

/** What will go off with this side's next throw. Gear broken since it loaded will not. */
export const loadedGear = (state, side) => state.sides[side].loaded.filter((id) => state.sides[side].castle.perks[id]);

const gearPos = (castle, id) => {
  const mount = castle.mounts.find((m) => m.id === id);
  return mount ? mountPos(castle, mount) : { x: castle.x, y: castle.y - 20 };
};

/**
 * Where a weapon shoots from and how hard: hard enough to reach the middle of the
 * enemy keep from here, however far off it stands. The angle is the thrower's.
 */
export function gearThrow(state, side, id) {
  const from = gearPos(state.sides[side].castle, id);
  const enemy = state.sides[1 - side].castle;
  const across = Math.abs(enemy.x - from.x);
  const up = from.y - (enemy.y - castleHeight(enemy) / 2);
  const fall = GRAVITY * state.gravityMult * GEAR_SHOTS[id].gravity;
  return { from, speed: REACH * Math.sqrt(fall * Math.max(0, up + Math.hypot(across, up))) };
}

/** The sapper and the storm rod pick their own mark: what they do arrives a moment later. */
function work(state, side, id, events) {
  const me = state.sides[side];
  const enemy = state.sides[1 - side].castle;
  const gear = GEAR_WORKS[id];
  const level = me.castle.perks[id];
  const standing = enemy.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.hp > 0);
  if (!standing.length) return;
  let x;
  if (id === 'sapper') {
    // To one side of the middle, so that the keep is left leaning.
    x = enemy.x + (chance(state.rng, 0.5) ? -1 : 1) * castleWidth(enemy) * 0.3;
    state.delayed.push({ t: 0.9, type: 'sap', side, x, depth: gear.depth(level), dmg: gear.dmg(level) });
  } else {
    const top = Math.max(...standing.map(({ c }) => c.r));
    x = cellCentre(enemy, pick(state.rng, standing.filter(({ c }) => c.r === top)).i).x;
    state.delayed.push({ t: 0.8, type: 'lightning', x, side, dmg: gear.dmg(level), charDmg: gear.charDmg(level) });
  }
  const from = gearPos(me.castle, id);
  events.push({ type: 'gearwork', side, id, x: from.x, y: from.y, to: { x, y: heightAt(state.h, x) } });
}

/** Sets off everything loaded, as the throw at `angle` goes. */
export function launchGear(state, side, angle, events) {
  const me = state.sides[side];
  for (const id of loadedGear(state, side)) {
    if (GEAR_WORKS[id]) {
      work(state, side, id, events);
      continue;
    }
    const gear = GEAR_SHOTS[id];
    const level = me.castle.perks[id];
    const { from, speed } = gearThrow(state, side, id);
    const spec = {
      kind: gear.kind, gravity: gear.gravity, wind: 0, radius: gear.radius, crater: gear.crater,
      dmg: gear.dmg(level), charDmg: gear.charDmg(level),
    };
    state.delayed.push({ t: LAG, type: 'launch', side, id, spec, x: from.x, y: from.y, angle, speed });
  }
  me.loaded = [];
}
