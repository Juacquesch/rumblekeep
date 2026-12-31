// Random fantasy maps: a biome, a terrain shape, two flattened building plots,
// and a few obstacles in the air or on the ground.
import { WORLD_W, COL_W, GROUND_BASE, BEDROCK_Y, CEIL_Y, LIQUID_Y, clamp, lerp } from './config.js';
import { makeRng, next, range, int, weighted } from './rng.js';
import { BIOMES, BIOME_BY_ID } from './data/biomes.js';
import { TERRAIN_COLS, heightAt } from './terrain.js';

function valueNoise(rng, spacing) {
  const pts = [];
  for (let i = 0; i <= Math.ceil(WORLD_W / spacing) + 1; i++) pts.push(next(rng) * 2 - 1);
  return (x) => {
    const f = x / spacing;
    const i = Math.floor(f);
    const t = f - i;
    const s = t * t * (3 - 2 * t);
    return lerp(pts[i], pts[i + 1], s);
  };
}

const bump = (t, centre, width) => Math.exp(-(((t - centre) / width) ** 2));

const SHAPES = {
  rolling: (t, x, n) => n.a(x) * 80 + n.b(x) * 22,
  flat: (t, x, n) => n.a(x) * 18 + n.b(x) * 8,
  mountain: (t, x, n) => -270 * bump(t, 0.5, 0.085) + n.a(x) * 36 + n.b(x) * 18,
  valley: (t, x, n) => 150 * bump(t, 0.5, 0.16) - 60 + n.a(x) * 34 + n.b(x) * 16,
  plateaus: (t, x, n) => {
    const edge = Math.abs(t - 0.5);
    const k = clamp((edge - 0.09) / 0.08, 0, 1);
    return lerp(70, -130, k) + n.a(x) * 24 + n.b(x) * 12;
  },
  chasm: (t, x, n) => 330 / (1 + ((t - 0.5) / 0.065) ** 6) - 30 + n.a(x) * 40 + n.b(x) * 16,
  stairs: (t, x, n) => Math.round((n.a(x) * 170) / 55) * 55 + n.b(x) * 8,
  jagged: (t, x, n) => n.a(x) * 100 + n.b(x) * 45 + n.c(x) * 12,
};

export function generateMap(seed, biomeId, halves = []) {
  const rng = makeRng(seed ^ 0x51ab3c);
  const biome = BIOME_BY_ID[biomeId] || BIOMES[int(rng, 0, BIOMES.length - 1)];
  const shape = weighted(rng, Object.keys(biome.shapes), (k) => biome.shapes[k]);
  const noise = {
    a: valueNoise(rng, range(rng, 260, 420)),
    b: valueNoise(rng, range(rng, 90, 150)),
    c: valueNoise(rng, 40),
  };
  const base = GROUND_BASE + range(rng, -30, 40);
  const h = new Array(TERRAIN_COLS);
  for (let i = 0; i < TERRAIN_COLS; i++) {
    const x = i * COL_W;
    h[i] = clamp(base + SHAPES[shape](x / WORLD_W, x, noise), CEIL_Y + 40, BEDROCK_Y - 20);
  }

  const gap = range(rng, 1150, 1550);
  const mid = WORLD_W / 2 + range(rng, -60, 60);
  const spawns = [Math.round(mid - gap / 2), Math.round(mid + gap / 2)];

  // Flatten a building plot under each castle and keep it well above the liquid.
  for (const [side, sx] of spawns.entries()) {
    const flat = Math.max(170, (halves[side] || 0) + 40);
    let sum = 0;
    let n = 0;
    for (let x = sx - 150; x <= sx + 150; x += 20) {
      sum += heightAt(h, x);
      n++;
    }
    const level = clamp(sum / n, CEIL_Y + 200, LIQUID_Y - 110);
    for (let i = 0; i < TERRAIN_COLS; i++) {
      const d = Math.abs(i * COL_W - sx);
      if (d > flat + 120) continue;
      const k = d < flat ? 1 : 1 - (d - flat) / 120;
      h[i] = lerp(h[i], level, k);
    }
  }

  const obstacles = [];
  const lo = spawns[0] + 300;
  const hi = spawns[1] - 300;
  let id = 1;
  const rocks = int(rng, biome.rocks[0], biome.rocks[1]);
  for (let i = 0; i < rocks; i++) {
    const rx = range(rng, 50, 95);
    obstacles.push({
      id: id++, type: 'rock', x: range(rng, lo, hi), y: range(rng, 500, 790),
      rx, ry: rx * 0.45, hp: 120, max: 120,
    });
  }
  for (let i = 0; i < biome.crystals; i++) {
    const x = range(rng, lo, hi);
    const hanging = next(rng) < 0.5;
    obstacles.push({
      id: id++, type: 'crystal', x, y: hanging ? range(rng, 420, 600) : heightAt(h, x) - 40,
      rx: 28, ry: 56, hp: 150, max: 150,
    });
  }
  for (let i = 0; i < biome.bouncers; i++) {
    const x = range(rng, lo - 60, hi + 60);
    obstacles.push({
      id: id++, type: 'mushroom', x, y: heightAt(h, x) - 46,
      rx: 58, ry: 26, hp: 110, max: 110,
    });
  }

  return { biomeId: biome.id, shape, heights: h, spawns, obstacles, liquidY: LIQUID_Y };
}
