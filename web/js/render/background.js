// Sky, parallax scenery and drifting weather for each world.
import { WORLD_W, GROUND_BASE } from '../core/config.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { circle, poly, shade, rgba, noise, star } from './draw.js';
import { drawSkyLife, drawLayerLife } from './life.js';

const LAYER_H = 900;
const MARGIN = 2000;

/** Height of a range of hills at `x`, before the small jitter along its crest. */
function crest(x, baseY, amp, seed) {
  const a = noise(Math.floor(x / 260), seed);
  const b = noise(Math.floor(x / 260) + 1, seed);
  const t = (((x % 260) + 260) % 260) / 260;
  return baseY - (a + (b - a) * t * t * (3 - 2 * t)) * amp;
}

function ridge(ctx, width, baseY, amp, seed, color, sharp) {
  ctx.beginPath();
  ctx.moveTo(0, LAYER_H);
  const step = sharp ? 70 : 30;
  for (let x = 0; x <= width + step; x += step) {
    const y = crest(x, baseY, amp, seed) - (noise(x / step, seed + 3) - 0.5) * (sharp ? amp * 0.35 : 14);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, LAYER_H);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, baseY - amp, 0, LAYER_H);
  g.addColorStop(0, color);
  g.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = g;
  ctx.fill();
}

const DECOR = {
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
};

function makeLayer(width, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = LAYER_H;
  paint(canvas.getContext('2d'));
  return canvas;
}

export function createBackground(biomeId, seed) {
  const biome = BIOME_BY_ID[biomeId];
  const sharp = ['frost', 'ember', 'depths'].includes(biomeId);
  const layers = [];
  const specs = [
    { f: 0.12, base: 640, amp: 300, color: shade(biome.far, 0.12), decor: 0, sharp },
    { f: 0.24, base: 700, amp: 210, color: biome.far, decor: 0, sharp },
    { f: 0.42, base: 740, amp: 130, color: biome.mid, decor: 34, sharp: false },
  ];
  specs.forEach((spec, i) => {
    const width = WORLD_W * spec.f + MARGIN * 2;
    const hills = seed * 0.001 + i * 11;
    const canvas = makeLayer(width, (ctx) => {
      if (biomeId === 'skyreach' && i > 0) {
        // Floating islands instead of hills.
        for (let n = 0; n < 26; n++) {
          const x = noise(n, seed + i) * width;
          const y = 330 + noise(n, seed + i + 9) * 330;
          const w = (50 + noise(n, 5) * 110) * (i === 2 ? 1.2 : 0.8);
          ctx.fillStyle = shade(spec.color, -0.25);
          poly(ctx, [[x - w, y], [x - w * 0.4, y + w * 0.55], [x + w * 0.1, y + w * 0.8], [x + w * 0.5, y + w * 0.4], [x + w, y]]);
          ctx.fill();
          ctx.fillStyle = i === 2 ? '#86c96d' : '#a5d3a0';
          ctx.beginPath();
          ctx.ellipse(x, y, w, w * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
          if (i === 2) DECOR.bonsai(ctx, x, y, 0.6 + noise(n, 3) * 0.5, '#4f9a62');
          if (noise(n, 17) > 0.7) {
            const g = ctx.createLinearGradient(0, y, 0, y + 200);
            g.addColorStop(0, 'rgba(220,240,255,0.85)');
            g.addColorStop(1, 'rgba(220,240,255,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x + w * 0.45, y, 7, 200);
          }
        }
        return;
      }
      ridge(ctx, width, spec.base, spec.amp, hills, spec.color, spec.sharp);
      if (biomeId === 'frost' && i < 2) {
        ctx.globalCompositeOperation = 'source-atop';
        const g = ctx.createLinearGradient(0, spec.base - spec.amp, 0, spec.base - spec.amp * 0.4);
        g.addColorStop(0, 'rgba(255,255,255,0.9)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, spec.base);
        ctx.globalCompositeOperation = 'source-over';
      }
      for (let n = 0; n < spec.decor; n++) {
        const x = (n + noise(n, seed)) * (width / spec.decor);
        const y = spec.base - spec.amp * 0.18 + noise(n, seed + 2) * 40;
        DECOR[biome.decor](ctx, x, y + 30, 0.7 + noise(n, seed + 4) * 0.7, shade(spec.color, -0.12), noise(n, seed + 8));
      }
    });
    layers.push({ canvas, f: spec.f, ground: (x) => crest(x, spec.base, spec.amp, hills) });
  });

  const clouds = Array.from({ length: 12 }, (_, i) => ({
    x: noise(i, seed + 40) * 2600, y: 40 + noise(i, seed + 41) * 230,
    s: 0.6 + noise(i, seed + 42) * 1.1, v: 4 + noise(i, seed + 43) * 9,
  }));
  const motes = Array.from({ length: 90 }, (_, i) => ({
    x: noise(i, seed + 50), y: noise(i, seed + 51), s: 0.5 + noise(i, seed + 52), p: noise(i, seed + 53) * 6.28,
  }));
  return { biome, layers, clouds, motes, fireworks: [] };
}

function sky(ctx, bg, W, H, t) {
  const { biome } = bg;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, biome.sky[0]);
  g.addColorStop(0.55, biome.sky[1]);
  g.addColorStop(1, biome.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const night = ['frost', 'glowcap', 'depths', 'mire'].includes(biome.id);
  if (night) {
    for (let i = 0; i < 110; i++) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * 0.8 + i));
      ctx.fillStyle = '#fff';
      ctx.fillRect(noise(i, 1) * W, noise(i, 2) * H * 0.55, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
  }
  const sx = W * 0.78;
  const sy = H * 0.17;
  const color = night ? '#eef4ff' : biome.id === 'ember' ? '#ffb04a' : '#fff4b8';
  const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 150);
  glow.addColorStop(0, rgba(color, 0.55));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  circle(ctx, sx, sy, 150);
  ctx.fill();
  ctx.fillStyle = color;
  circle(ctx, sx, sy, night ? 34 : 42);
  ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(150,165,200,0.35)';
    for (const [dx, dy, r] of [[-10, -6, 8], [12, 8, 6], [2, 16, 4]]) {
      circle(ctx, sx + dx, sy + dy, r);
      ctx.fill();
    }
  }

  if (biome.id === 'frost') {
    for (let band = 0; band < 3; band++) {
      const grad = ctx.createLinearGradient(0, H * 0.05, 0, H * 0.45);
      grad.addColorStop(0, 'rgba(80,255,190,0)');
      grad.addColorStop(0.5, band === 1 ? 'rgba(120,200,255,0.2)' : 'rgba(90,255,180,0.18)');
      grad.addColorStop(1, 'rgba(80,255,190,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const top = (x) => H * (0.08 + band * 0.05) + Math.sin(x * 0.006 + t * 0.25 + band * 2) * 34;
      ctx.moveTo(0, top(0));
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, top(x));
      for (let x = W; x >= 0; x -= 24) ctx.lineTo(x, top(x) + 130 + Math.sin(x * 0.02 + t) * 14);
      ctx.fill();
    }
  }
}

/** Fireworks for the turn of the year. */
function fireworks(ctx, bg, W, H, dt) {
  if (Math.random() < dt * 1.3) {
    const x = W * (0.1 + Math.random() * 0.8);
    const y = H * (0.08 + Math.random() * 0.28);
    const color = ['#ff5d73', '#ffd23f', '#5be7a9', '#5ab8ff', '#d28bff'][Math.floor(Math.random() * 5)];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      const v = 60 + Math.random() * 80;
      bg.fireworks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.5, color });
    }
  }
  for (const f of bg.fireworks) {
    f.life -= dt;
    f.vy += 38 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vx *= 0.98;
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.fillRect(f.x - 1.5, f.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  bg.fireworks = bg.fireworks.filter((f) => f.life > 0);
}

export const isNewYear = (d = new Date()) => (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1);

export function drawBackground(ctx, bg, camera, W, H, t, dt, wind = 0) {
  sky(ctx, bg, W, H, t);
  drawSkyLife(ctx, bg.biome.id, W, H, t);
  if (isNewYear()) fireworks(ctx, bg, W, H, dt);

  if (bg.biome.id !== 'depths') {
    for (const c of bg.clouds) {
      c.x += (c.v + wind * 0.3) * dt; // clouds show which way the wind blows
      const x = ((c.x - camera.x * 0.06) % 2600 + 2600) % 2600 * (W / 2200) - 140;
      ctx.fillStyle = bg.biome.id === 'ember' ? 'rgba(60,30,35,0.55)' : 'rgba(255,255,255,0.5)';
      // One path, one fill, so the puffs do not darken where they overlap.
      ctx.beginPath();
      for (const [dx, dy, r] of [[0, 0, 30], [34, 6, 22], [-32, 8, 20], [10, -14, 22]]) {
        ctx.moveTo(x + (dx + r) * c.s, c.y + dy * c.s);
        ctx.arc(x + dx * c.s, c.y + dy * c.s, r * c.s, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  bg.layers.forEach(({ canvas, f, ground }, i) => {
    const s = 1 + (camera.zoom - 1) * f;
    // Line the layer's horizon up with the ground, then let it lag behind the camera.
    const horizon = H / 2 + (GROUND_BASE - camera.y) * camera.zoom * (0.35 + f * 0.6);
    const x = W / 2 - (camera.x * f + MARGIN) * s;
    const y = horizon - 720 * s;
    ctx.drawImage(canvas, x, y, canvas.width * s, LAYER_H * s);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    drawLayerLife(ctx, bg.biome.id, i, { centre: MARGIN + (WORLD_W / 2) * f, ground, t, wind });
    ctx.restore();
    // A little haze between the ranges, so that the far ones sit further back.
    if (i < 2) {
      const haze = ctx.createLinearGradient(0, horizon - 260 * s, 0, horizon);
      haze.addColorStop(0, rgba(bg.biome.sky[2], 0));
      haze.addColorStop(1, rgba(bg.biome.sky[2], 0.22));
      ctx.fillStyle = haze;
      ctx.fillRect(0, horizon - 260 * s, W, 260 * s);
    }
    const below = y + LAYER_H * s;
    if (below < H && bg.biome.id !== 'skyreach') {
      ctx.fillStyle = shade(f > 0.3 ? bg.biome.mid : bg.biome.far, -0.35);
      ctx.fillRect(0, below - 1, W, H - below + 1);
    }
  });
}

export function drawAmbient(ctx, bg, camera, W, H, t, wind) {
  const kind = bg.biome.ambient;
  const drift = wind * 0.12;
  for (const m of bg.motes) {
    const rising = kind === 'embers' || kind === 'spores' || kind === 'sparkles';
    const fall = kind === 'snow' ? 34 : kind === 'leaves' || kind === 'petals' ? 26 : rising ? -18 : 4;
    const x = ((m.x * W + t * (drift + Math.sin(m.p) * 8) - camera.x * 0.5 * camera.zoom) % W + W) % W;
    const y = ((m.y * H + t * fall * m.s + Math.sin(t + m.p) * 9) % H + H) % H;
    ctx.save();
    ctx.translate(x, y);
    switch (kind) {
      case 'snow':
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        circle(ctx, 0, 0, 2 * m.s);
        ctx.fill();
        break;
      case 'embers':
        ctx.fillStyle = `rgba(255,${120 + Math.floor(m.s * 60)},40,0.8)`;
        ctx.fillRect(-1.5, -1.5, 3 * m.s, 3 * m.s);
        break;
      case 'fireflies':
      case 'spores': {
        const a = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.7 + m.p));
        ctx.fillStyle = kind === 'fireflies' ? `rgba(214,255,120,${a})` : `rgba(140,255,230,${a})`;
        circle(ctx, 0, 0, 2.2 * m.s);
        ctx.fill();
        break;
      }
      case 'sparkles':
        ctx.fillStyle = `rgba(220,190,255,${0.25 + 0.6 * Math.abs(Math.sin(t * 2 + m.p))})`;
        star(ctx, 0, 0, 4 * m.s, 4, 0.3);
        ctx.fill();
        break;
      case 'sand':
        ctx.fillStyle = 'rgba(255,230,170,0.45)';
        ctx.fillRect(0, 0, 9 * m.s, 1.5);
        break;
      default:
        ctx.rotate(t * m.s + m.p);
        ctx.fillStyle = kind === 'petals' ? 'rgba(255,190,215,0.85)' : 'rgba(120,200,80,0.8)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5 * m.s, 2.4 * m.s, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
  }
}
