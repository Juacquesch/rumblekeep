// What grows, or stands about, along the nearest range of hills in each world.
import { circle, poly, shade, rgba } from './draw.js';

export const DECOR = {
  oak(ctx, x, y, s, color) {
    ctx.fillStyle = shade(color, -0.35);
    ctx.fillRect(x - 4 * s, y - 40 * s, 8 * s, 44 * s);
    ctx.fillStyle = color;
    for (const [dx, dy, r] of [[-18, -48, 20], [16, -50, 22], [0, -68, 26]]) {
      circle(ctx, x + dx * s, y + dy * s, r * s);
      ctx.fill();
    }
    ctx.fillStyle = shade(color, 0.18);
    circle(ctx, x - 8 * s, y - 74 * s, 12 * s);
    ctx.fill();
  },
  pine(ctx, x, y, s, color) {
    for (let i = 0; i < 3; i++) {
      const w = (30 - i * 7) * s;
      const by = y - i * 24 * s;
      ctx.fillStyle = shade(color, -0.12 + i * 0.05);
      poly(ctx, [[x - w, by], [x, by - 42 * s], [x + w, by]]);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,250,255,0.85)';
      poly(ctx, [[x - w * 0.4, by - 24 * s], [x, by - 42 * s], [x + w * 0.4, by - 24 * s], [x, by - 28 * s]]);
      ctx.fill();
    }
  },
  deadtree(ctx, x, y, s, color) {
    ctx.strokeStyle = shade(color, -0.35);
    ctx.lineCap = 'round';
    const branch = (bx, by, len, a, w) => {
      if (w < 1) return;
      const ex = bx + Math.cos(a) * len;
      const ey = by + Math.sin(a) * len;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      branch(ex, ey, len * 0.7, a - 0.65, w * 0.6);
      branch(ex, ey, len * 0.65, a + 0.5, w * 0.6);
    };
    branch(x, y, 34 * s, -Math.PI / 2, 7 * s);
  },
  mushroom(ctx, x, y, s, color, seed) {
    const cap = ['#e0567a', '#7ad8ff', '#c88bff', '#ffb257'][Math.floor(seed * 4)];
    ctx.fillStyle = shade(color, 0.25);
    ctx.fillRect(x - 7 * s, y - 60 * s, 14 * s, 62 * s);
    const glow = ctx.createRadialGradient(x, y - 62 * s, 4, x, y - 62 * s, 70 * s);
    glow.addColorStop(0, rgba(cap, 0.4));
    glow.addColorStop(1, rgba(cap, 0));
    ctx.fillStyle = glow;
    circle(ctx, x, y - 62 * s, 70 * s);
    ctx.fill();
    ctx.fillStyle = shade(cap, -0.3);
    ctx.beginPath();
    ctx.ellipse(x, y - 60 * s, 38 * s, 26 * s, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.7);
    for (const [dx, dy] of [[-18, -68], [6, -76], [20, -66]]) {
      circle(ctx, x + dx * s, y + dy * s, 4 * s);
      ctx.fill();
    }
  },
  crystal(ctx, x, y, s, color, seed) {
    const c = seed > 0.5 ? '#9d7bff' : '#d07bff';
    for (const [dx, h, w, lean] of [[-14, 50, 10, -8], [0, 84, 14, 2], [16, 42, 9, 10]]) {
      ctx.fillStyle = rgba(c, 0.75);
      poly(ctx, [[x + (dx - w) * s, y], [x + (dx + lean - w) * s, y - h * s * 0.8], [x + (dx + lean) * s, y - h * s], [x + (dx + lean + w) * s, y - h * s * 0.8], [x + (dx + w) * s, y]]);
      ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.25);
      poly(ctx, [[x + (dx - w * 0.4) * s, y], [x + (dx + lean - w * 0.4) * s, y - h * s * 0.8], [x + (dx + lean) * s, y - h * s], [x + dx * s, y]]);
      ctx.fill();
    }
  },
  bonsai(ctx, x, y, s, color) {
    ctx.strokeStyle = '#8b6a52';
    ctx.lineWidth = 7 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 18 * s, y - 30 * s, x + 6 * s, y - 56 * s);
    ctx.stroke();
    ctx.fillStyle = color;
    for (const [dx, dy, rx] of [[6, -62, 34], [-24, -40, 20], [30, -46, 18]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * s, y + dy * s, rx * s, rx * 0.48 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  ruins(ctx, x, y, s, color, seed) {
    ctx.fillStyle = color;
    if (seed > 0.66) {
      poly(ctx, [[x - 70 * s, y + 6], [x, y - 92 * s], [x + 70 * s, y + 6]]);
      ctx.fill();
      ctx.fillStyle = shade(color, -0.15);
      poly(ctx, [[x, y - 92 * s], [x + 70 * s, y + 6], [x + 14 * s, y + 6]]);
      ctx.fill();
      return;
    }
    for (const dx of [-24, 16]) {
      const h = (50 + seed * 60 + dx) * s;
      ctx.fillRect(x + dx * s, y - h, 14 * s, h);
      ctx.fillRect(x + (dx - 5) * s, y - h - 7 * s, 24 * s, 8 * s);
    }
    if (seed > 0.33) ctx.fillRect(x - 30 * s, y - 86 * s, 68 * s, 9 * s);
  },
  willow(ctx, x, y, s, color) {
    ctx.fillStyle = shade(color, -0.3);
    poly(ctx, [[x - 8 * s, y], [x - 4 * s, y - 66 * s], [x + 5 * s, y - 66 * s], [x + 9 * s, y]]);
    ctx.fill();
    ctx.fillStyle = color;
    circle(ctx, x, y - 72 * s, 28 * s);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * s;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 6 * s, y - 78 * s);
      ctx.quadraticCurveTo(x + i * 10 * s, y - 60 * s, x + i * 9 * s, y - (18 + Math.abs(i) * 4) * s);
      ctx.stroke();
    }
  },
  sakura(ctx, x, y, s, color, seed) {
    ctx.strokeStyle = '#6d4a55';
    ctx.lineCap = 'round';
    for (const [w, ex, ey, cx, cy] of [[8, 2, -52, -14, -26], [5, -24, -58, -2, -40], [4, 26, -50, 14, -34]]) {
      ctx.lineWidth = w * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + cx * s, y + cy * s, x + ex * s, y + ey * s);
      ctx.stroke();
    }
    const pink = seed > 0.7 ? '#fbe3ee' : seed > 0.35 ? '#f7b6d0' : '#ee93bb';
    for (const [dx, dy, r] of [[-26, -62, 18], [4, -70, 23], [28, -54, 17], [-6, -50, 15]]) {
      ctx.fillStyle = shade(pink, -0.14);
      circle(ctx, x + dx * s, y + (dy + 4) * s, r * s);
      ctx.fill();
      ctx.fillStyle = pink;
      circle(ctx, x + (dx - 2) * s, y + dy * s, r * s * 0.92);
      ctx.fill();
    }
  },
  maple(ctx, x, y, s, color, seed) {
    ctx.fillStyle = '#54332a';
    poly(ctx, [[x - 6 * s, y], [x - 3 * s, y - 48 * s], [x + 3 * s, y - 48 * s], [x + 7 * s, y]]);
    ctx.fill();
    const leaf = ['#d9572e', '#e8862f', '#c23b32', '#e5b23a'][Math.floor(seed * 4) % 4];
    for (const [dx, dy, r] of [[-20, -52, 19], [19, -54, 20], [0, -76, 24], [-6, -58, 20]]) {
      ctx.fillStyle = shade(leaf, -0.2);
      circle(ctx, x + dx * s, y + (dy + 4) * s, r * s);
      ctx.fill();
      ctx.fillStyle = leaf;
      circle(ctx, x + (dx - 2) * s, y + dy * s, r * s * 0.9);
      ctx.fill();
    }
    ctx.fillStyle = shade(leaf, 0.25);
    circle(ctx, x - 8 * s, y - 84 * s, 10 * s);
    ctx.fill();
  },
  lollipop(ctx, x, y, s, color, seed) {
    const candy = ['#ff6f91', '#ffd166', '#6fd6c8', '#a98bff'][Math.floor(seed * 4) % 4];
    const top = y - (52 + seed * 22) * s;
    ctx.fillStyle = '#fff6ee';
    ctx.fillRect(x - 3.5 * s, top, 7 * s, y - top + 4);
    ctx.fillStyle = candy;
    circle(ctx, x, top - 20 * s, 24 * s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.3) {
      const r = (a / (Math.PI * 5)) * 20 * s;
      ctx.lineTo(x + Math.cos(a) * r, top - 20 * s + Math.sin(a) * r);
    }
    ctx.stroke();
  },
  palm(ctx, x, y, s, color, seed) {
    const lean = (seed - 0.5) * 34;
    const head = [x + lean * s, y - 76 * s];
    ctx.strokeStyle = '#9a7052';
    ctx.lineCap = 'round';
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - lean * 0.4 * s, y - 40 * s, head[0], head[1]);
    ctx.stroke();
    ctx.fillStyle = '#2f9a6a';
    for (const a of [-2.9, -2.3, -1.6, -0.9, -0.2, 0.35, 3.4]) {
      const ex = head[0] + Math.cos(a) * 44 * s;
      const ey = head[1] + Math.sin(a) * 30 * s + 12 * s;
      ctx.beginPath();
      ctx.moveTo(head[0], head[1]);
      ctx.quadraticCurveTo((head[0] + ex) / 2, Math.min(head[1], ey) - 22 * s, ex, ey);
      ctx.quadraticCurveTo((head[0] + ex) / 2, Math.min(head[1], ey) - 6 * s, head[0], head[1] + 5 * s);
      ctx.fill();
    }
    ctx.fillStyle = '#7a4f32';
    for (const dx of [-6, 5]) {
      circle(ctx, head[0] + dx * s, head[1] + 6 * s, 6 * s);
      ctx.fill();
    }
  },
  stones(ctx, x, y, s, color, seed) {
    ctx.fillStyle = shade(color, 0.12);
    const tall = (44 + seed * 40) * s;
    poly(ctx, [[x - 13 * s, y + 4], [x - 11 * s, y - tall * 0.9], [x - 2 * s, y - tall], [x + 11 * s, y - tall * 0.85], [x + 14 * s, y + 4]]);
    ctx.fill();
    ctx.fillStyle = shade(color, -0.25);
    poly(ctx, [[x + 2 * s, y + 4], [x + 3 * s, y - tall * 0.96], [x + 11 * s, y - tall * 0.85], [x + 14 * s, y + 4]]);
    ctx.fill();
    if (seed > 0.6) {
      // A lintel leaning across to its neighbour.
      ctx.fillRect(x - 24 * s, y - tall - 8 * s, 50 * s, 10 * s);
      ctx.fillRect(x - 24 * s, y - tall, 9 * s, tall + 4);
    }
  },
};
