// The specialties of a keep as things you can see under it: a real crossbow, a mortar,
// kegs, buckets, an anchor… Each stands on the ground line, faces the way the keep
// does, and moves when its rule takes effect.
import { rr, circle, poly, inked, star, flame, INK } from './draw.js';

/** How wide one of these is drawn; a keep shrinks them when two share a room. */
export const GEAR_W = 44;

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
  // A stubby cannon of blue ice, tipped at the ground, with icicles on its lip.
  frostcannon(ctx, { t, age }) {
    const kick = age < 0.5 ? (1 - age / 0.5) * 4 : 0;
    shape(ctx, [[-15, 0], [-11, -10], [6, -10], [10, 0]], WOOD_DARK);
    ctx.save();
    ctx.translate(-kick, -15);
    ctx.rotate(0.22);
    box(ctx, -12, -7, 24, 13, 6, '#9fd0ee', 2);
    for (const x of [-5, 2]) line(ctx, [[x, -6], [x, 5]], '#5f98bd', 2.4, 0);
    box(ctx, 9, -9, 7, 17, 2, '#dff4ff', 1.8);
    dot(ctx, -12, -0.5, 3.6, '#7fb6d8');
    for (const [x, h] of [[10, 7], [14, 5]]) shape(ctx, [[x - 2, 8], [x + 2, 8], [x, 8 + h]], '#eafaff', 1);
    ctx.restore();
    dot(ctx, -3, -5, 5.5, IRON, 1.8);
    dot(ctx, -3, -5, 1.8, STEEL, 0);
    const glint = Math.max(0, Math.sin(t * 2.1) - 0.85) * 6;
    if (glint > 0.05) {
      star(ctx, 14, -24, 6 * glint, 4, 0.25);
      inked(ctx, '#ffffff', 0);
    }
    puff(ctx, 18, -8, age, 0.8, '#dff6ff');
  },
  // A red launcher on a turntable, its two darts tilted at the sky and swinging slowly.
  airdefence(ctx, { t, age }) {
    shape(ctx, [[-14, 0], [-10, -7], [10, -7], [14, 0]], '#8f8a9a');
    box(ctx, -6, -13, 12, 7, 2, IRON);
    const kick = age < 0.4 ? (1 - age / 0.4) * 4 : 0;
    ctx.save();
    ctx.translate(0, -16);
    ctx.rotate(-0.78 + Math.sin(t * 0.9) * 0.16);
    ctx.translate(-kick, 0);
    box(ctx, -10, -9, 16, 18, 3, '#d9473b', 2);
    for (const y of [-4.5, 4.5]) {
      box(ctx, -3, y - 3, 14, 6, 3, '#eceff6', 1.4);
      shape(ctx, [[11, y - 3], [17, y], [11, y + 3]], '#d9473b', 1.4);
    }
    ctx.restore();
    dot(ctx, 0, -14, 3, BRASS);
    puff(ctx, 12, -27, age, 0.6, '#e8e4f0');
  },
  // A rooster on a post, turning with the air.
  vane(ctx, { t, age }) {
    shape(ctx, [[-10, 0], [-6, -4], [6, -4], [10, 0]], '#8f8a9a');
    line(ctx, [[0, -3], [0, -19]], IRON, 2.6);
    for (const [x, y] of [[-12, -10], [12, -10]]) dot(ctx, x, y, 2, BRASS, 1);
    line(ctx, [[-12, -10], [12, -10]], IRON, 1.6, 0);
    const swing = Math.cos(t * 1.3) * 0.25 + 0.75 + (age < 0.6 ? Math.sin(age * 20) * 0.3 * (1 - age / 0.6) : 0);
    ctx.save();
    ctx.translate(0, -19);
    ctx.scale(swing, 1);
    shape(ctx, [[-15, -3], [-9, -10], [-6, -4]], '#e2574c', 1.4);
    shape(ctx, [[-8, -1], [-6, -7], [2, -6], [5, -11], [9, -9], [7, -3], [3, -1]], BRASS, 1.6);
    shape(ctx, [[5, -11], [6, -15], [8, -11], [10, -13], [10, -9]], '#e2574c', 1);
    shape(ctx, [[9, -9], [13, -8], [9, -6]], '#ff9a2a', 1);
    ctx.restore();
  },
  // A mole in its own heap of earth, with a hard hat and a pick.
  sapper(ctx, { t, age }) {
    const up = age < 1.2 ? Math.abs(Math.sin(age * 9)) * 4 : Math.max(0, Math.sin(t * 1.7)) * 2;
    ctx.save();
    ctx.translate(0, -up);
    ctx.beginPath();
    ctx.ellipse(-2, -12, 9.5, 11, 0, 0, Math.PI * 2);
    inked(ctx, '#6b5560', 1.8);
    ctx.beginPath();
    ctx.ellipse(1, -9, 5.5, 5, 0, 0, Math.PI * 2);
    inked(ctx, '#8d7480', 0);
    dot(ctx, 5, -15, 3, '#ff9ab0', 1.2);
    for (const x of [-5, 0]) dot(ctx, x, -15.6, 1.6, INK, 0);
    shape(ctx, [[-11, -20], [-9, -25], [-2, -27], [5, -25], [7, -20]], '#ffcf3f', 1.6);
    box(ctx, -12, -21, 20, 3, 1.5, '#e9a826', 1.2);
    ctx.restore();
    const swing = age < 1.2 ? Math.sin(age * 16) * 0.7 : 0.2;
    ctx.save();
    ctx.translate(9, -8);
    ctx.rotate(swing);
    line(ctx, [[0, 4], [5, -12]], WOOD_LIGHT, 2.2);
    line(ctx, [[0, -13], [5, -13], [9, -9]], STEEL, 2.6);
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(-1, 0, 19, 7, 0, Math.PI, Math.PI * 2);
    inked(ctx, '#8a5a36', 1.8);
    for (const [x, y] of [[-12, -2], [8, -3], [15, -1]]) dot(ctx, x, y, 2.2, '#a9744a', 0.8);
    puff(ctx, 0, -4, age, 0.8, '#b98a5a');
  },
  // A copper rod with a glass ball at the top that spits sparks.
  stormrod(ctx, { t, age }) {
    shape(ctx, [[-12, 0], [-4, -9], [4, -9], [12, 0]], '#8f8a9a');
    line(ctx, [[0, -8], [0, -23]], '#c9763a', 3.2);
    for (const y of [-12, -16]) line(ctx, [[-5, y], [5, y]], BRASS, 2, 1);
    const flare = age < 0.9 ? 1 - age / 0.9 : 0;
    const glow = ctx.createRadialGradient(0, -25, 1, 0, -25, 11 + flare * 14);
    glow.addColorStop(0, `rgba(255,246,168,${0.7 + flare * 0.3})`);
    glow.addColorStop(1, 'rgba(255,246,168,0)');
    circle(ctx, 0, -25, 11 + flare * 14);
    ctx.fillStyle = glow;
    ctx.fill();
    dot(ctx, 0, -25, 5, flare ? '#ffffff' : '#9fe8ff', 1.6);
    const spin = Math.floor(t * (flare ? 20 : 5));
    for (let i = 0; i < 2; i++) {
      const a = (spin * 2.4 + i * 3.1) % 6.28;
      line(ctx, [[Math.cos(a) * 6, -25 + Math.sin(a) * 6], [Math.cos(a + 0.3) * 10, -25 + Math.sin(a + 0.3) * 10],
        [Math.cos(a) * (13 + flare * 6), -25 + Math.sin(a) * (13 + flare * 6)]], '#fff6a8', 1.3, 0.8);
    }
  },
  // A handcart heaped with earth, a shovel stuck in it.
  groundworks(ctx, { age }) {
    const tip = age < 0.8 ? Math.sin((age / 0.8) * Math.PI) * 0.45 : 0;
    ctx.save();
    ctx.translate(8, -5);
    ctx.rotate(tip);
    ctx.translate(-8, 5);
    ctx.beginPath();
    ctx.ellipse(-2, -15, 13, 7, 0, Math.PI, Math.PI * 2);
    inked(ctx, '#8a5a36', 1.6);
    line(ctx, [[4, -18], [12, -28]], WOOD_LIGHT, 2.4);
    shape(ctx, [[0, -15], [7, -20], [4, -12]], STEEL, 1.4);
    shape(ctx, [[-17, -16], [14, -16], [10, -6], [-13, -6]], WOOD);
    line(ctx, [[-15, -11], [12, -11]], WOOD_DARK, 1.4, 0);
    line(ctx, [[-13, -7], [-20, -2]], WOOD_DARK, 2.4);
    ctx.restore();
    dot(ctx, 7, -5, 5, IRON, 1.8);
    dot(ctx, 7, -5, 1.6, STEEL, 0);
    if (age < 0.9) puff(ctx, 15, -2, age, 0.9, '#b98a5a');
  },
  // Two clay pots, smouldering.
  smoke(ctx, { t }) {
    for (const [x, h] of [[-9, 13], [9, 11]]) {
      ctx.beginPath();
      ctx.moveTo(x - 6, -h);
      ctx.quadraticCurveTo(x - 11, -h * 0.4, x - 5, 0);
      ctx.lineTo(x + 5, 0);
      ctx.quadraticCurveTo(x + 11, -h * 0.4, x + 6, -h);
      ctx.closePath();
      inked(ctx, '#c46a45', 1.8);
      box(ctx, x - 7, -h - 3, 14, 4, 2, '#a5543a', 1.4);
    }
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.45 + i / 6) % 1;
      const x = (i % 2 ? 9 : -9) + Math.sin(k * 5 + i) * 4;
      ctx.globalAlpha = 0.75 * (1 - k);
      dot(ctx, x, -15 - k * 18, 3 + k * 5, '#d7d2e4', 0);
    }
    ctx.restore();
  },
  // A horseshoe nailed up on a post, ends upward so that the luck stays in. It loses
  // its shine once the luck is spent.
  horseshoe(ctx, { t, age, used }) {
    box(ctx, -3, -10, 6, 10, 1.5, WOOD_DARK, 1.6);
    shape(ctx, [[-10, 0], [-6, -3], [6, -3], [10, 0]], '#8f8a9a', 1.4);
    const turn = Math.PI / 180;
    const hop = age < 0.8 ? Math.sin((age / 0.8) * Math.PI) * 4 : 0;
    ctx.save();
    ctx.translate(0, -17 - hop);
    ctx.beginPath();
    ctx.arc(0, 0, 13, -52 * turn, 232 * turn);
    ctx.lineTo(Math.cos(238 * turn) * 6.5, Math.sin(238 * turn) * 6.5);
    ctx.arc(0, 0, 6.5, 232 * turn, -52 * turn, true);
    ctx.closePath();
    ctx.lineJoin = 'round';
    inked(ctx, used ? '#8b8e9c' : '#ffd23f', 2);
    for (const a of [-18, 30, 90, 150, 198]) dot(ctx, Math.cos(a * turn) * 9.8, Math.sin(a * turn) * 9.8, 1.3, INK, 0);
    ctx.restore();
    const glint = used ? 0 : age < 1 ? 1 - age : Math.max(0, Math.sin(t * 2.2) - 0.9) * 10;
    if (glint > 0.05) {
      star(ctx, 11, -27, 7 * glint, 4, 0.25);
      inked(ctx, '#ffffff', 0);
    }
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
export function drawGear(ctx, id, { t = 0, age = Infinity, broken = false, trim = null, used = false } = {}) {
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
    art(ctx, { t, age, trim, used });
  }
  ctx.restore();
}
