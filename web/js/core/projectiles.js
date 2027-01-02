// Flight, collisions, rings and what each kind of shot does on impact.
import {
  DT, GRAVITY, FURY_MAX, WORLD_W, WORLD_H, CELL_W, CELL_H, BASE_H, CHAR_R, MAX_GAP, clamp,
} from './config.js';
import { toLocal, toWorld, heroPos, cellCentre, castleWidth, gridWidth, castleHeight, halfSpan, minGap, hullRoom, mountPos } from './castle.js';
import {
  explode, damageCell, damageHero, eachInBlast, popBalloons, settleCastle, mendCell, iceKeep, strikeRoom,
} from './damage.js';
import { heightAt, mound, pit, carve } from './terrain.js';
import { HERO_BY_ID, MAX_HERO_LEVEL, heroPower } from './data/heroes.js';
import { FIELDS, fieldRadius } from './data/fields.js';
import { ringAt } from './rings.js';
import { meetsShield } from './ward.js';
import { MAX_WALL, wallHealth, reshape, cover, isBroken, isCut, pieceAt } from './walls.js';
import { canStand } from './structure.js';
import {
  flightOf, fly, bounceOff, touchGround, lightKeg, settleKeg, rollStep, burrowStep, hatches, glide, splits,
  SNOWBALL, DRAKE_SPEED, SPLIT_APART, byKeep, lanternArrived,
} from './flight.js';
import {
  ACTS, stepLantern, startWreck, startThorn, startTwister, startBore, startMaw, startLatch, startAnts,
  startGalleon, startHover, startReel, drain,
} from './acts.js';
import { PLAIN_PIECE, PLAIN_CHILD, TRICKS, copy, addChild } from './spawn.js';
import { noHealing } from './verdict.js';
import { chance, range, int } from './rng.js';

const FROST_SPEED = 560; // the frost cannon's shot, sliding
const FLAK_SPEED = 1500; // a counter-shot
const FLAK_REACH = 300; // how far beyond the keep the air defence picks up a shot
const BEE_SPEED = 310;
const BEE_TURN = 9; // radians a second
const BEE_LIFE = 2.6;
const COMET_SPREAD = 420; // how wide the meteors fall
const ARC_REACH = 200;
const SAW_PACE = 0.28; // seconds a saw takes to climb a floor
const SAW_HOP = 0.45; // the least time it takes to jump across to the next tower
const SAW_BITES = 3;
const SEEK_TURN = 1.1; // radians a second a hunting shot can swing, for each Hunter Ring
const SEEK_SIGHT = 520;
const LEECH_SHARE = 0.33;
const PIN_PACE = 0.14; // seconds a ricocheting star takes from one room to the next
export const DRAKE_REACH = 900; // how far a hatchling flies before it tires
const REBIRTH_LOOP = 82;
const REBIRTH_SECONDS = 0.75;
/** A beam is a straight line that lands nowhere: these rings are left for someone else. */
const NOT_FOR_BEAMS = new Set(['bounce', 'seek', 'leech']);
const BEAM_SECONDS = 0.8; // how long a beam holds at full draw
const BEAM_TICK = 0.05; // how often it bites
const BEAM_SAMPLE = 6;
const BEAM_REACH = 2600;
const LIT_TURNS = 3; // what faerie dust marks stays lit until the thrower's next turn is over
const SOAP_SPEED = 800; // a bubble on its way home
const FUNGUS_REACH = 90; // how near a room a puffball must come down to take root
const VENOM_REACH = 24; // how far past its blast a pufferfish poisons
const FRIGHT_REACH = 44; // how far past its blast a ghost's Boo carries
// What a full beam does when shooter and target are evenly matched. All of it goes into the
// rooms it actually crosses: nothing creeps into the ones above or below.
const BEAM_HEAT = 1.5; // of one room's health: through the first and on into the one behind
const BEAM_HERO = 0.95; // of a hero's health, for one standing in its way the whole time

// Hero and wall levels are each read as a share of their own ladder, so a keep upgraded
// alongside the hero holds up just as well, and a veteran cuts clean through timber.
const lead = (heroLevel, wallLevel) => (heroLevel - 1) / (MAX_HERO_LEVEL - 1) - (wallLevel - 1) / (MAX_WALL - 1);

/** The health a full beam burns out of walls of this level, counted in rooms. */
export const beamHeat = (heroLevel, wallLevel) => clamp(BEAM_HEAT * 2 ** (2.4 * lead(heroLevel, wallLevel)), 0.3, 2.4);

/** How many rooms deep it can get: two, and more only when the shooter is well ahead of the wall. */
export function beamDepth(heroLevel, wallLevel) {
  const ahead = lead(heroLevel, wallLevel);
  return ahead >= 0.4 ? Infinity : ahead >= 0.2 ? 3 : 2;
}

/** The share of their health a hero loses to it: more the further the shooter out-levels them. */
export const beamHurt = (shooterLevel, heroLevel) => BEAM_HERO * clamp(1 + 0.1 * (shooterLevel - heroLevel), 0.45, 2.4);

export function makeProjectile(state, side, spec, x, y, angle, speed) {
  const p = {
    id: state.nextId++,
    side,
    kind: spec.kind,
    ...flightOf(spec, x, y, angle, speed),
    dmg: spec.dmg,
    charDmg: spec.charDmg,
    radius: spec.radius,
    crater: spec.crater || 0,
    burn: spec.burn || 0,
    corrode: spec.corrode || 0,
    freeze: spec.freeze || 0,
    shove: spec.shove || 0,
    root: spec.root || 0,
    heal: spec.heal || 0,
    repair: spec.repair || 0,
    mound: spec.mound || 0,
    pitWidth: spec.pitWidth || 0,
    pitDepth: spec.pitDepth || 0,
    pierce: spec.pierce || 0,
    bursts: spec.bursts || 0,
    hops: spec.hops || 0,
    haul: spec.haul || 0,
    drain: spec.drain || 0,
    tunnel: spec.tunnel || 0,
    shield: spec.shield || 0,
    haunt: 0, // how far a ghost has drifted through a keep
    ...PLAIN_PIECE, // what rings can add
    ...Object.fromEntries(TRICKS.map((name) => [name, spec[name] || 0])),
    foe: 1 - side,
    springs: spec.skips || 0,
    bullseye: spec.bullseye || 0,
    drip: spec.drip || 0,
    wildfire: spec.wildfire || 0,
    reborn: spec.reborn || 0,
    pierced: 0, // rooms it has already gone through
    fury: !!spec.fury,
    size: spec.fury ? 1.35 : 1,
    rings: [],
    skip: [],
    seen: [],
    bumps: 0,
    leftOwn: false,
    dead: false,
  };
  if (spec.kind === 'beam') {
    p.life = BEAM_SECONDS * (0.4 + 0.6 * (spec.draw ?? 1)) * (spec.fury ? 1.15 : 1);
    p.tick = 0;
    p.aimed = false;
    p.legs = [];
    p.hurt = [];
    p.felled = []; // those knocked out by it still stand in its way
    p.bored = []; // the rooms it has bitten into, the last one and where
    p.level = spec.level || 1;
    // The strength of a plain shot at this level, so that rings and fury can be read against it.
    const plain = HERO_BY_ID[spec.hero]?.shot || spec;
    p.dmgPlain = plain.dmg * heroPower(p.level);
    p.charPlain = plain.charDmg * heroPower(p.level);
  }
  return p;
}

function rotate(p, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const vx = p.vx * cos - p.vy * sin;
  p.vy = p.vx * sin + p.vy * cos;
  p.vx = vx;
}

/** What a ring does to one shot. */
export function enchant(state, p, type) {
  const deg = Math.PI / 180;
  switch (type) {
    case 'multiply2': {
      const child = copy(state, p);
      rotate(child, 4 * deg);
      if (addChild(state, child)) rotate(p, -4 * deg);
      break;
    }
    case 'multiply3': {
      for (const a of [-7, 7]) {
        const child = copy(state, p);
        rotate(child, a * deg);
        addChild(state, child);
      }
      break;
    }
    case 'power':
      p.dmg *= 1.5;
      p.charDmg *= 1.5;
      p.repair *= 1.5;
      p.heal *= 1.5;
      break;
    case 'giant':
      p.dmg *= 1.2;
      p.charDmg *= 1.2;
      p.radius *= 1.45;
      p.crater *= 1.3;
      p.size *= 1.6;
      break;
    case 'swift':
      p.vx *= 1.3;
      p.vy *= 1.3;
      break;
    case 'blaze':
      p.burn = Math.max(p.burn, 2);
      p.kindled = true;
      break;
    case 'leech':
      p.leech += LEECH_SHARE;
      break;
    case 'bounce':
      p.springs++;
      break;
    case 'seek':
      p.seek++;
      break;
    case 'cluster':
      p.cluster++;
      break;
    case 'frost':
      p.chill = true;
      break;
    case 'thunder':
      p.thunder++;
      break;
    case 'weaken':
      p.dmg *= 0.5;
      p.charDmg *= 0.5;
      p.repair *= 0.5;
      p.heal *= 0.5;
      break;
    case 'heavy':
      p.gravity *= 1.9;
      break;
    case 'jinx':
      rotate(p, range(state.rng, -20, 20) * deg);
      break;
    case 'mirror':
      p.vx = -p.vx;
      break;
    case 'tar':
      p.vx *= 0.68;
      p.vy *= 0.68;
      break;
    case 'shrink':
      p.radius *= 0.6;
      p.crater *= 0.5;
      p.size *= 0.65;
      break;
    default:
      break;
  }
}

/** A shot has met a ring. Some rings bless every shot of the throw, not only this one. */
function applyRing(state, p, ring, events) {
  if (!FIELDS[ring.type]) return;
  if (FIELDS[ring.type].all) {
    for (const other of [...state.projectiles]) {
      if (other === p || other.dead || other.side !== p.side || other.rings.includes(ring.id)) continue;
      other.rings.push(ring.id);
      enchant(state, other, ring.type);
    }
    // A castle weapon may not have left yet: it is told what it missed.
    state.shot?.boons.push({ id: ring.id, type: ring.type });
  }
  enchant(state, p, ring.type);
  if (p.side === 0 || p.side === 1) state.sides[p.side].tally.fields++;
  events.push({ type: 'ring', ring: ring.type, x: ring.x, y: ring.y });
}

function statusInBlast(state, p, x, y, radius, events) {
  if (p.burn > 0 || p.corrode > 0 || p.freeze > 0) {
    const chilled = new Set();
    eachInBlast(state, x, y, radius * 0.9, (side, i) => {
      const cell = state.sides[side].castle.cells[i];
      chilled.add(side);
      if (cell.hp <= 0) return;
      if (p.burn > 0) {
        cell.burn = Math.max(cell.burn, p.burn);
        if (p.wildfire) cell.wild = 1;
      }
      if (p.corrode > 0) cell.acid = Math.max(cell.acid, p.corrode);
    }, (side, i, d, shelter) => {
      const exposed = shelter < 0.5;
      if (!exposed && d > 10) return;
      const hero = state.sides[side].crew[i];
      if (p.burn > 0 && exposed) hero.burn = Math.max(hero.burn, p.burn - 1);
      if (p.freeze > 0 && side !== p.side) {
        hero.stun = Math.max(hero.stun, 1);
        events.push({ type: 'text', x, y: y - 30, text: 'Frozen!', color: '#bfeaff' });
      }
    });
    if (p.freeze > 0) {
      for (const side of chilled) {
        if (side === p.side) continue;
        state.sides[side].castle.frozen = Math.max(state.sides[side].castle.frozen, 2);
        events.push({ type: 'freeze', side });
      }
    }
  }
}

/** Moves a castle sideways, respecting the map edges and the distance rules. */
function shoveCastle(state, side, push, source, events) {
  const castle = state.sides[side].castle;
  const other = state.sides[1 - side].castle;
  const half = halfSpan(castle);
  const dir = Math.sign(push);
  let left = Math.abs(push);
  let moved = 0;
  while (left > 0) {
    const step = Math.min(6, left);
    const nx = castle.x + dir * step;
    const gap = Math.abs(other.x - nx);
    if (nx - half < 24 || nx + half > WORLD_W - 24) break;
    if ((gap < minGap(castle, other) && gap < Math.abs(other.x - castle.x))
      || (gap > MAX_GAP && gap > Math.abs(other.x - castle.x))) break;
    castle.x = nx;
    castle.travel += dir * step;
    moved += step;
    left -= step;
  }
  if (moved) {
    events.push({ type: 'shove', side, x: castle.x, y: castle.y, dir });
    if (castle.perks.anchor) events.push({ type: 'gear', side, id: 'anchor' });
    settleCastle(state, side, source, events);
  }
}

/** How readily a keep is pushed about. */
const give = (castle) => clamp(1 - castle.wheels.stability, 0.2, 1.6) * (1 - 0.15 * (castle.perks.anchor || 0));

const RAMPART_REACH = 280;

const nearCastle = (castle, x, y, margin) => {
  const local = toLocal(castle, x, y);
  return Math.abs(local.x) <= halfSpan(castle) + margin
    && local.y >= -castleHeight(castle) - margin && local.y <= margin;
};

function blastOf(p) {
  return {
    radius: p.radius, dmg: p.dmg, charDmg: p.charDmg, crater: p.crater, source: p.side, kind: p.kind,
    keeps: !!p.struck, // only a shot that hit a keep hurts one
  };
}

/** A shot has landed: its own trick first, then whatever the rings gave it. */
function impact(state, p, hit, events) {
  if (p.kind === 'arrow') longshot(p, events);
  const tally = p.leech && (p.side === 0 || p.side === 1) ? state.sides[p.side].tally : null;
  const before = tally ? tally.dmgDealt : 0;
  // A keg that has been against a keep counts as having struck it, wherever it ends up.
  p.struck = p.touched || hit.type === 'room' || hit.type === 'hero';
  land(state, p, hit, events);
  aftermath(state, p, events, p);
  if (tally) drain(state, p.side, (tally.dmgDealt - before) * p.leech, { x: p.x, y: p.y }, events);
}

/** Bomblets, lightning, fire and frost, from wherever the shot ended up. */
function aftermath(state, p, events, at) {
  if (p.struck && (p.kindled || p.chill)) {
    statusInBlast(state, { side: p.side, burn: p.kindled ? 2 : 0, corrode: 0, freeze: p.chill ? 1 : 0 },
      at.x, at.y, Math.max(46, p.radius), events);
  }
  if (p.thunder) {
    state.delayed.push({ t: 0.28, type: 'lightning', x: at.x, side: p.side, dmg: p.dmg * 0.4 * p.thunder, charDmg: p.charDmg * 0.35 * p.thunder });
  }
  if (p.cluster) scatter(state, p, at);
}

/** A Cluster Ring's bomblets hop up from just short of where the shot struck. */
function scatter(state, p, at) {
  const count = 1 + 2 * p.cluster;
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const x = at.x - (p.vx / speed) * 16;
  const y = at.y - (p.vy / speed) * 16;
  for (let i = 0; i < count; i++) {
    const bit = copy(state, p);
    Object.assign(bit, {
      ...PLAIN_CHILD,
      kind: 'bomb', dead: false, age: 0, size: 0.6, pierce: 0, life: 0,
      rolling: false, burrow: false, climb: null, leftOwn: true,
      x, y, vx: (i - (count - 1) / 2) * 105, vy: -330 - (i % 2) * 70,
      gravity: 1, windMult: 0, fuel: 0, pull: 0,
      dmg: p.dmg * 0.28, charDmg: p.charDmg * 0.3, radius: 28, crater: 8,
      rings: state.fields.map((ring) => ring.id),
    });
    addChild(state, bit);
  }
}

/** An arrow hits harder the further it has come. */
function longshot(p, events) {
  const boost = 1 + clamp(((p.flown || 0) - 450) / 1100, 0, 0.6);
  p.dmg *= boost;
  p.charDmg *= boost;
  if (boost >= 1.25) events.push({ type: 'text', x: p.x, y: p.y - 52, text: 'Longshot!', color: '#ffd23f' });
}

/** The other side's keep, if that is what a shot struck. */
const theirs = (p, hit) => p.struck && hit.side !== undefined && hit.side !== p.side;

/** A shot that crumples on landing: a small bang, whatever it then turns into. */
const thud = (state, p, events, radius, share) => explode(
  state, p.x, p.y, { ...blastOf(p), radius, dmg: p.dmg * share, charDmg: p.charDmg * share }, events,
);

function land(state, p, hit, events) {
  p.dead = true;
  const { x, y } = p;
  const own = (p.side === 0 || p.side === 1) ? state.sides[p.side].castle : null;
  switch (p.kind) {
    case 'drill': {
      if (hit.type === 'terrain') {
        pit(state.h, x, p.pitWidth, p.pitDepth);
        events.push({ type: 'drill', x, y });
        explode(state, x, y, { ...blastOf(p), radius: p.radius + p.pitWidth / 2 }, events);
      } else if (p.struck) {
        startBore(state, p, hit.side);
      } else {
        explode(state, x, y, blastOf(p), events);
      }
      return;
    }
    case 'mortar': {
      // How far in front of its own wheels the glob came down.
      const ahead = own ? (x - own.x) * own.facing - castleWidth(own) / 2 : -1;
      if (own && nearCastle(own, x, y, 95)) {
        repairCastle(state, p.side, x, y, p.repair, events);
        if (p.harden) harden(state, p.side, x, y, p.harden, events);
      } else if (hit.type === 'terrain' && ahead > 0 && ahead < RAMPART_REACH) {
        mound(state.h, x, 70, p.mound);
        events.push({ type: 'mound', x, y });
        events.push({ type: 'text', x, y: y - p.mound - 20, text: 'Rampart!', color: '#e8d3a0' });
      } else {
        explode(state, x, y, blastOf(p), events);
      }
      return;
    }
    case 'bloom': {
      if (own && nearCastle(own, x, y, 130)) {
        healCrew(state, p.side, p.heal, events);
        repairCastle(state, p.side, x, y, p.heal * 0.6, events);
        return;
      }
      thud(state, p, events, 30, 0.5);
      for (let side = 0; side < 2; side++) {
        const c = state.sides[side].castle;
        if (side !== p.side && nearCastle(c, x, y, 80)) {
          c.rooted = Math.max(c.rooted, p.root);
          events.push({ type: 'root', side });
        }
      }
      if (theirs(p, hit)) startThorn(state, p, hit.side, struckRoom(state, hit).index, events);
      return;
    }
    case 'gust': {
      if (theirs(p, hit)) {
        thud(state, p, events, 36, 0.5);
        startTwister(state, p, hit.side);
      } else {
        explode(state, x, y, blastOf(p), events);
      }
      events.push({ type: 'gust', x, y, radius: p.radius });
      for (let side = 0; side < 2; side++) {
        if (side === p.side) continue;
        const c = state.sides[side].castle;
        if (!nearCastle(c, x, y, p.radius * 0.8)) continue;
        const away = own ? Math.sign(c.x - own.x) || 1 : 1;
        shoveCastle(state, side, away * p.shove * give(c), p.side, events);
      }
      return;
    }
    case 'roller': {
      // The further it rolled, the bigger it got and the harder it lands.
      const heft = 0.7 + 0.35 * p.size;
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * heft, charDmg: p.charDmg * heft, radius: p.radius * heft }, events);
      if (p.knock && theirs(p, hit)) heave(state, p, hit.side, events);
      return;
    }
    case 'hive': {
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 1.5 }, events);
      releaseBees(state, p, events);
      return;
    }
    case 'bee': {
      if (hit.type === 'hero') damageHero(state, hit.side, hit.index, p.charDmg, p.side, events);
      else if (hit.type === 'room') damageCell(state, hit.side, hit.index, p.dmg * 0.6, p.side, events, p);
      events.push({ type: 'sting', x, y });
      return;
    }
    case 'pinball': {
      explode(state, x, y, blastOf(p), events);
      if (p.struck) startRicochet(state, p, hit, events);
      return;
    }
    case 'rocket': {
      pickpocket(state, p, () => explode(state, x, y, blastOf(p), events), events);
      flingCrackers(state, p, events);
      return;
    }
    case 'storm': {
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 0.3, charDmg: p.charDmg * 0.3 }, events);
      state.delayed.push({ t: 0.28, type: 'lightning', x, side: p.side, dmg: p.dmg, charDmg: p.charDmg });
      if (p.cloud) gather(state, p, events);
      return;
    }
    case 'comet': {
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 0.35, charDmg: p.charDmg * 0.35, crater: 8 }, events);
      events.push({ type: 'flare', x, y });
      // The sky answers either side of the flare, not all at once.
      const n = Math.max(2, p.bursts);
      for (let i = 0; i < n; i++) {
        state.delayed.push({
          t: 0.5 + ((i * 5) % n) * 0.13, type: 'comet', side: p.side,
          x: x + (i / (n - 1) - 0.5) * COMET_SPREAD + range(state.rng, -26, 26), y,
          dmg: p.dmg, charDmg: p.charDmg, radius: p.radius, crater: p.crater, burn: p.burn,
        });
      }
      if (p.seeker) seek(state, p, n, events);
      return;
    }
    case 'vortex': {
      if (p.swallow) swallow(state, p, events);
      events.push({ type: 'vortex', x, y, radius: p.radius, life: 0.3 + p.bursts * 0.16 });
      for (let i = 0; i < p.bursts; i++) {
        state.delayed.push({
          t: 0.18 + i * 0.16, type: 'vortex', side: p.side, x, y,
          dmg: p.dmg, charDmg: p.charDmg, radius: p.radius, last: i === p.bursts - 1, keeps: p.struck,
        });
      }
      return;
    }
    case 'chain': {
      explode(state, x, y, blastOf(p), events);
      arc(state, p, events);
      return;
    }
    case 'phantom': {
      events.push({ type: 'boo', x, y });
      if (hit.type === 'hero') {
        // It found them inside, where no wall is any help.
        damageHero(state, hit.side, hit.index, p.charDmg, p.side, events);
        explode(state, x, y, { ...blastOf(p), charDmg: 0 }, events);
      } else {
        explode(state, x, y, { ...blastOf(p), charDmg: p.charDmg * 0.45 }, events);
      }
      if (p.fright && p.struck) {
        const near = [];
        eachInBlast(state, x, y, p.radius + FRIGHT_REACH, null, (side, i) => { if (side !== p.side) near.push({ side, i }); });
        for (const { side, i } of near) flee(state, side, i, events);
      }
      return;
    }
    case 'puffer': {
      explode(state, x, y, blastOf(p), events);
      // Venom gets in at every window: walls are no help against it.
      if (p.venom && p.struck) {
        eachInBlast(state, x, y, p.radius + VENOM_REACH, null, (side, i) => {
          if (side !== p.side) envenom(state, side, i, events);
        });
      }
      flingSpikes(state, p, hit, events);
      return;
    }
    case 'siegebolt': {
      if (hit.type === 'hero') damageHero(state, hit.side, hit.index, p.charDmg, p.side, events);
      else if (hit.type === 'room') damageCell(state, hit.side, hit.index, p.dmg, p.side, events, p);
      events.push({ type: 'poke', x, y });
      return;
    }
    case 'spike': {
      if (hit.type === 'hero') {
        damageHero(state, hit.side, hit.index, p.charDmg, p.side, events);
        if (p.venom && hit.side !== p.side) envenom(state, hit.side, hit.index, events);
      } else if (hit.type === 'room') damageCell(state, hit.side, hit.index, p.dmg, p.side, events, p);
      events.push({ type: 'poke', x, y });
      return;
    }
    case 'acorn': {
      const acorn = { id: state.nextId++, type: 'acorn', side: p.side, x, y, ticks: 1, dmg: p.dmg, charDmg: p.charDmg, radius: p.radius, crater: p.crater };
      // Stuck to a keep, it goes wherever the keep goes.
      if (hit.side !== undefined) {
        const local = toLocal(state.sides[hit.side].castle, x, y);
        Object.assign(acorn, { host: hit.side, lx: local.x, ly: local.y });
      }
      leave(state, acorn);
      events.push({ type: 'stuck', x, y });
      return;
    }
    case 'spore': {
      explode(state, x, y, { ...blastOf(p), radius: 34 }, events);
      events.push({ type: 'spore', x, y, radius: p.radius });
      if (p.fungus) plant(state, p, events);
      return;
    }
    case 'anchor': {
      explode(state, x, y, blastOf(p), events);
      if (!own) return;
      const foe = 1 - p.side;
      const c = state.sides[foe].castle;
      if (!nearCastle(c, x, y, 60)) return;
      events.push({ type: 'yank', from: { x: own.x, y: own.y - 60 }, to: { x, y } });
      shoveCastle(state, foe, Math.sign(own.x - c.x) * p.haul * give(c), p.side, events);
      if (p.reel && theirs(p, hit)) {
        const room = struckRoom(state, hit);
        startReel(state, p, room.side, room.index);
      }
      return;
    }
    case 'ball': {
      explode(state, x, y, blastOf(p), events);
      if (!p.struck) return;
      statusInBlast(state, p, x, y, p.radius, events);
      const room = struckRoom(state, hit);
      startWreck(state, p, room.side, room.index);
      return;
    }
    case 'bottle': {
      thud(state, p, events, 32, 0.6);
      events.push({ type: 'shatter', x, y });
      startGalleon(state, p, events);
      return;
    }
    case 'jar': {
      thud(state, p, events, 28, 0.5);
      events.push({ type: 'shatter', x, y });
      if (theirs(p, hit)) startAnts(state, p, hit.side, events);
      return;
    }
    case 'bats': {
      if (hit.type === 'hero') {
        thud(state, p, events, p.radius, 0.4);
        startLatch(state, p, hit.side, hit.index);
        return;
      }
      const tally = own ? state.sides[p.side].tally : null;
      const before = tally ? tally.dmgDealt : 0;
      explode(state, x, y, blastOf(p), events);
      if (tally) drain(state, p.side, (tally.dmgDealt - before) * p.drain, { x, y }, events);
      return;
    }
    case 'bubble': {
      if (own && nearCastle(own, x, y, 100)) raiseShield(state, p, events);
      else {
        explode(state, x, y, blastOf(p), events);
        if (p.home && theirs(p, hit)) blowHome(state, p, events);
      }
      return;
    }
    case 'worm': {
      // Caught in the air it is only a modest bang; its trick is coming from below.
      explode(state, x, y, { ...blastOf(p), dmg: p.dmg * 0.7, charDmg: p.charDmg * 0.7 }, events);
      return;
    }
    default: {
      const bang = () => explode(state, x, y, blastOf(p), events);
      if (p.steal) pickpocket(state, p, bang, events);
      else bang();
      if (!p.struck) return;
      statusInBlast(state, p, x, y, p.radius, events);
      if (p.lights) light(state, p, x, y, events);
      if (p.flash && (hit.type === 'room' || hit.type === 'hero') && hit.side !== p.side) kindle(state, p, struckRoom(state, hit), events);
      if (p.melt && theirs(p, hit)) melt(state, p, struckRoom(state, hit), events);
      if (p.bullseye && hit.type === 'hero') {
        events.push({ type: 'text', x, y: y - 34, text: 'Bullseye!', color: '#ffd23f' });
        damageHero(state, hit.side, hit.index, p.charDmg * p.bullseye, p.side, events);
      }
      if (p.kind === 'frost') embrittle(state, struckRoom(state, hit), events);
      if (p.drip) {
        startDrip(state, p, hit, events);
        startOoze(state, p, hit);
      }
      if (p.reborn) {
        // It had lost some of its heat on the way through; the second coming is whole again.
        state.delayed.push({
          t: 0.35, type: 'reborn', side: p.side, x, y, dir: Math.sign(p.vx) || 1,
          dmg: (p.dmg / 0.55 ** p.pierced) * p.reborn, charDmg: (p.charDmg / 0.7 ** p.pierced) * p.reborn,
          radius: p.radius, crater: p.crater, burn: p.burn,
        });
      }
    }
  }
}

/** The room a shot struck: the one named, or the one its hero stood in. */
function struckRoom(state, hit) {
  const index = hit.type === 'room' ? hit.index : state.sides[hit.side].crew[hit.index].cell;
  const { castle } = state.sides[hit.side];
  return { side: hit.side, index, col: index % castle.cols, row: Math.floor(index / castle.cols) };
}

/** Faerie dust: what it touches glows, and the thrower's next turn hits it a third harder. */
function light(state, p, x, y, events) {
  const foe = 1 - p.side;
  const { castle, crew } = state.sides[foe];
  const points = [];
  eachInBlast(state, x, y, Math.max(34, p.radius * 1.8), (side, i) => {
    if (side !== foe || castle.cells[i].hp <= 0) return;
    castle.cells[i].mark = LIT_TURNS;
    points.push(cellCentre(castle, i));
  }, (side, i) => {
    if (side !== foe) return;
    crew[i].mark = LIT_TURNS;
    crew[i].revealed = true;
    points.push(heroPos(castle, crew[i]));
  });
  if (points.length) events.push({ type: 'lit', x, y, points });
}

/** Whatever `bang` does to their keep fills your Royal Fury out of theirs. */
function pickpocket(state, p, bang, events) {
  if (p.side !== 0 && p.side !== 1) return bang();
  const me = state.sides[p.side];
  const them = state.sides[1 - p.side];
  const before = me.tally.dmgDealt;
  bang();
  const loot = Math.min(Math.round(p.steal), Math.floor(them.fury));
  if (me.tally.dmgDealt <= before || loot <= 0) return undefined;
  them.fury -= loot;
  me.fury = Math.min(FURY_MAX, me.fury + loot);
  events.push({ type: 'steal', x: p.x, y: p.y, amount: loot, side: p.side });
  return undefined;
}

/** A third fireball into one room, and the whole place flashes over. */
function kindle(state, p, { side, index, col, row }, events) {
  if (!state.shot) return;
  const key = `${side}:${index}`;
  state.shot.flames ??= {};
  state.shot.flames[key] = (state.shot.flames[key] || 0) + 1;
  if (state.shot.flames[key] !== 3) return;
  const { castle } = state.sides[side];
  const at = cellCentre(castle, index);
  events.push({ type: 'flashover', x: at.x, y: at.y });
  strikeRoom(state, side, index, p.dmg * p.flash, p.charDmg * p.flash, p.side, events, 'fire');
  for (const [dc, dr] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
    const c = col + dc;
    const r = row + dr;
    const cell = castle.cells[r * castle.cols + c];
    if (c < 0 || c >= castle.cols || r < 0 || r >= castle.rows || !cell || cell.void || cell.hp <= 0) continue;
    cell.burn = Math.max(cell.burn, 2);
  }
}

/** Dragonfire takes a wall down a material. Timber has nowhere to go but up in flames. */
function melt(state, p, { side, index }, events) {
  const { castle } = state.sides[side];
  const cell = castle.cells[index];
  if (!state.shot || cell.hp <= 0) return;
  state.shot.melted ??= [];
  const key = `${side}:${index}`;
  if (state.shot.melted.includes(key)) return;
  state.shot.melted.push(key);
  if (cell.wall <= 2) {
    cell.burn = Math.max(cell.burn, 3);
    return;
  }
  const wall = Math.max(1, cell.wall - 2);
  const share = wallHealth(wall, 1) / wallHealth(cell.wall, 1);
  cell.wall = wall;
  cell.max = Math.round(cell.max * share);
  cell.hp = clamp(Math.round(cell.hp * share), 1, cell.max);
  reshape(cell);
  events.push({ type: 'melt', ...cellCentre(castle, index) });
}

/** Wet cement sets: the room of yours it landed on is a grade stronger from now on. */
function harden(state, side, x, y, grades, events) {
  const { castle } = state.sides[side];
  if (noHealing(state)) return;
  let best = null;
  eachInBlast(state, x, y, 60, (s, i, d) => {
    if (s === side && castle.cells[i].hp > 0 && (!best || d < best.d)) best = { i, d };
  });
  if (!best) return;
  const cell = castle.cells[best.i];
  const wall = Math.min(MAX_WALL, cell.wall + grades);
  if (wall === cell.wall) return;
  const before = cell.max;
  cell.max = Math.round((cell.max * wallHealth(wall, 1)) / wallHealth(cell.wall, 1));
  cell.wall = wall;
  cell.hp += cell.max - before;
  reshape(cell);
  events.push({ type: 'harden', ...cellCentre(castle, best.i) });
}

/** A great snowball in the foot throws the whole keep into the air, and it lands hard. */
function heave(state, p, side, events) {
  const { castle, crew } = state.sides[side];
  if (castle.wheels.hover) return;
  const jolt = p.knock * p.size * (1 - 0.4 * Math.max(0, castle.wheels.stability));
  events.push({ type: 'heave', side, x: castle.x, y: castle.y });
  for (let i = 0; i < castle.cols; i++) {
    if (castle.cells[i].hp > 0) damageCell(state, side, i, jolt, p.side, events, { x: castle.x, y: castle.y }, 'ball');
  }
  crew.forEach((_, i) => damageHero(state, side, i, jolt * 0.6, p.side, events));
}

/** A pricked hero throws at half strength when their turn comes. */
function envenom(state, side, index, events) {
  const { castle, crew } = state.sides[side];
  const hero = crew[index];
  if (!hero.alive || hero.venom > 0) return;
  hero.venom = 1;
  const at = heroPos(castle, hero);
  events.push({ type: 'venom', x: at.x, y: at.y });
}

/** A hero the ghost has found bolts for the most broken room there is. */
function flee(state, side, index, events) {
  const { castle, crew } = state.sides[side];
  const hero = crew[index];
  if (!hero.alive) return;
  const taken = crew.filter((other) => other !== hero && other.alive).map((other) => other.cell);
  // The most broken room, and between whole ones the one nearest the roof.
  const [to] = castle.cells.map((cell, i) => ({ cell, i }))
    .filter(({ cell, i }) => !cell.void && i !== hero.cell && !taken.includes(i))
    .sort((a, b) => cover(a.cell) - cover(b.cell) || b.cell.r - a.cell.r || a.cell.hp - b.cell.hp || a.i - b.i);
  const here = castle.cells[hero.cell];
  // Nowhere barer or higher than where it stands, and it stays put.
  if (!to || cover(to.cell) > cover(here) || (cover(to.cell) === cover(here) && to.cell.r <= here.r)) return;
  const from = heroPos(castle, hero);
  hero.cell = to.i;
  events.push({ type: 'flee', from, to: heroPos(castle, hero) });
}

/** The unicorn's thundercloud hangs on over their keep, to strike again. */
function gather(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const host = 1 - p.side;
  const { castle } = state.sides[host];
  if (Math.abs(p.x - castle.x) > halfSpan(castle) + 60) return;
  const ly = -castleHeight(castle) - 86;
  const local = toLocal(castle, p.x, p.y);
  leave(state, {
    id: state.nextId++, type: 'cloud', side: p.side, host, x: p.x, y: p.y, lx: clamp(local.x, -halfSpan(castle), halfSpan(castle)), ly,
    ticks: 1, dmg: p.dmg * p.cloud, charDmg: p.charDmg * p.cloud, radius: 40,
  });
  events.push({ type: 'cloud', x: p.x, y: castle.y + ly });
}

/** Puffball spores take root in the nearest of their rooms. */
function plant(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const host = 1 - p.side;
  const { castle } = state.sides[host];
  let best = null;
  eachInBlast(state, p.x, p.y, FUNGUS_REACH, (s, i, d) => {
    if (s === host && castle.cells[i].hp > 0 && (!best || d < best.d)) best = { i, d };
  });
  if (!best) return;
  const at = cellCentre(castle, best.i);
  const local = toLocal(castle, at.x, at.y);
  leave(state, {
    id: state.nextId++, type: 'fungus', side: p.side, host, x: at.x, y: at.y, lx: local.x, ly: local.y,
    rooms: [best.i], ticks: Math.round(p.fungus), dmg: p.dmg, charDmg: p.charDmg, radius: 30,
  });
  events.push({ type: 'fungus', x: at.x, y: at.y });
}

/** The mushrooms bite whoever they share a room with, then creep into one more. */
function creep(state, z, events) {
  const { castle } = state.sides[z.host];
  z.rooms = z.rooms.filter((i) => !castle.cells[i].void);
  for (const i of z.rooms) {
    events.push({ type: 'fungus', ...cellCentre(castle, i) });
    strikeRoom(state, z.host, i, z.dmg, z.charDmg, z.side, events, 'spore');
  }
  const next = [];
  for (const i of z.rooms) {
    const col = i % castle.cols;
    for (const n of [col > 0 ? i - 1 : -1, col < castle.cols - 1 ? i + 1 : -1, i + castle.cols, i - castle.cols]) {
      const cell = castle.cells[n];
      if (cell && !cell.void && cell.hp > 0 && !z.rooms.includes(n) && !next.includes(n)) next.push(n);
    }
  }
  if (next.length) z.rooms.push(next[int(state.rng, 0, next.length - 1)]);
}

/** The owl's last comet falls on whoever is nearest the flare, straight through the roof. */
function seek(state, p, n, events) {
  const { castle, crew } = state.sides[1 - p.side];
  const [prey] = crew.map((hero) => (hero.alive ? heroPos(castle, hero) : null)).filter(Boolean)
    .map((at) => ({ at, d: Math.hypot(at.x - p.x, at.y - p.y) }))
    .filter((q) => q.d < p.seeker)
    .sort((a, b) => a.d - b.d);
  if (!prey) return;
  state.delayed.push({
    t: 0.5 + n * 0.13 + 0.12, type: 'comet', side: p.side, x: prey.at.x, y: prey.at.y, pierce: 3,
    dmg: p.dmg * 1.6, charDmg: p.charDmg * 3, radius: p.radius * 0.8, crater: 8, burn: p.burn,
  });
  events.push({ type: 'spotted', x: prey.at.x, y: prey.at.y });
}

/** The void takes their shields and guards before it takes anything else. */
function swallow(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const { castle } = state.sides[1 - p.side];
  if (Math.abs(p.x - castle.x) > halfSpan(castle) + p.radius + 60) return;
  const had = castle.ward > 0 || castle.flak > 0 || castle.cells.some((c) => c.shield > 0);
  if (!had) return;
  castle.ward = 0;
  castle.flak = 0;
  for (const cell of castle.cells) if (cell.shield > 0) cell.shield = 0;
  events.push({ type: 'swallow', side: 1 - p.side, x: p.x, y: p.y });
}

/** Having burst on their keep, the bubble drifts back to wrap your own. */
function blowHome(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const { castle } = state.sides[p.side];
  const to = toWorld(castle, 0, -(BASE_H + (castle.rows * CELL_H) / 2));
  const soap = copy(state, p);
  Object.assign(soap, {
    ...PLAIN_CHILD, kind: 'soap', dead: false, age: 0, leftOwn: true, tx: to.x, ty: to.y,
    fx: p.x, fy: p.y, shield: p.shield * p.home,
    secs: clamp(Math.hypot(to.x - p.x, to.y - p.y) / SOAP_SPEED, 0.5, 1.4),
  });
  if (addChild(state, soap)) events.push({ type: 'soap', x: p.x, y: p.y });
}

function stepSoap(state, p, events) {
  p.age += DT;
  const k = Math.min(1, p.age / p.secs);
  const ease = k * k * (3 - 2 * k);
  const x = p.fx + (p.tx - p.fx) * ease;
  const y = p.fy + (p.ty - p.fy) * ease - Math.sin(k * Math.PI) * 190 + Math.sin(p.age * 9) * 7;
  Object.assign(p, { vx: (x - p.x) / DT, vy: (y - p.y) / DT, x, y });
  if (k < 1) return;
  p.dead = true;
  raiseShield(state, p, events);
}

/** Comes apart at the top of its arc, into three that go their own ways. */
function comeApart(state, p, events) {
  p.dead = true;
  events.push({ type: 'split', x: p.x, y: p.y });
  for (let i = 0; i < p.split; i++) {
    const bit = copy(state, p);
    Object.assign(bit, {
      ...PLAIN_CHILD, kind: p.kind, dead: false, age: 0, size: 0.85, leftOwn: true,
      vx: p.vx + (i - (p.split - 1) / 2) * SPLIT_APART, vy: i % 2 ? -110 : -50,
      rings: state.fields.map((ring) => ring.id),
    });
    addChild(state, bit);
  }
}

/** Frozen stone is brittle: it breaks more easily until the thrower's next turn is over. */
function embrittle(state, { side, index }, events) {
  const { castle } = state.sides[side];
  if (castle.cells[index].hp <= 0) return;
  castle.cells[index].brittle = 3;
  events.push({ type: 'brittle', ...cellCentre(castle, index) });
}

/** Acid splashes on into the rooms either side. */
function startOoze(state, p, hit) {
  const room = struckRoom(state, hit);
  const { castle } = state.sides[room.side];
  for (const step of [-1, 1]) {
    const col = room.col + step;
    if (col < 0 || col >= castle.cols || castle.cells[room.index + step].void) continue;
    state.delayed.push({
      t: 0.3, type: 'ooze', side: p.side, host: room.side, index: room.index + step,
      dmg: p.dmg * 0.45, charDmg: p.charDmg * 0.4, acid: p.corrode,
    });
  }
}

function ooze(state, d, events) {
  const { castle } = state.sides[d.host];
  const cell = castle.cells[d.index];
  events.push({ type: 'drip', ...cellCentre(castle, d.index) });
  strikeRoom(state, d.host, d.index, d.dmg, d.charDmg, d.side, events, 'acid');
  if (cell.hp > 0) cell.acid = Math.max(cell.acid, d.acid);
}

/** Acid that has landed on a keep goes on eating downwards, a floor on each of its owner's turns. */
function startDrip(state, p, hit, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const { side: host, col, row } = struckRoom(state, hit);
  const local = toLocal(state.sides[host].castle, p.x, p.y);
  leave(state, {
    id: state.nextId++, type: 'drip', side: p.side, host, col, row, x: p.x, y: p.y, lx: local.x, ly: local.y,
    ticks: Math.round(p.drip), dmg: p.dmg * 0.6, charDmg: p.charDmg * 0.5, radius: 10,
  });
  events.push({ type: 'stuck', x: p.x, y: p.y });
}

/** A firework's parting shots: they hop up, fall back and pop. */
function flingCrackers(state, p, events) {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const x = p.x - (p.vx / speed) * 18;
  const y = p.y - (p.vy / speed) * 18;
  events.push({ type: 'crackers', x, y });
  for (let i = 0; i < p.bursts; i++) {
    const bit = copy(state, p);
    Object.assign(bit, {
      ...PLAIN_CHILD,
      kind: 'cracker', dead: false, age: 0, size: 0.6, bursts: 0, pierce: 0, fuel: 0, pull: 0, leftOwn: true, steal: p.steal * 0.6,
      x, y, vx: (i - (p.bursts - 1) / 2) * 62 + range(state.rng, -26, 26), vy: -range(state.rng, 250, 420),
      gravity: 1.1, windMult: 0, dmg: p.dmg * 0.26, charDmg: p.charDmg * 0.34, radius: 22, crater: 3,
      rings: state.fields.map((ring) => ring.id),
    });
    addChild(state, bit);
  }
}

/** A star that has broken in: from here on it goes from room to room, off the outside walls. */
function startRicochet(state, p, hit, events) {
  const room = struckRoom(state, hit);
  const at = cellCentre(state.sides[room.side].castle, room.index);
  const star = copy(state, p);
  Object.assign(star, {
    ...PLAIN_CHILD,
    kind: 'ricochet', dead: false, age: 0, size: 0.8, host: room.side, col: room.col, row: room.row,
    dx: Math.sign(p.vx) || 1, dy: p.vy < 0 ? 1 : -1, left: Math.round(p.bursts),
    x: p.x, y: p.y, fx: p.x, fy: p.y, tx: at.x, ty: at.y, wait: 0, kindled: p.kindled, chill: p.chill,
  });
  nextRoom(state, star);
  if (!star.dead) addChild(state, star);
  events.push({ type: 'ricochet', x: p.x, y: p.y });
}

/** Picks the next room, turning back off anything that is not part of the keep. */
function nextRoom(state, p) {
  const { castle } = state.sides[p.host];
  const real = (col, row) => col >= 0 && col < castle.cols && row >= 0 && row < castle.rows && !castle.cells[row * castle.cols + col].void;
  if (!real(p.col + p.dx, p.row)) p.dx = -p.dx;
  const col = real(p.col + p.dx, p.row) ? p.col + p.dx : p.col;
  if (!real(col, p.row + p.dy)) p.dy = -p.dy;
  const row = real(col, p.row + p.dy) ? p.row + p.dy : p.row;
  if (col === p.col && row === p.row) {
    p.dead = true;
    return;
  }
  Object.assign(p, { col, row, fx: p.x, fy: p.y, wait: PIN_PACE });
  const at = cellCentre(castle, row * castle.cols + col);
  Object.assign(p, { tx: at.x, ty: at.y, vx: (at.x - p.x) / PIN_PACE, vy: (at.y - p.y) / PIN_PACE });
}

function stepRicochet(state, p, events) {
  p.age += DT;
  p.wait -= DT;
  const k = clamp(1 - p.wait / PIN_PACE, 0, 1);
  p.x = p.fx + (p.tx - p.fx) * k;
  p.y = p.fy + (p.ty - p.fy) * k;
  if (p.wait > 0) return;
  const { castle } = state.sides[p.host];
  events.push({ type: 'bounce', x: p.x, y: p.y, kind: 'crystal' });
  strikeRoom(state, p.host, p.row * castle.cols + p.col, p.dmg * 0.7, p.charDmg * 0.7, p.side, events);
  if (--p.left <= 0) {
    p.dead = true;
    return;
  }
  nextRoom(state, p);
}

/** An egg cracked at the top of its arc: a hatchling flies on, on the lookout for a roof. */
function hatch(state, p, events) {
  events.push({ type: 'split', x: p.x, y: p.y });
  const drake = copy(state, p);
  Object.assign(drake, {
    kind: 'drake', dead: false, age: 0, dir: Math.sign(p.vx) || 1, flown: 0, dropped: 0, bursts: p.bursts, leftOwn: true,
  });
  addChild(state, drake);
}

function stepDrake(state, p, events) {
  const foe = state.sides[1 - p.side].castle;
  const half = castleWidth(foe) / 2 + 10;
  p.age += DT;
  glide(state, p, p.side);
  p.flown += DRAKE_SPEED * DT;
  const along = (p.x - foe.x) * p.dir + half; // how far over the keep it has come
  const spacing = (2 * half) / p.bursts;
  if (p.dropped < p.bursts && along >= (p.dropped + 0.5) * spacing && along <= 2 * half + spacing) {
    const flame = copy(state, p);
    Object.assign(flame, {
      ...PLAIN_CHILD,
      kind: 'ember', dead: false, age: 0, size: 0.75, bursts: 0, vx: p.dir * 30, vy: 170, gravity: 1, windMult: 0,
      fuel: 0, pull: 0, leftOwn: true, kindled: p.kindled, chill: p.chill, melt: p.melt,
      // What the rings gave the egg goes off once, with the first flame.
      cluster: p.dropped ? 0 : p.cluster, thunder: p.dropped ? 0 : p.thunder,
      rings: state.fields.map((ring) => ring.id),
    });
    addChild(state, flame);
    p.dropped++;
  }
  if (p.flown > DRAKE_REACH || along > 2 * half + 90 || p.x < -100 || p.x > WORLD_W + 100) p.dead = true;
}

/** Out of the ashes: a loop that comes back round to the very spot it struck. */
function rise(state, d, events) {
  const spec = { kind: 'ashbird', gravity: 0, wind: 0, dmg: d.dmg, charDmg: d.charDmg, radius: d.radius, crater: d.crater, burn: d.burn };
  const bird = makeProjectile(state, d.side, spec, d.x, d.y, 0, 0);
  Object.assign(bird, { cx: d.x, cy: d.y - REBIRTH_LOOP, dir: d.dir, leftOwn: true, rings: state.fields.map((ring) => ring.id) });
  if (addChild(state, bird)) events.push({ type: 'rise', x: d.x, y: d.y });
}

function stepAshbird(state, p, events) {
  p.age += DT;
  const k = Math.min(1, p.age / REBIRTH_SECONDS);
  const a = Math.PI / 2 - p.dir * Math.PI * 2 * k; // off the bottom of the loop, and round
  const x = p.cx + Math.cos(a) * REBIRTH_LOOP;
  const y = p.cy + Math.sin(a) * REBIRTH_LOOP;
  Object.assign(p, { vx: (x - p.x) / DT, vy: (y - p.y) / DT, x, y });
  if (k >= 1) impact(state, p, { type: 'room' }, events);
}

/** A spark that jumps on from where it struck, to whatever of theirs is nearest. */
function arc(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const foe = 1 - p.side;
  const { castle, crew } = state.sides[foe];
  const targets = [];
  castle.cells.forEach((cell, i) => {
    const at = cellCentre(castle, i);
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (cell.hp > 0 && d > p.radius + 14 && d < ARC_REACH) targets.push({ room: i, at, d });
  });
  crew.forEach((hero, i) => {
    const at = heroPos(castle, hero);
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (hero.alive && d > p.radius && d < ARC_REACH) targets.push({ hero: i, at, d: d * 0.6 }); // drawn to the living
  });
  targets.sort((a, b) => a.d - b.d);
  let from = { x: p.x, y: p.y };
  targets.slice(0, p.bursts).forEach((t, n) => {
    const charge = p.ramp ? 0.5 + p.ramp * n : 0.65;
    events.push({ type: 'arc', from, to: t.at });
    if (t.room !== undefined) damageCell(state, foe, t.room, p.dmg * charge, p.side, events, t.at, 'chain');
    else damageHero(state, foe, t.hero, p.charDmg * (charge + 0.15) * (1 - 0.5 * cover(castle.cells[crew[t.hero].cell])), p.side, events);
    from = t.at;
  });
}

/** A pufferfish going off: spikes all round, past whatever it had already struck. */
function flingSpikes(state, p, hit, events) {
  const skip = [];
  if (hit.type === 'room' || hit.type === 'hero') {
    const { crew } = state.sides[hit.side];
    const index = hit.type === 'room' ? hit.index : crew[hit.index].cell;
    skip.push(`${hit.side}:${index}`, ...crew.filter((h) => h.cell === index).map((h) => h.id));
  }
  events.push({ type: 'spikes', x: p.x, y: p.y });
  for (let i = 0; i < p.bursts; i++) {
    const a = (i / p.bursts) * Math.PI * 2 + 0.2;
    const spike = copy(state, p);
    Object.assign(spike, {
      ...PLAIN_CHILD,
      kind: 'spike', dead: false, age: 0, life: 0.3, size: 0.7, bursts: 0, leftOwn: true, venom: p.venom,
      x: p.x + Math.cos(a) * 10, y: p.y + Math.sin(a) * 10, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560,
      gravity: 0.5, windMult: 0, dmg: p.dmg * 0.4, charDmg: p.charDmg * 0.6, radius: 10, crater: 0,
      skip: [...skip], rings: state.fields.map((ring) => ring.id),
    });
    addChild(state, spike);
  }
}

/** Leaves something on the field that acts in later turns. Old ones make way. */
function leave(state, hazard) {
  state.hazards.push(hazard);
  if (state.hazards.length > 8) state.hazards.shift();
}

export const hazardAt = (state, hazard) => (hazard.host === undefined
  ? hazard
  : toWorld(state.sides[hazard.host].castle, hazard.lx, hazard.ly));

/**
 * At the start of `side`'s turn: their acorns go off and their thunderclouds strike, and
 * the toadstools on their own keep bite and creep on. True if anything happened.
 */
export function tickHazards(state, side, events) {
  let happened = false;
  for (const z of state.hazards) {
    if (z.type === 'drip') {
      if (z.side !== side) continue;
      happened = dripDown(state, z, events) || happened;
      continue;
    }
    if (z.type === 'acorn') {
      if (z.side !== side) continue;
      const at = hazardAt(state, z);
      // Only one that stuck to a keep goes off against it.
      explode(state, at.x, at.y, { radius: z.radius, dmg: z.dmg, charDmg: z.charDmg, crater: z.crater, source: z.side, kind: 'acorn', keeps: z.host !== undefined }, events);
    } else if (z.type === 'cloud') {
      if (z.side !== side) continue;
      lightningStrike(state, { x: tallest(state.sides[z.host].castle, hazardAt(state, z).x), side: z.side, dmg: z.dmg, charDmg: z.charDmg }, events);
    } else {
      if (z.host !== side) continue; // mushrooms grow on their own keep's time
      creep(state, z, events);
    }
    z.ticks--;
    happened = true;
  }
  state.hazards = state.hazards.filter((z) => z.ticks > 0);
  return happened;
}

/** The middle of the highest column still standing: between equals, the one nearest `x`. */
function tallest(castle, x) {
  let best = null;
  castle.cells.forEach((cell, i) => {
    if (cell.hp <= 0) return;
    const at = cellCentre(castle, i).x;
    const d = Math.abs(at - x);
    if (!best || cell.r > best.r || (cell.r === best.r && d < best.d)) best = { r: cell.r, d, x: at };
  });
  return best ? best.x : x;
}

/** A floor further down: false once there is nothing left beneath it. */
function dripDown(state, z, events) {
  const { castle } = state.sides[z.host];
  z.row--;
  z.ticks--;
  const index = z.row * castle.cols + z.col;
  const cell = castle.cells[index];
  if (z.row < 0 || !cell || cell.void) {
    z.ticks = 0;
    return false;
  }
  const at = cellCentre(castle, index);
  const local = toLocal(castle, at.x, at.y);
  Object.assign(z, { x: at.x, y: at.y, lx: local.x, ly: local.y });
  events.push({ type: 'drip', x: at.x, y: at.y });
  if (cell.hp > 0) cell.acid = Math.max(cell.acid, 2);
  strikeRoom(state, z.host, index, z.dmg, z.charDmg, z.side, events);
  return true;
}

function raiseShield(state, p, events) {
  const { castle } = state.sides[p.side];
  const rooms = [];
  eachInBlast(state, p.x, p.y, 115, (side, i) => {
    const cell = castle.cells[i];
    if (side !== p.side || cell.hp <= 0) return;
    cell.shield = Math.round(p.shield);
    cell.shieldFor = 3;
    rooms.push(cellCentre(castle, i));
  });
  events.push({ type: 'shield', x: p.x, y: p.y, side: p.side, rooms });
}

/** Says so when a heal comes too late to count. */
const tooLate = (x, y) => ({ type: 'text', x, y: y - 30, text: 'No healing!', color: '#ff8a7a' });

export function repairCastle(state, side, x, y, amount, events) {
  const { castle } = state.sides[side];
  const barred = noHealing(state);
  let total = 0;
  eachInBlast(state, x, y, 110, (s, i) => {
    if (s !== side) return;
    const cell = castle.cells[i];
    // Rooms are visited from the ground up, so a fallen column is rebuilt in order.
    if (cell.hp <= 0 && !canStand(castle, i)) return;
    if (!barred) total += mendCell(cell, amount);
    // Flames are still put out: that is no repair.
    cell.burn = 0;
    cell.acid = 0;
    for (const z of state.hazards) if (z.type === 'fungus' && z.host === side) z.rooms = z.rooms.filter((room) => room !== i);
  });
  state.hazards = state.hazards.filter((z) => z.type !== 'fungus' || z.rooms.length);
  events.push(barred ? tooLate(x, y) : { type: 'repair', x, y, side, amount: total });
  return total;
}

export function healCrew(state, side, amount, events) {
  const s = state.sides[side];
  const barred = noHealing(state);
  let total = 0;
  for (const hero of s.crew) {
    if (!hero.alive) continue;
    const before = hero.hp;
    if (!barred) hero.hp = Math.min(hero.max, hero.hp + Math.round(amount));
    hero.burn = 0;
    hero.stun = 0;
    total += hero.hp - before;
    const p = heroPos(s.castle, hero);
    if (!barred) events.push({ type: 'heal', x: p.x, y: p.y, amount: hero.hp - before, side });
  }
  if (barred) events.push(tooLate(s.castle.x, s.castle.y - 120));
  return total;
}

function lightningStrike(state, strike, events) {
  const { x, side: source } = strike;
  let top = heightAt(state.h, x);
  let struck = false;
  for (let side = 0; side < 2; side++) {
    const { castle, crew } = state.sides[side];
    const half = gridWidth(castle) / 2;
    const lx = x - castle.x;
    if (Math.abs(lx) > half) continue;
    const col = clamp(Math.floor((lx + half) / CELL_W), 0, castle.cols - 1);
    const built = castle.cells.filter((cell) => cell.c === col && !cell.void);
    if (!built.length) continue;
    struck = true;
    const roof = BASE_H + (1 + Math.max(...built.map((cell) => cell.r))) * CELL_H;
    top = Math.min(top, toWorld(castle, lx, -roof).y);
    let hits = 0;
    const weights = [1, 0.8, 0.62];
    for (let row = castle.rows - 1; row >= 0 && hits < 3; row--) {
      const index = row * castle.cols + col;
      if (castle.cells[index].hp <= 0) continue;
      damageCell(state, side, index, strike.dmg * weights[hits], source, events, cellCentre(castle, index), 'storm');
      hits++;
    }
    crew.forEach((hero, i) => {
      if (!hero.alive || hero.cell % castle.cols !== col) return;
      damageHero(state, side, i, strike.charDmg * (1 - 0.65 * cover(castle.cells[hero.cell])), source, events);
    });
  }
  if (!struck) carve(state.h, x, heightAt(state.h, x), 22, state.base);
  events.push({ type: 'lightning', x, y: top });
}

function ellipseHit(o, x, y, pad) {
  const dx = (x - o.x) / (o.rx + pad);
  const dy = (y - o.y) / (o.ry + pad);
  return dx * dx + dy * dy <= 1;
}

/** What a ward's shield cannot hold: a ghost, and a lantern that is only light. */
export const PASSES_SHIELDS = new Set(['phantom', 'lantern', 'vortex']);

/** Is there still a piece of wall at this spot of a room? Gaps let shots through. */
export function solidAt(castle, cell, local) {
  if (cell.hp <= 0) return false;
  const { i, j } = pieceAt(local.x + gridWidth(castle) / 2 - cell.c * CELL_W, local.y + BASE_H + (cell.r + 1) * CELL_H);
  return !isBroken(cell, i, j);
}

function hitCastles(state, p, events) {
  const pad = 5 * p.size;
  for (let side = 0; side < 2; side++) {
    const { castle, crew } = state.sides[side];
    const local = toLocal(castle, p.x, p.y);
    const half = gridWidth(castle) / 2;
    const top = -castleHeight(castle);
    const inside = Math.abs(local.x) <= half + pad && local.y >= top - pad && local.y <= 2;

    if (side === p.side && (!p.leftOwn || p.kind === 'phantom')) {
      if (!inside) p.leftOwn = true;
      continue;
    }

    if (side !== p.side) {
      const reach = Math.hypot(halfSpan(castle), castleHeight(castle) / 2) + 30;
      const centre = toWorld(castle, 0, top / 2);
      const d = Math.hypot(p.x - centre.x, p.y - centre.y);
      if (!PASSES_SHIELDS.has(p.kind) && meetsShield(castle, p.px, p.py, p.x, p.y)) {
        p.dead = true;
        events.push({ type: 'ward', side, x: p.x, y: p.y });
        return true;
      }
      // Air defence picks off what flies at the keep; whatever it has aimed at never lands.
      if (castle.flak > 0 && d < reach + FLAK_REACH && (p.side === 0 || p.side === 1)
        && p.doomedBy === undefined && !p.rolling) engage(state, side, p, events);
      if (p.doomedBy === side && inside) {
        p.dead = true;
        events.push({ type: 'intercept', side, x: p.x, y: p.y });
        return true;
      }
      const gargoyle = castle.perks.gargoyle || 0;
      if (gargoyle && d < reach + 40 && !p.seen.includes(side)) {
        p.seen.push(side);
        if (chance(state.rng, 0.06 * gargoyle)) {
          p.dead = true;
          events.push({ type: 'gargoyle', side, x: p.x, y: p.y });
          return true;
        }
      }
    }

    if (!inside) continue;
    // A boomerang that comes home is simply caught.
    if (p.kind === 'boomerang' && side === p.side) {
      finishSlicing(state, p, events);
      events.push({ type: 'catch', x: p.x, y: p.y });
      return true;
    }
    const col = clamp(Math.floor((local.x + half) / CELL_W), 0, castle.cols - 1);
    const row = clamp(Math.floor((-local.y - BASE_H) / CELL_H), 0, castle.rows - 1);
    const index = row * castle.cols + col;
    const cell = castle.cells[index];
    if (p.kind === 'boomerang') {
      slice(state, p, side, solidAt(castle, cell, local) ? index : hullRoom(castle, local, pad), events);
      if (p.dead) return true;
      continue;
    }
    // Two can share a room once a floor has fallen in.
    const here = crew.map((_, i) => i).filter((i) => crew[i].alive && crew[i].cell === index);

    if (p.kind === 'phantom') {
      // Walls mean nothing to it. It looks for someone, and gives up a little way in.
      if (!cell.void) p.haunt += Math.hypot(p.vx, p.vy) * DT;
      const found = crew.findIndex((hero) => {
        const at = heroPos(castle, hero);
        return hero.alive && Math.hypot(p.x - at.x, p.y - at.y) <= CHAR_R + pad + 4;
      });
      if (found >= 0) impact(state, p, { type: 'hero', side, index: found }, events);
      else if (p.haunt >= 150) impact(state, p, { type: 'room', side, index }, events);
      else continue;
      return true;
    }

    if (solidAt(castle, cell, local)) {
      const key = `${side}:${index}`;
      if (p.skip.includes(key)) continue;
      if (p.pierce > 0) {
        p.pierce--;
        p.pierced++;
        p.skip.push(key);
        damageCell(state, side, index, p.dmg, p.side, events, p);
        if (p.burn > 0 && cell.hp > 0) cell.burn = Math.max(cell.burn, p.burn);
        for (const i of here) {
          p.skip.push(crew[i].id);
          damageHero(state, side, i, p.charDmg * 0.45, p.side, events);
        }
        p.dmg *= 0.55;
        p.charDmg *= 0.7;
        events.push({ type: 'pierce', x: p.x, y: p.y });
        continue;
      }
      return strike(state, p, { type: 'room', side, index }, events);
    }
    const touched = here.find((i) => {
      const at = heroPos(castle, crew[i]);
      return !p.skip.includes(crew[i].id) && Math.hypot(p.x - at.x, p.y - at.y) <= CHAR_R + pad;
    });
    if (touched !== undefined) return strike(state, p, { type: 'hero', side, index: touched }, events);
    const low = hullRoom(castle, local, pad);
    if (low >= 0 && !p.skip.includes(`${side}:${low}`)) return strike(state, p, { type: 'room', side, index: low }, events);
  }
  return false;
}

/** A lantern that has come to grief near enough to the other keep still goes to hang over it. */
const drawnIn = (state, p) => p.kind === 'lantern' && byKeep(state.sides[1 - p.side].castle, p.x);

/** A shot has come up against a room or a hero. Most land there; some have other ideas. */
function strike(state, p, hit, events) {
  const index = hit.type === 'room' ? hit.index : state.sides[hit.side].crew[hit.index].cell;
  if (p.kind === 'saw') startClimb(state, p, hit.side, index);
  else if (drawnIn(state, p)) startHover(state, p, events);
  else if (p.kind === 'keg' && hit.type === 'room') knock(state, p, hit.side, index, events);
  else if (p.kind === 'hopper' && p.hops > 0 && hit.side !== p.side) hopOff(state, p, events);
  else impact(state, p, hit, events);
  return true;
}

/** A powder keg comes off a wall or a roof and goes on sizzling. */
function knock(state, p, side, index, events) {
  const { castle } = state.sides[side];
  lightKeg(p);
  p.touched = true;
  const before = toLocal(castle, p.px, p.py);
  const roof = -(BASE_H + (Math.floor(index / castle.cols) + 1) * CELL_H);
  if (before.y < roof + 6) {
    p.vy = -Math.abs(p.vy) * 0.42;
    p.vx *= 0.6;
  } else {
    p.vx *= -0.34;
    p.vy *= 0.5;
  }
  Object.assign(p, { x: p.px, y: p.py });
  settleKeg(p);
  events.push({ type: 'bounce', x: p.x, y: p.y, kind: 'keg' });
}

/** A carrot bomb goes off, springs clear and comes down again further along. */
function hopOff(state, p, events) {
  p.hops--;
  explode(state, p.x, p.y, { ...blastOf(p), keeps: true }, events);
  const dir = Math.sign(p.vx) || 1;
  Object.assign(p, { vy: -Math.max(400, Math.abs(p.vy) * 0.5), vx: dir * clamp(Math.abs(p.vx) * 0.45, 130, 340), clear: 0.2 });
  events.push({ type: 'bounce', x: p.x, y: p.y, kind: 'ground' });
}

/** A boomerang saws through whatever room it crosses, once on the way out and once on the way back. */
function slice(state, p, side, index, events) {
  const { castle, crew } = state.sides[side];
  const key = `${side}:${index}`;
  if (index >= 0 && castle.cells[index].hp > 0 && !p.skip.includes(key)) {
    p.skip.push(key);
    p.cuts = (p.cuts || 0) + 1;
    const tally = p.leech && (p.side === 0 || p.side === 1) ? state.sides[p.side].tally : null;
    const before = tally ? tally.dmgDealt : 0;
    damageCell(state, side, index, p.dmg, p.side, events, p);
    if (p.burn > 0 && castle.cells[index].hp > 0) castle.cells[index].burn = Math.max(castle.cells[index].burn, p.burn);
    if (tally) drain(state, p.side, (tally.dmgDealt - before) * p.leech, { x: p.x, y: p.y }, events);
    events.push({ type: 'sawcut', x: p.x, y: p.y });
  }
  crew.forEach((hero, i) => {
    if (!hero.alive || p.skip.includes(hero.id)) return;
    const at = heroPos(castle, hero);
    if (Math.hypot(p.x - at.x, p.y - at.y) > CHAR_R + 5 * p.size) return;
    p.skip.push(hero.id);
    damageHero(state, side, i, p.charDmg * (1 - 0.4 * cover(castle.cells[hero.cell])), p.side, events);
  });
  if ((p.cuts || 0) >= 6) finishSlicing(state, p, events);
}

function finishSlicing(state, p, events) {
  p.dead = true;
  p.struck = (p.cuts || 0) > 0;
  aftermath(state, p, events, p);
}

/**
 * Lays out where a beam goes: straight legs, bent or split by whatever rings it meets
 * on the way. Rings are met once, the instant the beam is lit.
 */
function aimBeam(state, p, events) {
  let angle = Math.atan2(p.vy, p.vx);
  let { x, y } = p.legs.length ? p.legs[p.legs.length - 1] : p;
  if (!p.legs.length) p.legs.push({ x, y, a: angle });
  p.aimed = true;
  const clock = state.ringT + state.resolveTime;
  const rings = p.side === 0 || p.side === 1 ? state.fields : [];
  for (let d = 0; d < BEAM_REACH; d += BEAM_SAMPLE) {
    x += Math.cos(angle) * BEAM_SAMPLE;
    y += Math.sin(angle) * BEAM_SAMPLE;
    if (x < -250 || x > WORLD_W + 250 || y > WORLD_H || y < -500) break;
    if (x >= 0 && x <= WORLD_W && y >= heightAt(state.h, x)) break;
    for (const ring of rings) {
      if (p.rings.includes(ring.id) || (ring.side !== undefined && ring.side !== p.side) || NOT_FOR_BEAMS.has(ring.type)) continue;
      const at = ringAt(state, ring, clock);
      if (Math.hypot(x - at.x, y - at.y) > fieldRadius(ring.type) + 3 * p.size) continue;
      p.rings.push(ring.id);
      ring.spent = true;
      const before = state.projectiles.length;
      applyRing(state, p, { id: ring.id, type: ring.type, ...at }, events);
      if (ring.type === 'swift') p.life *= 1.3;
      if (ring.type === 'heavy') p.life *= 0.6;
      // Any new halves set off from the ring, and so does this one if it was turned.
      for (const child of state.projectiles.slice(before)) {
        child.legs.push({ x, y, a: Math.atan2(child.vy, child.vx) });
        child.aimed = false;
      }
      const turned = Math.atan2(p.vy, p.vx);
      if (turned !== angle) {
        angle = turned;
        p.legs.push({ x, y, a: angle });
      }
    }
  }
}

/** One bite of a beam: into the first thing on its way, be it wall, hero, rock or ground. */
function burnAlong(state, p, events) {
  const share = BEAM_TICK / BEAM_SECONDS;
  const found = [];
  let outside = false; // clear of the keep it was fired from
  // A room already opened but still standing: the beam passes in through the slit and
  // goes on burning at the far side of it, until there is nothing of the room left.
  let boring = null;

  /** This bite's worth of heat, into one room. */
  const heat = (room, cellNow) => {
    const bite = cellNow.max * beamHeat(p.level, cellNow.wall) * (p.dmg / p.dmgPlain);
    damageCell(state, room.side, room.index, bite * share, p.side, found, { x: room.x, y: room.y }, 'beam');
    if (p.burn > 0 && cellNow.hp > 0) cellNow.burn = Math.max(cellNow.burn, p.burn);
  };

  p.end = null;
  trace: for (let n = 0; n < p.legs.length; n++) {
    const leg = p.legs[n];
    const next = p.legs[n + 1];
    const length = next ? Math.hypot(next.x - leg.x, next.y - leg.y) : BEAM_REACH;
    for (let d = 0; d <= length; d += BEAM_SAMPLE) {
      const x = leg.x + Math.cos(leg.a) * d;
      const y = leg.y + Math.sin(leg.a) * d;
      p.end = { x, y, leg: n, on: 'air' };
      if (x < -250 || x > WORLD_W + 250 || y > WORLD_H || y < -500) break trace;

      for (let side = 0; side < 2; side++) {
        const { castle, crew } = state.sides[side];
        const local = toLocal(castle, x, y);
        const half = gridWidth(castle) / 2;
        const top = -castleHeight(castle);
        const inside = Math.abs(local.x) <= half && local.y >= top && local.y <= 0;
        if (side === p.side && !outside) {
          if (!inside) outside = true;
          continue;
        }
        if (side !== p.side && swatted(state, p, side, x, y, found)) {
          p.end.on = 'swatted';
          break trace;
        }
        if (!inside) continue;
        const col = clamp(Math.floor((local.x + half) / CELL_W), 0, castle.cols - 1);
        const row = clamp(Math.floor((-local.y - BASE_H) / CELL_H), 0, castle.rows - 1);
        const index = row * castle.cols + col;
        const cell = castle.cells[index];
        if (boring && (boring.side !== side || boring.index !== index)) break trace;
        if (-local.y >= BASE_H && solidAt(castle, cell, local)) {
          p.end.on = 'wall';
          let room = { side, index, x, y };
          let spill = false;
          const known = p.bored.some((b) => b.side === side && b.index === index);
          if (!known) {
            // Too tough to get any deeper: the heat stays in the last room it opened.
            spill = p.bored.length >= beamDepth(p.level, cell.wall);
            if (spill) room = p.bored[p.bored.length - 1];
            else p.bored.push(room);
          }
          boring = null;
          const target = state.sides[room.side].castle.cells[room.index];
          // Once that room is cut through there is no heating it from further on: its stump stays.
          if (spill && isCut(target)) break trace;
          heat(room, target);
          break trace;
        }
        // Still inside a room it has opened: unless far out-levelled, that room holds it.
        if (cell.hp > 0 && p.bored.some((b) => b.side === side && b.index === index) && beamDepth(p.level, cell.wall) !== Infinity) {
          boring = { side, index, x, y };
        }
        // Anyone in the way takes it full on, and it goes no further.
        const struck = crew.findIndex((hero, i) => {
          if (hero.cell !== index || (!hero.alive && !p.felled.includes(`${side}:${i}`))) return false;
          const at = heroPos(castle, hero);
          return Math.hypot(x - at.x, y - at.y) <= CHAR_R;
        });
        if (struck >= 0) {
          boring = null;
          p.end.on = 'hero';
          const hero = crew[struck];
          const harm = hero.max * beamHurt(p.level, hero.level) * (p.charDmg / p.charPlain);
          damageHero(state, side, struck, harm * share, p.side, found);
          if (p.burn > 0 && hero.alive) hero.burn = Math.max(hero.burn, p.burn);
          if (!hero.alive && !p.felled.includes(`${side}:${struck}`)) p.felled.push(`${side}:${struck}`);
          break trace;
        }
      }

      popBalloons(state, x, y, 5 * p.size, p.side, found);
      const block = state.obstacles.find((o) => ellipseHit(o, x, y, 4 * p.size));
      if (block) {
        p.end.on = 'obstacle';
        block.hp -= p.dmg * share;
        if (block.hp <= 0) {
          found.push({ type: 'obstacleBreak', x: block.x, y: block.y, kind: block.type });
          state.obstacles = state.obstacles.filter((o) => o !== block);
        }
        break trace;
      }
      const ground = heightAt(state.h, x);
      if (y >= state.liquidY && ground > y) {
        p.end.on = 'liquid';
        break trace;
      }
      if (y >= ground && x >= 0 && x <= WORLD_W) {
        // The ground gives too, a little at a time.
        p.end.on = 'ground';
        carve(state.h, x, y, p.crater * 0.8, state.base);
        break trace;
      }
    }
  }

  if (boring) {
    p.end = { x: boring.x, y: boring.y, leg: p.end.leg, on: 'wall' };
    heat(boring, state.sides[boring.side].castle.cells[boring.index]);
  }

  // Damage numbers are added up and shown once, when the beam goes out.
  for (const event of found) {
    if (event.type !== 'damage') {
      events.push(event);
      continue;
    }
    const same = p.hurt.find((e) => e.side === event.side && e.target === event.target
      && Math.hypot(e.x - event.x, e.y - event.y) < 4);
    if (same) same.amount += event.amount;
    else p.hurt.push({ ...event });
  }
  if (p.end) events.push({ type: 'sear', x: p.end.x, y: p.end.y, on: p.end.on });
}

/** A gargoyle can swat a beam aside, as it would anything else. A ward's shield cannot. */
function swatted(state, p, side, x, y, events) {
  const { castle } = state.sides[side];
  const top = -castleHeight(castle);
  const centre = toWorld(castle, 0, top / 2);
  const reach = Math.hypot(halfSpan(castle), castleHeight(castle) / 2) + 30;
  const d = Math.hypot(x - centre.x, y - centre.y);
  if (p.stoppedBy === side) return d < reach;
  if (d >= reach) return false;
  const gargoyle = castle.perks.gargoyle || 0;
  if (gargoyle && !p.seen.includes(side)) {
    p.seen.push(side);
    if (chance(state.rng, 0.06 * gargoyle)) {
      p.stoppedBy = side;
      events.push({ type: 'gargoyle', side, x, y });
      return true;
    }
  }
  return false;
}

function stepBeam(state, p, events) {
  if (!p.aimed) aimBeam(state, p, events);
  p.age += DT;
  p.tick -= DT;
  if (p.tick <= 0) {
    p.tick += BEAM_TICK;
    burnAlong(state, p, events);
  }
  if (p.age >= p.life) {
    p.dead = true;
    for (const event of p.hurt) events.push(event);
    p.struck = p.end?.on === 'wall' || p.end?.on === 'hero';
    if (p.end) aftermath(state, p, events, p.end);
  }
}

function stepRoller(state, p, events) {
  const going = rollStep(state.h, p);
  p.vx = p.dir * p.speed;
  p.vy = 0;
  p.age += DT;
  if (state.balloons.length) popBalloons(state, p.x, p.y, SNOWBALL * p.size, p.side, events);
  if (heightAt(state.h, p.x) >= state.liquidY) {
    p.dead = true;
    events.push({ type: 'splash', x: p.x, y: state.liquidY });
    return;
  }
  if (hitCastles(state, p, events)) return;
  if (!going || state.obstacles.some((o) => ellipseHit(o, p.x, p.y, 5 * p.size))) impact(state, p, { type: 'terrain' }, events);
}

/** Sends a counter-shot up from under the keep at one incoming shot. */
function engage(state, side, target, events) {
  const { castle } = state.sides[side];
  const mount = castle.mounts.find((m) => m.id === 'airdefence' && m.hp > 0);
  if (!mount) return;
  const from = mountPos(castle, mount);
  const spec = { kind: 'interceptor', gravity: 0, wind: 0, dmg: 0, charDmg: 0, radius: 0, crater: 0 };
  const q = makeProjectile(state, side, spec, from.x, from.y - 14, Math.atan2(target.y - from.y, target.x - from.x), FLAK_SPEED);
  q.target = target.id;
  if (!addChild(state, q)) return;
  castle.flak--;
  target.doomedBy = side;
  events.push({ type: 'intercepting', side, x: from.x, y: from.y - 14 });
}

/** A counter-shot chases its mark until the two meet and both are gone. */
function stepInterceptor(state, q, events) {
  const target = state.projectiles.find((p) => p.id === q.target && !p.dead);
  q.age += DT;
  if (!target || q.age > 2) {
    q.dead = true;
    events.push({ type: 'fizzle', x: q.x, y: q.y });
    return;
  }
  const dx = target.x - q.x;
  const dy = target.y - q.y;
  const d = Math.hypot(dx, dy);
  if (d <= FLAK_SPEED * DT + 12) {
    q.dead = true;
    target.dead = true;
    events.push({ type: 'intercept', side: q.side, x: target.x, y: target.y });
    return;
  }
  q.vx = (dx / d) * FLAK_SPEED;
  q.vy = (dy / d) * FLAK_SPEED;
  q.x += q.vx * DT;
  q.y += q.vy * DT;
}

/** The frost cannon's shot: down to the ground, then along it to the foot of the enemy keep. */
function stepFrostball(state, p, events) {
  const foe = 1 - p.side;
  const { castle } = state.sides[foe];
  p.age += DT;
  if (p.sliding) {
    p.x += p.dir * FROST_SPEED * DT;
    p.y = heightAt(state.h, p.x) - SNOWBALL;
    p.vx = p.dir * FROST_SPEED;
    p.vy = 0;
  } else {
    fly(state, p);
    if (p.y >= heightAt(state.h, p.x) - SNOWBALL) {
      p.sliding = true;
      events.push({ type: 'bounce', x: p.x, y: heightAt(state.h, p.x), kind: 'ground' });
    }
  }
  // A ward's shield stands on the ground, and stops this like anything else.
  if (meetsShield(castle, p.px, p.py, p.x, p.y)) {
    p.dead = true;
    events.push({ type: 'ward', side: foe, x: p.x, y: p.y });
    return;
  }
  if (Math.abs(p.x - castle.x) <= (castle.base * CELL_W) / 2 + 14) {
    p.dead = true;
    iceKeep(state, foe, p, p.side, events, p);
    return;
  }
  if (p.x < -250 || p.x > WORLD_W + 250 || p.age > 12) p.dead = true;
}

/** A burst hive: bees spill up and out, each with a hero in mind. */
function releaseBees(state, p, events) {
  if (p.side !== 0 && p.side !== 1) return;
  const prey = state.sides[1 - p.side].crew.filter((hero) => hero.alive)
    .sort((a, b) => distanceTo(state, 1 - p.side, a, p) - distanceTo(state, 1 - p.side, b, p));
  events.push({ type: 'swarm', x: p.x, y: p.y });
  const back = -(Math.sign(p.vx) || 1);
  for (let i = 0; i < p.bursts; i++) {
    const a = -Math.PI / 2 + (i - (p.bursts - 1) / 2) * 0.55;
    const bee = copy(state, p);
    Object.assign(bee, {
      ...PLAIN_CHILD,
      kind: 'bee', dead: false, age: 0, size: 0.6, bursts: 0, prey: prey.length ? prey[i % Math.min(prey.length, 3)].id : '',
      x: p.x + back * 14, y: p.y - 8, vx: Math.cos(a) * BEE_SPEED, vy: Math.sin(a) * BEE_SPEED,
    });
    addChild(state, bee);
  }
}

const distanceTo = (state, side, hero, from) => {
  const at = heroPos(state.sides[side].castle, hero);
  return Math.hypot(at.x - from.x, at.y - from.y);
};

function stepBee(state, p, events) {
  const foe = state.sides[1 - p.side];
  const alive = foe.crew.filter((hero) => hero.alive);
  const prey = alive.find((hero) => hero.id === p.prey) || alive[0];
  p.age += DT;
  if (!prey || p.age > BEE_LIFE) {
    p.dead = true;
    return;
  }
  if (p.age > 0.14) {
    const at = heroPos(foe.castle, prey);
    const want = Math.atan2(at.y - p.y, at.x - p.x) + Math.sin(p.age * 13 + p.id * 2) * 0.4;
    const have = Math.atan2(p.vy, p.vx);
    const turn = Math.atan2(Math.sin(want - have), Math.cos(want - have));
    rotate(p, clamp(turn, -BEE_TURN * DT, BEE_TURN * DT));
  }
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  if (hitCastles(state, p, events)) return;
  if (p.y >= heightAt(state.h, p.x)) p.dead = true;
}

/** The saw grips the face of a room and starts up the column. */
function startClimb(state, p, side, index) {
  const { castle } = state.sides[side];
  const cell = castle.cells[index];
  const edge = p.vx < 0 ? 1 : 0;
  const from = toLocal(castle, p.x, p.y);
  const x = wallAt(castle, cell.c + edge);
  p.rolling = false;
  // `x` and `up` are where it rides, measured in the keep: first up the wall it came in by.
  // `off` is how far it still is from there, `way` up or down, `dir` which tower comes next.
  p.climb = { side, col: cell.c, row: cell.r, cut: [], edge, way: 1, dir: edge ? -1 : 1, x, off: from.x - x, up: -from.y, hop: null, spent: false };
}

const wallAt = (castle, column) => -gridWidth(castle) / 2 + column * CELL_W;
const floorAt = (row) => BASE_H + row * CELL_H;

/** A room with something in it for a saw: a wall still standing, or someone inside. */
function cuttable({ castle, crew }, col, row) {
  const index = row * castle.cols + col;
  const cell = castle.cells[index];
  return !cell.void && (cell.hp > 0 || crew.some((hero) => hero.alive && hero.cell === index));
}

/**
 * The next room for a saw that has bites left: on along this tower the way it is going,
 * else the next tower inwards, else whatever is left behind it. Never one it has cut.
 */
function nextCut(keep, climb) {
  const { cols, rows } = keep.castle;
  const fresh = (col, row) => cuttable(keep, col, row) && !climb.cut.includes(row * cols + col);
  const along = (way) => {
    for (let row = climb.row + way; row >= 0 && row < rows; row += way) {
      if (fresh(climb.col, row)) return { col: climb.col, row };
    }
    return null;
  };
  const across = (dir) => {
    for (let col = climb.col + dir; col >= 0 && col < cols; col += dir) {
      const left = Array.from({ length: rows }, (_, row) => row).filter((row) => fresh(col, row));
      // Having gone up one it comes down the next from the roof, and the other way about.
      if (left.length) return { col, row: climb.way > 0 ? left[left.length - 1] : left[0], dir };
    }
    return null;
  };
  return along(climb.way) || across(climb.dir) || along(-climb.way) || across(-climb.dir);
}

/** Jumps across to the next tower: over the roofs, or a short skip along the bottom. */
function leap(castle, climb, next) {
  const way = -climb.way;
  const from = { x: climb.x + climb.off, up: climb.up };
  const to = { x: wallAt(castle, next.col + 0.5), up: floorAt(next.row + (way < 0 ? 1 : 0)) };
  const apex = way < 0 ? Math.max(from.up + CELL_H / 2, to.up) + 22 : Math.max(from.up, to.up) + 18;
  const lift = apex - (from.up + to.up) / 2;
  // Timed by how far it really goes, so that a high jump is not a quick one.
  const seconds = Math.max(SAW_HOP, (Math.abs(to.x - from.x) + 2 * apex - from.up - to.up) / 300);
  Object.assign(climb, { col: next.col, row: next.row, way, dir: next.dir, hop: { from, to, lift, seconds, k: 0 } });
}

function sawBite(state, p, events) {
  const climb = p.climb;
  const keep = state.sides[climb.side];
  const { castle, crew } = keep;
  // It may have come down since the saw set off for it.
  const index = climb.row * castle.cols + climb.col;
  if (cuttable(keep, climb.col, climb.row)) {
    const bite = 1 - 0.2 * climb.cut.length;
    events.push({ type: 'sawcut', x: p.x, y: p.y });
    if (castle.cells[index].hp > 0) damageCell(state, climb.side, index, p.dmg * bite, p.side, events, p);
    crew.forEach((hero, i) => {
      if (hero.alive && hero.cell === index) damageHero(state, climb.side, i, p.charDmg * 0.7 * bite, p.side, events);
    });
    climb.cut.push(index);
  }
  const next = climb.cut.length < SAW_BITES ? nextCut(keep, climb) : null;
  if (!next) climb.spent = true;
  else if (next.col !== climb.col) leap(castle, climb, next);
  else {
    climb.way = Math.sign(next.row - climb.row);
    climb.row = next.row;
  }
}

function stepSaw(state, p, events) {
  const climb = p.climb;
  const { castle } = state.sides[climb.side];
  const speed = CELL_H / SAW_PACE;
  const was = { x: p.x, y: p.y };
  const { hop } = climb;
  if (hop) {
    hop.k = Math.min(1, hop.k + DT / hop.seconds);
    const { from, to, lift, k } = hop;
    climb.x = from.x + (to.x - from.x) * k;
    climb.off = 0;
    climb.up = from.up + (to.up - from.up) * k + lift * 4 * k * (1 - k);
    if (k >= 1) climb.hop = null;
  } else {
    climb.off *= 1 - 18 * DT;
    climb.up += climb.way * speed * DT;
  }
  ({ x: p.x, y: p.y } = toWorld(castle, climb.x + climb.off, -climb.up));
  p.vx = (p.x - was.x) / DT;
  p.vy = (p.y - was.y) / DT;
  p.age += DT;
  if (hop) return;
  const past = (climb.up - floorAt(climb.row + 0.5)) * climb.way;
  // Done: out through the far side of the last room it cut, and gone.
  if (climb.spent) p.dead = past >= CELL_H / 2;
  // It bites a room as it passes the middle of it.
  else if (past >= 0) sawBite(state, p, events);
}

function stepWorm(state, p, events) {
  const up = burrowStep(state, p, p.side, p.tunnel);
  const ground = heightAt(state.h, p.x);
  p.age += DT;
  if (ground >= state.liquidY || p.x <= 0 || p.x >= WORLD_W) {
    p.dead = true;
    events.push({ type: 'splash', x: p.x, y: state.liquidY });
    return;
  }
  p.dust = (p.dust || 0) + DT;
  if (p.dust > 0.05) {
    p.dust = 0;
    events.push({ type: 'dig', x: p.x, y: ground });
  }
  if (!up) return;
  p.dead = true;
  events.push({ type: 'erupt', x: p.x, y: ground });
  // Coming up underneath a keep is a hit; wearing out in open ground is not.
  const under = state.sides.findIndex(({ castle }, side) => side !== p.side && Math.abs(p.x - castle.x) <= castleWidth(castle) / 2);
  p.struck = under >= 0;
  explode(state, p.x, ground - 22, { ...blastOf(p), dmg: p.dmg * 0.6, charDmg: p.charDmg * 0.6 }, events);
  if (p.struck) startMaw(state, p, under, p.x);
}

/** Bats swerve at whoever they can see close by. */
function swoop(state, p) {
  const { castle, crew } = state.sides[1 - p.side];
  let prey = null;
  let best = 170;
  for (const hero of crew) {
    if (!hero.alive || cover(castle.cells[hero.cell]) > 0.7) continue;
    const at = heroPos(castle, hero);
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d < best) {
      best = d;
      prey = at;
    }
  }
  if (!prey) return;
  const want = Math.atan2(prey.y - p.y, prey.x - p.x);
  const have = Math.atan2(p.vy, p.vx);
  rotate(p, clamp(Math.atan2(Math.sin(want - have), Math.cos(want - have)), -4 * DT, 4 * DT));
}

/** A Hunter Ring's shot leans towards whoever it can reach. */
function hunt(state, p) {
  const { castle, crew } = state.sides[1 - p.side];
  let prey = null;
  let best = SEEK_SIGHT;
  for (const hero of crew) {
    if (!hero.alive) continue;
    const at = heroPos(castle, hero);
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d < best) {
      best = d;
      prey = at;
    }
  }
  if (!prey) return;
  const want = Math.atan2(prey.y - p.y, prey.x - p.x);
  const have = Math.atan2(p.vy, p.vx);
  const turn = SEEK_TURN * p.seek * DT;
  rotate(p, clamp(Math.atan2(Math.sin(want - have), Math.cos(want - have)), -turn, turn));
}

/** A meteor called down by the owl. */
function dropComet(state, d) {
  const toward = d.side === 0 ? 1 : -1;
  const fall = { kind: 'meteor', gravity: 0.6, wind: 0, dmg: d.dmg, charDmg: d.charDmg, radius: d.radius, crater: d.crater, burn: d.burn };
  const from = Math.max(-420, d.y - 640);
  const rock = makeProjectile(state, d.side, fall, d.x - toward * 70, from, 0, 0);
  rock.vx = toward * 90;
  rock.vy = 520;
  rock.leftOwn = true;
  if (d.pierce) {
    // One with a mark to hit is dropped so as to arrive just there.
    const g = GRAVITY * state.gravityMult * fall.gravity;
    rock.x = d.x - rock.vx * ((Math.sqrt(rock.vy ** 2 + 2 * g * (d.y - from)) - rock.vy) / g);
    rock.pierce = d.pierce;
    rock.size = 1.5;
  }
  rock.rings = state.fields.map((ring) => ring.id);
  addChild(state, rock);
}

function vortexPulse(state, d, events) {
  eachInBlast(state, d.x, d.y, d.keeps ? d.radius : -1,
    (s, i) => damageCell(state, s, i, d.dmg, d.side, events, d, 'vortex'),
    (s, i, dist, shelter) => damageHero(state, s, i, d.charDmg * (1 - 0.5 * shelter), d.side, events));
  if (!d.last) return;
  explode(state, d.x, d.y, { radius: d.radius * 0.6, dmg: d.dmg * 2.5, charDmg: d.charDmg * 2, crater: 20, source: d.side, kind: 'vortex', keeps: d.keeps }, events);
  // The collapse drags a keep in after it.
  if (d.side !== 0 && d.side !== 1) return;
  const foe = 1 - d.side;
  const c = state.sides[foe].castle;
  if (Math.abs(c.x - d.x) < d.radius + castleWidth(c) / 2) shoveCastle(state, foe, clamp(d.x - c.x, -45, 45) * give(c), d.side, events);
}

/** A castle weapon follows its thrower, with whatever the whole throw has been blessed by. */
function launch(state, d, events) {
  const p = makeProjectile(state, d.side, d.spec, d.x, d.y, d.angle, d.speed);
  const roll = p.kind === 'frostball';
  if (roll) {
    p.dir = Math.sign(state.sides[1 - d.side].castle.x - d.x) || 1;
    p.utility = d.spec.utility;
  }
  if (!addChild(state, p)) return;
  for (const boon of (!roll && state.shot?.boons) || []) {
    p.rings.push(boon.id);
    enchant(state, p, boon.type);
  }
  events.push({ type: 'gearshot', side: d.side, id: d.id, x: d.x, y: d.y });
}

/** Whatever was due a little after a shot landed. */
export function stepDelayed(state, d, events) {
  if (d.type === 'launch') launch(state, d, events);
  else if (d.type === 'lightning') lightningStrike(state, d, events);
  else if (d.type === 'reborn') rise(state, d, events);
  else if (d.type === 'comet') dropComet(state, d);
  else if (d.type === 'vortex') vortexPulse(state, d, events);
  else if (d.type === 'sap') undermine(state, d, events);
  else if (d.type === 'ooze') ooze(state, d, events);
}

/** The mole arrives: the ground goes from under the keep and its footing is shaken. */
function undermine(state, d, events) {
  const foe = 1 - d.side;
  const { castle } = state.sides[foe];
  events.push({ type: 'erupt', x: d.x, y: heightAt(state.h, d.x) });
  pit(state.h, d.x, 100, d.depth);
  castle.cells.forEach((cell, i) => {
    if (cell.r !== 0 || cell.hp <= 0 || Math.abs(cellCentre(castle, i).x - d.x) > 80) return;
    damageCell(state, foe, i, d.dmg, d.side, events, cellCentre(castle, i), 'drill');
  });
  settleCastle(state, foe, d.side, events);
}


export function stepProjectile(state, p, events) {
  // Still waiting for its turn to leave.
  if (p.hold > 0) {
    p.hold -= DT;
    return;
  }
  // Where it was a step ago: what came between then and now is judged by both.
  p.px = p.x;
  p.py = p.y;
  if (ACTS[p.kind]) {
    ACTS[p.kind](state, p, events);
    return;
  }
  if (p.hovering) {
    stepLantern(state, p, events);
    return;
  }
  if (p.kind === 'beam') {
    stepBeam(state, p, events);
    return;
  }
  if (p.kind === 'interceptor') {
    stepInterceptor(state, p, events);
    return;
  }
  if (p.kind === 'frostball') {
    stepFrostball(state, p, events);
    return;
  }
  if (p.kind === 'bee') {
    stepBee(state, p, events);
    return;
  }
  if (p.kind === 'ricochet') {
    stepRicochet(state, p, events);
    return;
  }
  if (p.kind === 'drake') {
    stepDrake(state, p, events);
    return;
  }
  if (p.kind === 'ashbird') {
    stepAshbird(state, p, events);
    return;
  }
  if (p.kind === 'soap') {
    stepSoap(state, p, events);
    return;
  }
  if (p.climb) {
    stepSaw(state, p, events);
    return;
  }
  if (p.burrow) {
    stepWorm(state, p, events);
    return;
  }
  if (p.rolling) {
    stepRoller(state, p, events);
    return;
  }
  const { puffed, pounce } = p;
  fly(state, p);
  if (p.puffed && !puffed) {
    Object.assign(p, { size: p.size * 1.6, radius: p.radius * 1.2 });
    events.push({ type: 'puff', id: p.id, at: p.markAt ?? p.age, x: p.x, y: p.y, side: p.side });
  }
  if (pounce === 2 && !p.pounce) events.push({ type: 'pounce', x: p.x, y: p.y });
  if (p.clear > 0) p.clear -= DT;
  if (p.kind === 'bats' && p.age > 0.2 && (p.side === 0 || p.side === 1)) swoop(state, p);
  if (p.seek && p.age > 0.2) hunt(state, p);
  if (p.kind === 'arrow') p.flown = (p.flown || 0) + Math.hypot(p.vx, p.vy) * DT;
  // On the way home a boomerang may cut the same rooms again.
  if (p.kind === 'boomerang' && !p.back && Math.sign(p.vx) === Math.sign(p.pull)) {
    p.back = true;
    p.skip = [];
  }
  if (p.lit && p.fuse <= 0) {
    impact(state, p, { type: 'terrain' }, events);
    return;
  }
  // A lantern makes for the other keep, and sweeps over it once it is there or on its way down.
  if (p.kind === 'lantern' && p.age > 0.3 && lanternArrived(state.sides[1 - p.side].castle, p.x, p.y, p.vy)) {
    startHover(state, p, events);
    return;
  }

  if (hatches(p) && (p.side === 0 || p.side === 1)) {
    p.dead = true;
    hatch(state, p, events);
    return;
  }
  if (splits(p)) {
    comeApart(state, p, events);
    return;
  }

  if (p.x < -250 || p.x > WORLD_W + 250 || p.y > WORLD_H || p.age > (p.life || 12)) {
    p.dead = true;
    return;
  }

  // Only players' shots use rings, and a ring raised by a sigil only serves its own side.
  for (const ring of p.side === 0 || p.side === 1 ? state.fields : []) {
    if (p.rings.includes(ring.id) || (ring.side !== undefined && ring.side !== p.side)) continue;
    const at = ringAt(state, ring, state.ringT + state.resolveTime);
    if (Math.hypot(p.x - at.x, p.y - at.y) <= fieldRadius(ring.type) + 3 * p.size) {
      p.rings.push(ring.id);
      ring.spent = true; // the rest of this volley may still use it; then it is gone
      applyRing(state, p, { id: ring.id, type: ring.type, ...at }, events);
    }
  }

  if (state.balloons.length) popBalloons(state, p.x, p.y, 4 * p.size, p.side, events);

  if (!(p.clear > 0) && hitCastles(state, p, events)) return;

  for (const o of state.obstacles) {
    if (!ellipseHit(o, p.x, p.y, 5 * p.size)) continue;
    if (o.type === 'mushroom' || o.type === 'crystal') {
      const nx = (p.x - o.x) / (o.rx * o.rx);
      const ny = (p.y - o.y) / (o.ry * o.ry);
      if (bounceOff(p, nx, ny, o.type === 'mushroom' ? 0.86 : 0.97)) {
        p.bumps++;
        events.push({ type: 'bounce', x: p.x, y: p.y, kind: o.type });
        if (p.bumps > 4) impact(state, p, { type: 'obstacle' }, events);
        return;
      }
    } else {
      if (drawnIn(state, p)) startHover(state, p, events);
      else impact(state, p, { type: 'obstacle' }, events);
      return;
    }
  }

  const ground = heightAt(state.h, p.x);
  if (p.y >= state.liquidY && ground > p.y) {
    p.dead = true;
    events.push({ type: 'splash', x: p.x, y: state.liquidY });
    return;
  }
  if (p.y >= ground && p.x >= 0 && p.x <= WORLD_W) {
    const { x } = p;
    const how = touchGround(state, p);
    if (how === 'hop') explode(state, x, ground - 4, { ...blastOf(p), keeps: false }, events);
    if (how) {
      events.push({ type: how === 'burrow' ? 'erupt' : 'bounce', x: p.x, y: how === 'burrow' ? ground : p.y, kind: how === 'roll' ? 'snow' : 'ground' });
    } else if (drawnIn(state, p)) {
      startHover(state, p, events);
    } else {
      impact(state, p, { type: 'terrain' }, events);
    }
  }
}
