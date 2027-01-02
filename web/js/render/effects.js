// Particles and one-off visuals spawned from battle events.
import { PERK_BY_ID } from '../core/data/perks.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { CELL_W, CELL_H } from '../core/config.js';
import { cellRect, toWorld, mountPos } from '../core/castle.js';
import { heightAt } from '../core/terrain.js';
import { PIECES_X, PIECES_Y, PIECE_COUNT } from '../core/walls.js';
import { FIELDS } from '../core/data/fields.js';
import { circle, inked, rgba, star, flame, INK, poly } from './draw.js';
import { TRAIL_COLORS } from './worldart.js';
import { wallColor, wallPicture, roofPicture, roofsOf, ROOF_W, ROOF_H, ROOF_BELOW } from './castleart.js';
import { speechBubble } from './life.js';
import { gearActs } from './gearart.js';
import { quip } from './quips.js';

const MAX_PARTICLES = 900;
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
const NO_TRAIL = new Set(['thorn', 'ant', 'galleon', 'latch', 'maw', 'twister', 'reel']);
const rand = (a, b) => a + Math.random() * (b - a);

export function createEffects() {
  // `masks` and `roofs` remember how each keep looked a frame ago; `late` holds back what is about to fall.
  return { parts: [], shake: 0, flash: 0, lifts: [0, 0], masks: new WeakMap(), roofs: new WeakMap(), late: new WeakMap() };
}

const MAX_CHUNKS_A_FRAME = 120;

/**
 * A bit of a wall come loose, cut from the wall's own picture so that it keeps the look
 * of where it was. It hangs where it is until `t` comes up to zero.
 */
function masonry(fx, castle, wall, pieces, lx, ly, at, color, motion) {
  if (!wall) return add(fx, { type: 'chunk', x: at.x, y: at.y, g: 900, size: 10, color, life: 1.4, ...motion });
  const quads = pieces.map(([i, j]) => [wall.at(i, j), wall.at(i + 1, j), wall.at(i + 1, j + 1), wall.at(i, j + 1)].map(([x, y]) => [x - lx, y - ly]));
  add(fx, {
    type: 'masonry', x: at.x, y: at.y, g: 900, rot: 0, tilt: castle.tilt, color, life: rand(1.1, 1.8),
    image: wall.image, ix: -lx, iy: -ly, iw: CELL_W, ih: CELL_H, quads, ...motion,
  });
}

/** The roof of a column that no longer carries it goes tumbling off. */
function throwRoof(fx, state, castle, col, { cell, level }) {
  const image = roofPicture(castle, col, level);
  if (!image) return;
  const rect = cellRect(castle, cell);
  const at = toWorld(castle, rect.x0 + CELL_W / 2, rect.y0 + ROOF_BELOW - ROOF_H / 2);
  const out = Math.sign(rect.x0 + CELL_W / 2) || (Math.random() < 0.5 ? -1 : 1);
  add(fx, {
    type: 'masonry', x: at.x, y: at.y, g: 800, rot: 0, tilt: castle.tilt, color: wallColor(level), life: rand(1.8, 2.4),
    image, ix: -ROOF_W / 2, iy: -ROOF_H / 2, iw: ROOF_W, ih: ROOF_H, quads: null, slab: true,
    t: -(fx.late.get(cell) || 0), vx: out * rand(50, 130), vy: -rand(120, 240), vr: out * rand(1.5, 4),
    floor: heightAt(state.h, at.x + out * rand(40, 130)) - 16,
  });
}

/**
 * Takes note of what each keep has just lost: every piece of wall knocked out comes
 * away by itself, outward from the blow, and a roof with nothing under it flies off.
 */
export function shed(fx, state) {
  let room = MAX_CHUNKS_A_FRAME;
  for (const { castle } of state.sides) {
    const roofs = roofsOf(castle);
    fx.roofs.get(castle)?.forEach((roof, col) => {
      if (roof && !roofs[col]) throwRoof(fx, state, castle, col, roof);
    });
    fx.roofs.set(castle, roofs);

    castle.cells.forEach((cell, index) => {
      const before = fx.masks.get(cell);
      fx.masks.set(cell, cell.broken);
      const fresh = before === undefined ? 0 : cell.broken & ~before;
      if (!fresh) return;
      const wall = wallPicture(castle, cell.wall, index);
      const rect = cellRect(castle, cell);
      // Outward from where the wall was struck, the nearest pieces first.
      const [sx, sy] = cell.scars?.at(-1) || [CELL_W / 2, CELL_H / 2];
      for (let k = 0; k < PIECE_COUNT && room > 0; k++) {
        if (!(fresh >> k & 1)) continue;
        room--;
        const i = k % PIECES_X;
        const j = Math.floor(k / PIECES_X);
        const lx = (i + 0.5) * (CELL_W / PIECES_X);
        const ly = (j + 0.5) * (CELL_H / PIECES_Y);
        const away = Math.hypot(lx - sx, ly - sy) || 1;
        const kick = Math.max(0.15, 1 - away / 55); // the nearer the blow, the harder thrown
        const at = toWorld(castle, rect.x0 + lx, rect.y0 + ly);
        masonry(fx, castle, wall, [[i, j]], lx, ly, at, wallColor(cell.wall), {
          t: -Math.min(0.22, away * 0.0038 + rand(0, 0.03)),
          vx: ((lx - sx) / away) * rand(60, 170) * kick + rand(-22, 22),
          vy: ((ly - sy) / away) * 60 * kick - rand(10, 70) - 140 * kick,
          vr: rand(-8, 8), floor: heightAt(state.h, at.x + rand(-40, 40)) - 3,
        });
      }
    });
  }
}

// A falling room comes apart in six blocks: which pieces go into each.
const BLOCKS = [[0, 2, 0, 2], [2, 4, 0, 2], [4, 6, 0, 2], [0, 2, 2, 5], [2, 4, 2, 5], [4, 6, 2, 5]];

/** A room whose walls are coming down: it shudders, then slumps away block by block. */
function topple(fx, state, castle, fallen, wait) {
  const wall = wallPicture(castle, fallen.wall, fallen.index);
  const rect = cellRect(castle, castle.cells[fallen.index]);
  const out = Math.sign(rect.x0 + CELL_W / 2) || (Math.random() < 0.5 ? -1 : 1); // spilling away from the middle
  for (const [i0, i1, j0, j1] of BLOCKS) {
    const pieces = [];
    for (let i = i0; i < i1; i++) {
      for (let j = j0; j < j1; j++) if (!(fallen.broken >> (j * PIECES_X + i) & 1)) pieces.push([i, j]);
    }
    if (!pieces.length) continue;
    const lx = ((i0 + i1) / 2) * (CELL_W / PIECES_X);
    const ly = ((j0 + j1) / 2) * (CELL_H / PIECES_Y);
    const at = toWorld(castle, rect.x0 + lx, rect.y0 + ly);
    masonry(fx, castle, wall, pieces, lx, ly, at, wallColor(fallen.wall), {
      t: -(wait + (j0 ? 0 : 0.07) + rand(0, 0.05)), life: rand(1.6, 2.4), slab: true,
      vx: out * rand(15, 85) + rand(-25, 25), vy: -rand(0, 80), vr: out * rand(0.4, 3.2),
      floor: heightAt(state.h, at.x + out * rand(0, 60)) - 7,
    });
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
  if (p.kind === 'beam' || p.kind === 'bee' || p.burrow || p.hold > 0) return;
  if (p.climb) {
    // Sawdust off what it is grinding through: none while it is in the air between towers.
    if (p.climb.hop) return;
    const away = p.climb.edge ? 1 : -1;
    add(fx, { type: 'spark', x: p.x, y: p.y, vx: away * rand(30, 150), vy: rand(-40, 90), g: 340, life: rand(0.25, 0.55), color: '#f0c77a', size: rand(2, 3.6) });
    return;
  }
  // What walks, grows or hangs about leaves no smoke behind it.
  if (NO_TRAIL.has(p.kind) || p.hovering || p.resting) return;
  add(fx, {
    type: 'puff', x: p.x, y: p.y, life: 0.42,
    size: (p.kind === 'pixie' || p.kind === 'quill' ? 2.5 : 4.5) * p.size, color: TRAIL_COLORS[p.kind] || TRAIL_COLORS.ball,
  });
  if (p.kind === 'frostball' && Math.random() < 0.6) {
    add(fx, { type: 'spark', x: p.x, y: p.y + 6, vx: rand(-30, 30), vy: rand(-60, -10), g: 220, life: rand(0.35, 0.8), color: '#eafaff', size: rand(2.5, 4.5) });
  }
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
  else if (ev.type === 'intercepting') gearActs(state.sides[ev.side]?.castle, 'airdefence');
}

export function handleEvent(fx, ev, state) {
  const biome = BIOME_BY_ID[state.biomeId];
  stirGear(ev, state);
  switch (ev.type) {
    case 'collapse': {
      const castle = state.sides[ev.side].castle;
      const lowest = Math.min(...ev.rooms.map((room) => room.row));
      let top = Infinity;
      for (const room of ev.rooms) {
        top = Math.min(top, room.y);
        const cell = castle.cells[room.index];
        fx.masks.set(cell, cell.broken); // it comes down in blocks, not piece by piece
        // From the bottom up, each floor a moment after the one below it.
        const wait = 0.06 + (room.row - lowest) * 0.13;
        fx.late.set(cell, wait);
        topple(fx, state, castle, room, wait);
        burst(fx, 6, room.x, room.y, () => ({
          type: 'smoke', x: room.x + rand(-28, 28), y: room.y + rand(-10, 26), vx: rand(-40, 40), vy: rand(-20, 35),
          life: rand(0.9, 1.7), size: rand(11, 22), color: 'rgba(196,178,160,0.55)', t: -(wait + rand(0, 0.1)),
        }));
      }
      burst(fx, 18, castle.x, castle.y, () => ({
        type: 'smoke', x: castle.x + rand(-110, 110), y: castle.y - rand(0, 30), vx: rand(-90, 90), vy: rand(-45, 0),
        life: rand(1, 2.2), size: rand(14, 30), color: 'rgba(170,150,135,0.5)', t: -rand(0.25, 0.6),
      }));
      floatText(fx, castle.x, top - 92, 'CAVE IN!', '#ffb13d', 40);
      fx.shake = Math.max(fx.shake, 22);
      break;
    }
    case 'explosion': {
      const r = ev.radius;
      const palette = ev.kind === 'frost' ? ['#dff6ff', '#8fd8ff', '#ffffff']
        : ev.kind === 'acid' ? ['#c9ff6a', '#7ac62b', '#eaffc4']
          : ev.kind === 'arrow' ? ['#fff4d6', '#e8a860', '#ffffff']
          : ev.kind === 'quill' ? ['#fff1d6', '#c9a57c', '#ffffff']
          : ev.kind === 'bloom' ? ['#8fe07a', '#ffe066', '#ffffff']
          : ev.kind === 'thorn' ? ['#b9e37a', '#3a7233', '#b0493c']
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
      if (ev.kind !== 'pixie' && ev.kind !== 'quill') {
        burst(fx, Math.min(16, r / 6), ev.x, ev.y, (a) => ({
          type: 'smoke', x: ev.x + Math.cos(a) * rand(0, r * 0.5), y: ev.y + Math.sin(a) * rand(0, r * 0.4),
          vx: Math.cos(a) * 24, vy: rand(-55, -10), life: rand(0.6, 1.3), size: rand(r * 0.14, r * 0.3),
          color: ev.kind === 'frost' ? 'rgba(220,240,255,0.55)' : ev.kind === 'thorn' ? 'rgba(90,130,60,0.4)' : 'rgba(70,60,70,0.45)',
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
      if (ev.on !== 'swatted' && ev.on !== 'hero' && Math.random() < 0.7) {
        add(fx, { type: 'debris', x: ev.x, y: ev.y, vx: rand(-190, 190), vy: rand(-280, -20), g: 900, life: rand(0.5, 1), color: stone, size: rand(4, 9) });
      }
      if (Math.random() < 0.5) {
        add(fx, { type: 'smoke', x: ev.x, y: ev.y, vx: rand(-25, 25), vy: rand(-80, -30), life: rand(0.6, 1.2), size: rand(6, 13), color: 'rgba(60,50,55,0.4)' });
      }
      fx.shake = Math.max(fx.shake, 4.5);
      break;
    }
    case 'breach':
      burst(fx, 8, ev.x, ev.y, () => ({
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
      // Said once, however many rooms the one shot goes through.
      if (!fx.parts.some((p) => p.type === 'text' && p.text === 'Cut through!' && p.t < 0.6)) floatText(fx, ev.x, ev.y - 40, 'Cut through!', '#fff1b8', 24);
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
      // It rings where it was struck, and throws off a few splinters of light.
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.3, size: 40, color: '#bfe8ff' });
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.45, size: 56, color: '#bfe8ff' });
      burst(fx, 12, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(60, 220), vy: Math.sin(a) * rand(60, 220) - 40, g: 260, life: rand(0.3, 0.7), color: '#dff4ff', size: rand(2.5, 4.5) }));
      floatText(fx, ev.x, ev.y - 18, 'BLOCKED', '#bfe8ff', 24);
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
      if (mount) floatText(fx, mountPos(castle, mount).x, mountPos(castle, mount).y - 30, ev.id === 'airdefence' ? 'Armed' : 'Loaded', '#9fe3ff', 18);
      break;
    }
    case 'intercepting':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.2, size: 26, color: '#ffd0c4' });
      burst(fx, 5, ev.x, ev.y, () => ({ type: 'smoke', vx: rand(-40, 40), vy: rand(-40, 10), life: rand(0.35, 0.7), size: rand(5, 10), color: 'rgba(225,220,230,0.55)' }));
      break;
    case 'intercept':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.24, size: 42, color: '#ffd0a0' });
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.32, size: 40, color: '#ffffff' });
      burst(fx, 14, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(60, 220), vy: Math.sin(a) * rand(60, 220), g: 380, life: rand(0.25, 0.6), color: ['#ffffff', '#ffd23f', '#ff6a4a'][Math.floor(rand(0, 3))], size: rand(2.5, 5) }));
      if (!fx.parts.some((p) => p.type === 'text' && p.text === 'Shot down!' && p.t < 0.5)) floatText(fx, ev.x, ev.y - 16, 'Shot down!', '#ffb8a8', 22);
      break;
    case 'fizzle':
      burst(fx, 3, ev.x, ev.y, () => ({ type: 'smoke', vx: rand(-20, 20), vy: rand(-20, 20), life: rand(0.3, 0.6), size: rand(4, 8), color: 'rgba(225,220,230,0.5)' }));
      break;
    case 'iced': {
      const { castle } = state.sides[ev.side];
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.35, size: 90, color: '#dff6ff' });
      add(fx, { type: 'ring', x: castle.x, y: castle.y - 20, life: 0.6, size: 150, color: '#bfe8ff' });
      burst(fx, 46, castle.x, castle.y, () => ({
        type: 'spark', x: castle.x + rand(-130, 130), y: castle.y - rand(0, 30), vx: rand(-40, 40), vy: rand(-190, -40),
        g: 260, life: rand(0.5, 1.2), color: rand(0, 1) < 0.5 ? '#ffffff' : '#a8e0ff', size: rand(3, 7), t: -rand(0, 0.25),
      }));
      floatText(fx, castle.x, castle.y - 120, 'ICED!', '#cdeeff', 38);
      fx.shake = Math.max(fx.shake, 14);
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
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.22, size: ev.id === 'mortar' || ev.id === 'frostcannon' ? 46 : 28, color: ev.id === 'frostcannon' ? '#dff6ff' : '#ffe9b0' });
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
    case 'vine':
      floatText(fx, ev.x, ev.y - 44, 'Take root!', '#b6f06a', 24);
      break;
    // ---- each hero's own trick ----
    case 'lit':
      for (const at of ev.points) {
        burst(fx, 5, at.x, at.y, () => ({ type: 'spark', x: at.x + rand(-22, 22), y: at.y + rand(-20, 20), vx: rand(-20, 20), vy: rand(-60, -10), g: 40, life: rand(0.6, 1.2), color: ['#ff9bd2', '#ffe066', '#9fe8ff'][Math.floor(rand(0, 3))], size: rand(2, 4) }));
      }
      // Said once for the whole volley, not once a mote.
      if (!fx.parts.some((p) => p.text === 'Faerie fire!')) floatText(fx, ev.x, ev.y - 40, 'Faerie fire!', '#ffb8e4', 22);
      break;
    case 'steal': {
      // One running total, rather than a label for every cracker.
      let total = fx.parts.find((p) => p.loot);
      if (!total) {
        floatText(fx, ev.x, ev.y - 34, '', '#ffd23f', 20);
        total = fx.parts.at(-1);
        total.loot = 0;
      }
      total.loot += ev.amount;
      total.text = `Nabbed ${total.loot} fury`;
      burst(fx, 8, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(60, 150), vy: Math.sin(a) * rand(60, 150) - 80, g: 420, life: rand(0.35, 0.7), color: '#ffd23f', size: rand(2.5, 4) }));
      break;
    }
    case 'flashover':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.4, size: 110, color: '#ffb13d' });
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.45, size: 120, color: '#ff6a2a' });
      floatText(fx, ev.x, ev.y - 50, 'Flashover!', '#ff9a3d', 28);
      fx.shake = Math.max(fx.shake, 14);
      break;
    case 'harden':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.5, size: 44, color: '#e8d3a0' });
      floatText(fx, ev.x, ev.y - 34, 'Built up!', '#e8d3a0', 22);
      break;
    case 'heave':
      fx.lifts[ev.side] = HEAVE_SECONDS;
      floatText(fx, ev.x, ev.y - 150, 'Heave ho!', '#dff3ff', 28);
      burst(fx, 24, ev.x, ev.y, () => ({ type: 'debris', x: ev.x + rand(-130, 130), vx: rand(-120, 120), vy: rand(-340, -80), g: 800, life: rand(0.5, 1.1), color: Math.random() < 0.5 ? '#ffffff' : biome.ground.soil, size: rand(5, 10) }));
      fx.shake = Math.max(fx.shake, 18);
      break;
    case 'venom':
      floatText(fx, ev.x, ev.y - 34, 'Poisoned!', '#b6f06a', 22);
      burst(fx, 8, ev.x, ev.y, () => ({ type: 'puff', x: ev.x + rand(-14, 14), y: ev.y + rand(-14, 14), vy: rand(-40, -10), life: rand(0.5, 1), size: rand(5, 10), color: 'rgba(140,220,70,0.65)' }));
      break;
    case 'puff':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.35, size: 40, color: '#ffe9a8' });
      floatText(fx, ev.x, ev.y - 34, 'Puff!', '#ffe9a8', 22);
      break;
    case 'pounce':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.3, size: 36, color: '#c9a8ff' });
      break;
    case 'flee':
      add(fx, { type: 'ring', x: ev.from.x, y: ev.from.y, life: 0.35, size: 30, color: '#d8efff' });
      for (let i = 1; i < 7; i++) add(fx, { type: 'puff', x: ev.from.x + ((ev.to.x - ev.from.x) * i) / 7, y: ev.from.y + ((ev.to.y - ev.from.y) * i) / 7, life: 0.5, size: 9, color: 'rgba(225,240,255,0.6)', t: -i * 0.03 });
      floatText(fx, ev.to.x, ev.to.y - 34, 'Eek!', '#d8efff', 22);
      break;
    case 'cloud':
      floatText(fx, ev.x, ev.y - 30, 'The storm stays…', '#c9bcff', 20);
      break;
    case 'fungus':
      burst(fx, 7, ev.x, ev.y, () => ({ type: 'puff', x: ev.x + rand(-22, 22), y: ev.y + rand(-16, 20), vy: rand(-34, -6), life: rand(0.5, 1.1), size: rand(4, 9), color: 'rgba(196,140,230,0.6)' }));
      break;
    case 'spotted':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.6, size: 40, color: '#fff2a8' });
      floatText(fx, ev.x, ev.y - 38, 'Spotted!', '#fff2a8', 20);
      break;
    case 'melt':
      burst(fx, 12, ev.x, ev.y, () => ({ type: 'spark', x: ev.x + rand(-22, 22), y: ev.y + rand(-22, 10), vx: rand(-15, 15), vy: rand(10, 90), g: 300, life: rand(0.35, 0.8), color: Math.random() < 0.5 ? '#ffd23f' : '#ff6a2a', size: rand(2.5, 5) }));
      floatText(fx, ev.x, ev.y - 30, 'Melted!', '#ffb13d', 20);
      break;
    case 'swallow':
      for (let i = 0; i < 3; i++) add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.35 + i * 0.12, size: 90 - i * 24, color: '#d9c4ff' });
      floatText(fx, ev.x, ev.y - 60, 'Swallowed!', '#d9c4ff', 26);
      break;
    case 'ashes':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.6, size: 90, color: '#ffb13d' });
      burst(fx, 26, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(40, 190), vy: Math.sin(a) * rand(40, 190) - 120, g: 120, life: rand(0.6, 1.3), color: ['#ffd23f', '#ff8a2a', '#ff4d2a'][Math.floor(rand(0, 3))], size: rand(2.5, 5.5) }));
      floatText(fx, ev.x, ev.y - 56, 'Risen from the ashes!', '#ffb13d', 26);
      break;
    case 'soap':
      floatText(fx, ev.x, ev.y - 34, 'Homeward!', '#d8f4ff', 20);
      break;
    case 'twist':
      burst(fx, 12, ev.x, ev.y, (a) => ({
        type: 'debris', vx: Math.cos(a) * rand(60, 190), vy: rand(-380, -120), g: 800, life: rand(0.5, 1.1),
        color: Math.random() < 0.5 ? '#b98a5a' : '#dfe8f5', size: rand(4, 9),
      }));
      break;
    case 'bore':
      burst(fx, 7, ev.x, ev.y, (a) => ({ type: 'spark', vx: Math.cos(a) * rand(50, 180), vy: Math.sin(a) * rand(50, 180), g: 500, life: rand(0.15, 0.4), color: '#ffc23f', size: rand(2, 4) }));
      fx.shake = Math.max(fx.shake, 5);
      break;
    case 'shatter':
      burst(fx, 14, ev.x, ev.y, (a) => ({ type: 'debris', vx: Math.cos(a) * rand(60, 210), vy: Math.sin(a) * rand(60, 210) - 90, g: 800, life: rand(0.35, 0.8), color: Math.random() < 0.5 ? '#cdf5ea' : '#7fd8c8', size: rand(3, 6) }));
      break;
    case 'antsout':
      floatText(fx, ev.x, ev.y - 40, 'Ants!', '#ff8a5a', 26);
      break;
    case 'summon':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.5, size: 90, color: '#8ff0d8' });
      for (let i = 0; i < 3; i++) add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.4 + i * 0.16, size: 50 + i * 26, color: '#bfffee' });
      floatText(fx, ev.x, ev.y - 70, 'All hands!', '#bfffee', 26);
      break;
    case 'broadside':
      add(fx, { type: 'flash', x: ev.x, y: ev.y, life: 0.2, size: 30, color: '#eafffa' });
      burst(fx, 8, ev.x, ev.y, () => ({ type: 'smoke', vx: rand(-60, 60), vy: rand(-20, 60), life: rand(0.5, 1), size: rand(8, 15), color: 'rgba(190,235,225,0.6)' }));
      fx.shake = Math.max(fx.shake, 8);
      break;
    case 'hover':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.4, size: 54, color: '#ffe9a8' });
      break;
    case 'lance':
      add(fx, { type: 'pillar', x: ev.x, y: ev.y0, bottom: ev.y1, life: 0.6, color: '#ffd45a' });
      add(fx, { type: 'flash', x: ev.x, y: ev.y1, life: 0.35, size: 60, color: '#ffe9a8' });
      burst(fx, 22, ev.x, ev.y1, () => ({ type: 'spark', vx: rand(-220, 220), vy: rand(-380, -40), g: 700, life: rand(0.3, 0.8), color: Math.random() < 0.5 ? '#fff3c0' : '#ffb13d', size: rand(2.5, 5) }));
      fx.flash = Math.max(fx.flash, 0.25);
      fx.shake = Math.max(fx.shake, 12);
      break;
    case 'brittle':
      floatText(fx, ev.x, ev.y - 30, 'Brittle!', '#bfeaff', 22);
      break;
    case 'catch':
      add(fx, { type: 'ring', x: ev.x, y: ev.y, life: 0.25, size: 34, color: '#ffd0a8' });
      break;
    case 'obstacleBreak':
      burst(fx, 20, ev.x, ev.y, () => ({ type: 'debris', vx: rand(-220, 220), vy: rand(-300, 20), g: 800, life: rand(0.6, 1.2), color: ev.kind === 'crystal' ? '#c6a3ff' : ev.kind === 'mushroom' ? '#e0567a' : biome.ground.soil, size: rand(6, 13) }));
      break;
    default:
      break;
  }
}

const HEAVE_SECONDS = 0.6;

/** How high off the ground a thrown keep is just now: for drawing only. */
export const liftOf = (fx, side) => (fx.lifts[side] > 0 ? Math.sin((1 - fx.lifts[side] / HEAVE_SECONDS) * Math.PI) * 54 : 0);

export function updateEffects(fx, dt) {
  const landed = [];
  fx.lifts = fx.lifts.map((left) => Math.max(0, left - dt));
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
      if (p.slab) {
        p.slab = false;
        landed.push(p);
      }
      p.y = p.floor;
      p.vx *= 0.55;
      p.vr *= 0.4;
      p.vy = p.vy > 130 ? -p.vy * 0.3 : 0;
      if (!p.vy) p.g = p.vx = p.vr = 0;
    }
  }
  fx.parts = fx.parts.filter((p) => p.t < p.life);
  // A big block breaks up where it lands, in a puff of its own dust.
  for (const { x, y, color } of landed) {
    add(fx, { type: 'smoke', x, y, vx: rand(-20, 20), vy: rand(-30, -8), life: rand(0.5, 1), size: rand(9, 15), color: 'rgba(196,178,160,0.5)' });
    for (let i = 0; i < 2; i++) add(fx, { type: 'debris', x, y, vx: rand(-150, 150), vy: rand(-230, -70), g: 900, life: rand(0.4, 0.8), color, size: rand(4, 8) });
  }
}

export function drawEffects(ctx, fx, t) {
  for (const p of fx.parts) {
    if (p.t < 0 && p.type !== 'masonry') continue; // loose masonry is still where it was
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
      case 'masonry': {
        ctx.globalAlpha = Math.min(1, (p.life - p.t) * 2.5);
        // It shudders just before it goes.
        const shiver = p.t < 0 && p.t > -0.14 ? Math.sin(p.t * 160 + p.x) * 0.9 : 0;
        ctx.translate(p.x + shiver, p.y);
        ctx.rotate(p.tilt + p.rot);
        if (p.quads) {
          ctx.beginPath();
          for (const quad of p.quads) {
            quad.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.closePath();
          }
          if (p.t >= 0) {
            ctx.strokeStyle = INK;
            ctx.lineWidth = 2.4;
            ctx.stroke(); // the inner half is painted over, which leaves an outline
          }
          ctx.clip();
        }
        ctx.drawImage(p.image, p.ix, p.iy, p.iw, p.ih);
        break;
      }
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
      case 'pillar': {
        // A column of light that narrows as it dies.
        ctx.lineCap = 'round';
        for (const [w, color] of [[46, 'rgba(255,190,70,0.35)'], [24, p.color], [9, '#ffffff']]) {
          ctx.globalAlpha = Math.min(1, k * 1.8);
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1, w * Math.sqrt(k));
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x, p.bottom);
          ctx.stroke();
        }
        break;
      }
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
