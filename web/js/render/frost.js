// Ice: rime creeping up the timber, snow on the ledges, icicles below and jagged
// crystals gripping the wheels. Nothing here is a pane laid over the top.
import { BASE_H } from '../core/config.js';
import { circle, poly, inked, noise, star } from './draw.js';

const ICE = '#bfe9ff';
const PALE = '#f3fcff';
const DEEP = '#6db9e6';
const EDGE = '#3a78a8';

const stroke = (ctx, points, color, width) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
};

/** A pointed crystal standing on (x, y), its tip leaning by `lean`. */
function shard(ctx, x, y, w, height, lean) {
  const tip = [x + lean, y - height];
  poly(ctx, [[x - w / 2, y], [x - w * 0.3 + lean * 0.65, y - height * 0.68], tip, [x + w * 0.34 + lean * 0.5, y - height * 0.56], [x + w / 2, y]]);
  inked(ctx, ICE, 1.6, EDGE);
  // The far face is in shadow, which is what makes it a crystal and not a pane.
  poly(ctx, [tip, [x + w * 0.34 + lean * 0.5, y - height * 0.56], [x + w / 2, y], [x + w * 0.08, y]]);
  inked(ctx, DEEP, 0);
  stroke(ctx, [[x - w * 0.22, y - 2], [x - w * 0.18 + lean * 0.65, y - height * 0.66]], PALE, 1.3);
}

function icicle(ctx, x, y, w, length) {
  poly(ctx, [[x - w / 2, y], [x + w / 2, y], [x + w * 0.06, y + length]]);
  inked(ctx, ICE, 1.2, EDGE);
  stroke(ctx, [[x - w * 0.18, y + 1], [x, y + length * 0.6]], PALE, 1);
}

/** A lumpy drift lying along a ledge from x0 to x1. */
function drift(ctx, x0, x1, y, depth, seed) {
  const n = Math.max(2, Math.round((x1 - x0) / 13));
  const step = (x1 - x0) / n;
  ctx.beginPath();
  ctx.moveTo(x0, y + 2);
  for (let i = 0; i < n; i++) {
    ctx.quadraticCurveTo(x0 + step * (i + 0.5), y - depth * (0.75 + noise(seed, i) * 0.8), x0 + step * (i + 1), y + 1);
  }
  // Its lower edge sags over the lip here and there.
  for (let i = n - 1; i >= 0; i--) {
    ctx.quadraticCurveTo(x0 + step * (i + 0.5), y + 2 + noise(seed + 7, i) * 6, x0 + step * i, y + 2);
  }
  ctx.closePath();
  inked(ctx, '#f7fdff', 1.5, '#8dbfe0');
}

function twinkle(ctx, x, y, t, seed) {
  const pulse = Math.max(0, Math.sin(t * 2.6 + seed * 2.1));
  if (pulse < 0.15) return;
  star(ctx, x, y, 2 + pulse * 4, 4, 0.22);
  ctx.fillStyle = `rgba(255,255,255,${0.5 + pulse * 0.5})`;
  ctx.fill();
}

/** Frost on a wheel: a white wash, snow on top and little spikes round the rim. */
function rimedWheel(ctx, x, r) {
  const y = -r + 2;
  circle(ctx, x, y, r + 1);
  ctx.fillStyle = 'rgba(196,232,255,0.38)';
  ctx.fill();
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (0.92 + (i / 10) * 1.16); // round the top, from side to side
    const long = 3.5 + noise(Math.round(x), i) * 5;
    const at = (d, turn) => [x + Math.cos(a + turn) * d, y + Math.sin(a + turn) * d];
    poly(ctx, [at(r - 1, -0.13), at(r + long, 0), at(r - 1, 0.13)]);
    inked(ctx, PALE, 0.9, '#7fb8dd');
  }
  ctx.strokeStyle = '#f7fdff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
}

/** A frozen keep, drawn over its hull and wheels. `xs` are the axles, `r` the wheel radius. */
export function frostKeep(ctx, { half, xs, r, hover, t }) {
  // Rime creeps up the timber: thick at the bottom, gone by the deck.
  const rime = ctx.createLinearGradient(0, -8, 0, -BASE_H + 8);
  rime.addColorStop(0, 'rgba(225,246,255,0.75)');
  rime.addColorStop(1, 'rgba(225,246,255,0.08)');
  ctx.beginPath();
  ctx.moveTo(-half - 7, -BASE_H + 8);
  ctx.lineTo(half + 7, -BASE_H + 8);
  ctx.lineTo(half + 7, -22);
  ctx.quadraticCurveTo(half + 6, -9, half - 8, -8);
  ctx.lineTo(-half + 8, -8);
  ctx.quadraticCurveTo(-half - 6, -9, -half - 7, -22);
  ctx.closePath();
  ctx.fillStyle = rime;
  ctx.fill();
  // Flakes caught on the boards.
  for (let i = 0; i < half / 3; i++) {
    const x = -half + noise(11, i) * half * 2;
    const y = -BASE_H + 13 + noise(23, i) * (BASE_H - 24);
    const s = 1.4 + noise(37, i) * 2.2;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + i;
      stroke(ctx, [[x - Math.cos(a) * s, y - Math.sin(a) * s], [x + Math.cos(a) * s, y + Math.sin(a) * s]], 'rgba(243,252,255,0.85)', 0.9);
    }
  }
  // Icicles under the deck, and longer ones under the belly of a keep in the air.
  for (let x = -half - 5, i = 0; x <= half + 5; x += 5 + noise(3, i) * 12, i++) {
    const long = noise(9, i) > 0.72;
    icicle(ctx, x, -BASE_H + 7, long ? 6 : 3.5 + noise(5, i) * 2, long ? 14 + noise(13, i) * 10 : 3 + noise(13, i) * 7);
  }
  if (hover) {
    for (let x = -half + 6, i = 0; x <= half - 6; x += 14, i++) icicle(ctx, x, -9, 6, 8 + noise(15, i) * 14);
  }
  drift(ctx, -half - 10, half + 10, -BASE_H - 1, 5, 41);

  if (!hover) {
    for (const x of xs) rimedWheel(ctx, x, r);
    // A crust on the ground, with crystals grown up round every wheel.
    const left = -half - 20;
    const span = half * 2 + 40;
    const crust = [[left, 3]];
    for (let x = left + 7, i = 0; x < left + span - 4; x += 5 + noise(19, i) * 13, i++) {
      crust.push([x, i % 2 ? -noise(17, i) * 8 : 2 - noise(21, i) * 3]);
    }
    crust.push([left + span, 3], [left + span - 9, 7], [left + 9, 7]);
    poly(ctx, crust);
    inked(ctx, ICE, 1.5, EDGE);
    xs.forEach((x, n) => {
      const out = Math.sign(x) || 1;
      shard(ctx, x + out * r * 0.9, 4, 12, r * (1.5 + noise(29, n) * 0.5), out * 8);
      shard(ctx, x + out * r * 0.42, 5, 10, r * 0.95, out * 3);
      shard(ctx, x + out * r * 1.35, 6, 8, r * 0.7, out * 7);
      shard(ctx, x - out * r * 0.72, 4, 9, r * (0.7 + noise(31, n) * 0.4), -out * 5);
    });
  }

  for (let i = 0; i < 6; i++) {
    twinkle(ctx, -half - 8 + noise(43, i) * (half * 2 + 16), -BASE_H - 2 + noise(47, i) * BASE_H, t, i);
  }
  // Cold air rolling off it.
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.22 + i / 4) % 1;
    const x = -half + noise(53, i) * half * 2 + Math.sin(k * 5 + i) * 6;
    circle(ctx, x, -4 - k * 26, 5 + k * 9);
    ctx.fillStyle = `rgba(214,241,255,${0.22 * Math.sin(Math.PI * k)})`;
    ctx.fill();
  }
}

/** Someone frozen stiff, inside a rough block of ice that stands on (cx, bottom). */
export function frozenSolid(ctx, cx, bottom, w, height, t) {
  const l = cx - w / 2;
  const r = cx + w / 2;
  const at = (dx, dy) => [l + w * dx, bottom - height * dy];
  const outline = [at(0.04, 0), at(-0.04, 0.38), at(0.08, 0.76), at(0.26, 0.9), at(0.42, 1.1), at(0.58, 0.88), at(0.78, 0.98), at(0.98, 0.66), at(1.05, 0.28), at(0.94, 0)];
  poly(ctx, outline);
  ctx.fillStyle = 'rgba(160,220,255,0.38)';
  ctx.fill();
  // Facets, each catching the light differently.
  poly(ctx, [at(0.42, 1.1), at(0.58, 0.88), at(0.66, 0.3), at(0.5, 0.52)]);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fill();
  poly(ctx, [at(0.98, 0.66), at(1.05, 0.28), at(0.94, 0), at(0.66, 0.3)]);
  ctx.fillStyle = 'rgba(70,150,215,0.42)';
  ctx.fill();
  poly(ctx, outline);
  ctx.strokeStyle = PALE;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  stroke(ctx, [at(0.42, 1.1), at(0.5, 0.52), at(0.66, 0.3), at(0.94, 0)], 'rgba(243,252,255,0.75)', 1);
  stroke(ctx, [at(0.66, 0.3), at(0.98, 0.66)], 'rgba(243,252,255,0.75)', 1);
  stroke(ctx, [at(0.14, 0.2), at(0.12, 0.62)], PALE, 2);
  shard(ctx, l + 2, bottom + 1, 7, height * 0.34, -3);
  shard(ctx, r - 1, bottom + 1, 8, height * 0.42, 4);
  twinkle(ctx, l + w * 0.24, bottom - height * 0.82, t, 1);
  twinkle(ctx, l + w * 0.86, bottom - height * 0.45, t, 3);
}
