// What the newer shots look like in flight: the things that are thrown, and what they turn
// into once they arrive. Each draws around its own spot; the thorn lays itself along a path.
import { heightAt } from '../core/terrain.js';
import { clamp } from '../core/config.js';
import { circle, poly, inked, rr, star, INK } from './draw.js';

const stroke = (ctx, points, width, color) => {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
};

const halo = (ctx, r, color, fade) => {
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
  g.addColorStop(0, color);
  g.addColorStop(1, fade);
  ctx.fillStyle = g;
  circle(ctx, 0, 0, r);
  ctx.fill();
};

function ironBall(ctx, r) {
  circle(ctx, 0, 0, r);
  inked(ctx, '#3b3f4c', 2.8);
  circle(ctx, -r * 0.35, -r * 0.35, r * 0.28);
  inked(ctx, 'rgba(255,255,255,0.45)', 0);
}

function ant(ctx, t, p) {
  const step = p.vx || p.vy ? Math.sin(t * 38 + p.id) * 3 : 0;
  for (const [x, s] of [[-5, 1], [0, -1], [5, 1]]) {
    stroke(ctx, [[x, 0], [x - 3 + step * s, 7]], 1.6, INK);
    stroke(ctx, [[x, 0], [x + 3 - step * s, -6]], 1.6, INK);
  }
  for (const [x, rx, ry] of [[-7, 6, 5], [0, 4, 3.6], [7, 5, 4.4]]) {
    ctx.beginPath();
    ctx.ellipse(x, 0, rx, ry, 0, 0, Math.PI * 2);
    inked(ctx, '#c8442f', 1.6);
  }
  stroke(ctx, [[9, -3], [13, -9]], 1.4, INK);
  stroke(ctx, [[10, -2], [16, -6]], 1.4, INK);
  circle(ctx, 9, -1, 1.2);
  inked(ctx, '#fff4d0', 0);
}

function ship(ctx, t, p) {
  ctx.translate(0, Math.sin(t * 3 + p.id) * 2.5);
  ctx.scale(p.dir < 0 ? -1.4 : 1.4, 1.4);
  ctx.globalAlpha = Math.min(0.92, p.age * 2.4);
  halo(ctx, 70, 'rgba(150,255,230,0.42)', 'rgba(90,220,210,0)');
  // Masts and sails
  for (const [x, top, w] of [[-14, -46, 17], [14, -54, 20]]) {
    stroke(ctx, [[x, 0], [x, top]], 5, INK);
    stroke(ctx, [[x, 0], [x, top]], 2.6, '#6b8f8a');
    ctx.beginPath();
    ctx.moveTo(x - w, top + 6);
    ctx.quadraticCurveTo(x + 10, top + 18, x - w + 2, top + 32);
    ctx.lineTo(x + w - 4, top + 34);
    ctx.quadraticCurveTo(x + w + 10, top + 18, x + w - 2, top + 4);
    ctx.closePath();
    inked(ctx, '#d9fff2', 2, '#2f6f68');
  }
  // Pennant
  poly(ctx, [[14, -54], [30 + Math.sin(t * 9) * 3, -50], [14, -45]]);
  inked(ctx, '#e4525c', 1.6);
  // Hull
  ctx.beginPath();
  ctx.moveTo(-42, -8);
  ctx.lineTo(48, -10);
  ctx.quadraticCurveTo(38, 16, 16, 18);
  ctx.lineTo(-24, 18);
  ctx.quadraticCurveTo(-40, 12, -42, -8);
  ctx.closePath();
  inked(ctx, '#4f9f93', 2.8, '#173f3c');
  stroke(ctx, [[-40, -1], [44, -3]], 2, '#a8f0dd');
  // Three cannons, aimed at the floor
  for (const x of [-22, 2, 26]) {
    rr(ctx, x - 5, 16, 10, 13, 3);
    inked(ctx, '#2f3442', 2);
    circle(ctx, x, 28, 3.4);
    inked(ctx, '#11141c', 0);
  }
}

function thorn(ctx, t, p) {
  const length = clamp(p.grown, 0, p.path.length - 1);
  const first = p.path[0];
  const from = p.path.length > 1 ? Math.sign(p.path[1].x - first.x) || 1 : 1;
  const points = [[first.x - from * 44, first.y + 8]];
  for (let i = 0; i <= Math.floor(length); i++) points.push([p.path[i].x, p.path[i].y + (i % 2 ? -7 : 7)]);
  const whole = Math.floor(length);
  if (whole < p.path.length - 1) {
    const a = points[points.length - 1];
    const next = p.path[whole + 1];
    const k = length - whole;
    points.push([a[0] + (next.x - a[0]) * k, a[1] + (next.y - a[1]) * k]);
  }
  stroke(ctx, points, 11, INK);
  stroke(ctx, points, 7, '#4f9a3d');
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    for (const [k, side] of [[0.33, -1], [0.72, 1]]) {
      const x = ax + (bx - ax) * k;
      const y = ay + (by - ay) * k;
      poly(ctx, [[x - 4, y + side * 2], [x + 2, y + side * 13], [x + 5, y + side * 2]]);
      inked(ctx, '#d8e89a', 1.5);
    }
  }
  // Buds swell where it is about to burst.
  for (const index of p.order.slice(p.done)) {
    const at = p.path.find((q) => q.index === index);
    if (!at || (at.x - points[points.length - 1][0]) * from > 12) continue;
    circle(ctx, at.x, at.y, 8 + Math.sin(t * 18 + index) * 1.6);
    inked(ctx, '#e0527a', 2);
  }
}

const DRAW = {
  wreck(ctx, t) {
    ctx.rotate(t * 11);
    ironBall(ctx, 13);
    stroke(ctx, [[-13, 0], [13, 0]], 2.4, '#8b93a6');
  },
  bottle(ctx, t, p) {
    ctx.rotate(t * 7 + p.id);
    rr(ctx, -15, -9, 25, 18, 8);
    inked(ctx, 'rgba(160,232,214,0.82)', 2.4, '#1f5f58');
    rr(ctx, 9, -4, 9, 8, 2);
    inked(ctx, 'rgba(160,232,214,0.82)', 2, '#1f5f58');
    rr(ctx, 17, -4.5, 5, 9, 1.5);
    inked(ctx, '#c89158', 1.6);
    // The ship inside
    poly(ctx, [[-10, 2], [6, 2], [2, 6], [-7, 6]]);
    inked(ctx, '#8a5a34', 1.2);
    stroke(ctx, [[-2, 2], [-2, -6]], 1.4, INK);
    poly(ctx, [[-1, -6], [5, -1], [-1, 0]]);
    inked(ctx, '#ffffff', 1);
  },
  jar(ctx, t, p) {
    ctx.rotate(t * 8 + p.id);
    rr(ctx, -10, -9, 20, 21, 7);
    inked(ctx, 'rgba(232,246,255,0.85)', 2.4, '#3a5a72');
    rr(ctx, -8, -14, 16, 6, 2);
    inked(ctx, '#b9743f', 2);
    for (const [x, y] of [[-4, -1], [4, 3], [-2, 7], [3, -4]]) {
      circle(ctx, x + Math.sin(t * 20 + x) * 1.2, y, 2.6);
      inked(ctx, '#c8442f', 1);
    }
  },
  galleon: ship,
  cannonball(ctx) {
    halo(ctx, 17, 'rgba(170,255,235,0.8)', 'rgba(90,220,210,0)');
    ironBall(ctx, 7);
  },
  ant(ctx, t, p) {
    if (p.vx < 0) ctx.scale(-1, 1);
    // About to go off: it swells and glows.
    const due = clamp(1 - (p.popAt - p.age) / 0.45, 0, 1);
    if (due > 0) {
      halo(ctx, 10 + due * 16, 'rgba(255,220,90,0.9)', 'rgba(255,90,40,0)');
      ctx.scale(1 + due * 0.4, 1 + due * 0.4);
    }
    ant(ctx, t, p);
  },
  lantern(ctx, t, p) {
    halo(ctx, 34 + Math.sin(t * 7) * 3, 'rgba(255,236,150,0.85)', 'rgba(255,190,60,0)');
    const beat = Math.sin(t * 26) * 5;
    for (const flip of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(flip * 14, -5 - beat * 0.5, 9, 4 + Math.abs(beat) * 0.5, flip * -0.5, 0, Math.PI * 2);
      inked(ctx, 'rgba(225,245,255,0.85)', 1.4);
    }
    rr(ctx, -9, -11, 18, 22, 8);
    inked(ctx, '#ffd45a', 2.6, '#8a4b12');
    for (const x of [-3.5, 3.5]) stroke(ctx, [[x, -10], [x, 10]], 1.4, '#c9801d');
    rr(ctx, -6, -15, 12, 5, 2);
    inked(ctx, '#7a4a2a', 1.6);
    rr(ctx, -6, 10, 12, 5, 2);
    inked(ctx, '#7a4a2a', 1.6);
  },
  twister(ctx, t) {
    for (let i = 0; i < 6; i++) {
      const y = 26 - i * 13;
      const w = 9 + i * 7;
      const sway = Math.sin(t * 13 + i * 1.1) * 5;
      ctx.beginPath();
      ctx.ellipse(sway, y, w, 5 + i * 0.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(226,240,255,0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(sway, y, w, 5 + i * 0.6, 0, t * 15 + i, t * 15 + i + 4.2);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const q = t * 9 + i * 1.57;
      rr(ctx, Math.cos(q) * 30 - 3, -18 + Math.sin(q * 1.3) * 26, 7, 5, 1);
      inked(ctx, '#b98a5a', 1.4);
    }
  },
  bore(ctx, t, p) {
    ctx.rotate(Math.atan2(p.vy, p.vx));
    rr(ctx, -15, -9, 16, 18, 4);
    inked(ctx, '#d9772b', 2.2);
    poly(ctx, [[1, -12], [23, 0], [1, 12]]);
    inked(ctx, '#c3ccd8', 2.2);
    for (let i = 0; i < 3; i++) {
      const x = 4 + ((i * 6 + t * 55) % 16);
      stroke(ctx, [[x, -9 + x * 0.38], [x + 3, 9 - x * 0.38]], 1.8, '#5f6876');
    }
  },
  maw(ctx, t) {
    for (const [y, r] of [[34, 10], [22, 12], [9, 14]]) {
      circle(ctx, Math.sin(t * 14 + y) * 3, y, r);
      inked(ctx, '#c98a62', 2.4);
    }
    circle(ctx, 0, -7, 17);
    inked(ctx, '#d99a70', 2.8);
    ctx.beginPath();
    ctx.ellipse(0, -13, 11, 8, 0, 0, Math.PI * 2);
    inked(ctx, '#5a1e2a', 2);
    for (const x of [-7, 0, 7]) {
      poly(ctx, [[x - 3.5, -19], [x, -11], [x + 3.5, -19]]);
      inked(ctx, '#fff4dc', 1.2);
    }
  },
  latch(ctx, t, p) {
    const flap = Math.sin(t * 30 + p.id) * 6;
    for (const flip of [-1, 1]) {
      poly(ctx, [[flip * 4, -2], [flip * 17, -9 - flap], [flip * 14, 2], [flip * 10, -1], [flip * 7, 5]]);
      inked(ctx, '#6d4a9c', 1.8);
    }
    circle(ctx, 0, 0, 7);
    inked(ctx, '#8a63c2', 2);
    for (const x of [-3, 3]) {
      poly(ctx, [[x - 2, -5], [x, -11], [x + 2, -5]]);
      inked(ctx, '#8a63c2', 1.4);
      circle(ctx, x * 0.8, -1, 1.5);
      inked(ctx, '#ff5a5a', 0);
    }
  },
  keg(ctx, t, p) {
    // It flashes faster as the fuse runs down.
    const left = p.lit ? clamp(p.fuse, 0, 1.2) : 1.2;
    if (p.lit && Math.sin((1.4 - left) ** 2 * 26) > 0.4) halo(ctx, 24, 'rgba(255,90,60,0.85)', 'rgba(255,90,60,0)');
    ctx.save();
    ctx.rotate(p.resting ? 0 : p.x / 12);
    rr(ctx, -10, -12, 20, 24, 7);
    inked(ctx, '#a8692f', 2.6);
    for (const y of [-7, 6]) stroke(ctx, [[-10, y], [10, y]], 3, '#3c3f4c');
    stroke(ctx, [[0, -12], [0, 12]], 1.2, '#6e4019');
    ctx.restore();
    stroke(ctx, [[2, -12], [7, -18], [12, -16]], 2.2, '#e9dcc0');
    star(ctx, 12, -16, 4 + Math.sin(t * 40) * 1.6, 6);
    inked(ctx, '#ffd23f', 1);
  },
};

/** Draws `p` if it is one of the newer things, and says whether it was. */
export function drawAct(ctx, p, t, state) {
  if (p.kind === 'thorn') {
    thorn(ctx, t, p);
    return true;
  }
  const art = DRAW[p.kind];
  if (!art) return false;
  // Where a hanging lantern would strike, faintly, all the way down.
  if (p.kind === 'lantern' && p.hovering && state) {
    ctx.save();
    ctx.setLineDash([7, 11]);
    ctx.lineDashOffset = -t * 40;
    stroke(ctx, [[p.x, p.y + 18], [p.x, heightAt(state.h, p.x)]], 2.5, 'rgba(255,238,170,0.55)');
    ctx.restore();
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.size || 1, p.size || 1);
  art(ctx, t, p);
  ctx.restore();
  return true;
}
