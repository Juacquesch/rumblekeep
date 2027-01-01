// Destructible heightmap terrain: h[i] is the ground surface y at x = i * COL_W.
import { COL_W, WORLD_W, BEDROCK_Y, CEIL_Y, clamp } from './config.js';

export const TERRAIN_COLS = Math.floor(WORLD_W / COL_W) + 1;

export function heightAt(h, x) {
  const f = clamp(x / COL_W, 0, TERRAIN_COLS - 1);
  const i = Math.floor(f);
  const j = Math.min(i + 1, TERRAIN_COLS - 1);
  const t = f - i;
  return h[i] * (1 - t) + h[j] * t;
}

function eachColumn(x0, x1, fn) {
  const i0 = Math.max(0, Math.floor(x0 / COL_W));
  const i1 = Math.min(TERRAIN_COLS - 1, Math.ceil(x1 / COL_W));
  for (let i = i0; i <= i1; i++) fn(i, i * COL_W);
}

export const REPOSE = 0.6; // the steepest loose earth will stand (rise over run): plain wheels manage it
const MAX_DIG = 130; // how far below the ground it started as a spot can be blasted

/**
 * Lets the sides of a hole slide in until they are no steeper than loose earth will
 * stand. It is measured against the ground as the battle began (`base`), so that the
 * cliffs a map came with stay cliffs: only what has been blasted can slide.
 */
function slump(h, base, from, to) {
  let first = Math.max(0, Math.floor(from / COL_W));
  let last = Math.min(TERRAIN_COLS - 1, Math.ceil(to / COL_W));
  const most = REPOSE * COL_W;
  const dug = (i) => h[i] - (base ? base[i] : 0);
  let moved = true;
  const slide = (i) => {
    const drop = dug(i + 1) - dug(i);
    const over = Math.abs(drop) - most;
    if (over <= 0.05) return;
    const share = (Math.sign(drop) * over) / 2;
    h[i] += share;
    h[i + 1] -= share;
    moved = true;
    // The slide has reached the edge of the patch being looked at: look further.
    if (i === first && first > 0) first--;
    if (i + 1 === last && last < TERRAIN_COLS - 1) last++;
  };
  for (let pass = 0; pass < 240 && moved; pass++) {
    moved = false;
    if (pass % 2) for (let i = last - 1; i >= first; i--) slide(i);
    else for (let i = first; i < last; i++) slide(i);
  }
}

/**
 * Removes a circle of material, and lets the sides of the hole slide in. However often a
 * spot is hit, it only goes so far below `base`. Returns true if any ground changed.
 */
export function carve(h, cx, cy, r, base) {
  if (r <= 0) return false;
  const nearGround = heightAt(h, cx) <= cy + r;
  if (!nearGround) return false;
  let changed = false;
  eachColumn(cx - r, cx + r, (i, x) => {
    const dx = Math.abs(x - cx);
    if (dx >= r) return;
    const half = Math.sqrt(r * r - dx * dx);
    const bottom = cy + half;
    if (h[i] >= bottom) return;
    const overlap = bottom - Math.max(h[i], cy - half);
    const deepest = base ? Math.max(h[i], base[i] + MAX_DIG) : BEDROCK_Y;
    const next = Math.min(BEDROCK_Y, deepest, h[i] + overlap);
    if (next > h[i]) {
      h[i] = next;
      changed = true;
    }
  });
  if (changed) slump(h, base, cx - r - 24, cx + r + 24);
  return changed;
}

export function mound(h, cx, halfWidth, height) {
  eachColumn(cx - halfWidth, cx + halfWidth, (i, x) => {
    const dx = Math.abs(x - cx);
    if (dx >= halfWidth) return;
    const lift = height * (0.5 + 0.5 * Math.cos((Math.PI * dx) / halfWidth));
    h[i] = Math.max(CEIL_Y, h[i] - lift);
  });
}

export function pit(h, cx, width, depth) {
  const half = width / 2;
  eachColumn(cx - half, cx + half, (i, x) => {
    const dx = Math.abs(x - cx);
    if (dx >= half) return;
    const k = dx / half;
    h[i] = Math.min(BEDROCK_Y, h[i] + depth * (1 - k * k * k * k));
  });
}

/** Shovels earth back into any hole between two points, by up to `amount`. */
export function fill(h, cx, halfWidth, amount) {
  const x0 = cx - halfWidth;
  const x1 = cx + halfWidth;
  const a = heightAt(h, x0);
  const b = heightAt(h, x1);
  let filled = false;
  eachColumn(x0, x1, (i, x) => {
    const level = a + (b - a) * clamp((x - x0) / (x1 - x0), 0, 1);
    if (h[i] <= level + 1) return; // nothing to fill here
    h[i] = Math.max(level, h[i] - amount);
    filled = true;
  });
  return filled;
}

/** Smooths bumps under heavy rollers. */
export function pave(h, cx, halfWidth, strength = 0.5) {
  const src = [];
  eachColumn(cx - halfWidth - 24, cx + halfWidth + 24, (i) => {
    src[i] = h[i];
  });
  eachColumn(cx - halfWidth, cx + halfWidth, (i) => {
    let sum = 0;
    let n = 0;
    for (let k = -6; k <= 6; k++) {
      if (src[i + k] !== undefined) {
        sum += src[i + k];
        n++;
      }
    }
    if (n) h[i] = h[i] + (sum / n - h[i]) * strength;
  });
}
