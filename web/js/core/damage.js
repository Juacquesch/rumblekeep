// Everything that hurts: rooms, heroes, explosions and falls.
import { CHAR_R, FURY_MAX, CELL_W } from './config.js';
import { toLocal, cellRect, cellCentre, heroPos, settle, mountPos } from './castle.js';
import { carve, heightAt } from './terrain.js';
import { reshape, cover, shear, isCut } from './walls.js';
import { unsupported, hasFloor } from './structure.js';

// A cave-in hurts whoever was in the room, and more for every floor they then drop.
const CAVE_HURT = 30;
const FALL_HURT = 20;

export const newTally = () => ({
  shots: 0, hits: 0, dmgDealt: 0, dmgTaken: 0, roomsSmashed: 0, heroesDefeated: 0, heroesLost: 0,
  fields: 0, lootPopped: 0, distance: 0, furies: 0, biggestHit: 0, heroShots: {},
  loot: { coins: 0, wood: 0, stone: 0, diamonds: 0 },
});

function credit(state, source, targetSide, amount) {
  const target = state.sides[targetSide];
  target.tally.dmgTaken += amount;
  // Taking hits fills the meter a little too, so the side that is behind can swing back.
  if (source !== targetSide) {
    target.fury = Math.min(FURY_MAX, target.fury + amount * 0.07);
  }
  if (source === 0 || source === 1) {
    if (source === targetSide) return;
    const me = state.sides[source];
    me.tally.dmgDealt += amount;
    const drums = me.castle.perks.drums || 0;
    me.fury = Math.min(FURY_MAX, me.fury + amount * 0.2 * (1 + 0.2 * drums));
    if (state.shot && state.shot.side === source) state.shot.damage += amount;
  }
}

/** The perks under a ground-floor room take what the room takes. At nothing they are gone. */
function wearMounts(castle, side, column, amount, events) {
  for (const mount of castle.mounts) {
    if (mount.col !== column || mount.hp <= 0) continue;
    mount.hp = Math.max(0, mount.hp - amount);
    if (mount.hp > 0) continue;
    delete castle.perks[mount.id];
    if (mount.id === 'ward') castle.ward = 0;
    events.push({ type: 'perkdown', side, id: mount.id, ...mountPos(castle, mount) });
  }
}

/** A world point in a room's own coordinates, for knowing which side of it was struck. */
function inRoom(castle, cell, at) {
  if (!at) return [CELL_W / 2, 0]; // fire and rot eat downwards from the top
  const local = toLocal(castle, at.x, at.y);
  const r = cellRect(castle, cell);
  return [local.x - r.x0, local.y - r.y0];
}

/** Gives a room back some health, filling its gaps to match. Returns what was mended. */
export function mendCell(cell, amount) {
  const before = cell.hp;
  cell.hp = Math.min(cell.max, cell.hp + Math.round(amount));
  reshape(cell);
  return cell.hp - before;
}

export function damageCell(state, side, index, amount, source, events, at, blade = false) {
  const castle = state.sides[side].castle;
  const cell = castle.cells[index];
  if (!cell || cell.hp <= 0 || !(amount > 0)) return 0;
  // A wall of shields takes the edge off whatever the enemy sends.
  const shields = source === 1 - side ? castle.perks.shields || 0 : 0;
  let total = amount * (1 - 0.05 * shields);
  if (shields) events.push({ type: 'gear', side, id: 'shields' });
  if (cell.acid > 0) total *= 1 + 0.6 * (1 - 0.18 * (castle.perks.buckets || 0));
  // A bubble shield soaks up what it can first.
  if (cell.shield > 0) {
    const soaked = Math.min(cell.shield, Math.round(total));
    cell.shield -= soaked;
    total -= soaked;
    events.push({ type: 'absorb', ...cellCentre(castle, index), side });
    if (total < 1) return 0;
  }
  const dealt = Math.min(cell.hp, Math.max(1, Math.round(total)));
  const whole = !isCut(cell);
  cell.hp -= dealt;
  reshape(cell, ...inRoom(castle, cell, at), blade);
  // A wall cut right through: whatever stood on the cut comes away with it.
  const lost = dealt + shear(cell);
  const cut = whole && cell.hp > 0 && isCut(cell);
  const p = cellCentre(castle, index);
  events.push({ type: 'damage', x: p.x, y: p.y, amount: lost, side, target: 'room' });
  credit(state, source, side, lost);
  // Remembered for whatever follows a shot up, room by room.
  if (state.resolveKind === 'shot' && state.shot?.side === source && side !== source) {
    state.shot.rooms[index] = (state.shot.rooms[index] || 0) + lost;
  }
  if (cell.r === 0) wearMounts(castle, side, cell.c, lost, events);
  if (cut) {
    events.push({ type: 'sever', x: p.x, y: p.y, side });
    caveIn(state, side, source, events);
  }
  if (cell.hp <= 0) {
    cell.hp = 0;
    cell.burn = 0;
    cell.acid = 0;
    cell.shield = 0;
    events.push({ type: 'breach', side, index, x: p.x, y: p.y, wall: cell.wall });
    if ((source === 0 || source === 1) && source !== side) state.sides[source].tally.roomsSmashed++;
    caveIn(state, side, source, events);
  }
  return lost;
}

/**
 * A room holds one hero. Whoever comes down on top of another scrambles on to the nearest
 * spot that is free, rubble included: sideways or down rather than back up.
 */
function scramble(castle, crew, fallen) {
  for (const hero of fallen) {
    const taken = new Set(crew.filter((other) => other.alive && other !== hero).map((other) => other.cell));
    if (!taken.has(hero.cell)) continue;
    const here = castle.cells[hero.cell];
    const cost = (cell) => Math.abs(cell.c - here.c) + (cell.r > here.r ? 3 * (cell.r - here.r) : here.r - cell.r) + (cell.hp > 0 ? 0 : 0.5);
    let best = -1;
    castle.cells.forEach((cell, i) => {
      if (cell.void || taken.has(i) || !(cell.hp > 0 || hasFloor(castle, i))) return;
      if (best < 0 || cost(cell) < cost(castle.cells[best])) best = i;
    });
    if (best >= 0) hero.cell = best;
  }
}

/** Only when a keep is so far gone that there is no spot left do two stand side by side. */
function makeRoom(crew) {
  const together = new Map();
  for (const hero of crew) {
    if (hero.alive) together.set(hero.cell, [...(together.get(hero.cell) || []), hero]);
  }
  for (const group of together.values()) {
    group.forEach((hero, k) => { hero.nudge = (k - (group.length - 1) / 2) * 18; });
  }
}

/** Brings down every room that has lost its support, and drops whoever had no floor left. */
export function caveIn(state, side, source, events) {
  const { castle, crew } = state.sides[side];
  const rooms = unsupported(castle).map((index) => {
    const cell = castle.cells[index];
    const lost = cell.hp;
    Object.assign(cell, { hp: 0, burn: 0, acid: 0 });
    reshape(cell);
    return { index, lost, wall: cell.wall, ...cellCentre(castle, index) };
  });
  if (rooms.length) {
    const lost = rooms.reduce((n, room) => n + room.lost, 0);
    events.push({ type: 'collapse', side, rooms, amount: lost });
    credit(state, source, side, lost);
    if ((source === 0 || source === 1) && source !== side) state.sides[source].tally.roomsSmashed += rooms.length;
  }
  const caved = new Set(rooms.map((room) => room.index));
  const fallen = [];
  const hurt = crew.map((hero) => {
    if (!hero.alive) return 0;
    const inside = caved.has(hero.cell);
    let floors = 0;
    while (castle.cells[hero.cell].hp <= 0 && !hasFloor(castle, hero.cell)) {
      // Off an overhang, one tumbles in towards the keep on the way down.
      const column = hero.cell % castle.cols;
      if (column === 0) hero.cell++;
      else if (column === castle.cols - 1) hero.cell--;
      hero.cell -= castle.cols;
      floors++;
    }
    if (floors) fallen.push(hero);
    return (inside ? CAVE_HURT : 0) + FALL_HURT * floors;
  });
  scramble(castle, crew, fallen);
  makeRoom(crew);
  hurt.forEach((amount, i) => damageHero(state, side, i, amount, source, events));
}

export function damageHero(state, side, index, amount, source, events) {
  const s = state.sides[side];
  const hero = s.crew[index];
  if (!hero || !hero.alive || !(amount > 0)) return 0;
  const sheltered = s.castle.cells[hero.cell]?.shield > 0;
  const wool = s.castle.perks.wool || 0;
  if (wool) events.push({ type: 'gear', side, id: 'wool' });
  let dealt = Math.min(hero.hp, Math.max(1, Math.round((sheltered ? amount / 2 : amount) * (1 - 0.07 * wool))));
  const p = heroPos(s.castle, hero);
  // The horseshoe turns one knockout blow aside, and leaves a little to fight on with.
  const luck = s.castle.luck > 0 ? s.castle.perks.horseshoe || 0 : 0;
  if (luck && dealt >= hero.hp) {
    s.castle.luck = 0;
    const left = Math.min(hero.hp, 5 + 7 * luck);
    dealt = hero.hp - left;
    events.push({ type: 'lucky', side, x: p.x, y: p.y - 14 });
  }
  hero.hp -= dealt;
  events.push({ type: 'damage', x: p.x, y: p.y - 14, amount: dealt, side, target: 'hero', hero: hero.type });
  credit(state, source, side, dealt);
  if (hero.hp <= 0) {
    hero.hp = 0;
    hero.alive = false;
    hero.burn = 0;
    hero.stun = 0;
    events.push({ type: 'death', side, index, hero: hero.type, x: p.x, y: p.y });
    s.tally.heroesLost++;
    if ((source === 0 || source === 1) && source !== side) {
      state.sides[source].tally.heroesDefeated++;
      if (state.shot && state.shot.side === source) state.shot.kills++;
    }
  }
  return dealt;
}

export function distanceToCell(castle, cell, x, y) {
  const local = toLocal(castle, x, y);
  const r = cellRect(castle, cell);
  const dx = Math.max(r.x0 - local.x, 0, local.x - r.x1);
  const dy = Math.max(r.y0 - local.y, 0, local.y - r.y1);
  return Math.hypot(dx, dy);
}

/** Calls fn for every room and hero within reach of a blast. */
export function eachInBlast(state, x, y, radius, onRoom, onHero) {
  for (let side = 0; side < 2; side++) {
    const { castle, crew } = state.sides[side];
    if (onRoom) {
      for (let i = 0; i < castle.cells.length; i++) {
        const d = distanceToCell(castle, castle.cells[i], x, y);
        if (d <= radius) onRoom(side, i, d);
      }
    }
    if (onHero) {
      for (let i = 0; i < crew.length; i++) {
        const hero = crew[i];
        if (!hero.alive) continue;
        const p = heroPos(castle, hero);
        const d = Math.max(0, Math.hypot(p.x - x, p.y - y) - CHAR_R);
        if (d <= radius) onHero(side, i, d, cover(castle.cells[hero.cell]));
      }
    }
  }
}

const SPLASH = 0.65;

export function explode(state, x, y, blast, events) {
  const { radius, dmg, charDmg, crater = 0, source = -1, kind = 'ball' } = blast;
  events.push({ type: 'explosion', x, y, radius, kind });
  const falloff = (d) => 1 - 0.6 * (d / Math.max(1, radius));
  // A shot that came down short of the keeps only digs: neither walls nor crews feel it.
  const reach = blast.keeps === false ? -1 : radius;
  // Rooms first: a wall that breaks now leaves the hero behind it fully exposed.
  // The room a blast lands on takes its full force, the rooms around it less.
  const rooms = [];
  eachInBlast(state, x, y, reach, (side, i, d) => rooms.push({ side, i, d }));
  const struck = [0, 1].map((side) => rooms.filter((r) => r.side === side).reduce((a, b) => (a && a.d <= b.d ? a : b), null));
  for (const r of rooms) {
    damageCell(state, r.side, r.i, dmg * falloff(r.d) * (r === struck[r.side] ? 1 : SPLASH), source, events, { x, y });
  }
  eachInBlast(state, x, y, reach, null, (side, i, d, shelter) => {
    // The less wall is left in front of someone, the more of the blast reaches them.
    damageHero(state, side, i, charDmg * falloff(d) * (1 - 0.78 * shelter), source, events);
  });
  for (const o of state.obstacles) {
    if (Math.hypot(o.x - x, o.y - y) < radius + Math.max(o.rx, o.ry) * 0.7) {
      o.hp -= dmg;
      if (o.hp <= 0) events.push({ type: 'obstacleBreak', x: o.x, y: o.y, kind: o.type });
    }
  }
  state.obstacles = state.obstacles.filter((o) => o.hp > 0);
  popBalloons(state, x, y, radius, source, events);
  if (crater > 0 && carve(state.h, x, y, crater, state.base)) {
    events.push({ type: 'terrain', x, y: heightAt(state.h, x), radius: crater });
  }
}

export function popBalloons(state, x, y, radius, source, events) {
  if (source !== 0 && source !== 1) return;
  for (const b of state.balloons) {
    if (b.popped || Math.hypot(b.x - x, b.y - y) > radius + b.r) continue;
    b.popped = true;
    const tally = state.sides[source].tally;
    tally.lootPopped++;
    for (const k of Object.keys(b.loot)) tally.loot[k] += b.loot[k];
    events.push({ type: 'loot', x: b.x, y: b.y, loot: b.loot, side: source, kind: b.kind });
  }
  state.balloons = state.balloons.filter((b) => !b.popped);
}

/** Lets a castle drop onto the current ground and hurts it if the fall was hard. */
export function settleCastle(state, side, source, events) {
  const castle = state.sides[side].castle;
  const drop = settle(castle, state.h);
  if (drop <= 36 || castle.wheels.hover) return drop;
  const soft = 1 - 0.4 * Math.max(0, castle.wheels.stability);
  const dmg = Math.min(34, (drop - 36) * 0.4 * soft);
  if (dmg < 1) return drop;
  events.push({ type: 'fall', side, x: castle.x, y: castle.y });
  for (let i = 0; i < castle.cols; i++) damageCell(state, side, i, dmg, source, events, { x: castle.x, y: castle.y });
  state.sides[side].crew.forEach((_, i) => damageHero(state, side, i, dmg * 0.5, source, events));
  return drop;
}
