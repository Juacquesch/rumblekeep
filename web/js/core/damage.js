// Everything that hurts: rooms, heroes, explosions and falls.
import { CHAR_R, FURY_MAX, CELL_W, CELL_H, clamp } from './config.js';
import { toLocal, cellRect, cellCentre, heroPos, settle, mountPos } from './castle.js';
import { carve, heightAt } from './terrain.js';
import { reshape, cover, shear, isCut, impactOf } from './walls.js';
import { unsupported } from './structure.js';
import { ICE_TURNS } from './data/perks.js';
import { shieldedFrom } from './ward.js';

const CAVE_HURT = 30; // for being in a room as its walls come down
export const FAERIE = 1.35; // how much harder whatever faerie dust has lit is hit
const ASHES = 0.35; // the share of its health a phoenix comes back with
/** Lit by faerie dust, and past the throw that lit it. */
export const lit = (thing) => thing.mark > 0 && thing.mark < 3;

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

/** Harm to one thing fitted under the hull. At nothing it is gone, and its perk with it. */
function wearMount(castle, side, mount, amount, events) {
  mount.hp = Math.max(0, mount.hp - amount);
  if (mount.hp > 0) return;
  delete castle.perks[mount.id];
  if (mount.id === 'ward') castle.ward = 0;
  if (mount.id === 'airdefence') castle.flak = 0;
  events.push({ type: 'perkdown', side, id: mount.id, ...mountPos(castle, mount) });
}

/** The perks under a ground-floor room take what the room takes. */
function wearMounts(castle, side, column, amount, events) {
  for (const mount of castle.mounts) {
    if (mount.col === column && mount.hp > 0) wearMount(castle, side, mount, amount, events);
  }
}

/**
 * Ice takes a keep by the base: the ground floor cracks with the cold, what is fitted
 * under the hull takes the worst of it, and wheels and weapons freeze for a while.
 */
export function iceKeep(state, side, { dmg, utility }, source, events, at) {
  const { castle } = state.sides[side];
  castle.iced = ICE_TURNS;
  castle.frozen = Math.max(castle.frozen, ICE_TURNS);
  castle.flak = 0;
  events.push({ type: 'iced', side, x: at.x, y: at.y });
  for (const mount of castle.mounts) {
    if (mount.hp > 0) wearMount(castle, side, mount, Math.round(mount.max * utility), events);
  }
  for (let i = 0; i < castle.cols; i++) {
    if (castle.cells[i].hp > 0) damageCell(state, side, i, dmg, source, events, cellCentre(castle, i), 'frost');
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
  // A new wall, or a whole one, carries no old marks.
  if (before <= 0 || cell.hp >= cell.max) delete cell.scars;
  return cell.hp - before;
}

/** Remembers the last few places a wall was struck, and how, for the marks drawn on it. */
function scar(cell, struck, kind) {
  const mark = impactOf(kind)[1];
  // Kept on the wall itself, and as whole numbers that survive being sent to a friend.
  const lx = Math.round(clamp(struck[0], 0, CELL_W)) + 0;
  const ly = Math.round(clamp(struck[1], 0, CELL_H)) + 0;
  const seen = (cell.scars || []).filter(([x, y, was]) => was !== mark || Math.hypot(x - lx, y - ly) > 12);
  cell.scars = [...seen, [lx, ly, mark]].slice(-3);
}

/** Takes health from a room. `at` is where it was struck and `kind` by what. */
export function damageCell(state, side, index, amount, source, events, at, kind = at?.kind) {
  const castle = state.sides[side].castle;
  const cell = castle.cells[index];
  if (!cell || cell.hp <= 0 || !(amount > 0)) return 0;
  // A wall of shields takes the edge off whatever the enemy sends.
  const shields = source === 1 - side ? castle.perks.shields || 0 : 0;
  let total = amount * (1 - 0.05 * shields);
  if (shields) events.push({ type: 'gear', side, id: 'shields' });
  if (cell.acid > 0) total *= 1 + 0.6 * (1 - 0.18 * (castle.perks.buckets || 0));
  if (cell.brittle > 0 && source === 1 - side) total *= 1.35;
  if (lit(cell) && source === 1 - side) total *= FAERIE;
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
  const struck = inRoom(castle, cell, at);
  reshape(cell, ...struck, kind);
  if (at) scar(cell, struck, kind);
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
 * Brings down the walls of every room that has lost its support. Floors stay, so whoever
 * was inside stays too: shaken, and with nothing left in front of them.
 */
export function caveIn(state, side, source, events) {
  const { castle, crew } = state.sides[side];
  const rooms = unsupported(castle).map((index) => {
    const cell = castle.cells[index];
    const { hp: lost, broken, wall } = cell;
    Object.assign(cell, { hp: 0, burn: 0, acid: 0, shield: 0 });
    reshape(cell);
    // How it looked a moment ago, for whoever has to draw it falling.
    return { index, lost, wall, broken, row: cell.r, ...cellCentre(castle, index) };
  });
  if (!rooms.length) return;
  const lost = rooms.reduce((n, room) => n + room.lost, 0);
  events.push({ type: 'collapse', side, rooms, amount: lost });
  credit(state, source, side, lost);
  if ((source === 0 || source === 1) && source !== side) state.sides[source].tally.roomsSmashed += rooms.length;
  const caved = new Set(rooms.map((room) => room.index));
  crew.forEach((hero, i) => {
    if (hero.alive && caved.has(hero.cell)) damageHero(state, side, i, CAVE_HURT, source, events);
  });
}

export function damageHero(state, side, index, amount, source, events) {
  const s = state.sides[side];
  const hero = s.crew[index];
  if (!hero || !hero.alive || !(amount > 0)) return 0;
  const sheltered = s.castle.cells[hero.cell]?.shield > 0;
  const wool = s.castle.perks.wool || 0;
  if (wool) events.push({ type: 'gear', side, id: 'wool' });
  const marked = lit(hero) && source === 1 - side ? FAERIE : 1;
  let dealt = Math.min(hero.hp, Math.max(1, Math.round((sheltered ? amount / 2 : amount) * marked * (1 - 0.07 * wool))));
  const p = heroPos(s.castle, hero);
  // The horseshoe turns one knockout blow aside, and leaves a little to fight on with.
  const luck = s.castle.luck > 0 ? s.castle.perks.horseshoe || 0 : 0;
  if (luck && dealt >= hero.hp) {
    s.castle.luck = 0;
    const left = Math.min(hero.hp, 5 + 7 * luck);
    dealt = hero.hp - left;
    events.push({ type: 'lucky', side, x: p.x, y: p.y - 14 });
  }
  // A phoenix does not die the first time: it comes back out of its own ashes.
  if (hero.type === 'phoenix' && !hero.risen && dealt >= hero.hp) {
    const back = Math.round(hero.max * ASHES);
    hero.risen = true;
    hero.burn = 0;
    dealt = Math.max(0, hero.hp - back);
    hero.hp = back + dealt;
    events.push({ type: 'ashes', side, x: p.x, y: p.y });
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

/** Whatever a shot does to one room and to anyone standing in it. */
export function strikeRoom(state, side, index, dmg, charDmg, source, events, kind) {
  const { castle, crew } = state.sides[side];
  if (castle.cells[index].hp > 0) damageCell(state, side, index, dmg, source, events, cellCentre(castle, index), kind);
  crew.forEach((hero, i) => {
    if (hero.alive && hero.cell === index) damageHero(state, side, i, charDmg * (1 - 0.4 * cover(castle.cells[index])), source, events);
  });
}

/**
 * A blast on one spot of a keep's face. The rooms it touches share the harm by how much of
 * it falls on each, so a join between rooms or floors is torn open from both sides.
 */
export function strikeSpot(state, side, x, y, reach, dmg, charDmg, source, events, kind) {
  const { castle, crew } = state.sides[side];
  const local = toLocal(castle, x, y);
  const lap = (from, to, mid) => Math.max(0, Math.min(to, mid + reach) - Math.max(from, mid - reach));
  const shares = castle.cells.map((cell) => {
    if (cell.hp <= 0) return 0;
    const r = cellRect(castle, cell);
    return lap(r.x0, r.x1, local.x) * lap(r.y0, r.y1, local.y);
  });
  const all = shares.reduce((sum, share) => sum + share, 0);
  shares.forEach((share, i) => {
    if (share > 0) damageCell(state, side, i, (dmg * share) / all, source, events, { x, y }, kind);
  });
  crew.forEach((hero, i) => {
    if (!hero.alive) return;
    const at = heroPos(castle, hero);
    if (Math.hypot(at.x - x, at.y - y) > reach + CHAR_R) return;
    damageHero(state, side, i, charDmg * (1 - 0.4 * cover(castle.cells[hero.cell])), source, events);
  });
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
  // A ward's shield takes a blast that goes off outside it.
  const kept = [0, 1].map((side) => side !== source && shieldedFrom(state.sides[side].castle, x, y));
  const rooms = [];
  eachInBlast(state, x, y, reach, (side, i, d) => kept[side] || rooms.push({ side, i, d }));
  const struck = [0, 1].map((side) => rooms.filter((r) => r.side === side).reduce((a, b) => (a && a.d <= b.d ? a : b), null));
  for (const r of rooms) {
    damageCell(state, r.side, r.i, dmg * falloff(r.d) * (r === struck[r.side] ? 1 : SPLASH), source, events, { x, y }, kind);
  }
  eachInBlast(state, x, y, reach, null, (side, i, d, shelter) => {
    // The less wall is left in front of someone, the more of the blast reaches them.
    if (!kept[side]) damageHero(state, side, i, charDmg * falloff(d) * (1 - 0.78 * shelter), source, events);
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
