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

/** Seen from above, head first along +x; its six legs go in two sets of three as it walks. */
function ant(ctx, t, p) {
  const walking = Math.hypot(p.vx, p.vy) > 20;
  const gait = walking ? Math.sin(p.age * 24 + p.nth * 1.7) : 0;
  for (const flank of [-1, 1]) {
    [[4, 7], [0, 1], [-3, -8]].forEach(([hip, reach], i) => {
      const swing = gait * (i === 1 ? -flank : flank) * 3.6;
      const knee = [hip + reach * 0.35 + swing * 0.5, flank * 8];
      stroke(ctx, [[hip, flank * 2], knee, [hip + reach + swing, flank * 12]], 1.6, INK);
    });
  }
  for (const [x, rx, ry] of [[-9, 7, 5.2], [0, 3.8, 3], [7.5, 4.8, 4.4]]) {
    ctx.beginPath();
    ctx.ellipse(x, x < -5 ? gait * 0.8 : 0, rx, ry, 0, 0, Math.PI * 2);
    inked(ctx, '#c8442f', 1.6);
  }
  circle(ctx, -11, -1.8, 1.6);
  inked(ctx, 'rgba(255,235,215,0.55)', 0);
  const feel = Math.sin(p.age * (walking ? 13 : 6) + p.nth) * 1.8;
  for (const flank of [-1, 1]) {
    stroke(ctx, [[10.5, flank * 2], [15, flank * 6 + feel], [18.5, flank * 4.5 + feel * 1.4]], 1.3, INK);
    circle(ctx, 9.2, flank * 2.3, 1.2);
    inked(ctx, '#fff4d0', 0);
  }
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

/** One rose prickle: a hooked spur on the stem at (x, y), curving back the way it grew. */
export function prickle(ctx, x, y, side, way = 1, size = 1) {
  const k = way * size;
  ctx.beginPath();
  ctx.moveTo(x + 3.5 * k, y + side * 1.4 * size);
  ctx.quadraticCurveTo(x + 0.5 * k, y + side * 5.5 * size, x - 4.5 * k, y + side * 8 * size);
  ctx.quadraticCurveTo(x - 2 * k, y + side * 4.5 * size, x - 3.5 * k, y + side * 1.4 * size);
  ctx.closePath();
  inked(ctx, '#b0493c', 1.1, '#3a1612');
}

/** A rose leaf: pointed, toothed along its edges, on a short stalk. */
export function roseLeaf(ctx, x, y, angle, size = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  stroke(ctx, [[0, 0], [4, 0]], 1.4, '#2c5a2a');
  poly(ctx, [[3, 0], [6, -3], [8, -2.6], [9.5, -5], [11.5, -3.8], [13.5, -4.4], [15, -2.4], [19, 0],
    [15, 2.4], [13.5, 4.4], [11.5, 3.8], [9.5, 5], [8, 2.6], [6, 3]]);
  inked(ctx, '#4c8f3c', 1.2, '#1d3a1b');
  stroke(ctx, [[4, 0], [17, 0]], 0.9, '#a5cf7c');
  ctx.restore();
}

/** A thin dark-green rose stem through these points, with a light along its upper side. */
export function roseStem(ctx, points, width = 1) {
  stroke(ctx, points, 6 * width, '#172a17');
  stroke(ctx, points, 3.6 * width, '#3a7233');
  stroke(ctx, points.map(([x, y]) => [x, y - 0.8 * width]), 1 * width, '#93bf6c');
}

/** The stem laid across their floor, from `lo` to `hi` of the way from one wall to the other. */
function thorn(ctx, t, p) {
  const { a, b, length, lo, hi } = p;
  if (hi - lo < 3) return;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const way = ux < 0 ? -1 : 1;
  // It meanders a little, the same at every spot however far it has been drawn back.
  const at = (s) => {
    const off = Math.sin(s / 19) * 4 + Math.sin(s / 7.7) * 1.1;
    return [a.x + ux * s - uy * off, a.y + uy * s + ux * off];
  };
  for (let n = 0, s = 30; s < length - 12; n++, s += 47) {
    if (s < lo + 2 || s > hi - 8) continue;
    const side = n % 2 ? -1 : 1;
    const [x, y] = at(s);
    roseLeaf(ctx, x, y, (way > 0 ? 0 : Math.PI) + side * way * 1.05, 0.9);
  }
  const points = [];
  for (let s = lo; s < hi; s += 4) points.push(at(s));
  points.push(at(hi));
  for (let n = 0, s = 10; s < length - 4; n++, s += 14) {
    if (s < lo + 3 || s > hi - 5) continue;
    const [x, y] = at(s);
    prickle(ctx, x, y, n % 2 ? -1 : 1, way);
  }
  roseStem(ctx, points);
  // Each free end comes to a hooked point.
  for (const [s, out] of [[hi, 1], [lo, -1]]) {
    if (out < 0 && lo <= 0.5) continue; // still rooted in the wall it came in by
    const [x, y] = at(s);
    const k = way * out;
    ctx.beginPath();
    ctx.moveTo(x - 1 * k, y - 2.6);
    ctx.quadraticCurveTo(x + 8 * k, y - 2, x + 11 * k, y + 4);
    ctx.quadraticCurveTo(x + 5 * k, y + 1.5, x - 1 * k, y + 2.6);
    ctx.closePath();
    inked(ctx, '#b0493c', 1.1, '#3a1612');
  }
  // The room about to go off shivers with a sickly light at that end of the stem.
  const next = p.order[p.done];
  if (next && p.held > 0) {
    const [x, y] = at(next.end ? hi : lo > 0 ? lo : Math.min(next.at, hi));
    ctx.save();
    ctx.translate(x, y);
    halo(ctx, 11 + Math.sin(t * 30) * 2.5, 'rgba(214,255,120,0.9)', 'rgba(120,200,60,0)');
    ctx.restore();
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
    if (p.age < p.wait) return; // still in the jar
    // About to go off: it swells, glows and shivers.
    const due = clamp(1 - (p.popAt - p.age) / 0.45, 0, 1);
    if (due > 0) {
      halo(ctx, 10 + due * 16, 'rgba(255,220,90,0.9)', 'rgba(255,90,40,0)');
      ctx.scale(1 + due * 0.4, 1 + due * 0.4);
    }
    ctx.rotate(p.head + Math.sin(p.age * 40) * 0.14 * due);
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
