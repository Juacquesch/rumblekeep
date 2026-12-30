// Small seeded RNG (mulberry32). The state is a plain object so it can be saved and cloned.
export function makeRng(seed) {
  return { s: (seed >>> 0) || 0x9e3779b9 };
}

export function next(r) {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const range = (r, a, b) => a + next(r) * (b - a);
export const int = (r, a, b) => Math.floor(range(r, a, b + 1));
export const chance = (r, p) => next(r) < p;
export const pick = (r, arr) => arr[Math.floor(next(r) * arr.length)];

export function weighted(r, items, weightOf) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightOf(it));
  if (total <= 0) return items[0];
  let roll = next(r) * total;
  for (const it of items) {
    roll -= Math.max(0, weightOf(it));
    if (roll <= 0) return it;
  }
  return items[items.length - 1];
}

export function gauss(r) {
  const u = Math.max(next(r), 1e-9);
  const v = next(r);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
