// The sights of each world, painted once into its parallax layers: far peaks, castles,
// pagodas, lighthouses. Anything that moves is in life.js.
//
// A layer is painted in two goes: what stands `behind` its ridge of hills, so that only
// the top shows over it, and what stands `before` it, on the slope.
import { circle, poly, shade, rgba, noise } from './draw.js';
import { DECOR } from './decor.js';

const TAU = Math.PI * 2;

function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function shape(ctx, points, color) {
  ctx.fillStyle = color;
  poly(ctx, points);
  ctx.fill();
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  circle(ctx, x, y, r);
  ctx.fill();
}

/** A lit window, with a little warmth around it. */
function lamp(ctx, x, y, w = 6, h = 9) {
  dot(ctx, x + w / 2, y + h / 2, h, 'rgba(255, 214, 130, 0.22)');
  box(ctx, x, y, w, h, '#ffe3a0');
}

/** A great peak, faint with distance, with snow on its shoulders if asked. */
function peak(ctx, x, y, wide, tall, color, snow) {
  const points = [[x - wide, y], [x - wide * 0.42, y - tall * 0.62], [x - wide * 0.1, y - tall * 0.96], [x + wide * 0.08, y - tall],
    [x + wide * 0.36, y - tall * 0.66], [x + wide, y]];
  shape(ctx, points, color);
  shape(ctx, [[x + wide * 0.08, y - tall], [x + wide * 0.36, y - tall * 0.66], [x + wide, y], [x + wide * 0.2, y]], shade(color, -0.1));
  if (!snow) return;
  shape(ctx, [[x - wide * 0.27, y - tall * 0.76], [x - wide * 0.1, y - tall * 0.96], [x + wide * 0.08, y - tall], [x + wide * 0.24, y - tall * 0.79],
    [x + wide * 0.12, y - tall * 0.7], [x + wide * 0.02, y - tall * 0.8], [x - wide * 0.12, y - tall * 0.68]], snow);
}

/** A distant keep: curtain wall, towers with pointed roofs, a flag or two. */
function farCastle(ctx, x, y, s, stone, roof) {
  box(ctx, x - 62 * s, y - 44 * s, 124 * s, 60 * s, stone);
  for (let i = -58; i < 58; i += 18) box(ctx, x + i * s, y - 52 * s, 10 * s, 9 * s, stone);
  for (const [dx, h, w] of [[-66, 82, 24], [-26, 108, 28], [22, 70, 20], [62, 92, 24]]) {
    box(ctx, x + (dx - w / 2) * s, y - h * s, w * s, (h + 16) * s, shade(stone, 0.06));
    box(ctx, x + dx * s, y - h * s, (w / 2) * s, (h + 16) * s, shade(stone, -0.08));
    shape(ctx, [[x + (dx - w * 0.7) * s, y - h * s], [x + dx * s, y - (h + w * 1.5) * s], [x + (dx + w * 0.7) * s, y - h * s]], roof);
    box(ctx, x + (dx - 2) * s, y - (h - 14) * s, 5 * s, 9 * s, 'rgba(255, 230, 160, 0.9)');
  }
  box(ctx, x - 27 * s, y - 166 * s, 2 * s, 20 * s, stone);
  shape(ctx, [[x - 25 * s, y - 166 * s], [x - 4 * s, y - 160 * s], [x - 25 * s, y - 154 * s]], '#ffd23f');
  ctx.fillStyle = shade(stone, -0.3);
  ctx.beginPath();
  ctx.arc(x, y + 16 * s, 15 * s, Math.PI, 0);
  ctx.fill();
}

function waterfall(ctx, x, top, drop, wide, water) {
  const g = ctx.createLinearGradient(0, top, 0, top + drop);
  g.addColorStop(0, rgba(water, 0.95));
  g.addColorStop(1, rgba(water, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - wide / 2, top, wide, drop);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let i = 0; i < 4; i++) ctx.fillRect(x - wide / 2 + i * (wide / 4) + 1, top + noise(i, 61) * 20, 1.6, drop * (0.4 + noise(i, 62) * 0.4));
  dot(ctx, x, top + drop * 0.86, wide, 'rgba(255, 255, 255, 0.18)');
}

function pagoda(ctx, x, y, s) {
  for (let i = 0; i < 5; i++) {
    const w = (46 - i * 7) * s;
    const floor = y - i * 30 * s;
    box(ctx, x - w * 0.62, floor - 24 * s, w * 1.24, 24 * s, '#c9564f');
    lamp(ctx, x - 4 * s, floor - 19 * s, 8 * s, 12 * s);
    shape(ctx, [[x - w * 1.35, floor - 20 * s], [x - w * 0.6, floor - 34 * s], [x + w * 0.6, floor - 34 * s], [x + w * 1.35, floor - 20 * s],
      [x + w * 0.9, floor - 25 * s], [x - w * 0.9, floor - 25 * s]], '#5a3b63');
  }
  box(ctx, x - 2 * s, y - 188 * s, 4 * s, 34 * s, '#e8b64a');
  dot(ctx, x, y - 190 * s, 5 * s, '#ffd97a');
}

function torii(ctx, x, y, s) {
  for (const dx of [-30, 22]) box(ctx, x + dx * s, y - 70 * s, 8 * s, 78 * s, '#c8453d');
  shape(ctx, [[x - 52 * s, y - 84 * s], [x, y - 78 * s], [x + 52 * s, y - 84 * s], [x + 44 * s, y - 70 * s], [x - 44 * s, y - 70 * s]], '#a8342f');
  box(ctx, x - 38 * s, y - 58 * s, 76 * s, 7 * s, '#c8453d');
}

/** A mountain of cake, iced, with a cherry on top. */
function cakeHill(ctx, x, y, s) {
  const tiers = [[150, 70, '#e7b98a', '#fff1f6'], [102, 62, '#f3a9c9', '#fff7d6'], [58, 54, '#b9825a', '#d9f2ff']];
  let base = y + 20;
  for (const [w, h, sponge, icing] of tiers) {
    box(ctx, x - w * s, base - h * s, w * 2 * s, h * s, sponge);
    box(ctx, x - w * s, base - h * s * 0.5, w * 2 * s, 6 * s, shade(sponge, 0.3));
    base -= h * s;
    box(ctx, x - (w + 5) * s, base - 8 * s, (w + 5) * 2 * s, 15 * s, icing);
    for (let i = -w; i <= w; i += 24) dot(ctx, x + i * s, base + 7 * s, (6 + noise(i, w) * 7) * s, icing);
  }
  dot(ctx, x, base - 20 * s, 17 * s, '#e23c53');
  dot(ctx, x - 5 * s, base - 26 * s, 5 * s, 'rgba(255, 255, 255, 0.7)');
}

function gingerbread(ctx, x, y, s) {
  box(ctx, x - 40 * s, y - 52 * s, 80 * s, 62 * s, '#b9733f');
  shape(ctx, [[x - 54 * s, y - 48 * s], [x, y - 100 * s], [x + 54 * s, y - 48 * s]], '#8a4f2c');
  ctx.strokeStyle = '#fff6ee';
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(x - 54 * s, y - 48 * s);
  ctx.lineTo(x, y - 100 * s);
  ctx.lineTo(x + 54 * s, y - 48 * s);
  ctx.stroke();
  for (const dx of [-26, 14]) lamp(ctx, x + dx * s, y - 38 * s, 12 * s, 13 * s);
  box(ctx, x - 9 * s, y - 24 * s, 18 * s, 34 * s, '#6b3b26');
  for (const [dx, dy, c] of [[-16, -68, '#ff6f91'], [16, -66, '#6fd6c8'], [0, -82, '#ffd166']]) dot(ctx, x + dx * s, y + dy * s, 6 * s, c);
}

function candyCane(ctx, x, y, s) {
  ctx.lineCap = 'round';
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.lineTo(x, y - 60 * s);
    ctx.arc(x + 14 * s, y - 60 * s, 14 * s, Math.PI, 0);
  };
  trace();
  ctx.lineWidth = 10 * s;
  ctx.strokeStyle = '#fff6ee';
  ctx.stroke();
  trace();
  ctx.setLineDash([9 * s, 11 * s]);
  ctx.strokeStyle = '#e8435f';
  ctx.stroke();
  ctx.setLineDash([]);
}

function lighthouse(ctx, x, y, s) {
  shape(ctx, [[x - 24 * s, y + 10], [x - 14 * s, y - 130 * s], [x + 14 * s, y - 130 * s], [x + 24 * s, y + 10]], '#f6efe2');
  for (const [h, w] of [[36, 21], [86, 17.5]]) {
    shape(ctx, [[x - w * s, y - h * s], [x - (w - 2) * s, y - (h + 22) * s], [x + (w - 2) * s, y - (h + 22) * s], [x + w * s, y - h * s]], '#d5545a');
  }
  box(ctx, x - 20 * s, y - 136 * s, 40 * s, 7 * s, '#54616e');
  lamp(ctx, x - 10 * s, y - 156 * s, 20 * s, 20 * s);
  shape(ctx, [[x - 18 * s, y - 156 * s], [x, y - 176 * s], [x + 18 * s, y - 156 * s]], '#d5545a');
}

function ship(ctx, x, y, s) {
  shape(ctx, [[x - 40 * s, y], [x + 44 * s, y], [x + 28 * s, y + 16 * s], [x - 28 * s, y + 16 * s]], '#5b3d34');
  box(ctx, x - 2 * s, y - 62 * s, 3 * s, 62 * s, '#5b3d34');
  shape(ctx, [[x + 3 * s, y - 60 * s], [x + 38 * s, y - 14 * s], [x + 3 * s, y - 10 * s]], '#fbf3e4');
  shape(ctx, [[x - 4 * s, y - 52 * s], [x - 32 * s, y - 12 * s], [x - 4 * s, y - 10 * s]], '#e7dcc6');
}

function ruinedKeep(ctx, x, y, s, stone) {
  box(ctx, x - 60 * s, y - 40 * s, 120 * s, 52 * s, stone);
  shape(ctx, [[x - 66 * s, y + 10], [x - 66 * s, y - 120 * s], [x - 52 * s, y - 108 * s], [x - 40 * s, y - 132 * s], [x - 30 * s, y - 96 * s], [x - 28 * s, y + 10]], shade(stone, 0.08));
  shape(ctx, [[x + 22 * s, y + 10], [x + 22 * s, y - 78 * s], [x + 36 * s, y - 88 * s], [x + 46 * s, y - 66 * s], [x + 58 * s, y - 74 * s], [x + 60 * s, y + 10]], shade(stone, -0.06));
  lamp(ctx, x - 52 * s, y - 84 * s, 7 * s, 11 * s);
}

function witchHut(ctx, x, y, s) {
  for (const dx of [-22, 18]) box(ctx, x + dx * s, y - 18 * s, 4 * s, 30 * s, '#2a1e22');
  box(ctx, x - 30 * s, y - 56 * s, 60 * s, 40 * s, '#3c2c30');
  shape(ctx, [[x - 42 * s, y - 52 * s], [x - 6 * s, y - 108 * s], [x + 12 * s, y - 88 * s], [x + 42 * s, y - 52 * s]], '#241a24');
  lamp(ctx, x - 16 * s, y - 45 * s, 12 * s, 14 * s);
  lamp(ctx, x + 10 * s, y - 45 * s, 8 * s, 10 * s);
}

function mushroomHouse(ctx, x, y, s) {
  box(ctx, x - 28 * s, y - 70 * s, 56 * s, 82 * s, '#d9c7e0');
  ctx.fillStyle = '#b5487a';
  ctx.beginPath();
  ctx.ellipse(x, y - 68 * s, 90 * s, 62 * s, 0, Math.PI, 0);
  ctx.fill();
  for (const [dx, dy, r] of [[-44, -96, 10], [4, -116, 12], [46, -90, 8], [-8, -84, 6]]) dot(ctx, x + dx * s, y + dy * s, r * s, 'rgba(255, 230, 245, 0.85)');
  lamp(ctx, x - 17 * s, y - 52 * s, 12 * s, 14 * s);
  lamp(ctx, x + 6 * s, y - 52 * s, 12 * s, 14 * s);
  box(ctx, x - 8 * s, y - 24 * s, 16 * s, 34 * s, '#5b3a63');
}

/** Stone arches, half of them fallen. */
function arches(ctx, x, y, s, stone) {
  for (let i = -2; i <= 2; i++) {
    const at = x + i * 56 * s;
    const h = (i === 1 ? 44 : 92) * s;
    box(ctx, at - 9 * s, y - h, 18 * s, h + 30, stone);
    if (i < 1 && i > -3) {
      ctx.strokeStyle = stone;
      ctx.lineWidth = 12 * s;
      ctx.beginPath();
      ctx.arc(at + 28 * s, y - h, 28 * s, Math.PI, 0);
      ctx.stroke();
      box(ctx, at - 9 * s, y - h - 38 * s, 74 * s, 9 * s, stone);
    }
  }
}

function pumpkins(ctx, x, y, s) {
  for (const [dx, r] of [[0, 15], [26, 11], [-22, 9]]) {
    dot(ctx, x + dx * s, y - r * s * 0.6, r * s, '#e8761f');
    dot(ctx, x + dx * s, y - r * s * 0.6, r * s * 0.55, '#f39333');
    box(ctx, x + (dx - 1.5) * s, y - r * s * 1.9, 3 * s, 7 * s, '#5d6b2c');
  }
}

/** What each world shows: [layer, 'behind' or 'before', how far from the middle, painter]. */
const SIGHTS = {
  vale: [
    [0, 'behind', -330, (c, x, y) => peak(c, x, y + 60, 300, 330, '#93b6d4', '#f2f8ff')],
    [0, 'behind', 300, (c, x, y) => peak(c, x, y + 70, 240, 250, '#9cbcd6', '#f2f8ff')],
    [1, 'behind', 40, (c, x, y) => farCastle(c, x, y - 4, 1.15, '#8ea6bd', '#c4636b')],
    [1, 'before', -170, (c, x, y) => waterfall(c, x, y + 26, 150, 22, '#dff3ff')],
  ],
  frost: [
    [0, 'behind', 240, (c, x, y) => peak(c, x, y + 60, 280, 360, '#6f93bd', '#f4fbff')],
    [1, 'behind', 230, (c, x, y) => farCastle(c, x, y, 0.95, '#a9c4e0', '#6fb7e6')],
  ],
  ember: [
    [1, 'behind', -280, (c, x, y) => arches(c, x, y + 10, 1, '#3f1820')],
    [2, 'behind', 300, (c, x, y) => ruinedKeep(c, x, y - 10, 0.9, '#2b1119')],
  ],
  glowcap: [
    [1, 'behind', -250, (c, x, y) => mushroomHouse(c, x, y - 6, 1.05)],
    [1, 'behind', 300, (c, x, y) => mushroomHouse(c, x, y, 0.6)],
  ],
  depths: [
    [0, 'behind', -200, (c, x, y) => DECOR.crystal(c, x, y + 20, 2.6, '#43306f', 0.9)],
    [1, 'behind', 260, (c, x, y) => DECOR.crystal(c, x, y + 30, 2, '#3b2a66', 0.2)],
    [2, 'behind', -320, (c, x, y) => DECOR.crystal(c, x, y + 30, 1.6, '#2c1f50', 0.9)],
  ],
  skyreach: [
    [0, 'behind', -260, (c) => {
      // A keep on an island of its own, far off.
      shape(c, [[1560, 420], [1750, 420], [1700, 492], [1652, 530], [1590, 478]], '#9db6d8');
      farCastle(c, 1655, 408, 0.75, '#c9d8ef', '#d08a9a');
    }],
  ],
  dunes: [
    [0, 'behind', -300, (c, x, y) => peak(c, x, y + 60, 220, 250, '#d8a876')],
    [0, 'behind', -120, (c, x, y) => peak(c, x, y + 70, 150, 160, '#d39f6c')],
    [2, 'before', -300, (c, x, y) => {
      DECOR.palm(c, x - 30, y + 40, 1, '#000', 0.2);
      DECOR.palm(c, x + 34, y + 46, 0.75, '#000', 0.8);
    }],
  ],
  mire: [
    [1, 'behind', 270, (c, x, y) => ruinedKeep(c, x, y + 4, 0.85, '#16323a')],
    [2, 'before', -240, (c, x, y) => witchHut(c, x, y + 30, 1.1)],
  ],
  blossom: [
    [0, 'behind', 90, (c, x, y) => peak(c, x, y + 70, 430, 390, '#a99ac9', '#fff3f7')],
    [1, 'behind', -230, (c, x, y) => pagoda(c, x, y + 4, 1.05)],
    [1, 'before', 300, (c, x, y) => waterfall(c, x, y + 30, 140, 18, '#ffe8f2')],
    [2, 'before', 240, (c, x, y) => torii(c, x, y + 30, 0.9)],
  ],
  rustleaf: [
    [0, 'behind', -240, (c, x, y) => peak(c, x, y + 60, 320, 290, '#c98a78')],
    [1, 'behind', 260, (c, x, y) => farCastle(c, x, y, 0.85, '#8a5a58', '#c96a3c')],
    [2, 'before', -170, (c, x, y) => pumpkins(c, x, y + 34, 1)],
    [2, 'before', 330, (c, x, y) => pumpkins(c, x, y + 40, 0.8)],
  ],
  sugarloaf: [
    [0, 'behind', -200, (c, x, y) => cakeHill(c, x, y + 30, 1.5)],
    [1, 'behind', 290, (c, x, y) => cakeHill(c, x, y + 10, 0.8)],
    [1, 'before', -60, (c, x, y) => gingerbread(c, x, y + 44, 1)],
    [2, 'before', 260, (c, x, y) => candyCane(c, x, y + 30, 1.1)],
    [2, 'before', -300, (c, x, y) => candyCane(c, x, y + 36, 0.85)],
  ],
  coral: [
    [0, 'before', -220, (c, x, y) => ship(c, x, y - 4, 1.1)],
    [0, 'before', 200, (c, x, y) => ship(c, x, y + 18, 0.65)],
    [1, 'behind', 270, (c, x, y) => lighthouse(c, x, y - 6, 1.1)],
  ],
  thunder: [
    [0, 'behind', -250, (c, x, y) => peak(c, x, y + 60, 320, 300, '#2f3c58')],
    [1, 'behind', 230, (c, x, y) => ruinedKeep(c, x, y - 2, 1.25, '#222d42')],
  ],
};

/** Paints what this world shows on `layer`, on one side or the other of its ridge. */
export function paintLandmarks(ctx, biome, layer, side, { centre, ground }) {
  for (const [on, where, offset, paint] of SIGHTS[biome.id] || []) {
    if (on !== layer || where !== side) continue;
    const x = centre + offset;
    ctx.save();
    paint(ctx, x, ground(x));
    ctx.restore();
  }
}
