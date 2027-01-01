// Castles: walls by material, damage, roofs, banners, wheels and fitted gadgets.
import { CELL_W, CELL_H, BASE_H } from '../core/config.js';
import { PAINT_BY_ID, BANNER_BY_ID } from '../core/data/cosmetics.js';
import { heroPos, halfSpan, portX, PORT_W, PORT_H, BASE_PORT_Y } from '../core/castle.js';
import { towerColumns } from '../core/shape.js';
import { grounded, hasFloor, holds } from '../core/structure.js';
import { wallMaterial, cover, isBroken, isCut, brokenCount, PIECES } from '../core/walls.js';
import { rr, circle, poly, inked, shade, noise, star, flame, trailing, INK } from './draw.js';
import { drawHero } from './heroart.js';
import { drawGear, gearAge } from './gearart.js';
import { frostKeep, frozenSolid } from './frost.js';

// Timber, stone, iron, steel, mithril, adamant.
export const MATERIAL_COLORS = ['#b97f47', '#b4ab9d', '#6f7482', '#a9bcd4', '#86d0c2', '#584690'];
export const wallColor = (level) => MATERIAL_COLORS[wallMaterial(level).base];

const rect = (ctx, x, y, w, h, fill) => {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
};

const line = (ctx, x0, y0, x1, y1, color, width) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

const rivet = (ctx, x, y, color) => {
  circle(ctx, x, y, 2.1);
  inked(ctx, shade(color, 0.45), 1, shade(color, -0.55));
};

// One painter per material, filling a room-sized panel.
const PAINTERS = [
  function timber(ctx, x, y, w, h, seed, base) {
    for (let i = 0; i < 4; i++) {
      const px = x + (i * w) / 4;
      rect(ctx, px, y, w / 4, h, shade(base, noise(seed, i) * 0.2 - 0.1));
      line(ctx, px, y, px, y + h, shade(base, -0.45), 1.6);
      ctx.strokeStyle = shade(base, -0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 5, y + 4);
      ctx.bezierCurveTo(px + 9, y + 18, px + 3, y + 32, px + 7, y + h - 6);
      ctx.stroke();
      for (const ny of [y + 6, y + h - 7]) rect(ctx, px + w / 8 - 1.5, ny, 3, 3, '#4d311c');
    }
  },
  function stone(ctx, x, y, w, h, seed, base) {
    rect(ctx, x, y, w, h, shade(base, -0.42));
    const rh = h / 3;
    for (let r = 0; r < 3; r++) {
      const cuts = r % 2 ? [0, 0.28, 0.72, 1] : [0, 0.5, 1];
      for (let i = 0; i < cuts.length - 1; i++) {
        const bx = x + cuts[i] * w;
        const bw = (cuts[i + 1] - cuts[i]) * w;
        const tone = shade(base, noise(seed + r, i) * 0.24 - 0.12);
        rr(ctx, bx + 1, y + r * rh + 1, bw - 2, rh - 2, 4);
        ctx.fillStyle = tone;
        ctx.fill();
        rect(ctx, bx + 3, y + r * rh + 2.5, bw - 6, 2, shade(tone, 0.3));
        rect(ctx, bx + 5 + noise(seed, r + i) * (bw - 12), y + r * rh + 8, 2.5, 2, shade(tone, -0.25));
      }
    }
  },
  function iron(ctx, x, y, w, h, seed, base) {
    rect(ctx, x, y, w, h, shade(base, -0.4));
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const px = x + (i * w) / 2 + 1;
        const py = y + (j * h) / 2 + 1;
        const pw = w / 2 - 2;
        const ph = h / 2 - 2;
        const tone = shade(base, noise(seed + j, i) * 0.14 - 0.05);
        rect(ctx, px, py, pw, ph, tone);
        rect(ctx, px, py, pw, 2.5, shade(tone, 0.3));
        rect(ctx, px, py + ph - 2.5, pw, 2.5, shade(tone, -0.3));
        for (const [dx, dy] of [[4, 5], [pw - 4, 5], [4, ph - 5], [pw - 4, ph - 5]]) rivet(ctx, px + dx, py + dy, base);
      }
    }
  },
  function steel(ctx, x, y, w, h, seed, base) {
    for (let j = 0; j < 3; j++) {
      const py = y + (j * h) / 3;
      const grad = ctx.createLinearGradient(x, py, x + w, py + h / 3);
      grad.addColorStop(0, shade(base, -0.18));
      grad.addColorStop(0.3 + noise(seed, j) * 0.4, shade(base, 0.42));
      grad.addColorStop(1, shade(base, -0.24));
      rect(ctx, x, py, w, h / 3, grad);
      line(ctx, x, py + 0.8, x + w, py + 0.8, shade(base, -0.5), 1.8);
      for (let i = 0; i < 4; i++) rivet(ctx, x + 7 + i * ((w - 14) / 3), py + 6, base);
    }
  },
  function mithril(ctx, x, y, w, h, seed, base, t) {
    rect(ctx, x, y, w, h, base);
    ctx.lineWidth = 1.6;
    for (let r = 0; r <= 5; r++) {
      for (let i = -1; i <= 5; i++) {
        const cx = x + i * 14 + (r % 2 ? 7 : 0);
        const cy = y + r * 11;
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI);
        ctx.fillStyle = shade(base, noise(seed + r, i) * 0.3 - 0.06);
        ctx.fill();
        ctx.strokeStyle = shade(base, -0.4);
        ctx.stroke();
      }
    }
    const sweep = ((t * 26 + seed * 17) % 190) - 60;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    poly(ctx, [[x + sweep, y], [x + sweep + 11, y], [x + sweep - 9, y + h], [x + sweep - 20, y + h]]);
    ctx.fill();
  },
  function adamant(ctx, x, y, w, h, seed, base, t) {
    rect(ctx, x, y, w, h, base);
    const mid = [x + w * (0.35 + noise(seed, 1) * 0.3), y + h * (0.35 + noise(seed, 2) * 0.3)];
    const ring = [[x, y], [x + w / 2, y], [x + w, y], [x + w, y + h / 2], [x + w, y + h], [x + w / 2, y + h], [x, y + h], [x, y + h / 2]];
    ring.forEach((a, i) => {
      poly(ctx, [mid, a, ring[(i + 1) % ring.length]]);
      ctx.fillStyle = shade(base, noise(seed, i + 3) * 0.34 - 0.18);
      ctx.fill();
    });
    const glow = `rgba(120,240,255,${0.45 + 0.35 * Math.sin(t * 2 + seed)})`;
    for (let i = 0; i < ring.length; i += 2) line(ctx, mid[0], mid[1], ring[i][0], ring[i][1], glow, 1.6);
    circle(ctx, mid[0], mid[1], 3.4);
    inked(ctx, '#d8fbff', 1.4, '#5ad6f0');
  },
];

/** Straps, corner plates or quoins of the next material up. */
function braces(ctx, brace, x, y, w, h) {
  const color = MATERIAL_COLORS[brace];
  const edge = shade(color, -0.5);
  if (brace === 1) {
    // Stone on timber: quoins up both sides and a footing course.
    for (let i = 0; i < 5; i++) {
      const bw = i % 2 ? 8 : 12;
      for (const bx of [x, x + w - bw]) {
        rr(ctx, bx, y + (i * (h - 10)) / 5, bw, (h - 10) / 5, 2);
        inked(ctx, shade(color, i % 2 ? -0.06 : 0.08), 1.2, edge);
      }
    }
    for (let i = 0; i < 3; i++) {
      rr(ctx, x + (i * w) / 3, y + h - 11, w / 3, 11, 3);
      inked(ctx, shade(color, i === 1 ? -0.08 : 0.04), 1.3, edge);
    }
    return;
  }
  for (const by of [y + 7, y + h - 14]) {
    rect(ctx, x, by, w, 7, color);
    rect(ctx, x, by, w, 2, shade(color, 0.4));
    line(ctx, x, by + 7, x + w, by + 7, edge, 1.4);
    for (let i = 0; i < 4; i++) rivet(ctx, x + 8 + i * ((w - 16) / 3), by + 4, color);
  }
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    poly(ctx, [[cx, cy], [cx + dx * 14, cy], [cx + dx * 14, cy + dy * 4], [cx + dx * 4, cy + dy * 14], [cx, cy + dy * 14]]);
    inked(ctx, color, 1.3, edge);
    if (brace === MATERIAL_COLORS.length - 1) {
      circle(ctx, cx + dx * 4, cy + dy * 4, 1.8);
      inked(ctx, '#d8fbff', 0);
    }
  }
}

/** A whole, unbroken wall of one level, with its little window. */
export function drawWall(ctx, level, x, y, w, h, seed, t, paint) {
  const { base, brace } = wallMaterial(level);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip(); // scales and shimmer must not spill onto the next room
  PAINTERS[base](ctx, x, y, w, h, seed, MATERIAL_COLORS[base], t);
  const light = ctx.createLinearGradient(0, y, 0, y + h);
  light.addColorStop(0, 'rgba(255,244,214,0.16)');
  light.addColorStop(1, 'rgba(30,14,44,0.24)');
  rect(ctx, x, y, w, h, light);
  if (paint) window_(ctx, x, y, w, paint);
  if (brace !== null) braces(ctx, brace, x, y, w, h);
  ctx.restore();
}

const pictures = new Map();

/** A still picture of a wall, for menus. */
export function wallImage(level, paintId) {
  const key = `${level}:${paintId}`;
  if (!pictures.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = CELL_W * 2;
    canvas.height = CELL_H * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    drawWall(ctx, level, 0, 0, CELL_W, CELL_H, 5, 1, paintId ? PAINT_BY_ID[paintId] : null);
    pictures.set(key, canvas.toDataURL());
  }
  return pictures.get(key);
}

function window_(ctx, x, y, w, paint) {
  const wx = x + w / 2 - 8;
  const arch = (grow) => {
    ctx.beginPath();
    ctx.moveTo(wx - grow, y + 37 + grow);
    ctx.lineTo(wx - grow, y + 23);
    ctx.arc(wx + 8, y + 23, 8 + grow, Math.PI, 0);
    ctx.lineTo(wx + 16 + grow, y + 37 + grow);
    ctx.closePath();
  };
  arch(2.5);
  inked(ctx, paint.trim, 1.8);
  arch(0);
  const lamp = ctx.createRadialGradient(wx + 8, y + 33, 2, wx + 8, y + 27, 17);
  lamp.addColorStop(0, '#ffe9a0');
  lamp.addColorStop(1, '#c0662f');
  inked(ctx, lamp, 1.8);
  line(ctx, wx + 8, y + 16, wx + 8, y + 37, INK, 1.8);
  line(ctx, wx, y + 27, wx + 16, y + 27, INK, 1.8);
}

/** The corners of a room's sixteen pieces, jittered so breaks look torn. */
function lattice(x, y, seed) {
  const points = [];
  for (let j = 0; j <= PIECES; j++) {
    for (let i = 0; i <= PIECES; i++) {
      const inside = (k) => k > 0 && k < PIECES;
      points.push([
        x + (i * CELL_W) / PIECES + (inside(i) ? (noise(seed + i, j) - 0.5) * 9 : 0),
        y + (j * CELL_H) / PIECES + (inside(j) ? (noise(seed + j + 31, i) - 0.5) * 8 : 0),
      ]);
    }
  }
  return (i, j) => points[j * (PIECES + 1) + i];
}

// The four sides of a piece: which neighbour lies there and which corners it spans.
const SIDES = [[0, -1, [0, 0], [1, 0]], [1, 0, [1, 0], [1, 1]], [0, 1, [1, 1], [0, 1]], [-1, 0, [0, 1], [0, 0]]];

/** Traces the pieces of wall that are still up. */
function standingPath(ctx, cell, at) {
  ctx.beginPath();
  for (let j = 0; j < PIECES; j++) {
    for (let i = 0; i < PIECES; i++) {
      if (isBroken(cell, i, j)) continue;
      ctx.moveTo(...at(i, j));
      ctx.lineTo(...at(i + 1, j));
      ctx.lineTo(...at(i + 1, j + 1));
      ctx.lineTo(...at(i, j + 1));
      ctx.closePath();
    }
  }
}

/** Ink around what is left: torn edges beside gaps, and the room's outline. */
function brokenEdges(ctx, cell, at, width) {
  for (let j = 0; j < PIECES; j++) {
    for (let i = 0; i < PIECES; i++) {
      if (isBroken(cell, i, j)) continue;
      for (const [dx, dy, a, b] of SIDES) {
        const x = i + dx;
        const y = j + dy;
        const outside = x < 0 || y < 0 || x >= PIECES || y >= PIECES;
        if (!outside && !isBroken(cell, x, y)) continue;
        const from = at(i + a[0], j + a[1]);
        const to = at(i + b[0], j + b[1]);
        line(ctx, from[0], from[1], to[0], to[1], INK, outside ? width : width * 0.85);
      }
    }
  }
}

/** The highest row of a wall that still has a piece in it. */
const topRow = (cell) => [0, 1, 2, 3].find((j) => [0, 1, 2, 3].some((i) => !isBroken(cell, i, j))) ?? PIECES;

/** Everything of a room from a ragged line along one row of pieces down to its floor. */
function belowPath(ctx, at, row) {
  ctx.beginPath();
  for (let i = 0; i <= PIECES; i++) ctx.lineTo(...at(i, row));
  ctx.lineTo(...at(PIECES, PIECES));
  ctx.lineTo(...at(0, PIECES));
  ctx.closePath();
}

function interior(ctx, x, y, w, h, seed) {
  rect(ctx, x, y, w, h, '#4a3346');
  for (let i = 0; i < 4; i++) rect(ctx, x + 4 + i * 15, y, 7, h, 'rgba(255,255,255,0.05)');
  // Torch
  const tx = x + (noise(seed, 4) > 0.5 ? 9 : w - 9);
  const glow = ctx.createRadialGradient(tx, y + 16, 2, tx, y + 16, 34);
  glow.addColorStop(0, 'rgba(255,180,80,0.45)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  rect(ctx, x, y, w, h, glow);
  rect(ctx, tx - 1.5, y + 17, 3, 9, '#7a5636');
  rect(ctx, x, y + h - 5, w, 5, '#7b4f30');
}

/** Fallen pieces heaped on the floor of a damaged room. */
function rubble(ctx, level, x, y, count, seed) {
  for (let i = 0; i < count; i++) {
    const rx = x + 6 + noise(seed, i + 40) * (CELL_W - 12);
    const ry = y + CELL_H - 3 - noise(seed, i + 50) * 4 - (i > 4 ? 5 : 0);
    const r = 3.5 + noise(seed, i + 60) * 3.5;
    poly(ctx, [[rx - r, ry + 2], [rx - r * 0.5, ry - r * 0.8], [rx + r * 0.7, ry - r * 0.5], [rx + r, ry + 2]]);
    inked(ctx, shade(wallColor(level), noise(seed, i) * 0.3 - 0.2), 1.4);
  }
}

/** What is left on the floor where a room has been destroyed: broken stubs and rubble. */
function ruin(ctx, level, x, y, seed, heap) {
  rect(ctx, x + 2, y + CELL_H - 5, CELL_W - 4, 5, '#5b3b22');
  for (const [px, k] of [[x + 2, 1], [x + CELL_W - 8, 2]]) {
    const height = 14 + noise(seed, k) * 22;
    poly(ctx, [[px, y + CELL_H], [px, y + CELL_H - height], [px + 3, y + CELL_H - height + 6], [px + 6, y + CELL_H - height + 1], [px + 6, y + CELL_H]]);
    inked(ctx, '#7a5030', 1.8);
  }
  rubble(ctx, level, x, y, heap, seed);
}

/** A foundation: a brass-bound girder under a room, on iron legs once the floor below is gone. */
function foundation(ctx, castle, cell, index, x, y) {
  const floor = y + CELL_H;
  let drop = 0;
  for (let i = index - castle.cols; i >= 0 && !holds(castle.cells[i]); i -= castle.cols) drop += CELL_H;
  if (drop) {
    for (const px of [x + 4, x + CELL_W - 11]) {
      rr(ctx, px, floor, 7, drop, 2);
      inked(ctx, '#6d7486', 2);
      for (let k = 14; k < drop; k += 18) rect(ctx, px + 1, floor + k, 5, 2.5, '#454b5c');
    }
    ctx.strokeStyle = '#6d7486';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 8, floor + drop - 4);
    ctx.lineTo(x + CELL_W - 8, floor + 8);
    ctx.stroke();
  }
  rr(ctx, x - 2, floor - 5, CELL_W + 4, 9, 3);
  inked(ctx, '#e0a93a', 2.2);
  rect(ctx, x + 1, floor - 3.5, CELL_W - 2, 2, 'rgba(255,255,255,0.45)');
  for (let k = 0; k < 4; k++) {
    circle(ctx, x + 8 + k * 14.7, floor + 0.5, 1.7);
    ctx.fillStyle = '#7a5418';
    ctx.fill();
  }
}

/** A room left hanging is shored against the neighbour that carries it. */
function brace(ctx, x, y, dir) {
  const floor = y + CELL_H;
  const wall = dir > 0 ? x + CELL_W : x;
  ctx.lineCap = 'round';
  for (const [width, color] of [[8, INK], [4.5, '#9b6a3e']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(wall, floor + 22);
    ctx.lineTo(wall - dir * 28, floor + 2);
    ctx.stroke();
  }
}
function wheel(ctx, id, x, r, angle) {
  ctx.save();
  ctx.translate(x, -r + 2);
  if (id === 'mammoth') {
    circle(ctx, 0, 0, r);
    inked(ctx, '#8d8a96', 3);
    ctx.rotate(angle);
    ctx.strokeStyle = '#5f5b6b';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0);
      ctx.lineTo(r * 0.7, 0);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  ctx.rotate(angle);
  if (id === 'spiked') {
    star(ctx, 0, 0, r + 7, 10, 0.72);
    inked(ctx, '#9aa3b2', 2);
  }
  circle(ctx, 0, 0, r);
  inked(ctx, id === 'iron' ? '#7e8798' : id === 'springs' ? '#c98d3c' : '#8a5a34', 3);
  circle(ctx, 0, 0, r * 0.66);
  inked(ctx, id === 'iron' ? '#4f5666' : '#c99a62', 2);
  ctx.strokeStyle = id === 'iron' ? '#d5dbe6' : '#5b3b22';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, 0);
    ctx.lineTo(r * 0.66, 0);
    ctx.stroke();
  }
  circle(ctx, 0, 0, r * 0.2);
  inked(ctx, '#e8c15a', 1.5);
  ctx.restore();
}

/** Running gear under the ground floor, as wide as the base. */
/** The wooden hull the rooms stand on, deep enough to take the two spots for gear. */
function hull(ctx, half) {
  const top = -BASE_H;
  ctx.beginPath();
  ctx.moveTo(-half - 7, top + 6);
  ctx.lineTo(half + 7, top + 6);
  ctx.lineTo(half + 7, -22);
  ctx.quadraticCurveTo(half + 6, -9, half - 8, -8);
  ctx.lineTo(-half + 8, -8);
  ctx.quadraticCurveTo(-half - 6, -9, -half - 7, -22);
  ctx.closePath();
  inked(ctx, '#8a5a34', 2.8);
  line(ctx, -half - 5, -25, half + 5, -25, 'rgba(20,12,24,0.35)', 1.6);
  line(ctx, -half - 3, -15, half + 3, -15, 'rgba(20,12,24,0.35)', 1.6);
  // Iron straps at both ends.
  for (const x of [-half + 3, half - 8]) {
    rect(ctx, x, top + 7, 5, BASE_H - 16, '#565c6e');
    for (const y of [-29, -13]) rivet(ctx, x + 2.5, y, '#d5dbe6');
  }
  // The deck beam the walls stand on.
  rr(ctx, -half - 11, top - 1, half * 2 + 22, 9, 4);
  inked(ctx, '#7a4f2c', 2.6);
  ctx.fillStyle = '#c99a62';
  for (let x = -half + 8; x < half - 4; x += 24) ctx.fillRect(x, top + 2, 4, 3);
}

/** Where the axles sit: one at each end, and in pairs on a long keep, clear of the two spots. */
const wheelRadius = (id) => (id === 'mammoth' ? 20 : 17);

function axles(base) {
  const half = (base * CELL_W) / 2;
  const end = base === 2 ? half - 1 : half - 7;
  const xs = [-end, end];
  if (base >= 5) xs.push(-(end - 38), end - 38);
  if (base >= 7) xs.push(-(end - 76), end - 76);
  return xs;
}

function undercarriage(ctx, castle, t) {
  const half = (castle.base * CELL_W) / 2;
  const { wheels } = castle;
  const id = wheels.id;
  const r = wheelRadius(id);
  const angle = castle.travel / r;
  const xs = axles(castle.base);
  if (id === 'balloons') {
    for (const d of [-1, 1]) {
      const bx = d * (half + 26 + (castle.overhang ? CELL_W : 0)); // clear of a room on the side
      const by = -BASE_H - 56 + Math.sin(t * 1.7 + d) * 4;
      ctx.strokeStyle = '#5b3b22';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(d * (half - 8), -BASE_H + 8);
      ctx.lineTo(bx, by + 30);
      ctx.moveTo(d * half, -BASE_H - 20);
      ctx.lineTo(bx - d * 8, by + 28);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(bx, by, 25, 31, 0, 0, Math.PI * 2);
      inked(ctx, d < 0 ? '#ef6a5b' : '#4fb3d9', 2.6);
      ctx.beginPath();
      ctx.ellipse(bx - 8, by - 10, 6, 11, 0.5, 0, Math.PI * 2);
      inked(ctx, 'rgba(255,255,255,0.35)', 0);
    }
    for (let x = -half + 20; x < half; x += 40) flame(ctx, x, 6, 9, t, x);
  }
  hull(ctx, half);
  if (id === 'sled') {
    ctx.lineCap = 'round';
    for (const x of xs) {
      ctx.fillStyle = '#7a4f2c';
      ctx.fillRect(x - 3, -14, 6, 10);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    const run = () => {
      ctx.beginPath();
      ctx.moveTo(-half - 6, -5);
      ctx.lineTo(half - 4, -5);
      ctx.quadraticCurveTo(half + 22, -6, half + 14, -26);
      ctx.stroke();
    };
    ctx.save();
    ctx.scale(castle.facing, 1);
    run();
    ctx.strokeStyle = '#b9c6d8';
    ctx.lineWidth = 6;
    run();
    ctx.restore();
  } else if (id === 'treads') {
    rr(ctx, -half - 6, -19, half * 2 + 12, 21, 10);
    inked(ctx, '#3c3a45', 3);
    ctx.strokeStyle = '#8b8798';
    ctx.lineWidth = 3;
    const offset = ((castle.travel % 14) + 14) % 14;
    for (let x = -half + offset; x < half; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, -19);
      ctx.lineTo(x + 3, -15);
      ctx.moveTo(x, 2);
      ctx.lineTo(x + 3, -2);
      ctx.stroke();
    }
    for (let x = -half + 8; x <= half - 6; x += (half * 2 - 14) / (castle.base * 2)) {
      circle(ctx, x, -8.5, 7);
      inked(ctx, '#77808f', 2);
      circle(ctx, x, -8.5, 2.2);
      inked(ctx, '#2d2b36', 0);
    }
  } else if (id !== 'balloons') {
    for (const x of xs) {
      if (id === 'springs') {
        ctx.strokeStyle = '#c3ccd8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(x + (i % 2 ? 8 : -8), -BASE_H + 9 + i * 2.4);
        ctx.stroke();
      }
      wheel(ctx, id, x, r, angle);
    }
  }
}

export function drawRunningGear(ctx, id, travel, t) {
  ctx.lineJoin = 'round';
  undercarriage(ctx, { wheels: { id }, base: 2, travel, facing: 1, side: 0 }, t);
}

export function drawEmblem(ctx, symbol, x, y) {
  ctx.fillStyle = '#ffe7a3';
  ctx.strokeStyle = '#ffe7a3';
  if (symbol === 'star') {
    star(ctx, x, y, 7);
    ctx.fill();
  } else if (symbol === 'moon') {
    ctx.beginPath();
    ctx.arc(x, y, 6, 0.6, Math.PI * 2 - 0.6);
    ctx.arc(x + 4, y, 4.6, Math.PI * 2 - 0.9, 0.9, true);
    ctx.fill();
  } else if (symbol === 'rose') {
    for (let i = 0; i < 5; i++) {
      circle(ctx, x + Math.cos(i * 1.257) * 4, y + Math.sin(i * 1.257) * 4, 2.8);
      ctx.fill();
    }
  } else if (symbol === 'crown') {
    poly(ctx, [[x - 7, y + 5], [x - 7, y - 5], [x - 3, y], [x, y - 7], [x + 3, y], [x + 7, y - 5], [x + 7, y + 5]]);
    ctx.fill();
  } else if (symbol === 'bolt') {
    poly(ctx, [[x + 2, y - 8], [x - 5, y + 1], [x - 1, y + 1], [x - 3, y + 8], [x + 5, y - 2], [x + 1, y - 2]]);
    ctx.fill();
  } else if (symbol === 'drake') {
    poly(ctx, [[x - 8, y + 4], [x - 2, y - 6], [x, y], [x + 8, y - 6], [x + 5, y + 2], [x + 8, y + 5], [x, y + 3]]);
    ctx.fill();
  } else {
    circle(ctx, x, y, 4.5);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      circle(ctx, x + Math.cos(i * 0.785) * 6, y + Math.sin(i * 0.785) * 6, 1.6);
      ctx.fill();
    }
  }
}

export function drawFlag(ctx, x, y, banner, t, facing = 1) {
  const def = BANNER_BY_ID[banner] || BANNER_BY_ID.lion;
  ctx.strokeStyle = '#4a3320';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 46);
  ctx.stroke();
  const wave = (k) => Math.sin(t * 4 - k * 2.2) * 3 * k;
  ctx.beginPath();
  ctx.moveTo(x, y - 46);
  ctx.quadraticCurveTo(x + facing * 17, y - 46 + wave(0.5), x + facing * 34, y - 44 + wave(1));
  ctx.lineTo(x + facing * 27, y - 34 + wave(0.8));
  ctx.lineTo(x + facing * 34, y - 24 + wave(1));
  ctx.quadraticCurveTo(x + facing * 17, y - 24 + wave(0.5), x, y - 24);
  ctx.closePath();
  inked(ctx, def.color, 2);
  drawEmblem(ctx, def.symbol, x + facing * 14, y - 35 + wave(0.4));
  circle(ctx, x, y - 48, 3.5);
  inked(ctx, '#e8c15a', 1.5);
}

/** The highest room built in a grid column, standing or not. */
function topOf(castle, col) {
  for (let r = castle.rows - 1; r >= 0; r--) {
    const cell = castle.cells[r * castle.cols + col];
    if (!cell.void) return cell;
  }
  return null;
}

/** Battlements follow the wall below: stakes on timber, merlons on stone and metal. */
function battlements(ctx, cell, x, top) {
  const { base, brace } = wallMaterial(cell.wall);
  const color = shade(MATERIAL_COLORS[base], 0.08);
  for (let k = 0; k < 3; k++) {
    const dx = 3 + k * 20;
    if (isBroken(cell, Math.min(PIECES - 1, Math.floor(((dx + 7) / CELL_W) * PIECES)), 0)) continue;
    if (base === 0) {
      for (const sx of [dx, dx + 7]) {
        poly(ctx, [[x + sx, top + 1], [x + sx, top - 9], [x + sx + 3.5, top - 15], [x + sx + 7, top - 9], [x + sx + 7, top + 1]]);
        inked(ctx, color, 2);
      }
    } else {
      rr(ctx, x + dx, top - 12, 14, 14, base === 1 ? 3 : 1);
      inked(ctx, color, 2.2);
    }
    if (brace !== null || base >= 2) rect(ctx, x + dx + 1, top - 11, 12, 3.5, MATERIAL_COLORS[brace ?? base]);
  }
}

const towerHeight = (big) => (big ? 42 : 32);

/**
 * A tower top: a stone lip and a pointed roof. Once the room under it is nearly
 * gone, only the broken stump of the roof is left.
 */
function towerTop(ctx, cell, x, top, big, paint) {
  const mid = x + CELL_W / 2;
  const height = towerHeight(big);
  const eaves = top - 8;
  const apex = eaves - height;
  if (cell.hp / cell.max < 0.4) {
    poly(ctx, [[x + 3, eaves], [x + 13, eaves - height * 0.45], [x + 22, eaves - height * 0.2], [x + 33, eaves - height * 0.38], [x + 43, eaves - height * 0.1], [x + CELL_W - 4, eaves - height * 0.26], [x + CELL_W - 3, eaves]]);
    inked(ctx, paint.roofDark, 2.4);
  } else {
    const side = (dir) => {
      ctx.beginPath();
      ctx.moveTo(mid, apex);
      ctx.quadraticCurveTo(mid + dir * 9, eaves - height * 0.3, mid + dir * (CELL_W / 2 + 1), eaves);
      ctx.lineTo(mid, eaves);
      ctx.closePath();
    };
    side(-1);
    inked(ctx, paint.roof, 2.6);
    side(1);
    inked(ctx, paint.roofDark, 2.6);
    for (const k of [0.3, 0.62]) {
      const reach = (CELL_W / 2) * (1 - k) * 0.8;
      line(ctx, mid - reach, eaves - height * k, mid + reach, eaves - height * k, 'rgba(20,12,24,0.3)', 1.4);
    }
    circle(ctx, mid, eaves - height * 0.3, big ? 5.5 : 4.5);
    inked(ctx, '#ffd97a', 1.6);
    line(ctx, mid, apex, mid, apex - 5, INK, 2.4);
    circle(ctx, mid, apex - 6, 3.4);
    inked(ctx, paint.trim, 1.6);
  }
  rr(ctx, x - 3, top - 10, CELL_W + 6, 11, 3);
  inked(ctx, shade(wallColor(cell.wall), 0.04), 2.4);
  for (let k = 0; k < 4; k++) rect(ctx, x + 4 + k * 15, top - 4, 5, 4, shade(wallColor(cell.wall), -0.4));
}

/**
 * Every column gets its own roof: towers on the two ends of the base, and in the
 * middle once it rises above its neighbours; battlements everywhere else.
 */
function roofworks(ctx, castle, paint, t) {
  const half = (castle.cols * CELL_W) / 2;
  const towers = towerColumns(castle.cells.filter((cell) => !cell.void));
  const middle = (castle.cols - 1) / 2;
  const tops = [];
  for (let col = 0; col < castle.cols; col++) {
    const cell = topOf(castle, col);
    // What stands on the roof goes down with the room under it.
    if (!cell || !holds(cell)) continue;
    const x = -half + col * CELL_W;
    const top = -(BASE_H + (cell.r + 1) * CELL_H);
    const tower = towers.has(col);
    const big = tower && Math.abs(col - middle) < 1;
    if (tower) towerTop(ctx, cell, x, top, big, paint);
    else battlements(ctx, cell, x, top);
    tops.push({ col, x: x + CELL_W / 2, top, tower, height: tower ? towerHeight(big) : 0, whole: cell.hp / cell.max >= 0.4 });
  }
  // The flag flies from the tower furthest back that is still whole.
  const fromBack = tops.filter((s) => s.col >= 1 && s.col <= castle.base).sort((a, b) => (a.col - b.col) * castle.facing);
  const mast = fromBack.find((s) => s.tower && s.whole) || fromBack[0];
  if (!mast) return;
  ctx.save();
  ctx.translate(mast.x, mast.tower && mast.whole ? mast.top - 12 - mast.height : mast.top - 10);
  ctx.scale(0.66, 0.66);
  drawFlag(ctx, 0, 0, castle.banner, t, castle.facing);
  ctx.restore();
}

const GEAR_SCALE = 0.9; // of the gear's own drawing, to sit in a spot

/** An arched opening in the hull. */
function arch(ctx, x, grow = 0) {
  const w = PORT_W / 2 + grow;
  const bottom = -BASE_PORT_Y + grow;
  const top = -(BASE_PORT_Y + PORT_H) - grow;
  ctx.beginPath();
  ctx.moveTo(x - w, bottom);
  ctx.lineTo(x - w, top + 13);
  ctx.quadraticCurveTo(x - w, top, x, top);
  ctx.quadraticCurveTo(x + w, top, x + w, top + 13);
  ctx.lineTo(x + w, bottom);
  ctx.closePath();
}

/** The mark on a shuttered spot: crossed blades for attack, a shield for defence. */
function spotMark(ctx, x, side) {
  const y = -(BASE_PORT_Y + PORT_H * 0.48);
  if (side === 'offense') {
    for (const d of [-1, 1]) {
      line(ctx, x - 7 * d, y - 7, x + 7 * d, y + 7, '#d5dbe6', 2.6);
      line(ctx, x + 2 * d, y + 7, x + 7 * d, y + 2, '#d9aa4a', 2.6);
    }
  } else {
    poly(ctx, [[x - 8, y - 7], [x + 8, y - 7], [x + 7, y + 2], [x, y + 9], [x - 7, y + 2]]);
    inked(ctx, '#d5dbe6', 1.6);
    line(ctx, x, y - 5, x, y + 6, '#565c6e', 2);
  }
}

/** The two spots in the hull: attack at the front, defence behind it. */
function spots(ctx, castle, paint, t, tidy) {
  for (const side of ['defense', 'offense']) {
    const x = portX(castle.base, side) * castle.facing;
    const mount = castle.mounts.find((m) => m.side === side);
    const id = mount ? mount.id : side === 'defense' && castle.perks.bulwark ? 'bulwark' : null;
    const up = !mount || mount.hp > 0;
    arch(ctx, x, 3);
    inked(ctx, '#c99a62', 2.4);
    arch(ctx, x);
    inked(ctx, id ? '#241a2c' : '#6d4527', 1.8);
    if (!id) {
      for (const dx of [-10, 0, 10]) line(ctx, x + dx, -BASE_PORT_Y - 2, x + dx, -BASE_PORT_Y - PORT_H + 6, 'rgba(20,12,24,0.45)', 1.4);
      spotMark(ctx, x, side);
      continue;
    }
    rr(ctx, x - PORT_W / 2 - 3, -BASE_PORT_Y - 4, PORT_W + 6, 6, 2);
    inked(ctx, '#7a4f2c', 1.8);
    ctx.save();
    ctx.translate(x, -BASE_PORT_Y - 4);
    ctx.scale(GEAR_SCALE * castle.facing, GEAR_SCALE);
    drawGear(ctx, id, {
      t: t + (side === 'offense' ? 1 : 0), age: gearAge(castle, id), broken: !up, trim: paint.roof, used: castle.luck === 0 && id === 'horseshoe' && !!mount,
    });
    ctx.restore();
    if (!tidy && mount && up && mount.hp < mount.max) {
      const share = mount.hp / mount.max;
      rect(ctx, x - 17, -BASE_PORT_Y + 4, 34, 4, 'rgba(20,12,24,0.85)');
      rect(ctx, x - 17, -BASE_PORT_Y + 4, 34 * share, 4, share > 0.55 ? '#6fe05a' : share > 0.25 ? '#ffc43d' : '#ff5a4a');
    }
  }
}

/** Bulwark Base: iron plating bolted round the foot of the ground floor. */
function plinth(ctx, castle) {
  if (!castle.perks.bulwark) return;
  const half = (castle.cols * CELL_W) / 2;
  castle.cells.forEach((cell) => {
    if (cell.void || cell.r !== 0 || cell.hp <= 0) return;
    const x = -half + cell.c * CELL_W;
    rr(ctx, x + 1, -BASE_H - 11, CELL_W - 2, 11, 2);
    inked(ctx, '#7e8798', 2);
    for (let dx = 7; dx < CELL_W; dx += 15.3) rivet(ctx, x + dx, -BASE_H - 5.5, '#d5dbe6');
  });
}

function heroBar(ctx, x, y, hero, trail) {
  const w = 34;
  const left = x - w / 2;
  rr(ctx, left - 1.5, y - 1.5, w + 3, 12, 6);
  ctx.fillStyle = 'rgba(20,12,34,0.92)';
  ctx.fill();
  const k = hero.hp / hero.max;
  const ghost = trail / hero.max;
  rr(ctx, left, y, Math.max(2, w * ghost), 9, 4.5);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();
  if (hero.hp > 0) {
    rr(ctx, left, y, Math.max(2, w * k), 9, 4.5);
    ctx.fillStyle = k > 0.55 ? '#48c23c' : k > 0.25 ? '#e7a415' : '#e23c31';
    ctx.fill();
  }
  ctx.font = '900 8.5px "Trebuchet MS", system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.strokeText(String(hero.hp), x, y + 5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(hero.hp), x, y + 5);
}

// Where each hero was last drawn standing, so that a fall can be watched.
const footing = new WeakMap();

function fallingTo(hero, floor) {
  const now = performance.now();
  const seen = footing.get(hero);
  if (!seen || floor <= seen.y) {
    footing.set(hero, { y: floor, v: 0, at: now });
    return floor;
  }
  const dt = Math.min(0.05, (now - seen.at) / 1000);
  seen.v += 1400 * dt;
  seen.y = Math.min(floor, seen.y + seen.v * dt);
  seen.at = now;
  return seen.y;
}

function hero_(ctx, castle, x, y, hero, i, opts) {
  const { t, selected, charge = 0, firing, cheer } = opts;
  // Winners hop for joy, each in their own time.
  const hop = cheer ? Math.abs(Math.sin(t * 7 + i * 1.9)) * 11 : 0;
  drawHero(ctx, hero.type, x + CELL_W / 2 - 2 * castle.facing + (hero.nudge || 0), fallingTo(hero, y + CELL_H - 5) - hop, {
    facing: castle.facing,
    t,
    phase: i * 1.7,
    selected: selected === i,
    charge: selected === i ? charge : 0,
    recoil: firing?.index === i ? firing.recoil : 0,
    scale: 1.06,
  });
}

function room(ctx, castle, cell, index, occupants, opts, paint) {
  const { t, cutaway, selected } = opts;
  const half = (castle.cols * CELL_W) / 2;
  const x = -half + cell.c * CELL_W;
  const y = -(BASE_H + (cell.r + 1) * CELL_H);
  const seed = castle.side * 97 + index * 13;
  const gone = cell.hp <= 0;
  const torn = cell.broken !== 0;
  const at = lattice(x, y, seed);
  // A wall cut right through leaves a stump: nothing of the room shows above it.
  const stump = !gone && isCut(cell) ? topRow(cell) : 0;
  const lid = y + (stump * CELL_H) / PIECES;
  if (gone) {
    // Where the room below has gone too, this one fell with it and left only air.
    const above = castle.cells[index + castle.cols];
    if (hasFloor(castle, index)) {
      ruin(ctx, cell.wall, x, y, seed, above && above.hp <= 0 ? 13 : 8);
    }
  } else if (torn || cutaway) {
    ctx.save();
    if (stump) {
      belowPath(ctx, at, stump);
      ctx.clip();
    }
    interior(ctx, x, y, CELL_W, CELL_H, seed);
    ctx.restore();
    rubble(ctx, cell.wall, x, y, Math.min(7, Math.floor(brokenCount(cell) / 2)), seed);
  }

  const front = () => {
    ctx.save();
    if (torn) {
      standingPath(ctx, cell, at);
      ctx.clip();
    }
    if (cutaway) ctx.globalAlpha = 0.2;
    drawWall(ctx, cell.wall, x, y, CELL_W, CELL_H, seed, t, paint);
    ctx.restore();
    if (torn) brokenEdges(ctx, cell, at, cutaway ? 1.4 : 2.6);
  };
  // Your own walls are see-through: the faint wall goes behind your heroes, so that
  // no window or seam ever runs across a face. Everyone else's stands in front.
  if (cutaway && !gone) front();

  for (const { hero, i } of occupants && (torn || cutaway) ? occupants : []) {
    if (selected === i) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 6);
      rect(ctx, x + 2, y + 2, CELL_W - 4, CELL_H - 4, `rgba(255,224,102,${0.35 * pulse})`);
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, CELL_W - 4, CELL_H - 4);
    }
    hero_(ctx, castle, x, y, hero, i, opts);
    if (hero.stun > 0) frozenSolid(ctx, x + CELL_W / 2 + (hero.nudge || 0), y + CELL_H - 3, CELL_W - 18, CELL_H - 9, opts.t);
    if (hero.burn > 0) flame(ctx, x + CELL_W / 2 + (hero.nudge || 0), y + CELL_H - 6, 18, t, index);
  }

  if (!cutaway && !gone) front();
  if (!gone && !stump && (!torn || cutaway)) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x, y, CELL_W, CELL_H);
  }
  // Your own walls are see-through, so each room shows how much it has left.
  if (cutaway && !opts.tidy && !gone && cell.hp < cell.max) {
    const k = cell.hp / cell.max;
    rect(ctx, x + 7, lid + 3, CELL_W - 14, 4, 'rgba(20,12,24,0.75)');
    rect(ctx, x + 7, lid + 3, (CELL_W - 14) * k, 4, k > 0.55 ? '#6fe05a' : k > 0.25 ? '#ffc43d' : '#ff5a4a');
  }
  if (cell.burn > 0) {
    flame(ctx, x + 14, y + CELL_H - 2, 26, t, seed);
    flame(ctx, x + CELL_W - 16, y + CELL_H * 0.6, 19, t, seed + 4);
  }
  if (cell.acid > 0) {
    for (let i = 0; i < 4; i++) {
      const len = 8 + noise(seed, i) * 16 + Math.sin(t * 3 + i) * 3;
      rr(ctx, x + 8 + i * 14, lid, 5, Math.min(len, y + CELL_H - lid), 2.5);
      ctx.fillStyle = 'rgba(150,235,50,0.8)';
      ctx.fill();
    }
  }
}

/**
 * Draws one side's castle. `cutaway` turns the front wall see-through (only ever
 * for the player who owns it, during their turn).
 */
export function drawCastle(ctx, side, opts = {}) {
  const { castle, crew } = side;
  const { t = 0, cutaway = false, selected = -1, charge = 0, firing = null, dome = true, cheer = false, tidy = false } = opts;
  const paint = PAINT_BY_ID[castle.paint] || PAINT_BY_ID.classic;
  const half = (castle.cols * CELL_W) / 2; // the grid, with a spare column each side
  const base = (castle.base * CELL_W) / 2;
  const top = -(BASE_H + castle.rows * CELL_H);
  ctx.save();
  ctx.translate(castle.x, castle.y);
  ctx.rotate(castle.tilt);

  undercarriage(ctx, castle, t);

  const heroAt = new Map();
  crew.forEach((hero, i) => {
    if (hero.alive) heroAt.set(hero.cell, [...(heroAt.get(hero.cell) || []), { hero, i }]);
  });

  const acting = { t, cutaway, selected, charge, firing, cheer, tidy };
  castle.cells.forEach((cell, index) => {
    if (!cell.void) room(ctx, castle, cell, index, heroAt.get(index), acting, paint);
  });

  // Braces and foundations go on last, over the edges of the rooms they carry.
  const firm = grounded(castle);
  castle.cells.forEach((cell, index) => {
    if (cell.void) return;
    const x = -half + cell.c * CELL_W;
    const y = -(BASE_H + (cell.r + 1) * CELL_H);
    if (cell.hp > 0 && !firm[index]) brace(ctx, x, y, cell.c > 0 && firm[index - 1] && !isCut(castle.cells[index - 1]) ? -1 : 1);
    if (cell.beam) foundation(ctx, castle, cell, index, x, y);
  });

  plinth(ctx, castle);
  roofworks(ctx, castle, paint, t);
  spots(ctx, castle, paint, t, tidy);

  // Bubble shields sit over their rooms, thinning as they soak up harm.
  castle.cells.forEach((cell) => {
    if (!(cell.shield > 0)) return;
    const x = -half + cell.c * CELL_W;
    const y = -(BASE_H + (cell.r + 1) * CELL_H);
    const swell = 1.5 * Math.sin(t * 3 + cell.c * 1.7 + cell.r);
    rr(ctx, x - 2 - swell, y - 2 + swell, CELL_W + 4 + swell * 2, CELL_H + 4 - swell * 2, 18);
    ctx.fillStyle = `rgba(150,215,255,${0.22 + Math.min(0.2, cell.shield / 500)})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,246,255,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    circle(ctx, x + 11, y + 10, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  });

  // Whoever is firing leans out of the wall to do it, for all to see.
  const shooter = firing && crew[firing.index];
  if (shooter?.alive) {
    const cell = castle.cells[shooter.cell];
    ctx.save();
    ctx.globalAlpha = Math.min(1, firing.recoil * 3);
    hero_(ctx, castle, -half + cell.c * CELL_W + castle.facing * 7, -(BASE_H + (cell.r + 1) * CELL_H), shooter, firing.index, acting);
    ctx.restore();
  }

  if (castle.frozen > 0) {
    const r = wheelRadius(castle.wheels.id);
    frostKeep(ctx, { half: base, xs: axles(castle.base), r, hover: castle.wheels.id === 'balloons', t });
  }
  if (castle.rooted > 0) {
    ctx.strokeStyle = '#3f9a35';
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const x = -base + 10 + i * ((base * 2 - 20) / 3);
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.quadraticCurveTo(x + 18, -14, x, -BASE_H);
      ctx.quadraticCurveTo(x - 10, -BASE_H - 14, x + 6, -BASE_H - 18);
      ctx.stroke();
    }
  }
  ctx.restore();

  if (castle.ward > 0 && dome) {
    const cy = castle.y + top / 2;
    const r = Math.hypot(halfSpan(castle), -top / 2) + 30; // as far as the ward itself reaches
    const g = ctx.createRadialGradient(castle.x, cy, r * 0.6, castle.x, cy, r);
    g.addColorStop(0, 'rgba(120,200,255,0)');
    g.addColorStop(1, `rgba(150,215,255,${0.16 + 0.05 * Math.sin(t * 2)})`);
    circle(ctx, castle.x, cy, r);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,235,255,0.45)';
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -t * 18;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Health bars float upright above any hero the viewer can see. */
export function drawHeroBars(ctx, side, opts) {
  const { castle, crew } = side;
  const { cutaway, selected } = opts;
  crew.forEach((hero, i) => {
    if (!hero.alive) return;
    const trail = trailing(hero, hero.hp, hero.max); // watched even while hidden
    if (!cutaway && cover(castle.cells[hero.cell]) >= 1) return;
    const p = heroPos(castle, hero);
    // Two squeezed into one spot get their bars one above the other, so both can be read.
    const above = crew.slice(0, i).filter((other) => other.alive && other.cell === hero.cell).length;
    // Your own unhurt heroes need no bar; an enemy seen through a gap always gets one.
    if (!cutaway || trail < hero.max) heroBar(ctx, p.x, p.y - 38 - above * 13, hero, trail);
    if (cutaway && selected === i) {
      const bounce = Math.sin(performance.now() / 160) * 3;
      poly(ctx, [[p.x - 8, p.y - 62 + bounce], [p.x + 8, p.y - 62 + bounce], [p.x, p.y - 50 + bounce]]);
      inked(ctx, '#ffe066', 2);
    }
  });
}
