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

/** Removes a circle of material. Returns true if any ground changed. */
export function carve(h, cx, cy, r) {
  if (r <= 0) return false;
  const nearGround = heightAt(h, cx) <= cy + r;
  if (!nearGround) return false;
  let changed = false;
  const rimR = r * 1.45;
  eachColumn(cx - rimR, cx + rimR, (i, x) => {
    const dx = Math.abs(x - cx);
    if (dx < r) {
      const half = Math.sqrt(r * r - dx * dx);
      const top = cy - half;
      const bottom = cy + half;
      if (h[i] < bottom) {
        const overlap = bottom - Math.max(h[i], top);
        const next = Math.min(BEDROCK_Y, h[i] + overlap);
        if (next > h[i]) {
          h[i] = next;
          changed = true;
        }
      }
    } else if (r >= 20 && dx < rimR && h[i] <= cy + r * 0.6 && h[i] >= cy - r) {
      // A raised lip around the crater makes the ground harder to cross.
      const k = (dx - r) / (rimR - r);
      h[i] = Math.max(CEIL_Y, h[i] - Math.sin(k * Math.PI) * r * 0.16);
      changed = true;
    }
  });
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
