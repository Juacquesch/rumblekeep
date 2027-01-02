// Each hero's signature move: what a shot does once it arrives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, fire, step, strikeNow, previewPath } from '../web/js/core/battle.js';
import { HEROES } from '../web/js/core/data/heroes.js';
import { DT, CELL_W, CELL_H, BASE_H } from '../web/js/core/config.js';
import { KEG_FUSE, HOVER_MAX, LANTERN_SETTLE } from '../web/js/core/flight.js';
import { keepSpan, cellRect, toLocal } from '../web/js/core/castle.js';
import { startAnts } from '../web/js/core/acts.js';
import { block } from '../web/js/core/shape.js';
import { packState, validState } from '../web/js/net/snapshot.js';

/** Two keeps on a level field, with `type` shooting from the first. */
function range(type, gap = 700, wide = 3) {
  const keep = (crew) => ({ castleLevel: 8, rooms: block(wide, 3, 2), crew });
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: keep([{ type, level: 3, col: 2, row: 1 }]) },
    { loadout: keep([{ type: 'cannoneer', level: 3, col: 2, row: 0 }]) },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], pickups: [], wind: 0 });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1600 + i * gap, y: 1000 }));
  return st;
}

const aim = (elevation, power) => ({ crew: 0, angle: (-elevation * Math.PI) / 180, power, t: 0 });

/** Plays a throw out, noting when each thing happened. `during` may speak to it on the way. */
function play(st, move, during) {
  const events = [];
  assert.ok(fire(st, move, events).ok);
  let n = 0;
  for (; n < 4000 && st.phase === 'resolve'; n++) {
    during?.(st, n * DT);
    const from = events.length;
    step(st, events);
    for (const e of events.slice(from)) e.when = n * DT;
  }
  assert.notEqual(st.phase, 'resolve');
  return events;
}

/** The first aim at which the throw does what is asked of it. */
function find(type, wanted, gap, wide) {
  for (let elevation = 6; elevation <= 66; elevation += 3) {
    for (let power = 0.5; power <= 0.97; power += 0.04) {
      const st = range(type, gap, wide);
      const events = play(st, aim(elevation, power));
      if (wanted(events, st)) return { move: aim(elevation, power), st, events };
    }
  }
  return assert.fail(`${type} never did it`);
}

const count = (events, type) => events.filter((e) => e.type === type).length;
const roomsHurt = (side) => side.castle.cells.filter((c) => c.hp < c.max).length;
const blasts = (events, kind) => events.filter((e) => e.type === 'explosion' && e.kind === kind);

test('a thorn grows along the floor it hits and bursts inwards from both ends', () => {
  const { events } = find('druid', (e) => blasts(e, 'thorn').length === 4, 700, 4);
  const [a, b, c, d] = blasts(events, 'thorn').map((e) => e.x);
  const way = Math.sign(b - a);
  assert.ok((c - a) * way > 0 && (b - c) * way > 0 && (d - a) * way > 0 && (b - d) * way > 0, 'outer, outer, then inner');
  assert.ok((d - c) * way > 0);
});

test('a thorn reaches from the outer wall on one side to the outer wall on the other, then draws back', () => {
  const { move } = find('druid', (e) => blasts(e, 'thorn').length === 4, 700, 4);
  const st = range('druid', 700, 4);
  const seen = [];
  let row = null;
  play(st, move, (s) => {
    const vine = s.projectiles.find((p) => p.kind === 'thorn');
    if (!vine) return;
    row ??= { a: { ...vine.a }, b: { ...vine.b } };
    seen.push([vine.lo, vine.hi, vine.length]);
  });
  const { castle } = st.sides[1];
  const walls = [castle.x - 2 * CELL_W, castle.x + 2 * CELL_W];
  assert.deepEqual([row.a.x, row.b.x].sort((m, n) => m - n).map(Math.round), walls.map(Math.round));
  const length = seen[0][2];
  assert.ok(seen.some(([lo, hi]) => lo === 0 && hi === length), 'all the way across before anything goes off');
  const [lo, hi] = seen.at(-1);
  assert.ok(lo > 0 && hi < length && hi - lo < 1, 'and in the end drawn back from both sides to the middle');
  assert.ok(seen.every(([l, h], i) => !i || (l >= seen[i - 1][0] && (h <= seen[i - 1][1] || seen[i - 1][1] < length))));
});

test('a broken bottle raises a galleon that fires three cannons downwards', () => {
  const { events, st } = find('otter', (e, s) => count(e, 'broadside') === 3 && roomsHurt(s.sides[1]) >= 3);
  const guns = events.filter((e) => e.type === 'broadside').map((e) => e.x).sort((a, b) => a - b);
  assert.ok(guns[2] - guns[0] > CELL_W, 'over more than one column');
  assert.ok(events.some((e) => e.type === 'summon'));
  assert.ok(roomsHurt(st.sides[1]) >= 3);
});

test('ants walk to spots of their own and go off one after another', () => {
  const { events } = find('anteater', (e) => blasts(e, 'ant').length === 5);
  const pops = blasts(events, 'ant');
  assert.equal(new Set(pops.map((e) => `${Math.round(e.x / 20)},${Math.round(e.y / 20)}`)).size, 5);
  for (let i = 1; i < pops.length; i++) assert.ok(pops[i].when - pops[i - 1].when > 0.25);
  const out = events.find((e) => e.type === 'antsout').when;
  assert.ok(pops[0].when - out > 0.7, 'time to watch them walk');
  assert.ok(pops.at(-1).when - out < 4.5, 'and never long enough to annoy');
});

test('ants stop anywhere on a keep, not only in the middle of a room', () => {
  const st = range('anteater');
  const { castle } = st.sides[1];
  const spots = [];
  for (let seed = 1; seed <= 12; seed++) {
    const run = structuredClone(st);
    run.rng.s = (run.rng.s + seed * 7919) >>> 0;
    assert.ok(fire(run, aim(45, 0.5), []).ok);
    const [jar] = run.projectiles;
    startAnts(run, Object.assign(jar, { x: castle.x, y: castle.y - 200 }), 1, []);
    spots.push(...run.projectiles.filter((p) => p.kind === 'ant').map((p) => toLocal(castle, p.tx, p.ty)));
  }
  const rects = castle.cells.filter((c) => c.hp > 0).map((c) => cellRect(castle, c));
  const within = (p) => rects.find((r) => p.x >= r.x0 - 0.01 && p.x <= r.x1 + 0.01 && p.y >= r.y0 - 0.01 && p.y <= r.y1 + 0.01);
  assert.ok(spots.length >= 50);
  assert.ok(spots.every(within), 'every spot is on the keep');
  const edge = (p) => {
    const r = within(p);
    return Math.min(p.x - r.x0, r.x1 - p.x, p.y - r.y0, r.y1 - p.y);
  };
  assert.ok(spots.some((p) => edge(p) < 5), 'some on a join');
  assert.ok(spots.some((p) => edge(p) > 18), 'some in the middle');
});

test('a jar that misses lets no ants out', () => {
  const events = play(range('anteater'), aim(60, 0.3));
  assert.equal(count(events, 'antsout'), 0);
});

test('a cannonball goes on down through the floors under the one it hit', () => {
  const { st } = find('cannoneer', (e) => count(e, 'crush') >= 2);
  const { castle } = st.sides[1];
  const hurt = castle.cells.filter((c) => c.hp < c.max);
  assert.ok(hurt.some((a) => hurt.filter((b) => b.c === a.c).length >= 3), 'three floors of one tower');
});

test('a powder keg bounces about and goes off when its fuse has burned', () => {
  const { events } = find('bombardier', (e) => count(e, 'bounce') >= 2 && blasts(e, 'keg').length === 1);
  const first = events.find((e) => e.type === 'bounce').when;
  const bang = blasts(events, 'keg')[0].when;
  assert.ok(bang - first <= KEG_FUSE + 0.05);
});

test('a boomerang saws several rooms without blowing any of them up', () => {
  const { events } = find('joey', (e) => count(e, 'sawcut') >= 4);
  assert.equal(count(events, 'sawcut') <= 6, true);
});

test('a carrot bomb goes off more than once on its way over a keep', () => {
  find('bunny', (e) => blasts(e, 'hopper').length >= 3);
});

test('a drill bores on into the keep it struck', () => {
  find('tinker', (e) => count(e, 'bore') >= 3);
});

test('a whirlwind takes the top room off every tower', () => {
  const { events } = find('gale', (e) => count(e, 'twist') >= 3);
  const xs = events.filter((e) => e.type === 'twist').map((e) => e.x);
  assert.equal(new Set(xs).size, xs.length);
});

test('frozen rooms break more easily, and thaw again', () => {
  const { st } = find('frostweaver', (e, s) => s.sides[1].castle.cells.some((c) => c.brittle > 0));
  const cell = st.sides[1].castle.cells.find((c) => c.brittle > 0);
  assert.ok(cell.brittle <= 3);
  for (let turn = 0; turn < 3; turn++) {
    play(st, { ...aim(85, 0.2), crew: st.sides[st.active].crew.findIndex((h) => h.alive) });
  }
  assert.equal(cell.brittle, 0);
});

test('an arrow hits harder the farther it has flown', () => {
  const hardest = (gap) => {
    let best = 0;
    for (let elevation = 2; elevation <= 30; elevation += 1) {
      for (const power of [0.6, 0.75, 0.9]) {
        const events = play(range('fox', gap), aim(elevation, power));
        for (const e of events) if (e.type === 'damage' && e.target === 'room') best = Math.max(best, e.amount);
      }
    }
    return best;
  };
  assert.ok(hardest(1300) > hardest(520) * 1.15);
});

// ---- The lantern, which waits to be told ----

/** An aim that leaves a lantern sweeping. */
const LANTERN = aim(35, 0.7);

test('a lantern burns its column from the spot where it was told to', () => {
  let heldAt;
  const events = play(range('firefly'), LANTERN, (st) => {
    const p = st.projectiles.find((q) => q.hovering && q.held >= 0.9 && q.markAt === undefined);
    if (p) {
      heldAt = { at: p.held, id: p.id, x: p.x };
      assert.ok(strikeNow(st));
    }
  });
  const beam = events.find((e) => e.type === 'lance');
  assert.ok(heldAt && beam);
  assert.ok(Math.abs(beam.x - heldAt.x) < 8);
  assert.equal(beam.at, heldAt.at);

  // A friend's screen hears of it late, or early, and burns the very same column.
  for (const heard of [0, 2.4]) {
    const theirs = range('firefly');
    let told = false;
    const seen = play(theirs, LANTERN, (st, now) => {
      if (st.shot) st.shot.remote = true;
      if (!told && now >= heard) told = strikeNow(st, heldAt.at, heldAt.id);
    });
    const echo = seen.find((e) => e.type === 'lance');
    assert.ok(Math.abs(echo.x - beam.x) < 1e-9, `heard after ${heard}s`);
    assert.equal(echo.at, beam.at);
  }
});

test('a lantern left alone fires by itself, and a friend’s waits longer', () => {
  const alone = play(range('firefly'), LANTERN).find((e) => e.type === 'lance');
  assert.ok(Math.abs(alone.at - HOVER_MAX) < 2 * DT);
  const theirs = play(range('firefly'), LANTERN, (st) => { if (st.shot) st.shot.remote = true; }).find((e) => e.type === 'lance');
  assert.ok(theirs.at > alone.at + 4);
});

test('the computer names a column and the lantern strikes there', () => {
  const st = range('firefly');
  const { castle } = st.sides[1];
  const mark = castle.x + CELL_W / 2;
  const beam = play(st, { ...LANTERN, mark }).find((e) => e.type === 'lance');
  assert.ok(Math.abs(beam.x - mark) < 1e-9);
});

test('a lantern swings as far to one side of the keep’s middle as to the other, and never past its walls', () => {
  for (const [wide, power] of [[3, 0.55], [3, 0.7], [3, 0.85], [4, 0.7]]) {
    const st = range('firefly', 700, wide);
    const { castle } = st.sides[1];
    const xs = [];
    play(st, aim(35, power), (s) => {
      const p = s.projectiles.find((q) => q.hovering && q.held > LANTERN_SETTLE);
      if (p) xs.push(p.x);
    });
    assert.ok(xs.length, `hung over the keep at power ${power}`);
    const { x, half } = keepSpan(castle);
    assert.equal(half, (wide * CELL_W) / 2);
    const left = x - Math.min(...xs);
    const right = Math.max(...xs) - x;
    assert.ok(Math.abs(left - right) < 10, `even: ${left} and ${right}`);
    assert.ok(left <= half && right <= half && left > half - 12 && right > half - 12, 'wall to wall');
  }
});

test('a lantern thrown far short of the keep just bursts where it lands', () => {
  const events = play(range('firefly', 1200), aim(35, 0.35));
  assert.equal(count(events, 'hover'), 0);
  assert.equal(count(events, 'explosion'), 1);
});

test('the beam is not let off until the lantern has reached the keep', () => {
  const st = range('firefly');
  let tried = false;
  const events = play(st, aim(35, 0.55), (s) => {
    const p = s.projectiles.find((q) => q.hovering && q.held < 0.1);
    if (p && p.entry && !tried) {
      tried = true;
      assert.equal(strikeNow(s), false);
    }
  });
  assert.ok(tried);
  assert.ok(events.find((e) => e.type === 'lance').at > LANTERN_SETTLE);
});

// ---- What you see before you shoot ----

test('the aim dots follow bounces and rolls, as the shot itself will', () => {
  for (const def of HEROES.filter((h) => ['keg', 'hopper', 'roller', 'frost', 'saw', 'mortar', 'chain', 'storm', 'vortex', 'spore', 'pinball', 'comet', 'puffer', 'bubble'].includes(h.shot.kind))) {
    const st = range(def.id);
    st.sides[1].castle.x = 3400;
    const move = aim(20, 0.45);
    const dots = previewPath(st, 0, move.angle, move.power, 0);
    const path = [];
    assert.ok(fire(st, move).ok);
    const lead = st.projectiles[Math.floor((def.shot.count - 1) / 2)];
    for (let n = 0; n < 2000 && st.phase === 'resolve' && !lead.dead; n++) {
      step(st, []);
      path.push({ x: lead.x, y: lead.y });
    }
    for (const dot of dots) {
      assert.ok(Math.min(...path.map((p) => Math.hypot(p.x - dot.x, p.y - dot.y))) < 14, def.id);
    }
  }
});

test('every signature move can be told to a friend while it is under way', () => {
  for (const def of HEROES) {
    const st = range(def.id);
    fire(st, aim(34, 0.75));
    for (let n = 0; n < 4000 && st.phase === 'resolve'; n++) {
      step(st, []);
      if (n % 30 === 0) assert.ok(validState(packState(st)), def.id);
    }
  }
});

// ---- The saw ----

/** Every hit of a saw on a far keep one floor high, or on what `ruin` leaves of it. */
function* sawHits(ruin) {
  for (let elevation = 6; elevation <= 66; elevation += 4) {
    for (let power = 0.5; power <= 0.97; power += 0.05) {
      const st = range('beaver', 700, 4);
      st.sides[1].castle.cells.forEach((cell) => { if (cell.r > 0) cell.hp = 0; });
      ruin?.(st.sides[1]);
      const { castle } = st.sides[1];
      let highest = 0;
      const events = play(st, aim(elevation, power), (s) => {
        const saw = s.projectiles.find((q) => q.climb && !q.climb.hop);
        if (!saw) return;
        const top = Math.max(...castle.cells.filter((c) => !c.void && c.c === saw.climb.col).map((c) => c.r));
        highest = Math.max(highest, saw.climb.up - (BASE_H + (top + 1) * CELL_H));
      });
      const cuts = events.filter((e) => e.type === 'sawcut');
      if (cuts.length) yield { cuts, highest };
    }
  }
}

test('a saw out of tower goes on into the next one, and never rides above a roof', () => {
  let hits = 0;
  for (const { cuts, highest } of sawHits()) {
    hits++;
    assert.equal(cuts.length, 3);
    // One floor each, so three cuts are three towers: well apart from one another.
    const across = cuts.map((c) => c.x).sort((a, b) => a - b);
    assert.ok(across[1] - across[0] > 20 && across[2] - across[1] > 20, `bit at ${across.map(Math.round)}`);
    assert.ok(highest < 10, `it rose ${highest} above the roof`);
  }
  assert.ok(hits > 10);
});

test('with fewer than three rooms left a saw stops early rather than cut air', () => {
  // Only two rooms of the ground floor still stand: the one at the near wall and the next.
  const two = (side) => side.castle.cells.forEach((cell) => { if (cell.c > 1) cell.hp = 0; });
  let hits = 0;
  for (const { cuts } of sawHits((side) => { two(side); side.crew[0].alive = false; })) {
    hits++;
    assert.ok(cuts.length <= 2, `cut ${cuts.length}`);
  }
  assert.ok(hits > 10);
});
