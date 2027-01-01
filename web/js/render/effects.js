// Particles and one-off visuals spawned from battle events.
import { PERK_BY_ID } from '../core/data/perks.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { CELL_W, CELL_H } from '../core/config.js';
import { cellRect, toWorld, mountPos } from '../core/castle.js';
import { heightAt } from '../core/terrain.js';
import { PIECES } from '../core/walls.js';
import { FIELDS } from '../core/data/fields.js';
import { circle, inked, rgba, star, flame, INK, poly } from './draw.js';
import { TRAIL_COLORS } from './worldart.js';
import { wallColor } from './castleart.js';
import { speechBubble } from './life.js';
import { gearActs } from './gearart.js';
import { quip } from './quips.js';

const MAX_PARTICLES = 700;
const PALETTES = {
  puffer: ['#fff0b0', '#ffcc4d', '#bfe9ff'],
  anchor: ['#dfe8f5', '#8fa6c8', '#ffffff'],
  bats: ['#ff8aa8', '#8a5cc8', '#ffd0dc'],
  phantom: ['#d8fff0', '#7fe8c0', '#ffffff'],
  chain: ['#fff6a8', '#4fd0e8', '#ffffff'],
  bubble: ['#d8f4ff', '#8fd0ff', '#ffc2e4'],
  spore: ['#d2ff8a', '#a266d8', '#f0e0ff'],
  vortex: ['#e0ccff', '#8a5cf0', '#3a2470'],
  hopper: ['#ffd23f', '#ff9a2a', '#8fe07a'],
  acorn: ['#ffe0a0', '#ff8a2a', '#9a5a2a'],
};
const rand = (a, b) => a + Math.random() * (b - a);

export function createEffects() {
  return { parts: [], shake: 0, flash: 0, masks: new WeakMap() };
}

const MAX_CHUNKS_A_FRAME = 64;

/** Every piece of wall that has just been knocked out flies off as a block of its own. */
export function shed(fx, state) {
  let room = MAX_CHUNKS_A_FRAME;
  for (const { castle } of state.sides) {
    for (const cell of castle.cells) {
      const before = fx.masks.get(cell);
      fx.masks.set(cell, cell.broken);
      const fresh = before === undefined ? 0 : cell.broken & ~before;
      if (!fresh) continue;
      const rect = cellRect(castle, cell);
      for (let k = 0; k < PIECES * PIECES && room > 0; k++) {
        if (!(fresh >> k & 1)) continue;
        room--;
        const dx = (k % PIECES) + 0.5 - PIECES / 2;
        const dy = Math.floor(k / PIECES) + 0.5 - PIECES / 2;
        const at = toWorld(castle, rect.x0 + ((k % PIECES) + 0.5) * (CELL_W / PIECES), rect.y0 + (Math.floor(k / PIECES) + 0.5) * (CELL_H / PIECES));
        add(fx, {
          type: 'chunk', x: at.x, y: at.y, vx: dx * rand(40, 95) + rand(-45, 45), vy: dy * 40 - rand(40, 230),
          g: 900, vr: rand(-9, 9), life: rand(1.1, 2), size: rand(9, 14), color: wallColor(cell.wall),
          floor: heightAt(state.h, at.x + rand(-40, 40)) - 3,
        });
      }
    }
  }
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

/** A rocket bursting in the sky, for the winners. */
export function firework(fx, x, y, colors) {
  add(fx, { type: 'flash', x, y, life: 0.3, size: 44, color: colors[0] });
  add(fx, { type: 'ring', x, y, life: 0.45, size: 86, color: colors[0] });
  burst(fx, 40, x, y, (a) => {
    const speed = rand(90, 320);
    return {
      type: 'spark', vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 40, g: 200,
      life: rand(0.8, 1.6), size: rand(2.5, 5.5), color: colors[Math.floor(rand(0, colors.length))],
    };
  });
}

/** More of a beaten keep comes apart: for show, its rooms are not touched. */
export function wreck(fx, state, side) {
  const { castle } = state.sides[side];
  const rooms = castle.cells.filter((cell) => !cell.void);
  if (!rooms.length) return;
  const cell = rooms[Math.floor(Math.random() * rooms.length)];
  const rect = cellRect(castle, cell);
  const at = toWorld(castle, rect.x0 + CELL_W / 2, rect.y0 + CELL_H / 2);
  add(fx, { type: 'flash', x: at.x, y: at.y, life: 0.24, size: rand(30, 52), color: '#ffc46b' });
  burst(fx, 6, at.x, at.y, () => ({
    type: 'smoke', x: at.x + rand(-24, 24), y: at.y + rand(-18, 18), vx: rand(-45, 45), vy: rand(-55, 5),
    life: rand(0.8, 1.7), size: rand(12, 24), color: 'rgba(150,130,125,0.55)',
  }));
  burst(fx, 5, at.x, at.y, () => ({
    type: 'chunk', vx: rand(-130, 130), vy: rand(-300, -60), g: 900, vr: rand(-9, 9), life: rand(1.2, 2.2), size: rand(8, 13),
    color: wallColor(cell.wall), floor: heightAt(state.h, at.x + rand(-60, 60)) - 3,
  }));
  fx.shake = Math.max(fx.shake, 9);
}

export function trail(fx, p) {
  if (p.kind === 'beam' || p.kind === 'bee' || p.burrow || p.climb || p.hold > 0) return;
  add(fx, {
    type: 'puff', x: p.x, y: p.y, life: 0.42,
    size: (p.kind === 'pixie' ? 2.5 : 4.5) * p.size, color: TRAIL_COLORS[p.kind] || TRAIL_COLORS.ball,
  });
  if (p.kind === 'pixie' && Math.random() < 0.5) {
    add(fx, { type: 'spark', x: p.x, y: p.y, vx: rand(-25, 25), vy: rand(-10, 45), life: 0.6, color: ['#ff9bd2', '#ffe066', '#9fe8ff'][p.id % 3], size: 3 });
  }
  if (p.burn > 0 && p.kind !== 'fire' && Math.random() < 0.6) {
    add(fx, { type: 'spark', x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-40, 10), life: 0.35, color: '#ff8a2a', size: 3 });
  }
}

/** The gear under a keep that stirs at what just happened, besides what says so itself. */
function stirGear(ev, state) {
  if (ev.type === 'fire') gearActs(state.sides[ev.side]?.castle, 'powder');
  else if (ev.type === 'turn') gearActs(state.sides[ev.side]?.castle, 'watchtower');
  else if (ev.type === 'damage') gearActs(state.sides[1 - ev.side]?.castle, 'drums'); // fury grows with harm done
  else if (ev.type === 'ward' || ev.type === 'gargoyle') gearActs(state.sides[ev.side]?.castle, ev.type);
}

export function handleEvent(fx, ev, state) {
  const biome = BIOME_BY_ID[state.biomeId];
  stirGear(ev, state);
  switch (ev.type) {
    case 'collapse': {
      let top = Infinity;
      for (const room of ev.rooms) {
        top = Math.min(top, room.y);
        burst(fx, 9, room.x, room.y, () => ({
          type: 'smoke', x: room.x + rand(-28, 28), y: room.y + rand(-20, 24), vx: rand(-45, 45), vy: rand(-20, 45),
          life: rand(0.9, 1.9), size: rand(12, 26), color: 'rgba(196,178,160,0.6)',
        }));
      }
      const castle = state.sides[ev.side].castle;
      burst(fx, 22, castle.x, castle.y, () => ({
        type: 'smoke', x: castle.x + rand(-110, 110), y: castle.y - rand(0, 30), vx: rand(-90, 90), vy: rand(-45, 0),
        life: rand(1, 2.2), size: rand(14, 30), color: 'rgba(170,150,135,0.55)',
      }));
      floatText(fx, castle.x, top - 92, 'CAVE IN!', '#ffb13d', 40);
      fx.shake = Math.max(fx.shake, 26);
      break;
    }
    case 'explosion': {
      const r = ev.radius;
      const palette = ev.kind === 'frost' ? ['#dff6ff', '#8fd8ff', '#ffffff']
        : ev.kind === 'acid' ? ['#c9ff6a', '#7ac62b', '#eaffc4']
          : ev.kind === 'arrow' ? ['#fff4d6', '#e8a860', '#ffffff']
          : ev.kind === 'bloom' ? ['#8fe07a', '#ffe066', '#ffffff']
            : ev.kind === 'storm' ? ['#b9a8ff', '#fff6a8', '#ffffff']
              : ev.kind === 'roller' ? ['#ffffff', '#cfeeff', '#9fd6ff']
              : ev.kind === 'hive' ? ['#ffd65a', '#f2a018', '#fff2b0']
              : ev.kind === 'pinball' || ev.kind === 'star' ? ['#fff2a8', '#c9a8ff', '#ffffff']
              : ev.kind === 'gust' ? ['#ffffff', '#d8efff', '#ffffff']
                : PALETTES[ev.kind] || ['#ffd23f', '#ff8a2a', '#ff4d2a'];
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.26, size: r * 1.35, color: palette[0] });
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.34, size: r, color: palette[1] });
      if (r > 34) add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.52, size: r * 1.6, color: palette[2] });
      burst(fx, Math.min(48, 10 + r / 2.3), ev.x, ev.y, (a) => ({
        type: 'spark', vx: Math.cos(a) * rand(70, r * 5.2), vy: Math.sin(a) * rand(70, r * 5.2) - 50,
        g: 440, life: rand(0.25, 0.75), color: palette[Math.floor(rand(0, 3))], size: rand(2.5, 6.5),
      }));
      if (r > 70) fx.flash = Math.max(fx.flash, 0.14);
      if (ev.kind !== 'pixie') {
        burst(fx, Math.min(16, r / 6), ev.x, ev.y, (a) => ({
          type: 'smoke', x: ev.x + Math.cos(a) * rand(0, r * 0.5), y: ev.y + Math.sin(a) * rand(0, r * 0.4),
          vx: Math.cos(a) * 24, vy: rand(-55, -10), life: rand(0.6, 1.3), size: rand(r * 0.14, r * 0.3),
          color: ev.kind === 'frost' ? 'rgba(220,240,255,0.55)' : 'rgba(70,60,70,0.45)',
        }));
      }
      fx.shake = Math.max(fx.shake, Math.min(22, r / 4.4));
      break;
    }
    case 'terrain': {
      burst(fx, 14, ev.x, ev.y, () => ({
        type: 'debris', vx: rand(-150, 150), vy: rand(-320, -80), g: 800, life: rand(0.5, 1.1),
        color: Math.random() < 0.4 ? biome.ground.top : biome.ground.soil, size: rand(4, 9),
      }));
      break;
    }
    case 'sear': {
      // Sparks and molten drips fly from wherever the beam is biting.
      if (ev.on === 'air') break;
      const stone = ev.on === 'ground' ? biome.ground.soil : '#6a4a3a';
      burst(fx, 5, ev.x, ev.y, (a) => ({
        type: 'spark', vx: Math.cos(a) * rand(70, 290), vy: Math.sin(a) * rand(70, 290) - 70,
        g: 620, life: rand(0.18, 0.5), color: ['#fff3c0', '#ffc23f', '#ff6a2a'][Math.floor(rand(0, 3))], size: rand(2, 4.6),
      }));
      if (ev.on !== 'ward' && ev.on !== 'hero' && Math.random() < 0.7) {
        add(fx, { type: 'debris', x: ev.x, y: ev.y, vx: rand(-190, 190), vy: rand(-280, -20), g: 900, life: rand(0.5, 1), color: stone, size: rand(4, 9) });
      }
      if (Math.random() < 0.5) {
        add(fx, { type: 'smoke', x: ev.x, y: ev.y, vx: rand(-25, 25), vy: rand(-80, -30), life: rand(0.6, 1.2), size: rand(6, 13), color: 'rgba(60,50,55,0.4)' });
      }
      fx.shake = Math.max(fx.shake, 4.5);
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
      // Scratches go unnumbered, so that a grinding vortex does not bury the keep in small print.
      if (ev.target !== 'hero' && ev.amount < 8) break;
      floatText(fx, ev.x, ev.y, String(ev.amount), ev.target === 'hero' ? '#ff6a5a' : '#ffffff', ev.target === 'hero' ? 27 : 19);
      if (ev.target === 'hero') say(fx, ev.hero, 'hurt', ev.x, ev.y, 0.6);
      break;
    case 'death':
      add(fx, { type: 'ghost', x: ev.x, y: ev.y, vy: -42, life: 1.8, size: 13 });
      say(fx, ev.hero, 'down', ev.x, ev.y - 40, 1);
      break;
    case 'fire':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.18, size: ev.fury ? 70 : 40, color: ev.fury ? '#ffe066' : '#ffc27a' });
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.24, size: ev.fury ? 62 : 36, color: '#ffffff' });
      fx.shake = Math.max(fx.shake, ev.fury ? 12 : 6);
      burst(fx, 9, ev.x, ev.y, () => ({
        type: 'smoke', vx: rand(-50, 50), vy: rand(-60, 10), life: rand(0.35, 0.7), size: rand(6, 12), color: 'rgba(240,240,245,0.5)',
      }));
      if (ev.fury) floatText(fx, ev.x, ev.y - 50, 'ROYAL FURY!', '#ffe066', 32);
      else say(fx, ev.hero, 'fire', ev.x, ev.y - 10, 0.55);
      break;
    case 'ring': {
      const def = FIELDS[ev.ring];
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.45, size: 84, color: def.color });
      floatText(fx, ev.x, ev.y - 30, def.all ? `${def.label} ALL` : def.label, def.color, 28);
      break;
    }
    case 'sever':
      floatText(fx, ev.x, ev.y - 40, 'Cut through!', '#fff1b8', 24);
      break;
    case 'sigil':
    case 'claim': {
      const def = FIELDS[ev.ring];
      floatText(fx, ev.x, ev.y - 105, ev.type === 'claim' ? `${def.label} ring raised!` : `${def.label} sigil, this turn only!`, def.color, 26);
      burst(fx, 18, ev.x, ev.y - 30, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(30, 160), vy: Math.sin(a) * rand(30, 160) - 60, g: 260, life: rand(0.5, 1), color: def.color, size: rand(3, 6) }));
      break;
    }
    case 'swarm':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.4, size: 52, color: '#ffd65a' });
      break;
    case 'sting':
      burst(fx, 6, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(40, 130), vy: Math.sin(a) * rand(40, 130), g: 300, life: rand(0.2, 0.4), color: '#ffd65a', size: rand(2, 3.5) }));
      break;
    case 'ricochet':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.5, size: 60, color: '#fff2a8' });
      floatText(fx, ev.x, ev.y - 34, 'Boing!', '#fff2a8', 24);
      break;
    case 'crush':
      burst(fx, 12, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-130, 130), vy: rand(-60, 190), g: 700, life: rand(0.4, 0.9), color: biome.ground.deep, size: rand(4, 8) }));
      floatText(fx, ev.x, ev.y, 'CRUNCH!', '#dfe8f5', 26);
      fx.shake = Math.max(fx.shake, 10);
      break;
    case 'crackers':
      burst(fx, 18, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(60, 210), vy: Math.sin(a) * rand(60, 210) - 80, g: 420, life: rand(0.3, 0.7), color: ['#ffe36e', '#ff6a8a', '#7fd0ff'][Math.floor(rand(0, 3))], size: rand(2.4, 4.4) }));
      break;
    case 'rise':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.35, size: 70, color: '#ffb13d' });
      floatText(fx, ev.x, ev.y - 60, 'Reborn!', '#ffcf5a', 28);
      break;
    case 'drip':
      burst(fx, 10, ev.x, ev.y, () => ({ type: 'spark', vx: rand(-70, 70), vy: rand(-90, 30), g: 520, life: rand(0.3, 0.7), color: Math.random() < 0.5 ? '#c9ff6a' : '#7ac62b', size: rand(2.4, 4.6) }));
      break;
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
    case 'perkdown':
      floatText(fx, ev.x, ev.y - 26, `${PERK_BY_ID[ev.id].name} destroyed!`, '#ff8a7a', 24);
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.3, size: 40, color: '#ffb13d' });
      burst(fx, 16, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-140, 140), vy: rand(-240, -40), g: 800, life: rand(0.5, 1.1), color: '#8a5a34', size: rand(4, 9) }));
      fx.shake = Math.max(fx.shake, 10);
      break;
    case 'gearready': {
      const { castle } = state.sides[ev.side];
      const mount = castle.mounts.find((m) => m.id === ev.id);
      if (mount) floatText(fx, mountPos(castle, mount).x, mountPos(castle, mount).y - 30, 'Loaded', '#9fe3ff', 18);
      break;
    }
    case 'gear':
      gearActs(state.sides[ev.side].castle, ev.id);
      break;
    case 'gearwork': {
      gearActs(state.sides[ev.side].castle, ev.id);
      if (ev.id !== 'sapper') break;
      // The mole can be followed by the earth it throws up on its way across.
      const steps = 16;
      for (let i = 1; i <= steps; i++) {
        const x = ev.x + (ev.to.x - ev.x) * (i / steps);
        const y = heightAt(state.h, x);
        for (let n = 0; n < 4; n++) {
          add(fx, {
            type: 'debris', x, y, vx: rand(-45, 45), vy: rand(-190, -60), g: 700, t: -(i / steps) * 0.85,
            life: rand(0.4, 0.7), color: biome.ground.soil, size: rand(4, 8),
          });
        }
      }
      floatText(fx, ev.to.x, ev.to.y - 70, 'Undermined!', '#ffc06a', 30);
      break;
    }
    case 'lucky':
      gearActs(state.sides[ev.side].castle, 'horseshoe');
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.6, size: 62, color: '#ffd23f' });
      floatText(fx, ev.x, ev.y - 44, 'LUCKY!', '#ffe066', 32);
      break;
    case 'gearshot':
      gearActs(state.sides[ev.side].castle, ev.id);
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.22, size: ev.id === 'mortar' ? 46 : 28, color: '#ffe9b0' });
      burst(fx, ev.id === 'mortar' ? 12 : 4, ev.x, ev.y, () => ({ type: 'smoke', vx: rand(-40, 40), vy: rand(-60, -5), life: rand(0.4, 0.8), size: rand(5, 11), color: 'rgba(225,220,230,0.55)' }));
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
    case 'absorb':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.3, size: 34, color: '#d8f4ff' });
      break;
    case 'shield':
      for (const room of ev.rooms) add(fx, { type: 'ring', x: room.x, y: room.y, life: 0.55, size: 46, color: '#bfe8ff' });
      floatText(fx, ev.x, ev.y - 40, ev.rooms.length ? 'SHIELDED!' : 'Pop!', '#bfe8ff', 28);
      break;
    case 'flare':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.5, size: 90, color: '#ffe9a8' });
      floatText(fx, ev.x, ev.y - 60, 'METEOR SHOWER!', '#ffcf5a', 30);
      break;
    case 'vortex':
      add(fx, { type: 'vortex', x: ev.x, y: ev.y, life: ev.life, size: ev.radius });
      break;
    case 'boo':
      floatText(fx, ev.x, ev.y - 30, 'Boo!', '#d8fff0', 26);
      burst(fx, 10, ev.x, ev.y, (a) => ({ type: 'smoke', vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: rand(0.4, 0.8), size: rand(7, 13), color: 'rgba(200,255,235,0.5)' }));
      break;
    case 'spikes':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.3, size: 66, color: '#fff0b0' });
      floatText(fx, ev.x, ev.y - 34, 'POP!', '#ffd65a', 28);
      break;
    case 'poke':
      burst(fx, 4, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(30, 100), vy: Math.sin(a) * rand(30, 100), g: 300, life: rand(0.18, 0.35), color: '#fff0b0', size: rand(1.8, 3) }));
      break;
    case 'stuck':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.4, size: 40, color: '#ff8a5a' });
      floatText(fx, ev.x, ev.y - 30, 'Tick… tick…', '#ffd0a8', 22);
      break;
    case 'spore':
      burst(fx, 14, ev.x, ev.y, (a) => ({
        type: 'smoke', x: ev.x + Math.cos(a) * rand(0, ev.radius * 0.7), y: ev.y + Math.sin(a) * rand(0, ev.radius * 0.5),
        vx: Math.cos(a) * 30, vy: rand(-30, 6), life: rand(0.7, 1.4), size: rand(10, 20), color: Math.random() < 0.5 ? 'rgba(170,110,215,0.4)' : 'rgba(170,235,100,0.4)',
      }));
      break;
    case 'yank':
      add(fx, { type: 'tether', x: 0, y: 0, from: ev.from, to: ev.to, life: 0.55 });
      floatText(fx, ev.to.x, ev.to.y - 44, 'HEAVE!', '#dfe8f5', 30);
      fx.shake = Math.max(fx.shake, 14);
      break;
    case 'drain':
      for (let i = 0; i < 8; i++) {
        add(fx, { type: 'mote', x: ev.from.x, y: ev.from.y, from: ev.from, to: ev.to, life: 0.55 + i * 0.05, lift: rand(-90, 90), size: rand(3, 5), color: i % 2 ? '#ff6a8a' : '#c96ae0' });
      }
      floatText(fx, ev.to.x, ev.to.y - 30, `+${ev.amount}`, '#ff9ab8', 22);
      break;
    case 'dig':
      add(fx, { type: 'debris', x: ev.x + rand(-6, 6), y: ev.y, vx: rand(-60, 60), vy: rand(-200, -70), g: 800, life: rand(0.35, 0.7), color: biome.ground.soil, size: rand(3, 7) });
      break;
    case 'erupt':
      burst(fx, 16, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-150, 150), vy: rand(-420, -90), g: 850, life: rand(0.5, 1.1), color: Math.random() < 0.5 ? biome.ground.soil : biome.ground.deep, size: rand(4, 10) }));
      fx.shake = Math.max(fx.shake, 9);
      break;
    case 'sawcut':
      burst(fx, 12, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(60, 260), vy: Math.sin(a) * rand(60, 260) - 60, g: 600, life: rand(0.2, 0.5), color: ['#fff3c0', '#ffc23f', '#d9a066'][Math.floor(rand(0, 3))], size: rand(2, 4.4) }));
      fx.shake = Math.max(fx.shake, 7);
      break;
    case 'arc': {
      const points = [[ev.from.x, ev.from.y]];
      for (let i = 1; i < 5; i++) {
        const k = i / 5;
        points.push([ev.from.x + (ev.to.x - ev.from.x) * k + rand(-16, 16), ev.from.y + (ev.to.y - ev.from.y) * k + rand(-16, 16)]);
      }
      points.push([ev.to.x, ev.to.y]);
      add(fx, { type: 'bolt', x: 0, y: 0, points, life: 0.3, color: '#fff6a8' });
      add(fx, { type: 'flash', x: ev.to.x, y: ev.to.y, life: 0.22, size: 30, color: '#fff6a8' });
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
    if (p.t < 0) continue; // not yet thrown up
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    // Blocks of masonry hit the ground, hop once or twice and lie where they land.
    if (p.floor !== undefined && p.y > p.floor && p.vy > 0) {
      p.y = p.floor;
      p.vx *= 0.55;
      p.vr *= 0.4;
      p.vy = p.vy > 130 ? -p.vy * 0.3 : 0;
      if (!p.vy) p.g = p.vx = p.vr = 0;
    }
  }
  fx.parts = fx.parts.filter((p) => p.t < p.life);
}

export function drawEffects(ctx, fx, t) {
  for (const p of fx.parts) {
    if (p.t < 0) continue;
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
      case 'chunk':
        ctx.globalAlpha = Math.min(1, k * 4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        poly(ctx, [[-p.size / 2, -p.size / 2.4], [p.size / 2.2, -p.size / 2], [p.size / 2, p.size / 2.6], [-p.size / 2.3, p.size / 2]]);
        inked(ctx, p.color, 1.8);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(-p.size / 3, -p.size / 3, p.size / 1.8, p.size / 6);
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
      case 'vortex': {
        // Opens, turns, and shuts.
        const open = Math.min(1, p.t / 0.18, (p.life - p.t) / 0.14);
        if (open <= 0) break;
        ctx.translate(p.x, p.y);
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, p.size * open);
        g.addColorStop(0, 'rgba(15,4,35,0.96)');
        g.addColorStop(0.4, 'rgba(90,45,170,0.7)');
        g.addColorStop(1, 'rgba(150,100,255,0)');
        ctx.fillStyle = g;
        circle(ctx, 0, 0, p.size * open);
        ctx.fill();
        ctx.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const at = p.t * (5 + (i % 3)) + i * 0.9;
          ctx.strokeStyle = i % 2 ? 'rgba(225,205,255,0.85)' : 'rgba(150,110,255,0.8)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * open * (0.28 + (i % 4) * 0.19), at, at + 1.5);
          ctx.stroke();
        }
        break;
      }
      case 'tether': {
        ctx.globalAlpha = Math.min(1, k * 2);
        const links = 16;
        for (let i = 0; i <= links; i++) {
          const q = i / links;
          circle(ctx, p.from.x + (p.to.x - p.from.x) * q, p.from.y + (p.to.y - p.from.y) * q + Math.sin(q * Math.PI) * 40 * k, 5);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.strokeStyle = '#c3ccd8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        break;
      }
      case 'mote': {
        const q = Math.min(1, p.t / p.life);
        ctx.globalAlpha = Math.min(1, k * 3);
        ctx.fillStyle = p.color;
        circle(ctx, p.from.x + (p.to.x - p.from.x) * q, p.from.y + (p.to.y - p.from.y) * q + Math.sin(q * Math.PI) * p.lift, p.size);
        ctx.fill();
        break;
      }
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
