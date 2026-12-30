// Particles and one-off visuals spawned from battle events.
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { FIELDS } from '../core/data/fields.js';
import { circle, inked, rgba, star, flame, INK, poly } from './draw.js';
import { TRAIL_COLORS } from './worldart.js';
import { wallColor } from './castleart.js';
import { speechBubble } from './life.js';
import { quip } from './quips.js';

const MAX_PARTICLES = 700;
const rand = (a, b) => a + Math.random() * (b - a);

export function createEffects() {
  return { parts: [], shake: 0, flash: 0 };
}

function add(fx, p) {
  if (fx.parts.length >= MAX_PARTICLES) fx.parts.shift();
  fx.parts.push({ vx: 0, vy: 0, g: 0, drag: 0, size: 4, rot: rand(0, 6.28), vr: rand(-4, 4), t: 0, ...p });
}

function burst(fx, n, x, y, make) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    add(fx, { x, y, ...make(a, i) });
  }
}

export function floatText(fx, x, y, text, color, size = 22) {
  add(fx, { type: 'text', x: x + rand(-10, 10), y, vy: -46, life: 1.4, text, color, size });
}

/** A creature says something, unless someone else is still talking. */
function say(fx, hero, moment, x, y, chance) {
  if (Math.random() > chance) return;
  if (moment !== 'down' && fx.parts.some((p) => p.type === 'say')) return;
  const text = quip(hero, moment);
  if (text) add(fx, { type: 'say', x, y: y - 34, life: 1.6, text });
}

export function trail(fx, p) {
  add(fx, {
    type: 'puff', x: p.x, y: p.y, life: p.kind === 'laser' ? 0.16 : 0.42,
    size: (p.kind === 'pixie' ? 2.5 : p.kind === 'laser' ? 3 : 4.5) * p.size, color: TRAIL_COLORS[p.kind] || TRAIL_COLORS.ball,
  });
  if (p.kind === 'pixie' && Math.random() < 0.5) {
    add(fx, { type: 'spark', x: p.x, y: p.y, vx: rand(-25, 25), vy: rand(-10, 45), life: 0.6, color: ['#ff9bd2', '#ffe066', '#9fe8ff'][p.id % 3], size: 3 });
  }
  if (p.burn > 0 && p.kind !== 'fire' && Math.random() < 0.6) {
    add(fx, { type: 'spark', x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-40, 10), life: 0.35, color: '#ff8a2a', size: 3 });
  }
}

export function handleEvent(fx, ev, state) {
  const biome = BIOME_BY_ID[state.biomeId];
  switch (ev.type) {
    case 'explosion': {
      const r = ev.radius;
      const palette = ev.kind === 'frost' ? ['#dff6ff', '#8fd8ff', '#ffffff']
        : ev.kind === 'acid' ? ['#c9ff6a', '#7ac62b', '#eaffc4']
          : ev.kind === 'bloom' ? ['#8fe07a', '#ffe066', '#ffffff']
            : ev.kind === 'storm' ? ['#b9a8ff', '#fff6a8', '#ffffff']
              : ev.kind === 'gust' ? ['#ffffff', '#d8efff', '#ffffff']
                : ['#ffd23f', '#ff8a2a', '#ff4d2a'];
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.22, size: r * 1.15, color: palette[0] });
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.34, size: r, color: palette[1] });
      burst(fx, Math.min(34, 8 + r / 3), ev.x, ev.y, (a) => ({
        type: 'spark', vx: Math.cos(a) * rand(60, r * 4), vy: Math.sin(a) * rand(60, r * 4) - 40,
        g: 420, life: rand(0.25, 0.6), color: palette[Math.floor(rand(0, 3))], size: rand(2.5, 5.5),
      }));
      if (ev.kind !== 'pixie' && ev.kind !== 'laser') {
        burst(fx, Math.min(16, r / 6), ev.x, ev.y, (a) => ({
          type: 'smoke', x: ev.x + Math.cos(a) * rand(0, r * 0.5), y: ev.y + Math.sin(a) * rand(0, r * 0.4),
          vx: Math.cos(a) * 24, vy: rand(-55, -10), life: rand(0.6, 1.3), size: rand(r * 0.14, r * 0.3),
          color: ev.kind === 'frost' ? 'rgba(220,240,255,0.55)' : 'rgba(70,60,70,0.45)',
        }));
      }
      fx.shake = Math.max(fx.shake, Math.min(16, r / 7));
      break;
    }
    case 'terrain': {
      burst(fx, 14, ev.x, ev.y, () => ({
        type: 'debris', vx: rand(-150, 150), vy: rand(-320, -80), g: 800, life: rand(0.5, 1.1),
        color: Math.random() < 0.4 ? biome.ground.top : biome.ground.soil, size: rand(4, 9),
      }));
      break;
    }
    case 'breach':
      burst(fx, 18, ev.x, ev.y, () => ({
        type: 'debris', vx: rand(-200, 200), vy: rand(-340, -40), g: 900, life: rand(0.7, 1.4),
        color: wallColor(ev.wall), size: rand(6, 13),
      }));
      fx.shake = Math.max(fx.shake, 8);
      break;
    case 'damage':
      floatText(fx, ev.x, ev.y, String(ev.amount), ev.target === 'hero' ? '#ff6a5a' : '#ffffff', ev.target === 'hero' ? 27 : 19);
      if (ev.target === 'hero') say(fx, ev.hero, 'hurt', ev.x, ev.y, 0.6);
      break;
    case 'death':
      add(fx, { type: 'ghost', x: ev.x, y: ev.y, vy: -42, life: 1.8, size: 13 });
      say(fx, ev.hero, 'down', ev.x, ev.y - 40, 1);
      break;
    case 'fire':
      burst(fx, 9, ev.x, ev.y, () => ({
        type: 'smoke', vx: rand(-50, 50), vy: rand(-60, 10), life: rand(0.35, 0.7), size: rand(6, 12), color: 'rgba(240,240,245,0.5)',
      }));
      if (ev.fury) floatText(fx, ev.x, ev.y - 50, 'ROYAL FURY!', '#ffe066', 32);
      else say(fx, ev.hero, 'fire', ev.x, ev.y - 10, 0.55);
      break;
    case 'ring': {
      const def = FIELDS[ev.ring];
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.45, size: 84, color: def.color });
      floatText(fx, ev.x, ev.y - 30, def.label, def.color, 28);
      break;
    }
    case 'sigil':
    case 'claim': {
      const def = FIELDS[ev.ring];
      floatText(fx, ev.x, ev.y - 105, ev.type === 'claim' ? `${def.label} ring raised!` : `${def.label} sigil!`, def.color, 26);
      burst(fx, 18, ev.x, ev.y - 30, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(30, 160), vy: Math.sin(a) * rand(30, 160) - 60, g: 260, life: rand(0.5, 1), color: def.color, size: rand(3, 6) }));
      break;
    }
    case 'split':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.25, size: 46, color: '#9ff5d8' });
      break;
    case 'bounce':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.25, size: 30, color: '#ffffff' });
      if (ev.kind === 'mushroom') {
        const m = state.obstacles.find((o) => o.type === 'mushroom' && Math.abs(o.x - ev.x) < o.rx + 20);
        if (m) m.squash = 0.22;
      }
      break;
    case 'splash':
      burst(fx, 18, ev.x, ev.y, () => ({
        type: 'spark', vx: rand(-90, 90), vy: rand(-280, -60), g: 640, life: rand(0.4, 0.9), color: biome.liquid.foam, size: rand(3, 7),
      }));
      break;
    case 'lightning': {
      const points = [[ev.x + rand(-30, 30), ev.y - 700]];
      for (let y = ev.y - 620; y < ev.y; y += 70) points.push([ev.x + rand(-34, 34), y]);
      points.push([ev.x, ev.y]);
      add(fx, { type: 'bolt', x: 0, y: 0, points, life: 0.34, color: '#fff6a8' });
      fx.flash = 0.35;
      fx.shake = Math.max(fx.shake, 14);
      break;
    }
    case 'repair':
      burst(fx, 14, ev.x, ev.y, () => ({ type: 'plus', x: ev.x + rand(-50, 50), y: ev.y + rand(-40, 30), vy: rand(-60, -20), life: rand(0.6, 1.1), color: '#ffd23f', size: rand(5, 8) }));
      break;
    case 'heal':
      if (ev.amount > 0) floatText(fx, ev.x, ev.y - 14, `+${ev.amount}`, '#7dff7a', 22);
      burst(fx, 6, ev.x, ev.y, () => ({ type: 'plus', x: ev.x + rand(-14, 14), y: ev.y + rand(-10, 10), vy: rand(-60, -20), life: rand(0.6, 1), color: '#7dff7a', size: rand(4, 7) }));
      break;
    case 'shove':
    case 'fall':
      burst(fx, 14, ev.x, ev.y, () => ({ type: 'smoke', x: ev.x + rand(-90, 90), y: ev.y - 6, vx: rand(-60, 60), vy: rand(-30, 0), life: rand(0.4, 0.9), size: rand(9, 18), color: 'rgba(210,190,160,0.55)' }));
      fx.shake = Math.max(fx.shake, 7);
      break;
    case 'ward':
      add(fx, { type: 'ring', x: ev.cx, y: ev.cy, life: 0.6, size: ev.r, color: '#bfe8ff' });
      floatText(fx, ev.x, ev.y, 'WARDED', '#bfe8ff', 24);
      break;
    case 'gargoyle':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.3, size: 36, color: '#c9ccdb' });
      floatText(fx, ev.x, ev.y - 10, 'Swatted!', '#dfe2f2', 22);
      break;
    case 'loot': {
      const l = ev.loot;
      floatText(fx, ev.x, ev.y - 20, 'TREASURE!', '#ffe066', 28);
      floatText(fx, ev.x, ev.y + 14, [l.coins && `${l.coins} guilders`, l.diamonds && `${l.diamonds} diamonds`].filter(Boolean).join(', '), '#ffffff', 18);
      burst(fx, 24, ev.x, ev.y, () => ({ type: 'coin', vx: rand(-170, 170), vy: rand(-300, -60), g: 620, life: rand(0.7, 1.3), size: rand(5, 8) }));
      break;
    }
    case 'ballista':
      add(fx, { type: 'bolt', x: 0, y: 0, points: [[ev.from.x, ev.from.y], [ev.to.x, ev.to.y]], life: 0.3, color: '#ffe9b0' });
      break;
    case 'burn':
      burst(fx, 5, ev.x, ev.y, () => ({ type: 'spark', vx: rand(-40, 40), vy: rand(-90, -20), life: rand(0.4, 0.8), color: '#ff8a2a', size: rand(2, 5) }));
      break;
    case 'mound':
      burst(fx, 18, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-90, 90), vy: rand(-260, -60), g: 700, life: rand(0.4, 0.9), color: biome.ground.soil, size: rand(5, 10) }));
      break;
    case 'drill':
      burst(fx, 30, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-80, 80), vy: rand(-460, -120), g: 900, life: rand(0.6, 1.2), color: biome.ground.deep, size: rand(4, 10) }));
      fx.shake = Math.max(fx.shake, 12);
      break;
    case 'gust':
      for (let i = 0; i < 3; i++) add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.3 + i * 0.14, size: ev.radius * (0.6 + i * 0.3), color: '#ffffff' });
      break;
    case 'text':
      floatText(fx, ev.x, ev.y, ev.text, ev.color, 24);
      break;
    case 'freeze': {
      const c = state.sides[ev.side].castle;
      burst(fx, 18, c.x, c.y - 30, () => ({ type: 'spark', x: c.x + rand(-100, 100), y: c.y + rand(-60, 0), vy: rand(-60, -10), life: rand(0.5, 1), color: '#dff6ff', size: rand(3, 6) }));
      break;
    }
    case 'root': {
      const c = state.sides[ev.side].castle;
      floatText(fx, c.x, c.y - 90, 'Snared!', '#8fe07a', 24);
      break;
    }
    case 'obstacleBreak':
      burst(fx, 20, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-220, 220), vy: rand(-300, 20), g: 800, life: rand(0.6, 1.2), color: ev.kind === 'crystal' ? '#c6a3ff' : ev.kind === 'mushroom' ? '#e0567a' : biome.ground.soil, size: rand(6, 13) }));
      break;
    default:
      break;
  }
}

export function updateEffects(fx, dt) {
  fx.shake = Math.max(0, fx.shake - dt * 36);
  fx.flash = Math.max(0, fx.flash - dt * 1.6);
  for (const p of fx.parts) {
    p.t += dt;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
  fx.parts = fx.parts.filter((p) => p.t < p.life);
}

export function drawEffects(ctx, fx, t) {
  for (const p of fx.parts) {
    const k = 1 - p.t / p.life;
    ctx.save();
    switch (p.type) {
      case 'puff':
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, p.size * k);
        ctx.fill();
        break;
      case 'smoke':
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, p.size * (1.6 - k));
        ctx.fill();
        break;
      case 'spark':
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, p.size * (0.4 + 0.6 * k));
        ctx.fill();
        break;
      case 'debris':
        ctx.globalAlpha = Math.min(1, k * 2.5);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        poly(ctx, [[-p.size / 2, -p.size / 3], [p.size / 3, -p.size / 2], [p.size / 2, p.size / 3], [-p.size / 4, p.size / 2]]);
        inked(ctx, p.color, 1.6);
        break;
      case 'coin':
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.translate(p.x, p.y);
        ctx.scale(Math.abs(Math.cos(p.rot * 2)) + 0.15, 1);
        circle(ctx, 0, 0, p.size);
        inked(ctx, '#ffd23f', 1.8, '#8a5a12');
        break;
      case 'plus':
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 6, p.y - p.size, p.size / 3, p.size * 2);
        ctx.fillRect(p.x - p.size, p.y - p.size / 6, p.size * 2, p.size / 3);
        break;
      case 'flash': {
        const r = p.size * (0.5 + (1 - k) * 0.6);
        const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
        g.addColorStop(0, `rgba(255,255,255,${k})`);
        g.addColorStop(0.45, rgba(p.color, k * 0.85));
        g.addColorStop(1, rgba(p.color, 0));
        ctx.fillStyle = g;
        circle(ctx, p.x, p.y, r);
        ctx.fill();
        break;
      }
      case 'ring':
        ctx.globalAlpha = k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 + 6 * k;
        circle(ctx, p.x, p.y, p.size * (1.05 - k * 0.7));
        ctx.stroke();
        break;
      case 'bolt': {
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.lineJoin = 'round';
        for (const [w, color] of [[16, 'rgba(150,130,255,0.45)'], [7, p.color], [2.5, '#ffffff']]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          ctx.beginPath();
          p.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.stroke();
        }
        break;
      }
      case 'ghost':
        ctx.globalAlpha = k * 0.85;
        ctx.translate(p.x + Math.sin(p.t * 6) * 7, p.y);
        ctx.beginPath();
        ctx.arc(0, 0, p.size, Math.PI, 0);
        ctx.lineTo(p.size, p.size * 1.3);
        for (let i = 2; i >= -2; i--) ctx.lineTo(i * p.size * 0.42, p.size * (i % 2 ? 0.8 : 1.3));
        ctx.closePath();
        inked(ctx, '#eef6ff', 2);
        ctx.fillStyle = INK;
        for (const dx of [-4.5, 4.5]) {
          circle(ctx, dx, -1, 2.4);
          ctx.fill();
        }
        break;
      case 'say':
        speechBubble(ctx, p.x, p.y, p.text, Math.min(1, k * 4));
        break;
      case 'text':
        ctx.globalAlpha = Math.min(1, k * 2.2);
        ctx.font = `900 ${p.size}px "Trebuchet MS", system-ui`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = INK;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        break;
      default:
        break;
    }
    ctx.restore();
  }
}

export { star, flame };
