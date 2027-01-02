// The computer opponent. It searches many aims with a cheap trace, replays the best
// ones on a copy of the battle, then adds the aiming error of the difficulty chosen.
import { DT, WORLD_W, WORLD_H, CELL_W, CELL_H, BASE_H, CHAR_R, FURY_MAX, clamp } from './config.js';
import { makeRng, next, range, int, chance, pick, gauss } from './rng.js';
import { heightAt } from './terrain.js';
import { toLocal, heroPos, castleWidth, gridWidth, halfSpan, castleHeight, castleHealth, hullRoom, keepSpan, MAX_CASTLE_LEVEL } from './castle.js';
import { buildSpots, block, crewLimit, beamLimit, MIN_ROOMS, MAX_ROOMS } from './shape.js';
import { FIELDS } from './data/fields.js';
import { distanceToCell } from './damage.js';
import { solidAt, DRAKE_REACH, PASSES_SHIELDS } from './projectiles.js';
import { meetsShield, shieldedFrom } from './ward.js';
import { flightOf, fly, touchGround, rollStep, burrowStep, hatches, splits, SPLIT_APART, byKeep, lanternArrived, puffUp } from './flight.js';
import { unsupported } from './structure.js';
import { cover, clampWall } from './walls.js';
import { fire, resolveAll, shotSpec, muzzle, usableHeroes, drive } from './battle.js';
import { noHealing } from './verdict.js';
import { HEROES, HERO_BY_ID, MAX_HERO_LEVEL } from './data/heroes.js';
import { PERKS, maxPerkLevel } from './data/perks.js';
import { DIFFICULTY_BY_ID, DEFAULT_DIFFICULTY } from './data/difficulties.js';

/**
 * Flies a shot without changing anything, to see where it would strike. A hopper
 * also reports the places it would go off on the way.
 */
function traceShot(state, side, spec, origin, angle, speed, from) {
  const ball = from || { size: 1, ...flightOf(spec, origin.x, origin.y, angle, speed), foe: 1 - side };
  const hops = [];
  let leftOwn = false;
  let haunt = 0;
  const foe = state.sides[1 - side].castle;
  // A lantern that stops anywhere near the other keep goes to hang over it.
  const end = (type) => ({ x: ball.x, y: ball.y, type: spec.kind === 'lantern' && byKeep(foe, ball.x) ? 'hover' : type, hops });
  for (let i = 0; i < 1800; i++) {
    if (ball.burrow) {
      if (!burrowStep(state, ball, side, spec.tunnel)) continue;
      ball.y = heightAt(state.h, ball.x) - 22;
      const under = state.sides.some(({ castle }, s) => s !== side && Math.abs(ball.x - castle.x) <= castleWidth(castle) / 2);
      return end(under ? 'room' : 'terrain');
    }
    const { x: px, y: py } = ball;
    if (ball.rolling) {
      if (!rollStep(state.h, ball)) return end('terrain');
      if (heightAt(state.h, ball.x) >= state.liquidY) return null;
    } else {
      fly(state, ball);
    }
    const { x, y } = ball;
    if (spec.kind !== 'beam' && !PASSES_SHIELDS.has(spec.kind) && meetsShield(foe, px, py, x, y)) return end('ward');
    if (x < -200 || x > WORLD_W + 200 || y > WORLD_H) return null;
    // An egg cracks at the top of its arc, and what matters from there is the hatchling.
    if (hatches(ball)) return { ...end('strafe'), dir: Math.sign(ball.vx) || 1 };
    // What comes apart there is followed piece by piece: the middle one, and the others as it were hops.
    if (splits(ball)) {
      const pieces = Array.from({ length: spec.split }, (_, k) => traceShot(state, side, spec, origin, angle, speed, {
        ...ball, split: 0, age: 0, vx: ball.vx + (k - (spec.split - 1) / 2) * SPLIT_APART, vy: k % 2 ? -110 : -50,
      })).filter(Boolean);
      if (!pieces.length) return null;
      const main = pieces[pieces.length >> 1];
      return { ...main, hops: [...hops, ...pieces.filter((q) => q !== main && (q.type === 'room' || q.type === 'hero'))] };
    }
    if (ball.lit && ball.fuse <= 0) return end('terrain');
    if (spec.kind === 'lantern' && ball.age > 0.3 && lanternArrived(foe, x, y, ball.vy)) return end('hover');
    for (let s = 0; s < 2; s++) {
      const { castle, crew } = state.sides[s];
      if (Math.abs(x - castle.x) > 380) {
        if (s === side) leftOwn = true;
        continue;
      }
      const local = toLocal(castle, x, y);
      const half = gridWidth(castle) / 2;
      const inside = Math.abs(local.x) <= half + 5 && local.y >= -castleHeight(castle) - 5 && local.y <= 2;
      if (s === side && (!leftOwn || spec.kind === 'phantom')) {
        if (!inside) leftOwn = true;
        continue;
      }
      if (!inside) continue;
      const col = clamp(Math.floor((local.x + half) / CELL_W), 0, castle.cols - 1);
      const row = clamp(Math.floor((-local.y - BASE_H) / CELL_H), 0, castle.rows - 1);
      const index = row * castle.cols + col;
      const touching = crew.some((h) => {
        if (!h.alive || (spec.kind !== 'phantom' && h.cell !== index)) return false;
        const p = heroPos(castle, h);
        return Math.hypot(p.x - x, p.y - y) <= CHAR_R + 5;
      });
      if (spec.kind === 'phantom') {
        if (!castle.cells[index].void) haunt += Math.hypot(ball.vx, ball.vy) * DT;
        if (touching) return end('hero');
        if (haunt >= 150) return end('room');
        continue;
      }
      if (solidAt(castle, castle.cells[index], local)) return { ...end('room'), col, row, rows: castle.rows };
      if (touching) return end('hero');
      const low = hullRoom(castle, local, 5);
      if (low >= 0) return { ...end('room'), col: low, row: 0, rows: castle.rows };
    }
    for (const o of state.obstacles) {
      const dx = (x - o.x) / (o.rx + 5);
      const dy = (y - o.y) / (o.ry + 5);
      if (dx * dx + dy * dy <= 1) return end('obstacle');
    }
    if (ball.rolling) continue;
    const ground = heightAt(state.h, x);
    if (y >= state.liquidY && ground > y) return null;
    if (y >= ground) {
      const how = touchGround(state, ball);
      if (how === 'hop') hops.push({ x, y: ground - 4 });
      if (!how) return end('terrain');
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
function blastWorth(state, side, spec, hit, skill) {
  const enemy = 1 - side;
  const me = state.sides[side].castle;
  const foe = state.sides[enemy];
  const radius = Math.max(14, spec.radius);
  // Short of the keep it does them no harm, however close.
  const lands = hit.type === 'room' || hit.type === 'hero';
  let score = 0;
  let nearest = Infinity;
  const doomed = new Set();
  for (const cell of foe.castle.cells) {
    if (cell.hp <= 0) continue;
    const d = distanceToCell(foe.castle, cell, hit.x, hit.y);
    nearest = Math.min(nearest, d);
    if (!lands || d > radius) continue;
    const dealt = Math.min(cell.hp, spec.dmg * (1 - 0.6 * (d / radius)));
    score += dealt;
    // Softening the ground floor is worth extra to anyone who knows what stands on it.
    if (cell.r === 0) score += dealt * 0.4 * skill;
    // ...and to the perks that hang under this one.
    if (cell.r === 0) score += dealt * 0.35 * skill * foe.castle.mounts.filter((m) => m.col === cell.c && m.hp > 0).length;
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
    if (!lands || d > radius) continue;
    // A ghost gets inside, where the walls are no help to anyone.
    const shelter = spec.kind === 'phantom' && hit.type === 'hero' ? 0 : cover(foe.castle.cells[hero.cell]);
    const dmg = spec.charDmg * (1 - 0.6 * (d / radius)) * (1 - 0.78 * shelter);
    const k = knowledge(state, enemy, hero, skill);
    score += 2 * Math.min(hero.hp, dmg) * k + (dmg >= hero.hp ? 70 * k : 0);
  }
  return { score: score * (spec.count || 1), nearest };
}

/** What mending its own keep is worth to the computer: less where that cannot win the match. */
function mendWorth(state, side) {
  if (noHealing(state)) return 0;
  if (state.mode !== 'conquest') return 1;
  // Healing takes nothing off the other side's score; it only keeps a failing side standing.
  const s = state.sides[side];
  const failing = castleHealth(s.castle) < 0.35 || s.crew.some((h) => h.alive && h.hp < h.max * 0.35);
  return failing ? 0.8 : 0.3;
}

/**
 * The best column for a lantern that starts sweeping at `hit`: what the beam would do
 * down each one, and where to name as the spot to strike.
 */
function columnWorth(state, side, spec, hit, skill) {
  const enemy = 1 - side;
  const { castle, crew } = state.sides[enemy];
  const span = keepSpan(castle);
  let best = { score: -1, mark: span.x };
  for (let col = 0; col < castle.cols; col++) {
    const x = castle.x + (col - (castle.cols - 1) / 2) * CELL_W;
    if (Math.abs(x - span.x) > span.half) continue;
    let score = 0;
    castle.cells.forEach((cell, i) => {
      if (cell.c !== col || cell.hp <= 0) return;
      score += Math.min(cell.hp, spec.dmg * 0.8);
      crew.forEach((hero, n) => {
        if (hero.alive && hero.cell === i) score += 2 * Math.min(hero.hp, spec.charDmg * 0.7) * knowledge(state, enemy, crew[n], skill);
      });
    });
    if (score > best.score) best = { score, mark: x };
  }
  return best;
}

/**
 * The best places for a pufferfish to puff up on its way past: straight above whatever
 * stands in their keep. Each is a throw of its own, with the spot to name.
 */
function traceDrops(state, side, spec, origin, angle, speed) {
  const { castle } = state.sides[1 - side];
  const roof = castle.y - castleHeight(castle);
  const columns = [];
  for (let col = 0; col < castle.cols; col++) {
    if (castle.cells.some((c) => c.c === col && c.hp > 0)) columns.push(castle.x + (col - (castle.cols - 1) / 2) * CELL_W);
  }
  const out = [];
  for (const x of columns) {
    const ball = { size: 1, ...flightOf(spec, origin.x, origin.y, angle, speed), foe: 1 - side };
    for (let i = 0; i < 600 && (x - ball.x) * ball.dir > 0; i++) {
      fly(state, ball);
      if (ball.y >= heightAt(state.h, ball.x)) break;
    }
    // Only from above their roofs: lower down it would have struck a wall on the way.
    if ((x - ball.x) * ball.dir > 0 || ball.y > roof - 20 || ball.age < 0.2) continue;
    puffUp(ball);
    const hit = traceShot(state, side, spec, origin, angle, speed, ball);
    if (hit) out.push({ ...hit, mark: x });
  }
  return out;
}

/** What a shot that ends here is likely to be worth, follow-ups included. */
function estimate(state, side, spec, hit, skill) {
  const me = state.sides[side].castle;
  const foe = state.sides[1 - side];
  // Stopped by their shield, or going off on the wrong side of it.
  if (hit.type === 'ward') return -30;
  if (hit.type !== 'hover' && !PASSES_SHIELDS.has(spec.kind) && shieldedFrom(foe.castle, hit.x, hit.y)) return -15;
  if (hit.type === 'strafe') {
    // How much flying is left to do before the roof, if it is heading that way at all.
    const half = castleWidth(foe.castle) / 2;
    const ahead = (foe.castle.x - hit.x) * hit.dir;
    return ahead > -half && ahead + half < DRAKE_REACH ? spec.dmg * spec.bursts : -1 - Math.abs(ahead) * 0.05;
  }
  if (hit.type === 'hover') {
    const best = columnWorth(state, side, spec, hit, skill);
    hit.mark = best.mark;
    return best.score;
  }
  const worth = blastWorth(state, side, spec, hit, skill);
  let { score } = worth;
  for (const hop of hit.hops || []) score += Math.max(0, blastWorth(state, side, spec, hop, skill).score);
  const span = halfSpan(foe.castle);
  const off = Math.abs(hit.x - foe.castle.x);

  const nearOwn = Math.abs(hit.x - me.x) < halfSpan(me) + 80 && hit.y > me.y - castleHeight(me) - 80;
  if (spec.kind === 'bubble') {
    if (nearOwn) {
      const bare = me.cells.filter((c) => c.hp > 0 && !(c.shield > 0) && distanceToCell(me, c, hit.x, hit.y) < 115).length;
      score = bare * spec.shield * 0.28 - 8;
    }
  } else if (spec.kind === 'mortar' || spec.kind === 'bloom') {
    if (nearOwn) {
      let need = 0;
      for (const c of me.cells) need += Math.min(c.max - c.hp, spec.repair || spec.heal * 0.6);
      if (spec.harden && !noHealing(state)) need += 24 * spec.harden; // a room built up is worth having
      if (spec.heal) {
        for (const h of state.sides[side].crew) if (h.alive) need += 2 * Math.min(h.max - h.hp, spec.heal);
      }
      score = need * 0.8 * mendWorth(state, side) - 12;
    }
  } else if (nearOwn) {
    score -= 140;
  }
  // What follows the first strike.
  const struck = hit.type === 'room' || hit.type === 'hero';
  const upstairs = hit.type === 'room' && hit.row > 0;
  const follow = {
    ball: upstairs ? spec.dmg * (0.72 + (hit.row > 1 ? 0.54 : 0)) : 0,
    boomerang: struck ? spec.dmg * 3 : 0,
    hopper: struck ? spec.dmg * 1.4 : 0,
    bloom: struck && !nearOwn ? spec.dmg * spec.bursts * 0.7 : 0,
    gust: struck ? spec.dmg * 3 : 0,
    bottle: off < span + 110 ? spec.dmg * 4 : 0,
    jar: struck ? spec.dmg * spec.bursts * 0.8 : 0,
    bats: hit.type === 'hero' ? spec.charDmg * 1.5 : 0,
    worm: off < span ? spec.dmg * 0.8 : 0,
    arrow: hit.type === 'hero' ? spec.charDmg * (spec.bullseye || 0) * 2 : 0,
    pinball: struck ? spec.dmg * spec.bursts * 0.7 : 0,
    rocket: off < span + 60 ? spec.dmg * spec.bursts * 0.12 : 0,
    acid: upstairs ? spec.dmg * 0.6 * Math.min(spec.drip || 0, hit.row) : 0,
    phoenix: struck ? spec.dmg * (spec.reborn || 0) : 0,
    drill: hit.type === 'terrain' ? (off < span + 30 ? 35 : 0) : spec.dmg * 0.5, // a pit, or a bore
    storm: off < span ? spec.dmg * (1.6 + (spec.cloud || 0) * 1.2) : 0,
    hive: off < span + 90 ? spec.charDmg * spec.bursts * 0.6 : 0,
    comet: off < span + 160 ? spec.dmg * spec.bursts * 0.4 : 0,
    vortex: hit.type !== 'terrain' && off < span + 60 ? spec.dmg * spec.bursts * 1.6 : 0,
    chain: off < span + 60 ? spec.dmg * spec.bursts * 0.9 : 0,
    puffer: off < span + 40 ? spec.dmg * 0.8 + (spec.venom && struck ? 20 : 0) : 0,
    spore: off < span + 50 ? (spec.charDmg + spec.dmg) * (spec.fungus || 0) : 0,
    anchor: off < span + 50 ? 30 + (spec.reel && upstairs ? 0 : spec.dmg * (spec.reel || 0) * 2) : 0,
    pixie: struck ? 14 : 0,
    roller: struck && !foe.castle.wheels.hover ? (spec.knock || 0) * foe.castle.base * 1.5 : 0,
    bubble: struck && !nearOwn ? (spec.shield || 0) * (spec.home || 0) * 0.6 : 0,
    egg: struck && spec.melt ? 30 : 0,
    saw: hit.type === 'room' && off < span + 40 ? spec.dmg * Math.min(2, hit.rows - 1 - hit.row) * 0.8 : 0,
  };
  score += follow[spec.kind] || 0;
  if (score <= 0 && worth.nearest !== Infinity) score = -worth.nearest * 0.05 - 1;
  return score;
}

function snapshot(state) {
  return state.sides.map((s) => ({
    cells: s.castle.cells.map((c) => ({ hp: c.hp, max: c.max, burn: c.burn, acid: c.acid, shield: c.shield || 0, brittle: c.brittle || 0, mark: c.mark || 0 })),
    heroes: s.crew.map((h) => ({ hp: h.hp, alive: h.alive, stun: h.stun, venom: h.venom || 0, mark: h.mark || 0, cover: cover(s.castle.cells[h.cell]) })),
    x: s.castle.x,
    fury: s.fury,
    guard: (s.castle.ward || 0) + (s.castle.flak || 0),
    mounts: s.castle.mounts.map((m) => m.hp),
    frozen: s.castle.frozen,
    rooted: s.castle.rooted,
  }));
}

function evaluate(before, after, side, state, skill) {
  let score = 0;
  const mend = mendWorth(state, side);
  for (let s = 0; s < 2; s++) {
    const sign = s === side ? -1.3 : 1;
    const a = before[s];
    const b = after.sides[s];
    a.cells.forEach((cell, i) => {
      const lost = cell.hp - b.castle.cells[i].hp;
      score += lost > 0 ? sign * lost : (s === side ? -lost * mend : lost);
      if (cell.hp > 0 && b.castle.cells[i].hp <= 0) score += sign * 35;
      if (b.castle.cells[i].burn > cell.burn) score += sign * 7;
      if (b.castle.cells[i].acid > cell.acid) score += sign * 6;
      if ((b.castle.cells[i].brittle || 0) > cell.brittle) score += sign * 6;
      if ((b.castle.cells[i].mark || 0) > cell.mark) score += sign * 5;
      // Walls built up, or melted down, as against merely broken.
      if (b.castle.cells[i].max !== cell.max) score += (b.castle.cells[i].max - cell.max) * (s === side ? 0.8 : -0.6);
      if (s === side) score += Math.max(0, (b.castle.cells[i].shield || 0) - cell.shield) * 0.3;
      else score += Math.max(0, cell.shield - (b.castle.cells[i].shield || 0)) * 0.2;
    });
    a.mounts.forEach((hp, i) => {
      const now = b.castle.mounts[i].hp;
      score += sign * ((hp - now) * 0.5 + (hp > 0 && now <= 0 ? 30 : 0));
    });
    a.heroes.forEach((hero, i) => {
      if (!hero.alive) return;
      const now = b.crew[i];
      const k = s === side ? 1 : knowledge(state, s, state.sides[s].crew[i], skill);
      const lost = hero.hp - now.hp;
      score += lost > 0 ? sign * 2 * lost * k : (s === side ? -lost * 1.8 * mend : 0);
      if (!now.alive) score += sign * 85 * k;
      if (now.stun > hero.stun) score += sign * 18;
      if ((now.venom || 0) > hero.venom) score += sign * 24 * k;
      if ((now.mark || 0) > hero.mark) score += sign * 10 * k;
      // Dragged or scared out into the open.
      const bared = hero.cover - cover(b.castle.cells[now.cell]);
      if (now.alive && bared > 0.2) score += sign * 22 * bared;
    });
    score += (b.fury - a.fury) * (s === side ? 0.35 : -0.25);
    score += (a.guard - (b.castle.ward || 0) - (b.castle.flak || 0)) * (s === side ? 0 : 20);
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
 * at which the shot will be let go. `skill` and `hand` are a difficulty's (see
 * data/difficulties.js). Returns { crew, angle, power, fury, t } or null.
 */
export function* planShot(state, { skill, hand = DIFFICULTY_BY_ID[DEFAULT_DIFFICULTY].hand, rng, t = state.ringT }) {
  const side = state.active;
  // Someone still learning the game walks into a shield that is standing there to be seen.
  const guarded = state.sides[1 - side].castle;
  const wary = chance(rng, hand.wary ?? 1); // drawn whether or not there is anything to notice
  if ((guarded.ward > 0 || guarded.flak > 0) && !wary) {
    state = structuredClone(state);
    Object.assign(state.sides[1 - side].castle, { ward: 0, flak: 0 });
  }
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
    const support = spec.kind === 'mortar' || spec.kind === 'bloom' || spec.kind === 'bubble';
    const found = [];
    const tryAim = (elevation, power, facing) => {
      const angle = elevationToAngle(facing, elevation);
      const origin = muzzle(state, side, member, angle);
      const hits = [traceShot(state, side, spec, origin, angle, spec.speed * power)];
      if (spec.puffs && facing === me.castle.facing) hits.push(...traceDrops(state, side, spec, origin, angle, spec.speed * power));
      for (const hit of hits) {
        if (!hit) continue;
        const rough = estimate(state, side, spec, hit, skill); // a lantern's estimate also names its spot
        found.push({ crew: index, angle, power, hit, rough, mark: hit.mark });
      }
    };
    const deg = Math.PI / 180;
    if (spec.kind === 'beam') {
      // Dead straight, so it is aimed finely, and downwards too, always at a full draw.
      for (let e = -20, n = 0; e <= 30; e += 0.75) {
        tryAim(e * deg, 1, me.castle.facing);
        if (++n % 8 === 0) yield;
      }
    } else {
      for (let e = 6; e <= 78; e += 4) {
        for (let p = 0.42; p <= 1.001; p += 0.045) tryAim(e * deg, Math.min(1, p), me.castle.facing);
        yield;
      }
    }
    if (support && (spec.kind === 'bubble' || (damaged && mendWorth(state, side) > 0))) {
      for (let e = 80; e <= 89; e += 1.5) {
        for (let p = 0.2; p <= 0.55; p += 0.07) {
          tryAim(e * deg, p, me.castle.facing);
          tryAim(e * deg, p, -me.castle.facing);
        }
        yield;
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
  }
  if (!candidates.length) {
    return {
      crew: usable[0], angle: elevationToAngle(me.castle.facing, Math.PI / 4), power: 0.8, fury: false, t,
    };
  }

  for (const c of candidates) {
    const sim = structuredClone(state);
    sim.simulate = true;
    sim.rng = makeRng(int(rng, 1, 1e9)); // the AI may not peek at the real dice
    fire(sim, { crew: c.crew, angle: c.angle, power: c.power, fury: useFury, t, mark: c.mark });
    resolveAll(sim);
    // Acorns and spores act later, so the replay alone cannot see what they are worth.
    const later = sim.hazards.length > state.hazards.length;
    c.score = evaluate(before, sim, side, state, skill) + c.rough * (later ? 0.75 : 0.04);
    yield;
  }
  candidates.sort((a, b) => b.score - a.score);

  let choice = candidates[0];
  if (chance(rng, hand.blunder)) choice = pick(rng, candidates.slice(0, 10));

  // The error shrinks as the computer finds its range over the match; smoke brings it back.
  const ranging = Math.max(hand.settles, 1 - 0.07 * (me.turns - 1));
  const smoke = state.sides[1 - side].castle.perks.smoke || 0;
  const unsteady = (spread) => spread * ranging * (1 + 0.18 * smoke) + 0.004 + 0.003 * smoke;
  return {
    crew: choice.crew,
    angle: choice.angle + gauss(rng) * unsteady(hand.angle),
    power: clamp(choice.power + gauss(rng) * unsteady(hand.power), 0.15, 1),
    fury: useFury,
    t,
    // A lantern is timed, and an unsteady hand is late or early by as much.
    ...(choice.mark === undefined ? {} : { mark: choice.mark + gauss(rng) * unsteady(hand.power) * 700 }),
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
  // Its own sigil first: it will be gone after this turn.
  for (const sigil of state.pickups) {
    if (sigil.side !== state.active) continue;
    const d = driveOnto(castle, sigil.x);
    if (d !== null && chance(rng, 0.25 + 0.7 * skill)) return d;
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

const attacks = (hero) => hero.role === 'Siege' || hero.role === 'Marksman';

/**
 * A team to match yours: as many heroes, and for each of yours one just as rare, in the
 * same line of work where there is one, and never better trained.
 */
function matchCrew(mates, lag, rng) {
  const chosen = [];
  return mates.map((mate) => {
    const model = HERO_BY_ID[mate.type] || HEROES[0];
    const peers = HEROES.filter((h) => h.rarity === model.rarity && !chosen.includes(h.id));
    const alike = peers.filter((h) => attacks(h) === attacks(model));
    const hero = pick(rng, alike.length ? alike : peers.length ? peers : [model]);
    chosen.push(hero.id);
    // A greener opponent's heroes may lag a level behind.
    const behind = chance(rng, lag) ? 1 : 0;
    return { type: hero.id, level: clamp(Math.round(mate.level || 1) - behind, 1, MAX_HERO_LEVEL) };
  });
}

const STARTERS = ['cannoneer', 'bowyer', 'fox'].map((type) => ({ type, level: 1 }));

/** A keep of this many rooms, grown at random: a room at a time, wherever one may go. */
export function randomShape(count, rng) {
  const rooms = block(2, 2);
  while (rooms.length < clamp(count, MIN_ROOMS, MAX_ROOMS)) {
    const spots = buildSpots(rooms);
    if (!spots.length) break;
    // Mostly upwards, often wider, now and then something hanging off the side.
    const { from, to } = spots.reduce((a, s) => (s.r === 0 ? { from: Math.min(a.from, s.c), to: Math.max(a.to, s.c) } : a), { from: Infinity, to: -Infinity });
    const weight = (s) => (s.r === 0 ? 0.8 : s.c <= from || s.c >= to ? 0.35 : 1);
    let roll = next(rng) * spots.reduce((n, s) => n + weight(s), 0);
    const spot = spots.find((s) => (roll -= weight(s)) <= 0) || spots[0];
    rooms.push({ ...spot, w: 1 });
  }
  return rooms;
}

/** Builds an opponent that keeps pace with the player. */
export function aiLoadout(player, rng, difficulty = DEFAULT_DIFFICULTY) {
  const level = player.level || 1;
  const { skill, lag } = DIFFICULTY_BY_ID[difficulty];
  const mates = player.crew?.length ? player.crew : STARTERS;
  const want = clamp(player.rooms || MIN_ROOMS, MIN_ROOMS, MAX_ROOMS);
  // Sometimes a keep a room or two behind, but never one too small for a full team.
  let count = want;
  if (!chance(rng, 0.3 + skill * 0.6)) count = Math.max(MIN_ROOMS, want - int(rng, 1, 2));
  while (count < want && crewLimit(count) < mates.length) count++;
  // Built from the same stock as the player's keep, a shade weaker here and there.
  const stock = player.walls?.length ? player.walls : [1];
  const rooms = randomShape(count, rng).map((room) => ({ ...room, w: clampWall(pick(rng, stock) - (chance(rng, 0.35) ? 1 : 0)) }));
  const castleLevel = clamp((player.castleLevel || 1) - (want - rooms.length), 1, MAX_CASTLE_LEVEL);

  const slots = rooms.map((room) => ({ col: room.c, row: room.r }));
  const crew = matchCrew(mates.slice(0, crewLimit(rooms.length)), lag, rng)
    .map((member) => ({ ...member, ...slots.splice(int(rng, 0, slots.length - 1), 1)[0] }));

  // Foundations keep pace with the player's, and are never more.
  const laid = Math.min(beamLimit(rooms.length), (player.foundations || 0) - (player.foundations && chance(rng, 0.25) ? 1 : 0));
  const spots = rooms.filter((room) => room.r > 0).map((room) => ({ col: room.c, row: room.r }));
  const beams = [];
  while (beams.length < laid && spots.length) {
    // Mostly low down, where one holds up the most.
    const low = spots.filter((s) => s.row === 1);
    const spot = low.length && chance(rng, 0.75) ? pick(rng, low) : pick(rng, spots);
    beams.push(...spots.splice(spots.indexOf(spot), 1));
  }

  const perks = {};
  let budget = Math.floor((player.perkLevels || 0) * range(rng, 0.6, 1));
  const bag = [...PERKS];
  const used = new Set();
  while (budget > 0 && bag.length) {
    const p = bag.splice(int(rng, 0, bag.length - 1), 1)[0];
    if (used.has(p.side)) continue;
    const lv = Math.min(budget, int(rng, 1, Math.min(maxPerkLevel(p.id), 1 + Math.floor(level / 4))));
    perks[p.id] = lv;
    used.add(p.side);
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
    rooms,
    beams,
    wheels: { id: pick(rng, wheels), level: clamp(Math.min(player.wheelLevel || 1, 1 + Math.floor((level - 1) / 4)), 1, 10) },
    perks,
    crew,
    paint: pick(rng, ['classic', 'azure', 'emerald']),
    banner: pick(rng, ['lion', 'star', 'rose', 'drake', 'moon']),
  };
}

export const aiNextSeed = (rng) => Math.floor(next(rng) * 0xffffffff) >>> 0;
