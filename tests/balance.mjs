// What each hero's shot really does, and whether any has run away from the rest.
//   node tests/balance.mjs [hero ids…]
// Every hero shoots the same three keeps with a grid of aims. An aim is worth the average of
// itself and its neighbours (a hand is never exact), counted over that turn and the next
// three, so that fire, acorns, spores and dripping acid are all in it.
// The figures it prints are the ones the hero list shows: see RATING in data/heroes.js.
import { createBattle, fire, resolveAll, practiceAgain } from '../web/js/core/battle.js';
import { HEROES } from '../web/js/core/data/heroes.js';
import { block } from '../web/js/core/shape.js';
import { CELL_W } from '../web/js/core/config.js';

// Rarer heroes sit a shade higher. Those whose shot does more than damage sit lower.
const BY_RARITY = { common: 172, rare: 176, epic: 186, legendary: 196 };
const OWN = { druid: 112, mason: 108, turtle: 130, alchemist: 158, crab: 150, frostweaver: 158, gale: 128, bat: 160, ghost: 192, myconid: 178, voidjelly: 180 };

const SETUPS = [
  { gap: 620, wind: 0, rooms: () => block(3, 3, 2), crew: [[1, 0], [3, 1], [2, 2]] },
  { gap: 820, wind: 25, rooms: () => block(2, 4, 2), crew: [[1, 1], [2, 2], [1, 3]] },
  { gap: 1020, wind: -25, rooms: () => block(4, 2, 2), crew: [[1, 0], [4, 0], [2, 1]] },
];
const ARC = Array.from({ length: 25 }, (_, i) => 6 + i * 3);
const STRAIGHT = Array.from({ length: 34 }, (_, i) => -20 + i * 1.5); // a beam is aimed finely, and downwards too
const POWERS = Array.from({ length: 20 }, (_, i) => 0.43 + i * 0.03);

function field(type, setup) {
  const foe = setup.crew.map(([col, row]) => ({ type: 'cannoneer', level: 3, col, row }));
  const st = createBattle({ seed: 5, biomeId: 'vale', first: 0, sides: [
    { loadout: { castleLevel: 8, rooms: block(3, 3, 2), crew: [{ type, level: 3, col: 2, row: 1 }] } },
    { loadout: { castleLevel: 8, rooms: setup.rooms(), crew: foe } },
  ] });
  Object.assign(st, { obstacles: [], balloons: [], fields: [], pickups: [], wind: setup.wind, simulate: true });
  st.h.fill(1000);
  st.sides.forEach((side, i) => Object.assign(side.castle, { x: 1500 + i * setup.gap, y: 1000 }));
  return st;
}

/**
 * A lantern is sent down whichever column pays best, and a pufferfish puffed up over it,
 * by a hand that is a little early or late. The fish may also be left alone.
 */
function timed(base, elevation, power, alone) {
  const { castle } = base.sides[1];
  let best = alone ? shoot(base, elevation, power) : null;
  for (let col = 0; col < castle.cols; col++) {
    const x = castle.x + (col - (castle.cols - 1) / 2) * CELL_W;
    const tries = [-22, 0, 22].map((slip) => shoot(base, elevation, power, x + slip));
    const mean = (key) => tries.reduce((n, s) => n + s[key], 0) / tries.length;
    const shot = { walls: mean('walls'), heroes: mean('heroes') };
    if (!best || shot.walls + 1.5 * shot.heroes > best.walls + 1.5 * best.heroes) best = shot;
  }
  return best;
}

const roomHp = (side) => side.castle.cells.reduce((n, c) => n + c.hp, 0);
const crewHp = (side) => side.crew.reduce((n, h) => n + h.hp, 0);

function shoot(base, elevation, power, mark) {
  const st = structuredClone(base);
  const walls = roomHp(st.sides[1]);
  const heroes = crewHp(st.sides[1]);
  fire(st, { crew: 0, angle: (-elevation * Math.PI) / 180, power, t: 0, mark });
  resolveAll(st);
  for (let turn = 0; turn < 3; turn++) {
    st.phase = 'done';
    practiceAgain(st);
  }
  return { walls: walls - roomHp(st.sides[1]), heroes: heroes - crewHp(st.sides[1]) };
}

function measure(def) {
  let walls = 0;
  let heroes = 0;
  for (const setup of SETUPS) {
    const base = field(def.id, setup);
    const angles = def.shot.kind === 'beam' ? STRAIGHT : ARC;
    const word = def.shot.kind === 'lantern' || def.shot.puffs;
    const grid = angles.map((a) => POWERS.map((p) => (word ? timed(base, a, p, !!def.shot.puffs) : shoot(base, a, p))));
    let best = { score: -1 };
    for (let i = 1; i < angles.length - 1; i++) {
      for (let j = 1; j < POWERS.length - 1; j++) {
        const near = [-1, 0, 1].flatMap((di) => [-1, 0, 1].map((dj) => grid[i + di][j + dj]));
        const w = near.reduce((n, s) => n + s.walls, 0) / near.length;
        const h = near.reduce((n, s) => n + s.heroes, 0) / near.length;
        if (w + 1.5 * h > best.score) best = { score: w + 1.5 * h, w, h };
      }
    }
    walls += best.w / SETUPS.length;
    heroes += best.h / SETUPS.length;
  }
  return { walls: Math.round(walls), heroes: Math.round(heroes), score: Math.round(walls + 1.5 * heroes) };
}

const only = process.argv.slice(2);
console.log('hero          rarity     walls heroes score target');
const ratings = [];
for (const def of HEROES) {
  if (only.length && !only.includes(def.id)) continue;
  const r = measure(def);
  const target = OWN[def.id] ?? BY_RARITY[def.rarity];
  const off = Math.abs(r.score - target) > target * 0.12 ? '  <-- off' : '';
  ratings.push(`${def.id}: [${r.walls}, ${r.heroes}]`);
  console.log(def.id.padEnd(13), def.rarity.padEnd(10), String(r.walls).padStart(5), String(r.heroes).padStart(6), String(r.score).padStart(5), String(target).padStart(6) + off);
}
console.log(`\n${ratings.join(', ')}`);
