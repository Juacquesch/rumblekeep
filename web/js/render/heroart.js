// The heroes, drawn with their feet at (0, 0) facing right, about 40 units tall.
import { HERO_BY_ID } from '../core/data/heroes.js';
import { rr, circle, poly, inked, shade, star, INK } from './draw.js';

const HATS = {
  helmet(ctx) {
    ctx.beginPath();
    ctx.arc(0, -29, 10.5, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#aeb7c4', 2);
    rr(ctx, -12, -31, 24, 4, 2);
    inked(ctx, '#7f8a9a', 1.5);
    circle(ctx, 0, -40, 3);
    inked(ctx, '#d2503c', 1.5);
  },
  hood(ctx, cloth) {
    ctx.beginPath();
    ctx.moveTo(-11, -22);
    ctx.quadraticCurveTo(-14, -42, 2, -41);
    ctx.quadraticCurveTo(13, -38, 11, -30);
    ctx.quadraticCurveTo(2, -36, -5, -31);
    ctx.lineTo(-7, -20);
    ctx.closePath();
    inked(ctx, shade(cloth, -0.18), 2);
  },
  cap(ctx) {
    ctx.beginPath();
    ctx.arc(0, -31, 10, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#6f5e48', 2);
    rr(ctx, 2, -33, 14, 4, 2);
    inked(ctx, '#5a4b39', 1.5);
  },
  feather(ctx, cloth) {
    ctx.beginPath();
    ctx.ellipse(0, -32, 15, 4, -0.08, 0, Math.PI * 2);
    inked(ctx, shade(cloth, -0.25), 2);
    rr(ctx, -7, -41, 14, 10, 4);
    inked(ctx, cloth, 2);
    ctx.beginPath();
    ctx.moveTo(-4, -38);
    ctx.quadraticCurveTo(-16, -52, -24, -44);
    ctx.quadraticCurveTo(-15, -42, -5, -35);
    inked(ctx, '#f25f5c', 1.5);
  },
  goggles(ctx) {
    ctx.beginPath();
    ctx.arc(0, -30, 10.5, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#8a5a34', 2);
    for (const x of [-4, 5]) {
      circle(ctx, x, -34, 4);
      inked(ctx, '#9fe3ff', 1.8, '#4d3420');
    }
  },
  mask(ctx, cloth) {
    ctx.beginPath();
    ctx.arc(0, -29, 11, Math.PI, 0);
    ctx.closePath();
    inked(ctx, shade(cloth, -0.3), 2);
    poly(ctx, [[5, -28], [19, -22], [6, -20]]);
    inked(ctx, '#d9cbb0', 1.8);
    circle(ctx, 4, -28, 3);
    inked(ctx, '#b8ff6a', 1.5);
  },
  antlers(ctx) {
    ctx.strokeStyle = '#7a5636';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 5, -35);
      ctx.lineTo(d * 11, -46);
      ctx.moveTo(d * 9, -42);
      ctx.lineTo(d * 16, -43);
      ctx.stroke();
    }
    for (const [x, y] of [[-8, -34], [0, -38], [8, -34]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 3.5, x * 0.06, 0, Math.PI * 2);
      inked(ctx, '#6dc45a', 1.5);
    }
  },
  wizard(ctx, cloth) {
    ctx.beginPath();
    ctx.ellipse(0, -32, 15, 3.6, 0, 0, Math.PI * 2);
    inked(ctx, shade(cloth, -0.3), 2);
    poly(ctx, [[-10, -33], [-3, -52], [-13, -55], [2, -52], [10, -33]]);
    inked(ctx, shade(cloth, -0.1), 2);
    star(ctx, 0, -40, 4);
    inked(ctx, '#ffe066', 1);
  },
  crown(ctx) {
    poly(ctx, [[-10, -32], [-12, -46], [-5, -39], [0, -49], [5, -39], [12, -46], [10, -32]]);
    inked(ctx, '#cdf1ff', 2, '#3a6c93');
    circle(ctx, 0, -37, 2.5);
    inked(ctx, '#3fa9f5', 1);
  },
  horns(ctx) {
    ctx.beginPath();
    ctx.arc(0, -30, 10.5, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#4a5568', 2);
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 8, -35);
      ctx.quadraticCurveTo(d * 20, -38, d * 16, -50);
      ctx.quadraticCurveTo(d * 12, -41, d * 6, -39);
      ctx.closePath();
      inked(ctx, '#f0e0bd', 1.8);
    }
  },
  winged(ctx) {
    ctx.beginPath();
    ctx.arc(0, -30, 10.5, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#dfe6f2', 2);
    for (const d of [-1, 1]) {
      poly(ctx, [[d * 8, -33], [d * 22, -46], [d * 18, -38], [d * 23, -36], [d * 16, -32], [d * 9, -29]]);
      inked(ctx, '#ffffff', 1.6);
    }
  },
};

const WEAPONS = {
  cannon(ctx) {
    ctx.save();
    ctx.rotate(-0.18);
    rr(ctx, 1, -18, 25, 11, 4);
    inked(ctx, '#4a4f5c', 2.2);
    rr(ctx, 22, -20, 6, 15, 2);
    inked(ctx, '#343843', 2);
    ctx.restore();
    circle(ctx, 7, -6, 6);
    inked(ctx, '#8a5a34', 2);
  },
  bow(ctx) {
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(8, -16, 14, -1.2, 1.2);
    ctx.stroke();
    ctx.strokeStyle = '#e8e2d0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(13, -29);
    ctx.lineTo(9, -16);
    ctx.lineTo(13, -3);
    ctx.stroke();
    ctx.strokeStyle = '#d9cbb0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, -16);
    ctx.lineTo(25, -16);
    ctx.stroke();
  },
  trowel(ctx) {
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(9, -13);
    ctx.lineTo(17, -19);
    ctx.stroke();
    poly(ctx, [[16, -20], [28, -26], [24, -14]]);
    inked(ctx, '#c3ccd8', 1.8);
  },
  crossbow(ctx) {
    rr(ctx, 2, -18, 24, 5, 2);
    inked(ctx, '#7a4f2c', 1.8);
    ctx.strokeStyle = '#4a4f5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16, -15.5, 11, -1.25, 1.25);
    ctx.stroke();
    poly(ctx, [[26, -18], [33, -15.5], [26, -13]]);
    inked(ctx, '#9fe3ff', 1.2);
  },
  bomb(ctx) {
    circle(ctx, 16, -14, 9);
    inked(ctx, '#3c3f4c', 2);
    ctx.strokeStyle = '#d9b26a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(19, -22);
    ctx.quadraticCurveTo(22, -30, 27, -27);
    ctx.stroke();
    star(ctx, 27, -27, 4, 6);
    inked(ctx, '#ffd23f', 0);
  },
  drill(ctx) {
    rr(ctx, 4, -19, 11, 10, 3);
    inked(ctx, '#d9772b', 1.8);
    poly(ctx, [[15, -20], [30, -14], [15, -8]]);
    inked(ctx, '#c3ccd8', 1.8);
    ctx.strokeStyle = '#6b7482';
    ctx.lineWidth = 1.4;
    for (const x of [18, 22]) {
      ctx.beginPath();
      ctx.moveTo(x, -18);
      ctx.lineTo(x + 3, -11);
      ctx.stroke();
    }
  },
  flask(ctx) {
    rr(ctx, 12, -28, 5, 8, 1.5);
    inked(ctx, '#cfe8ee', 1.5);
    circle(ctx, 14.5, -15, 7.5);
    inked(ctx, '#9be33a', 2);
    circle(ctx, 12, -17, 2);
    inked(ctx, '#eaffc4', 0);
  },
  staff(ctx, cloth) {
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(17, -34);
    ctx.stroke();
    circle(ctx, 17.4, -38, 6);
    inked(ctx, shade(cloth, 0.35), 2);
  },
  shard(ctx) {
    poly(ctx, [[13, -18], [19, -36], [25, -18], [19, -10]]);
    inked(ctx, '#bfefff', 2, '#3a6c93');
  },
  broom(ctx) {
    ctx.save();
    ctx.rotate(-0.2);
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(24, -12);
    ctx.stroke();
    poly(ctx, [[22, -15], [36, -21], [36, -3], [22, -9]]);
    inked(ctx, '#e3b752', 1.8);
    ctx.restore();
  },
  egg(ctx) {
    ctx.beginPath();
    ctx.ellipse(17, -15, 8, 10.5, 0.2, 0, Math.PI * 2);
    inked(ctx, '#7fe3c4', 2);
    for (const [x, y] of [[14, -19], [20, -13], [16, -9]]) {
      circle(ctx, x, y, 2);
      inked(ctx, '#2c8f78', 0);
    }
  },
  hammer(ctx) {
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(9, -10);
    ctx.lineTo(19, -28);
    ctx.stroke();
    ctx.save();
    ctx.translate(20, -30);
    ctx.rotate(0.5);
    rr(ctx, -9, -6, 18, 12, 3);
    inked(ctx, '#8fa0d8', 2);
    ctx.restore();
    poly(ctx, [[24, -40], [28, -48], [27, -42], [32, -43], [25, -34], [27, -40]]);
    inked(ctx, '#ffe066', 1);
  },
};

export function drawHero(ctx, type, x, y, opts = {}) {
  const def = HERO_BY_ID[type];
  if (!def) return;
  const { facing = 1, scale = 1, t = 0, phase = 0, selected = false } = opts;
  const { look } = def;
  const bob = Math.sin(t * 2.4 + phase) * (selected ? 2 : 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);

  // Legs
  for (const lx of [-7, 2]) {
    rr(ctx, lx, -8, 6, 9, 2);
    inked(ctx, '#4a3a52', 1.8);
  }
  ctx.translate(0, bob * 0.6);
  // Cloak and body
  ctx.beginPath();
  ctx.moveTo(-11, -5);
  ctx.quadraticCurveTo(-12, -22, -1, -22);
  ctx.quadraticCurveTo(11, -22, 10, -5);
  ctx.closePath();
  inked(ctx, look.cloth, 2.4);
  rr(ctx, -10, -11, 20, 4, 1.5);
  inked(ctx, shade(look.cloth, -0.4), 0);
  // Head
  circle(ctx, 0, -28, 9.5);
  inked(ctx, look.skin, 2.4);
  if (look.hat !== 'mask') {
    ctx.fillStyle = INK;
    for (const ex of [1.5, 7]) {
      circle(ctx, ex, -28, 1.6);
      ctx.fill();
    }
  }
  HATS[look.hat]?.(ctx, look.cloth);
  WEAPONS[look.weapon]?.(ctx, look.cloth);
  // Hand
  circle(ctx, 9, -13, 3.6);
  inked(ctx, look.skin, 1.8);
  ctx.restore();
}
