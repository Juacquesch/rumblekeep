// Everything that hurts: rooms, heroes, explosions and falls.
import { CHAR_R, FURY_MAX } from './config.js';
import { toLocal, cellRect, cellCentre, heroPos, settle } from './castle.js';
import { carve, heightAt } from './terrain.js';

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

export function damageCell(state, side, index, amount, source, events) {
  const castle = state.sides[side].castle;
  const cell = castle.cells[index];
  if (!cell || cell.hp <= 0 || !(amount > 0)) return 0;
  let total = amount;
  if (cell.acid > 0) total *= 1 + 0.6 * (1 - 0.18 * (castle.perks.buckets || 0));
  const dealt = Math.min(cell.hp, Math.max(1, Math.round(total)));
  cell.hp -= dealt;
  const p = cellCentre(castle, index);
  events.push({ type: 'damage', x: p.x, y: p.y, amount: dealt, side, target: 'room' });
  credit(state, source, side, dealt);
  if (cell.hp <= 0) {
    cell.hp = 0;
    cell.burn = 0;
    cell.acid = 0;
    events.push({ type: 'breach', side, index, x: p.x, y: p.y, tier: castle.tier });
    if ((source === 0 || source === 1) && source !== side) state.sides[source].tally.roomsSmashed++;
  }
  return dealt;
}

export function damageHero(state, side, index, amount, source, events) {
  const s = state.sides[side];
  const hero = s.crew[index];
  if (!hero || !hero.alive || !(amount > 0)) return 0;
  const dealt = Math.min(hero.hp, Math.max(1, Math.round(amount)));
  hero.hp -= dealt;
  const p = heroPos(s.castle, hero);
  events.push({ type: 'damage', x: p.x, y: p.y - 14, amount: dealt, side, target: 'hero' });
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
        if (d <= radius) onHero(side, i, d, castle.cells[hero.cell].hp <= 0);
      }
    }
  }
}

export function explode(state, x, y, blast, events) {
  const { radius, dmg, charDmg, crater = 0, source = -1, kind = 'ball' } = blast;
  events.push({ type: 'explosion', x, y, radius, kind });
  const falloff = (d) => 1 - 0.6 * (d / Math.max(1, radius));
  // Rooms first: a wall that breaks now leaves the hero behind it fully exposed.
  eachInBlast(state, x, y, radius, (side, i, d) => {
    damageCell(state, side, i, dmg * falloff(d), source, events);
  });
  eachInBlast(state, x, y, radius, null, (side, i, d, exposed) => {
    damageHero(state, side, i, charDmg * falloff(d) * (exposed ? 1 : 0.22), source, events);
  });
  for (const o of state.obstacles) {
    if (Math.hypot(o.x - x, o.y - y) < radius + Math.max(o.rx, o.ry) * 0.7) {
      o.hp -= dmg;
      if (o.hp <= 0) events.push({ type: 'obstacleBreak', x: o.x, y: o.y, kind: o.type });
    }
  }
  state.obstacles = state.obstacles.filter((o) => o.hp > 0);
  popBalloons(state, x, y, radius, source, events);
  if (crater > 0 && carve(state.h, x, y, crater)) {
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
  for (let i = 0; i < castle.cols; i++) damageCell(state, side, i, dmg, source, events);
  state.sides[side].crew.forEach((_, i) => damageHero(state, side, i, dmg * 0.5, source, events));
  return drop;
}
