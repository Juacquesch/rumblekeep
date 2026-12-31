// The specialties of a keep as things you can see under it: a real crossbow, a mortar,
// kegs, buckets, an anchor… Each stands on the ground line, faces the way the keep
// does, and moves when its rule takes effect.
import { rr, circle, poly, inked, star, flame, INK } from './draw.js';

/** How wide and tall one of these is drawn; a keep shrinks them when two share a room. */
export const GEAR_W = 44;
export const GEAR_H = 28;

const WOOD = '#a06a3a';
const WOOD_DARK = '#7a4f2c';
const WOOD_LIGHT = '#c99a62';
const IRON = '#565c6e';
const STEEL = '#cfd7e6';
const BRASS = '#d9aa4a';

const acted = new WeakMap();

/** A gear has just done its work: it plays its movement from now. */
export function gearActs(castle, id) {
  if (!castle) return;
  const times = acted.get(castle) || {};
  times[id] = performance.now();
  acted.set(castle, times);
}

/** Seconds since this keep's gear last did something. */
export const gearAge = (castle, id) => {
  const at = acted.get(castle)?.[id];
  return at === undefined ? Infinity : (performance.now() - at) / 1000;
};

function line(ctx, points, color, width, edge = 2) {
  const path = () => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (edge) {
    path();
    ctx.strokeStyle = INK;
    ctx.lineWidth = width + edge;
    ctx.stroke();
  }
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

const box = (ctx, x, y, w, h, r, fill, edge = 1.8) => {
  rr(ctx, x, y, w, h, r);
  inked(ctx, fill, edge);
};

const dot = (ctx, x, y, r, fill, edge = 1.4) => {
  circle(ctx, x, y, r);
  inked(ctx, fill, edge);
};

const shape = (ctx, points, fill, edge = 1.8) => {
  poly(ctx, points);
  inked(ctx, fill, edge);
};

/** A burst that fades as `age` runs out of `span`. */
function puff(ctx, x, y, age, span, color) {
  if (!(age < span)) return;
  const k = age / span;
  ctx.save();
  ctx.globalAlpha *= 1 - k;
  for (let i = 0; i < 4; i++) dot(ctx, x + Math.cos(i * 1.9) * k * 11, y + Math.sin(i * 2.3) * k * 7 - k * 6, 3.5 + k * 3, color, 0);
  ctx.restore();
}

const ART = {
  ballista(ctx, { age }) {
    // A trestle, a long stock and a steel bow: the string is drawn back again after a shot.
    shape(ctx, [[-13, 0], [-5, -13], [-1, -13], [-8, 0]], WOOD_DARK);
    shape(ctx, [[5, 0], [0, -13], [4, -13], [12, 0]], WOOD_DARK);
    const kick = age < 0.25 ? -3 * (1 - age / 0.25) : 0;
    const drawn = age < 0.5 ? 0 : Math.min(1, (age - 0.5) / 0.9);
    ctx.save();
    ctx.translate(kick, 0);
    box(ctx, -19, -17, 34, 6, 2, WOOD);
    line(ctx, [[-17, -14], [12, -14]], WOOD_LIGHT, 1.2, 0);
    const nut = 9 - 18 * drawn;
    line(ctx, [[8, -27], [nut, -15], [8, -2]], '#f4ead2', 1.2, 1);
    // The bow itself, curving forward from the nose of the stock.
    ctx.beginPath();
    ctx.moveTo(8, -27);
    ctx.quadraticCurveTo(24, -14, 8, -2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = STEEL;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    if (drawn >= 1) {
      line(ctx, [[nut, -17.5], [17, -17.5]], WOOD_LIGHT, 2.2);
      shape(ctx, [[16, -21.5], [23, -17.5], [16, -13.5]], STEEL, 1.4);
      shape(ctx, [[nut - 1, -21], [nut + 5, -17.5], [nut - 1, -16]], '#e2574c', 1);
    }
    dot(ctx, -6, -11, 2.6, IRON);
    ctx.restore();
  },
  mortar(ctx, { age }) {
    const kick = age < 0.3 ? 3 * (1 - age / 0.3) : 0;
    box(ctx, -17, -9, 28, 8, 3, WOOD);
    dot(ctx, -11, -3, 4.5, IRON);
    dot(ctx, 5, -3, 4.5, IRON);
    ctx.save();
    ctx.translate(-4, -10 + kick);
    ctx.rotate(-0.95);
    box(ctx, -7, -7.5, 24, 15, 6, IRON, 2);
    box(ctx, 12, -9, 6, 18, 2, '#3f4453', 1.8);
    line(ctx, [[0, -7], [0, 7]], STEEL, 1.6, 0);
    ctx.restore();
    for (const [x, y] of [[14, -4], [20, -4], [17, -10]]) dot(ctx, x, y, 3.8, '#9a95a4');
    puff(ctx, 7, -27, age, 0.7, '#e8e4ee');
  },
  powder(ctx, { age, t }) {
    for (const [x, h] of [[-10, 20], [6, 17]]) {
      box(ctx, x - 8, -h, 16, h, 5, WOOD);
      for (const y of [-h + 4.5, -5]) line(ctx, [[x - 7.5, y], [x + 7.5, y]], IRON, 2.4, 0);
      ctx.beginPath();
      ctx.ellipse(x, -h + 1, 6.5, 2.2, 0, 0, Math.PI * 2);
      inked(ctx, WOOD_LIGHT, 1.2);
    }
    line(ctx, [[-10, -20], [-7, -25], [-2, -24]], '#e9dcc0', 1.4, 1.2);
    star(ctx, -1.5, -24.5, 2.8 + Math.sin(t * 17) * 0.9, 5);
    inked(ctx, '#ffd23f', 0.8);
    star(ctx, 16, -14, 5, 5);
    inked(ctx, '#ff8a3d', 1.2);
    puff(ctx, 0, -22, age, 0.6, '#ffc46b');
  },
  watchtower(ctx, { t, age }) {
    line(ctx, [[0, -13], [-9, -1]], WOOD, 2.6);
    line(ctx, [[0, -13], [0, -1]], WOOD_DARK, 2.6);
    line(ctx, [[0, -13], [9, -1]], WOOD, 2.6);
    ctx.save();
    ctx.translate(0, -17);
    ctx.rotate(-0.28);
    box(ctx, -17, -3.5, 14, 7, 2, '#b98a34');
    box(ctx, -4, -5, 13, 10, 2.5, BRASS);
    box(ctx, 9, -6.5, 7, 13, 2.5, '#eac463');
    ctx.beginPath();
    ctx.ellipse(16, 0, 2.6, 5, 0, 0, Math.PI * 2);
    inked(ctx, '#9fe0ff', 1.2);
    ctx.restore();
    const glint = age < 1 ? 1 - age : Math.max(0, Math.sin(t * 1.3) - 0.93) * 14;
    if (glint > 0.05) {
      star(ctx, 16, -22, 6 * glint, 4, 0.25);
      inked(ctx, '#ffffff', 0);
    }
  },
  drums(ctx, { t, age }) {
    const beat = age < 1.6 ? Math.sin(age * 22) : Math.sin(t * 2) * 0.15;
    box(ctx, -13, -17, 26, 17, 5, '#d8493c', 2);
    line(ctx, [[-12, -13], [-7, -3], [-1, -13], [5, -3], [11, -13]], '#ffe7a3', 1.4, 0);
    ctx.beginPath();
    ctx.ellipse(0, -17, 13, 4.5, 0, 0, Math.PI * 2);
    inked(ctx, '#f3e2c0', 1.8);
    for (const side of [-1, 1]) {
      const lift = 3 + 4 * Math.max(0, beat * side);
      line(ctx, [[side * 19, -20 - lift], [side * 6, -18 - lift * 0.5]], WOOD_LIGHT, 2);
      dot(ctx, side * 6, -18 - lift * 0.5, 2.3, '#f3e2c0', 1);
    }
  },
  pitch(ctx, { t, age }) {
    for (const x of [-8, 0, 8]) flame(ctx, x, -1, age < 0.8 ? 13 : 9, t, x);
    ctx.beginPath();
    ctx.moveTo(-14, -18);
    ctx.quadraticCurveTo(-16, -3, 0, -4);
    ctx.quadraticCurveTo(16, -3, 14, -18);
    ctx.closePath();
    inked(ctx, '#3b3947', 2);
    ctx.beginPath();
    ctx.ellipse(0, -18, 14.5, 4.5, 0, 0, Math.PI * 2);
    inked(ctx, '#57545f', 1.8);
    ctx.beginPath();
    ctx.ellipse(0, -18, 11, 3, 0, 0, Math.PI * 2);
    inked(ctx, '#e8772e', 0);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.9 + i / 3) % 1;
      dot(ctx, -7 + i * 7, -19 - k * 7, 2.2 * (1 - k) + 0.6, '#ffb13d', 0.8);
    }
    puff(ctx, 0, -24, age, 0.8, '#ff9a3d');
  },
  buckets(ctx, { age }) {
    for (const [x, tip] of [[-10, -0.06], [9, 0.06]]) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.rotate(tip + (age < 0.8 ? tip * 4 * (1 - age / 0.8) : 0));
      shape(ctx, [[-9, -15], [9, -15], [6.5, 0], [-6.5, 0]], WOOD);
      line(ctx, [[-8, -10], [8, -10]], IRON, 2, 0);
      ctx.beginPath();
      ctx.ellipse(0, -15, 9, 3, 0, 0, Math.PI * 2);
      inked(ctx, '#6fd0f5', 1.6);
      ctx.beginPath();
      ctx.arc(0, -15, 9, Math.PI, 0);
      ctx.strokeStyle = STEEL;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    puff(ctx, 0, -22, age, 0.8, '#8fdcff');
  },
  crew(ctx, { age }) {
    for (const x of [-13, 9]) box(ctx, x, -10, 4, 10, 1, WOOD_DARK);
    box(ctx, -18, -14, 36, 5, 2, WOOD);
    box(ctx, -15, -19, 16, 5, 1.5, WOOD_LIGHT);
    for (const x of [-12, -2]) dot(ctx, x, -16.5, 0.9, IRON, 0);
    const swing = age < 1.2 ? Math.abs(Math.sin(age * 12)) * -0.9 + 0.35 : -0.55;
    ctx.save();
    ctx.translate(16, -17);
    ctx.rotate(swing);
    line(ctx, [[0, 0], [-16, -5]], WOOD_LIGHT, 3);
    ctx.translate(-16, -5);
    ctx.rotate(0.3);
    box(ctx, -4.5, -7.5, 9, 15, 2, '#8b93a7', 1.8);
    box(ctx, -4.5, -7.5, 9, 4, 1.5, STEEL, 1.2);
    ctx.restore();
    if (age < 1.2 && Math.abs(Math.sin(age * 12)) > 0.85) {
      star(ctx, 1, -19, 5, 5);
      inked(ctx, '#ffe066', 1);
    }
  },
  anchor(ctx, { age }) {
    const drop = age < 1 ? Math.sin(Math.min(1, age * 3) * Math.PI * 0.5) * 2 * (1 - age) : 0;
    for (const y of [-27, -23]) {
      ctx.beginPath();
      ctx.ellipse(0, y + drop, 2, 3, 0, 0, Math.PI * 2);
      ctx.strokeStyle = STEEL;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(0, drop);
    line(ctx, [[0, -16], [0, -2]], IRON, 4);
    line(ctx, [[-8, -13], [8, -13]], IRON, 3.2);
    ctx.beginPath();
    ctx.arc(0, -18, 3, 0, Math.PI * 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = STEEL;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, -9);
    ctx.quadraticCurveTo(-9, 1, 0, -1);
    ctx.quadraticCurveTo(9, 1, 14, -9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = IRON;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    shape(ctx, [[-18, -8], [-13, -15], [-10, -7]], IRON, 1.6);
    shape(ctx, [[18, -8], [13, -15], [10, -7]], IRON, 1.6);
    ctx.restore();
    puff(ctx, 0, -2, age, 0.6, '#d8c7a8');
  },
  wool(ctx, { age }) {
    const squash = age < 0.4 ? 1 - 0.2 * Math.sin((age / 0.4) * Math.PI) : 1;
    ctx.save();
    ctx.scale(1, squash);
    for (const [x, y] of [[-10, -8], [10, -8], [0, -19]]) {
      for (const [dx, dy, r] of [[-6, 2, 5.5], [6, 2, 5.5], [-3, -3, 6], [4, -3, 5.5], [0, 2, 7]]) dot(ctx, x + dx, y + dy, r, '#f1e9da', 1.2);
      for (const [dx, dy, r] of [[-4, 1, 4], [3, -2, 4.5], [1, 3, 4.5]]) dot(ctx, x + dx, y + dy, r, '#fbf6ea', 0);
      line(ctx, [[x - 2, y - 8], [x - 3, y + 7]], '#b5753c', 1.6, 0);
      line(ctx, [[x + 4, y - 7], [x + 3, y + 7]], '#b5753c', 1.6, 0);
    }
    ctx.restore();
  },
  shields(ctx, { age, trim }) {
    for (const x of [-14, 14, 0]) {
      const y = x ? 0 : 1;
      ctx.beginPath();
      ctx.moveTo(x - 9, -24 + y);
      ctx.lineTo(x + 9, -24 + y);
      ctx.quadraticCurveTo(x + 10, -8 + y, x, -1);
      ctx.quadraticCurveTo(x - 10, -8 + y, x - 9, -24 + y);
      ctx.closePath();
      inked(ctx, trim || '#4a86d8', 2);
      line(ctx, [[x, -22 + y], [x, -5]], '#ffffff', 1.6, 0);
      line(ctx, [[x - 7, -17 + y], [x + 7, -17 + y]], '#ffffff', 1.6, 0);
      dot(ctx, x, -17 + y, 2.6, STEEL);
    }
    if (age < 0.45) {
      ctx.save();
      ctx.globalAlpha *= 1 - age / 0.45;
      star(ctx, 0, -15, 16, 6, 0.4);
      inked(ctx, '#ffffff', 0);
      ctx.restore();
    }
  },
  ward(ctx, { t, age }) {
    shape(ctx, [[-13, 0], [-9, -6], [9, -6], [13, 0]], '#8f8a9a');
    box(ctx, -7, -10, 14, 4, 1, '#a9a4b4');
    const bob = Math.sin(t * 2.4) * 1.5;
    const flare = age < 0.7 ? 1 - age / 0.7 : 0;
    const glow = ctx.createRadialGradient(0, -19, 2, 0, -19, 17 + flare * 14);
    glow.addColorStop(0, `rgba(160,225,255,${0.6 + flare * 0.4})`);
    glow.addColorStop(1, 'rgba(160,225,255,0)');
    circle(ctx, 0, -19, 17 + flare * 14);
    ctx.fillStyle = glow;
    ctx.fill();
    shape(ctx, [[0, -29 + bob], [8, -19 + bob], [0, -11 + bob], [-8, -19 + bob]], '#8fd8ff');
    shape(ctx, [[0, -29 + bob], [8, -19 + bob], [0, -19 + bob]], '#dff6ff', 0);
  },
  gargoyle(ctx, { age }) {
    const swipe = age < 0.7 ? Math.sin((age / 0.7) * Math.PI) : 0;
    for (const side of [-1, 1]) {
      shape(ctx, [[side * 5, -13], [side * (17 + swipe * 5), -24 - swipe * 6], [side * (15 + swipe * 4), -15], [side * (19 + swipe * 4), -12], [side * 9, -5]], '#7a7f92', 1.6);
    }
    box(ctx, -9, -14, 18, 14, 7, '#9aa0b4', 2);
    for (const x of [-7, 7]) dot(ctx, x, -3, 3.4, '#8b91a5');
    dot(ctx, 0, -18, 8, '#a7adc0', 2);
    shape(ctx, [[-7, -22], [-9, -29], [-2, -25]], '#d5d8e4', 1.4);
    shape(ctx, [[7, -22], [9, -29], [2, -25]], '#d5d8e4', 1.4);
    dot(ctx, -3, -19, 1.8, swipe ? '#ffd23f' : '#ff5d4a', 0.8);
    dot(ctx, 3, -19, 1.8, swipe ? '#ffd23f' : '#ff5d4a', 0.8);
    line(ctx, [[-3.5, -14], [0, -13], [3.5, -14]], INK, 1.4, 0);
    if (swipe) line(ctx, [[10, -8], [18 + swipe * 4, -14]], '#9aa0b4', 3.4);
  },
  // The Bulwark Base is the footing itself: a riveted iron plate.
  bulwark(ctx) {
    box(ctx, -19, -20, 38, 18, 3, '#7e8798', 2.2);
    box(ctx, -15, -16, 30, 10, 2, '#99a2b4', 1.4);
    for (const x of [-16, 16]) for (const y of [-17, -5]) dot(ctx, x, y, 1.6, STEEL, 0.8);
    line(ctx, [[-10, -14], [10, -8]], '#7e8798', 2, 0);
    line(ctx, [[-10, -8], [10, -14]], '#7e8798', 2, 0);
  },
};

/**
 * One specialty, standing on (0, 0) and facing right. `age` is the seconds since it last
 * acted; `broken` draws what is left of it.
 */
export function drawGear(ctx, id, { t = 0, age = Infinity, broken = false, trim = null } = {}) {
  const art = ART[id];
  if (!art) return;
  ctx.save();
  if (broken) {
    // Knocked flat and dull, with a few splinters about.
    ctx.globalAlpha *= 0.55;
    ctx.save();
    ctx.translate(-2, 0);
    ctx.scale(1, 0.55);
    ctx.rotate(-0.16);
    art(ctx, { t: 0, age: Infinity, trim });
    ctx.restore();
    ctx.globalAlpha = 1;
    for (const [x, y, a] of [[-16, -3, 0.5], [9, -2, -0.4], [17, -5, 1.1]]) {
      line(ctx, [[x, y], [x + Math.cos(a) * 8, y - Math.sin(a) * 6]], WOOD, 2.4);
    }
    line(ctx, [[-4, -24], [2, -15], [-3, -10], [3, -2]], '#ff6a5a', 2, 1.5);
  } else {
    art(ctx, { t, age, trim });
  }
  ctx.restore();
}
