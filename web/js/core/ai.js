// The computer opponent. It searches many aims with a cheap trace, replays the best
// ones on a copy of the battle, then adds human-sized aiming error based on skill.
import { GRAVITY, DT, WORLD_W, WORLD_H, CELL_W, CELL_H, BASE_H, CHAR_R, FURY_MAX, clamp } from './config.js';
import { makeRng, next, range, int, chance, pick, gauss } from './rng.js';
import { heightAt } from './terrain.js';
import { toLocal, heroPos, castleWidth, castleHeight, castleSize, perkSlots, MAX_CASTLE_LEVEL } from './castle.js';
import { standsOn } from './rings.js';
import { FIELDS } from './data/fields.js';
import { distanceToCell } from './damage.js';
import { solidAt, rollStep, startRoll } from './projectiles.js';
import { unsupported } from './structure.js';
import { cover, clampWall } from './walls.js';
import { fire, resolveAll, shotSpec, muzzle, usableHeroes, drive } from './battle.js';
import { HEROES, HERO_BY_ID } from './data/heroes.js';
import { PERKS } from './data/perks.js';

export const aiSkill = (level, rankPoints = 0) => clamp(0.16 + 0.033 * (level - 1) + rankPoints / 16000, 0.16, 0.93);

function traceShot(state, side, spec, origin, angle, speed) {
  let { x, y } = origin;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  let leftOwn = false;
  let bounces = spec.bounces || 0;
  const gravity = GRAVITY * state.gravityMult * spec.gravity;
  const ball = { size: 1 };
  for (let i = 0; i < 1100 + (ball.rolling ? 700 : 0); i++) {
    if (ball.rolling) {
      const going = rollStep(state.h, ball);
      ({ x, y } = ball);
      if (heightAt(state.h, x) >= state.liquidY) return null;
      if (!going) return { x, y, type: 'terrain' };
    } else {
      vy += gravity * DT;
      vx += state.wind * spec.wind * DT;
      x += vx * DT;
      y += vy * DT;
    }
    if (x < -200 || x > WORLD_W + 200 || y > WORLD_H) return null;
    for (let s = 0; s < 2; s++) {
      const { castle, crew } = state.sides[s];
      if (Math.abs(x - castle.x) > 300) {
        if (s === side) leftOwn = true;
        continue;
      }
      const local = toLocal(castle, x, y);
      const half = castleWidth(castle) / 2;
      const inside = Math.abs(local.x) <= half + 5 && local.y >= -castleHeight(castle) - 5 && local.y <= 2;
      if (s === side && !leftOwn) {
        if (!inside) leftOwn = true;
        continue;
      }
      if (!inside) continue;
      const col = clamp(Math.floor((local.x + half) / CELL_W), 0, castle.cols - 1);
      const row = clamp(Math.floor((-local.y - BASE_H) / CELL_H), 0, castle.rows - 1);
      const index = row * castle.cols + col;
      if (solidAt(castle, castle.cells[index], local)) return { x, y, type: 'room' };
      const touching = crew.some((h) => {
        if (!h.alive || h.cell !== index) return false;
        const p = heroPos(castle, h);
        return Math.hypot(p.x - x, p.y - y) <= CHAR_R + 5;
      });
      if (touching) return { x, y, type: 'hero' };
    }
    for (const o of state.obstacles) {
      const dx = (x - o.x) / (o.rx + 5);
      const dy = (y - o.y) / (o.ry + 5);
      if (dx * dx + dy * dy <= 1) return { x, y, type: 'obstacle' };
    }
    const ground = heightAt(state.h, x);
    if (ball.rolling) continue;
    if (y >= state.liquidY && ground > y) return null;
    if (y >= ground) {
      if (spec.kind === 'roller') {
        Object.assign(ball, { x, y: ground });
        startRoll(ball, vx);
        continue;
      }
      if (bounces > 0) {
        bounces--;
        y = ground - 2;
        vy = -Math.abs(vy) * 0.56;
        vx *= 0.7;
        continue;
      }
      return { x, y: ground, type: 'terrain' };
    }
  }
  return null;
}

/** How much the AI "knows" about a hero's position: walls hide them until they act. */
function knowledge(state, enemy, hero, skill) {
  const castle = state.sides[enemy].castle;
  if (cover(castle.cells[hero.cell]) < 0.5) return 1; // they can be seen
  if (hero.revealed) return 0.35 + 0.65 * skill;
  return 0.18;
}

/** Quick estimate of what a blast at a point would be worth, without changing anything. */
function estimate(state, side, spec, hit, skill) {
  const enemy = 1 - side;
  const me = state.sides[side].castle;
  const foe = state.sides[enemy];
  const radius = Math.max(14, spec.radius);
  let score = 0;
  let nearest = Infinity;
  const doomed = new Set();
  for (const cell of foe.castle.cells) {
    if (cell.hp <= 0) continue;
    const d = distanceToCell(foe.castle, cell, hit.x, hit.y);
    nearest = Math.min(nearest, d);
    if (d > radius) continue;
    const dealt = Math.min(cell.hp, spec.dmg * (1 - 0.6 * (d / radius)));
    score += dealt;
    // Softening the ground floor is worth extra to anyone who knows what stands on it.
    if (cell.r === 0) score += dealt * 0.4 * skill;
    if (dealt >= cell.hp) doomed.add(cell);
  }
  if (doomed.size) {
    // What would cave in behind the rooms this finishes off.
    const after = { cols: foe.castle.cols, cells: foe.castle.cells.map((c) => (doomed.has(c) ? { ...c, hp: 0 } : c)) };
    for (const i of unsupported(after)) score += after.cells[i].hp * skill;
  }
  for (const hero of foe.crew) {
    if (!hero.alive) continue;
    const p = heroPos(foe.castle, hero);
    const d = Math.max(0, Math.hypot(p.x - hit.x, p.y - hit.y) - CHAR_R);
    nearest = Math.min(nearest, d);
    if (d > radius) continue;
    const shelter = cover(foe.castle.cells[hero.cell]);
    const dmg = spec.charDmg * (1 - 0.6 * (d / radius)) * (1 - 0.78 * shelter);
    const k = knowledge(state, enemy, hero, skill);
    score += 2 * Math.min(hero.hp, dmg) * k + (dmg >= hero.hp ? 70 * k : 0);
  }
  score *= spec.count || 1;

  const nearOwn = Math.abs(hit.x - me.x) < castleWidth(me) / 2 + 80 && hit.y > me.y - castleHeight(me) - 80;
  if (spec.kind === 'mortar' || spec.kind === 'bloom') {
    if (nearOwn) {
      let need = 0;
      for (const c of me.cells) need += Math.min(c.max - c.hp, spec.repair || spec.heal * 0.6);
      if (spec.heal) {
        for (const h of state.sides[side].crew) if (h.alive) need += 2 * Math.min(h.max - h.hp, spec.heal);
      }
      score = need * 0.8 - 12;
    }
  } else if (nearOwn) {
    score -= 140;
  }
  if (spec.kind === 'drill' && hit.type === 'terrain' && Math.abs(hit.x - foe.castle.x) < castleWidth(foe.castle) / 2 + 30) {
    score += 90;
  }
  if (spec.kind === 'storm' && Math.abs(hit.x - foe.castle.x) < castleWidth(foe.castle) / 2) {
    score += spec.dmg * 1.6;
  }
  // What follows the first strike: stars from above, or bees hunting from nearby.
  if (spec.kind === 'starfall' && Math.abs(hit.x - foe.castle.x) < castleWidth(foe.castle) / 2 + 20) {
    score += spec.dmg * spec.bursts * 0.8;
  }
  if (spec.kind === 'hive' && Math.abs(hit.x - foe.castle.x) < castleWidth(foe.castle) / 2 + 90) {
    score += spec.charDmg * spec.bursts * 0.6;
  }
  if (score <= 0 && nearest !== Infinity) score = -nearest * 0.05 - 1;
  return score;
}

function snapshot(state) {
  return state.sides.map((s) => ({
    cells: s.castle.cells.map((c) => ({ hp: c.hp, burn: c.burn, acid: c.acid })),
    heroes: s.crew.map((h) => ({ hp: h.hp, alive: h.alive, stun: h.stun })),
    x: s.castle.x,
    frozen: s.castle.frozen,
    rooted: s.castle.rooted,
  }));
}

function evaluate(before, after, side, state, skill) {
  let score = 0;
  for (let s = 0; s < 2; s++) {
    const sign = s === side ? -1.3 : 1;
    const a = before[s];
    const b = after.sides[s];
    a.cells.forEach((cell, i) => {
      const lost = cell.hp - b.castle.cells[i].hp;
      score += lost > 0 ? sign * lost : (s === side ? -lost * 1.0 : lost);
      if (cell.hp > 0 && b.castle.cells[i].hp <= 0) score += sign * 35;
      if (b.castle.cells[i].burn > cell.burn) score += sign * 7;
      if (b.castle.cells[i].acid > cell.acid) score += sign * 6;
    });
    a.heroes.forEach((hero, i) => {
      if (!hero.alive) return;
      const now = b.crew[i];
      const k = s === side ? 1 : knowledge(state, s, state.sides[s].crew[i], skill);
      const lost = hero.hp - now.hp;
      score += lost > 0 ? sign * 2 * lost * k : (s === side ? -lost * 1.8 : 0);
      if (!now.alive) score += sign * 85 * k;
      if (now.stun > hero.stun) score += sign * 18;
    });
    if (s !== side) {
      if (b.castle.frozen > a.frozen) score += 14;
      if (b.castle.rooted > a.rooted) score += 14;
      score += Math.abs(b.castle.x - a.x) * 0.12;
    }
  }
  return score;
}

const elevationToAngle = (facing, elevation) => (facing > 0 ? -elevation : -Math.PI + elevation);

/**
 * Generator so the UI can spread the search over several frames. `t` is the ring clock
 * at which the shot will be let go. Returns { crew, angle, power, fury, t } or null.
 */
export function* planShot(state, { skill, rng, t = state.ringT }) {
  const side = state.active;
  const me = state.sides[side];
  let usable = usableHeroes(state, side);
  if (!usable.length) return null;
  if (usable.length > 5) {
    const pool = [...usable];
    usable = [];
    while (usable.length < 5) usable.push(pool.splice(int(rng, 0, pool.length - 1), 1)[0]);
  }
  const useFury = me.fury >= FURY_MAX && skill > 0.25;
  const candidates = [];
  const before = snapshot(state);
  const damaged = me.castle.cells.some((c) => c.hp < c.max) || me.crew.some((h) => h.alive && h.hp < h.max);

  for (const index of usable) {
    const member = me.crew[index];
    const spec = shotSpec(state, side, member, useFury);
    const support = spec.kind === 'mortar' || spec.kind === 'bloom';
    const found = [];
    const tryAim = (elevation, power, facing) => {
      const angle = elevationToAngle(facing, elevation);
      const origin = muzzle(state, side, member, angle);
      const hit = traceShot(state, side, spec, origin, angle, spec.speed * power);
      if (!hit) return;
      found.push({ crew: index, angle, power, hit, rough: estimate(state, side, spec, hit, skill) });
    };
    const deg = Math.PI / 180;
    if (spec.kind === 'beam') {
      // Dead straight, so it is aimed finely, and downwards too, always at a full draw.
      for (let e = -20; e <= 30; e += 0.75) tryAim(e * deg, 1, me.castle.facing);
    } else {
      for (let e = 6; e <= 78; e += 4) {
        for (let p = 0.42; p <= 1.001; p += 0.045) tryAim(e * deg, Math.min(1, p), me.castle.facing);
      }
    }
    if (support && damaged) {
      for (let e = 80; e <= 89; e += 1.5) {
        for (let p = 0.2; p <= 0.55; p += 0.07) {
          tryAim(e * deg, p, me.castle.facing);
          tryAim(e * deg, p, -me.castle.facing);
        }
      }
    }
    found.sort((a, b) => b.rough - a.rough);
    const kept = [];
    for (const f of found) {
      if (kept.length >= 5) break;
      if (kept.some((k) => Math.hypot(k.hit.x - f.hit.x, k.hit.y - f.hit.y) < 28)) continue;
      kept.push(f);
    }
    candidates.push(...kept);
    yield;
  }
  if (!candidates.length) {
    return {
      crew: usable[0], angle: elevationToAngle(me.castle.facing, Math.PI / 4), power: 0.8, fury: false, t,
    };
  }

  let done = 0;
  for (const c of candidates) {
    const sim = structuredClone(state);
    sim.simulate = true;
    sim.rng = makeRng(int(rng, 1, 1e9)); // the AI may not peek at the real dice
    fire(sim, { crew: c.crew, angle: c.angle, power: c.power, fury: useFury, t });
    resolveAll(sim);
    c.score = evaluate(before, sim, side, state, skill) + c.rough * 0.04;
    if (++done % 4 === 0) yield;
  }
  candidates.sort((a, b) => b.score - a.score);

  let choice = candidates[0];
  if (chance(rng, (1 - skill) * 0.45)) choice = pick(rng, candidates.slice(0, 7));

  // Error shrinks with skill and as the AI finds its range over the match.
  const ranging = Math.max(0.45, 1 - 0.07 * (me.turns - 1));
  const sloppiness = Math.pow(1 - skill, 1.25) * ranging;
  return {
    crew: choice.crew,
    angle: choice.angle + gauss(rng) * (0.115 * sloppiness + 0.004),
    power: clamp(choice.power + gauss(rng) * (0.075 * sloppiness + 0.003), 0.15, 1),
    fury: useFury,
    t,
  };
}

export function planShotNow(state, options) {
  const run = planShot(state, options);
  let r = run.next();
  while (!r.done) r = run.next();
  return r.value;
}

/** The drive that would put the keep over `x`, or null if it is too far for this turn. */
function driveOnto(castle, x) {
  const need = Math.abs(x - castle.x) - (castleWidth(castle) / 2 - 16);
  return need > 0 && need <= castle.driveLeft ? Math.sign(x - castle.x) * need : null;
}

/** Decides whether to reposition before shooting. Returns a signed distance. */
export function planDrive(state, { skill, rng }) {
  const castle = state.sides[state.active].castle;
  if (castle.rooted > 0 || castle.frozen > 0) return 0;
  // Sigils first: fetch a helpful one, and get off a harmful one.
  for (const sigil of state.pickups) {
    if (FIELDS[sigil.type].good) {
      const d = driveOnto(castle, sigil.x);
      if (d !== null && chance(rng, 0.25 + 0.7 * skill)) return d;
    } else if (standsOn(castle, sigil.x) && chance(rng, 0.2 + 0.8 * skill)) {
      return (castle.x >= sigil.x ? 1 : -1) * castleWidth(castle);
    }
  }
  if (state.fields.some((f) => f.side === state.active && FIELDS[f.type].good)) return 0; // staying put
  const here = heightAt(state.h, castle.x);
  const left = heightAt(state.h, castle.x - 150);
  const right = heightAt(state.h, castle.x + 150);
  const inHole = here - Math.min(left, right) > 45;
  const hurt = castle.cells.some((c) => c.hp < c.max);
  if (!inHole && !(hurt && chance(rng, 0.2 + 0.4 * skill))) return 0;
  let dir = chance(rng, 0.5) ? 1 : -1;
  if (inHole) dir = left < right ? -1 : 1;
  return dir * range(rng, 40, castle.wheels.drive);
}

export function applyDrive(state, distance) {
  if (!distance) return { moved: 0 };
  return drive(state, distance);
}

const AI_NAMES = [
  'Baron Bramble', 'Duchess Cinder', 'Lord Mossbeard', 'Sir Rustwick', 'Queen Nettle',
  'Count Pebbleton', 'Warden Ysolde', 'Chief Grumblegut', 'Lady Thistledown', 'King Oddric',
  'Marshal Quill', 'Old Lady Fennel', 'Captain Barnacle', 'Prince Wobbleton',
];

const RARITY_LEVEL = { common: 1, rare: 3, epic: 7, legendary: 12 };

/** Builds an opponent that keeps pace with the player. */
export function aiLoadout(player, rng) {
  const level = player.level || 1;
  const skill = aiSkill(level, player.rankPoints);
  let castleLevel = player.castleLevel || 1;
  if (castleLevel > 1 && !chance(rng, 0.3 + skill * 0.6)) castleLevel--;
  castleLevel = clamp(castleLevel, 1, MAX_CASTLE_LEVEL);
  const size = castleSize(castleLevel);
  // Built from the same stock as the player's keep, a shade weaker here and there.
  const stock = player.walls?.length ? player.walls : [1];
  const walls = Array.from({ length: size.cols * size.rows }, () => clampWall(pick(rng, stock) - (chance(rng, 0.35) ? 1 : 0)));

  const owned = new Set(player.owned || []);
  const pool = HEROES.filter((h) => RARITY_LEVEL[h.rarity] <= level || owned.has(h.id));
  const attackers = pool.filter((h) => h.role === 'Siege' || h.role === 'Marksman');
  const chosen = [];
  const take = (list) => {
    const options = list.filter((h) => !chosen.includes(h));
    if (options.length) chosen.push(pick(rng, options));
  };
  take(attackers);
  take(attackers);
  while (chosen.length < size.crew && chosen.length < pool.length) take(pool);

  const slots = [];
  for (let row = 0; row < size.rows; row++) {
    for (let col = 0; col < size.cols; col++) slots.push({ col, row });
  }
  const crew = chosen.map((h) => {
    const slot = slots.splice(int(rng, 0, slots.length - 1), 1)[0];
    let lv = Math.round(player.heroLevel || 1);
    if (chance(rng, 0.35)) lv--;
    if (chance(rng, Math.max(0, skill - 0.55))) lv++;
    return { type: h.id, level: clamp(lv, 1, 15), ...slot };
  });

  // Foundations keep pace with the player's, and a seasoned opponent may bring one anyway.
  let laid = (player.foundations || 0) - (player.foundations && chance(rng, 0.25) ? 1 : 0);
  if (!laid && level >= 9 && chance(rng, skill * 0.5)) laid = 1;
  const spots = [];
  for (let row = 1; row < size.rows; row++) {
    for (let col = 0; col < size.cols; col++) spots.push({ col, row });
  }
  const beams = [];
  while (beams.length < laid && spots.length) {
    // Mostly low down, where one holds up the most.
    const low = spots.filter((s) => s.row === 1);
    const spot = low.length && chance(rng, 0.75) ? pick(rng, low) : pick(rng, spots);
    beams.push(...spots.splice(spots.indexOf(spot), 1));
  }

  const perks = {};
  const caps = perkSlots(castleLevel);
  let budget = Math.floor((player.perkLevels || 0) * range(rng, 0.6, 1));
  const bag = [...PERKS];
  const used = { offense: 0, defense: 0 };
  while (budget > 0 && bag.length) {
    const p = bag.splice(int(rng, 0, bag.length - 1), 1)[0];
    if (used[p.side] >= caps[p.side]) continue;
    const lv = Math.min(budget, int(rng, 1, Math.min(5, 1 + Math.floor(level / 4))));
    perks[p.id] = lv;
    used[p.side]++;
    budget -= lv;
  }

  const wheels = ['oak'];
  if (level >= 4) wheels.push('iron');
  if (level >= 7) wheels.push('spiked', 'sled');
  if (level >= 10) wheels.push('treads', 'springs');
  if (level >= 14) wheels.push('mammoth', 'balloons');

  return {
    name: AI_NAMES[int(rng, 0, AI_NAMES.length - 1)],
    castleLevel,
    walls,
    beams,
    wheels: { id: pick(rng, wheels), level: clamp(1 + Math.floor((level - 1) / 4), 1, 10) },
    perks,
    crew,
    paint: pick(rng, ['classic', 'azure', 'emerald']),
    banner: pick(rng, ['lion', 'star', 'rose', 'drake', 'moon']),
  };
}

export const heroName = (id) => (HERO_BY_ID[id] ? HERO_BY_ID[id].name : id);
export const aiNextSeed = (rng) => Math.floor(next(rng) * 0xffffffff) >>> 0;
