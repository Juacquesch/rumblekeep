// Castles: walls by material, damage, roofs, banners, wheels and fitted gadgets.
import { CELL_W, CELL_H, BASE_H } from '../core/config.js';
import { PAINT_BY_ID, BANNER_BY_ID } from '../core/data/cosmetics.js';
import { heroPos, toLocal } from '../core/castle.js';
import { rr, circle, poly, inked, shade, rgba, noise, star, flame, INK } from './draw.js';
import { drawHero } from './heroart.js';

export const MATERIAL_COLORS = ['#b57b45', '#a89a8a', '#a7b4c8', '#6d7486', '#4b4a72'];

function material(ctx, tier, x, y, w, h, seed) {
  const base = MATERIAL_COLORS[tier];
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = shade(base, -0.35);
  ctx.lineWidth = 1.6;
  if (tier === 0) {
    for (let i = 0; i < 4; i++) {
      const px = x + (i * w) / 4;
      ctx.fillStyle = shade(base, noise(seed, i) * 0.16 - 0.08);
      ctx.fillRect(px, y, w / 4, h);
      ctx.strokeRect(px, y, w / 4, h);
      ctx.fillStyle = '#5b3b22';
      ctx.fillRect(px + w / 8 - 1, y + 5, 2.4, 2.4);
      ctx.fillRect(px + w / 8 - 1, y + h - 8, 2.4, 2.4);
    }
    return;
  }
  const rows = 3;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? -w / 4 : 0;
    for (let i = 0; i < 3; i++) {
      const bx = x + offset + (i * w) / 2;
      const cx = Math.max(x, bx);
      const cw = Math.min(x + w, bx + w / 2) - cx;
      if (cw <= 1) continue;
      ctx.fillStyle = shade(base, noise(seed + r, i) * 0.22 - 0.1);
      rr(ctx, cx + 0.8, y + r * rh + 0.8, cw - 1.6, rh - 1.6, tier === 1 ? 7 : 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (tier === 3) {
    ctx.fillStyle = '#3b3f4b';
    ctx.fillRect(x, y + 4, w, 6);
    ctx.fillRect(x, y + h - 10, w, 6);
    ctx.fillStyle = '#c6cdd9';
    for (let i = 0; i < 4; i++) {
      for (const by of [y + 7, y + h - 7]) {
        circle(ctx, x + 8 + i * ((w - 16) / 3), by, 1.8);
        ctx.fill();
      }
    }
  }
}

function runes(ctx, x, y, w, h, seed, t) {
  ctx.strokeStyle = `rgba(110,245,255,${0.55 + 0.35 * Math.sin(t * 2 + seed)})`;
  ctx.lineWidth = 2;
  const cx = x + w * (noise(seed, 9) > 0.5 ? 0.2 : 0.8);
  const cy = y + h * 0.55;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 9);
  ctx.lineTo(cx, cy + 9);
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 5, cy - 1);
  ctx.moveTo(cx, cy + 2);
  ctx.lineTo(cx - 5, cy - 3);
  ctx.stroke();
}

function shutter(ctx, x, y, w, paint) {
  const wx = x + w / 2 - 9;
  ctx.beginPath();
  ctx.moveTo(wx, y + 38);
  ctx.lineTo(wx, y + 22);
  ctx.arc(wx + 9, y + 22, 9, Math.PI, 0);
  ctx.lineTo(wx + 18, y + 38);
  ctx.closePath();
  inked(ctx, '#3a2a3e', 2.4);
  ctx.strokeStyle = paint.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wx + 9, y + 15);
  ctx.lineTo(wx + 9, y + 37);
  ctx.moveTo(wx + 1, y + 27);
  ctx.lineTo(wx + 17, y + 27);
  ctx.stroke();
}

function cracks(ctx, x, y, w, h, ratio, seed) {
  if (ratio > 0.78) return;
  const n = ratio > 0.5 ? 1 : ratio > 0.25 ? 3 : 5;
  ctx.strokeStyle = 'rgba(30,18,30,0.85)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < n; i++) {
    let px = x + noise(seed + i, 1) * w;
    let py = y + (noise(seed + i, 2) > 0.5 ? 0 : h);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      px += (noise(seed + i, 3 + k) - 0.5) * 22;
      py += (y + h / 2 - py) * 0.35 + (noise(seed + i, 7 + k) - 0.5) * 8;
      ctx.lineTo(Math.max(x, Math.min(x + w, px)), Math.max(y, Math.min(y + h, py)));
    }
    ctx.stroke();
  }
  if (ratio <= 0.3) {
    ctx.fillStyle = '#2b1d2c';
    const hx = x + 10 + noise(seed, 30) * (w - 20);
    const hy = y + 10 + noise(seed, 31) * (h - 20);
    poly(ctx, [[hx - 9, hy - 3], [hx - 2, hy - 10], [hx + 8, hy - 5], [hx + 6, hy + 8], [hx - 5, hy + 6]]);
    ctx.fill();
  }
}

function interior(ctx, x, y, w, h, seed) {
  ctx.fillStyle = '#4a3346';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 4; i++) ctx.fillRect(x + 4 + i * 15, y, 7, h);
  // Torch
  const tx = x + (noise(seed, 4) > 0.5 ? 9 : w - 9);
  const glow = ctx.createRadialGradient(tx, y + 16, 2, tx, y + 16, 34);
  glow.addColorStop(0, 'rgba(255,180,80,0.45)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#7a5636';
  ctx.fillRect(tx - 1.5, y + 17, 3, 9);
  ctx.fillStyle = '#7b4f30';
  ctx.fillRect(x, y + h - 5, w, 5);
}

function jaggedRim(ctx, tier, x, y, w, h, seed) {
  ctx.fillStyle = MATERIAL_COLORS[tier];
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  const tooth = (x0, y0, x1, y1, nx, ny, i) => {
    const d = 4 + noise(seed, i) * 9;
    poly(ctx, [[x0, y0], [(x0 + x1) / 2 + nx * d, (y0 + y1) / 2 + ny * d], [x1, y1]]);
    ctx.fill();
    ctx.stroke();
  };
  for (let i = 0; i < 4; i++) {
    tooth(x + (i * w) / 4, y, x + ((i + 1) * w) / 4, y, 0, 1, i);
    tooth(x + (i * w) / 4, y + h, x + ((i + 1) * w) / 4, y + h, 0, -0.6, i + 4);
  }
  for (let i = 0; i < 3; i++) {
    tooth(x, y + (i * h) / 3, x, y + ((i + 1) * h) / 3, 0.8, 0, i + 8);
    tooth(x + w, y + (i * h) / 3, x + w, y + ((i + 1) * h) / 3, -0.8, 0, i + 11);
  }
}

function wheel(ctx, id, x, r, angle) {
  ctx.save();
  ctx.translate(x, -r + 2);
  if (id === 'mammoth') {
    circle(ctx, 0, 0, r);
    inked(ctx, '#8d8a96', 3);
    ctx.rotate(angle);
    ctx.strokeStyle = '#5f5b6b';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0);
      ctx.lineTo(r * 0.7, 0);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  ctx.rotate(angle);
  if (id === 'spiked') {
    star(ctx, 0, 0, r + 7, 10, 0.72);
    inked(ctx, '#9aa3b2', 2);
  }
  circle(ctx, 0, 0, r);
  inked(ctx, id === 'iron' ? '#7e8798' : id === 'springs' ? '#c98d3c' : '#8a5a34', 3);
  circle(ctx, 0, 0, r * 0.66);
  inked(ctx, id === 'iron' ? '#4f5666' : '#c99a62', 2);
  ctx.strokeStyle = id === 'iron' ? '#d5dbe6' : '#5b3b22';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, 0);
    ctx.lineTo(r * 0.66, 0);
    ctx.stroke();
  }
  circle(ctx, 0, 0, r * 0.2);
  inked(ctx, '#e8c15a', 1.5);
  ctx.restore();
}

function undercarriage(ctx, castle, half, t) {
  const { wheels } = castle;
  const id = wheels.id;
  const r = id === 'mammoth' ? 22 : 18;
  const angle = castle.travel / r;
  const xs = castle.cols >= 4 ? [-half + 24, -half / 3 + 4, half / 3 - 4, half - 24] : [-half + 22, half - 22];
  if (id === 'sled') {
    ctx.lineCap = 'round';
    for (const x of xs) {
      ctx.fillStyle = '#7a4f2c';
      ctx.fillRect(x - 3, -BASE_H, 6, BASE_H - 6);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    const run = () => {
      ctx.beginPath();
      ctx.moveTo(-half - 6, -5);
      ctx.lineTo(half - 4, -5);
      ctx.quadraticCurveTo(half + 22, -6, half + 14, -26);
      ctx.stroke();
    };
    ctx.save();
    ctx.scale(castle.facing, 1);
    run();
    ctx.strokeStyle = '#b9c6d8';
    ctx.lineWidth = 6;
    run();
    ctx.restore();
  } else if (id === 'treads') {
    rr(ctx, -half - 6, -34, half * 2 + 12, 36, 18);
    inked(ctx, '#3c3a45', 3);
    ctx.strokeStyle = '#8b8798';
    ctx.lineWidth = 3;
    const offset = ((castle.travel % 14) + 14) % 14;
    for (let x = -half + offset; x < half; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, -34);
      ctx.lineTo(x + 3, -28);
      ctx.moveTo(x, 2);
      ctx.lineTo(x + 3, -4);
      ctx.stroke();
    }
    for (let x = -half + 14; x <= half - 12; x += (half * 2 - 26) / (castle.cols + 1)) {
      circle(ctx, x, -16, 10);
      inked(ctx, '#77808f', 2);
      circle(ctx, x, -16, 3);
      inked(ctx, '#2d2b36', 0);
    }
  } else if (id === 'balloons') {
    for (const d of [-1, 1]) {
      const bx = d * (half + 26);
      const by = -BASE_H - 56 + Math.sin(t * 1.7 + d) * 4;
      ctx.strokeStyle = '#5b3b22';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(d * (half - 8), -BASE_H + 8);
      ctx.lineTo(bx, by + 30);
      ctx.moveTo(d * half, -BASE_H - 20);
      ctx.lineTo(bx - d * 8, by + 28);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(bx, by, 25, 31, 0, 0, Math.PI * 2);
      inked(ctx, d < 0 ? '#ef6a5b' : '#4fb3d9', 2.6);
      ctx.beginPath();
      ctx.ellipse(bx - 8, by - 10, 6, 11, 0.5, 0, Math.PI * 2);
      inked(ctx, 'rgba(255,255,255,0.35)', 0);
    }
    for (let x = -half + 20; x < half; x += 40) flame(ctx, x, -BASE_H + 30, 9, t, x);
  } else {
    for (const x of xs) {
      if (id === 'springs') {
        ctx.strokeStyle = '#c3ccd8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(x + (i % 2 ? 7 : -7), -BASE_H + 2 + i * 1.6);
        ctx.stroke();
      }
      wheel(ctx, id, x, r, angle);
    }
  }
  rr(ctx, -half - 4, -BASE_H - 2, half * 2 + 8, 12, 4);
  inked(ctx, '#7a4f2c', 2.6);
  ctx.fillStyle = '#c99a62';
  for (let x = -half + 6; x < half; x += 26) ctx.fillRect(x, -BASE_H + 1, 3, 4);
}

/** A set of running gear on its own, for the workshop. Origin is the ground, under the middle. */
export function drawRunningGear(ctx, id, travel, t) {
  ctx.lineJoin = 'round';
  undercarriage(ctx, { wheels: { id }, cols: 2, travel, facing: 1, side: 0 }, 60, t);
}

export function drawEmblem(ctx, symbol, x, y) {
  ctx.fillStyle = '#ffe7a3';
  ctx.strokeStyle = '#ffe7a3';
  if (symbol === 'star') {
    star(ctx, x, y, 7);
    ctx.fill();
  } else if (symbol === 'moon') {
    ctx.beginPath();
    ctx.arc(x, y, 6, 0.6, Math.PI * 2 - 0.6);
    ctx.arc(x + 4, y, 4.6, Math.PI * 2 - 0.9, 0.9, true);
    ctx.fill();
  } else if (symbol === 'rose') {
    for (let i = 0; i < 5; i++) {
      circle(ctx, x + Math.cos(i * 1.257) * 4, y + Math.sin(i * 1.257) * 4, 2.8);
      ctx.fill();
    }
  } else if (symbol === 'crown') {
    poly(ctx, [[x - 7, y + 5], [x - 7, y - 5], [x - 3, y], [x, y - 7], [x + 3, y], [x + 7, y - 5], [x + 7, y + 5]]);
    ctx.fill();
  } else if (symbol === 'bolt') {
    poly(ctx, [[x + 2, y - 8], [x - 5, y + 1], [x - 1, y + 1], [x - 3, y + 8], [x + 5, y - 2], [x + 1, y - 2]]);
    ctx.fill();
  } else if (symbol === 'drake') {
    poly(ctx, [[x - 8, y + 4], [x - 2, y - 6], [x, y], [x + 8, y - 6], [x + 5, y + 2], [x + 8, y + 5], [x, y + 3]]);
    ctx.fill();
  } else {
    circle(ctx, x, y, 4.5);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      circle(ctx, x + Math.cos(i * 0.785) * 6, y + Math.sin(i * 0.785) * 6, 1.6);
      ctx.fill();
    }
  }
}

export function drawFlag(ctx, x, y, banner, t, facing = 1) {
  const def = BANNER_BY_ID[banner] || BANNER_BY_ID.lion;
  ctx.strokeStyle = '#4a3320';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 46);
  ctx.stroke();
  const wave = (k) => Math.sin(t * 4 - k * 2.2) * 3 * k;
  ctx.beginPath();
  ctx.moveTo(x, y - 46);
  ctx.quadraticCurveTo(x + facing * 17, y - 46 + wave(0.5), x + facing * 34, y - 44 + wave(1));
  ctx.lineTo(x + facing * 27, y - 34 + wave(0.8));
  ctx.lineTo(x + facing * 34, y - 24 + wave(1));
  ctx.quadraticCurveTo(x + facing * 17, y - 24 + wave(0.5), x, y - 24);
  ctx.closePath();
  inked(ctx, def.color, 2);
  drawEmblem(ctx, def.symbol, x + facing * 14, y - 35 + wave(0.4));
  circle(ctx, x, y - 48, 3.5);
  inked(ctx, '#e8c15a', 1.5);
}

function roofworks(ctx, castle, half, top, paint, t) {
  const back = -castle.facing;
  // Battlements
  for (let c = 0; c < castle.cols; c++) {
    const x = -half + c * CELL_W;
    const under = castle.cells[(castle.rows - 1) * castle.cols + c];
    if (under.hp <= 0) continue;
    for (const dx of [3, 23, 43]) {
      rr(ctx, x + dx, top - 11, 14, 13, 2);
      inked(ctx, shade(MATERIAL_COLORS[castle.tier], 0.08), 2.2);
    }
  }
  const tower = (x, height, width) => {
    rr(ctx, x - width / 2, top - height, width, height, 3);
    inked(ctx, shade(MATERIAL_COLORS[castle.tier], -0.08), 2.4);
    rr(ctx, x - 4, top - height + 8, 8, 12, 4);
    inked(ctx, '#3a2a3e', 1.5);
    poly(ctx, [[x - width / 2 - 7, top - height + 2], [x, top - height - width * 1.05], [x + width / 2 + 7, top - height + 2]]);
    inked(ctx, paint.roof, 2.6);
    poly(ctx, [[x, top - height - width * 1.05], [x + width / 2 + 7, top - height + 2], [x + 2, top - height + 2]]);
    inked(ctx, paint.roofDark, 0);
    circle(ctx, x, top - height - width * 1.05 - 3, 3.4);
    inked(ctx, paint.trim, 1.6);
  };
  // The keep grows grander with castle level.
  if (castle.level >= 5 || castle.perks.watchtower) {
    tower(back * (half - 16), castle.perks.watchtower ? 56 : 30, 28);
  }
  if (castle.level >= 10) tower(castle.facing * (half - 14), 24, 24);
  if (castle.level >= 15) tower(0, 42, 34);
  const flagX = castle.level >= 15 ? back * (half / 2) : back * (castle.level >= 5 ? 4 : half - 10);
  drawFlag(ctx, flagX, top - 11, castle.banner, t, castle.facing);

  if (castle.perks.ballista) {
    const x = castle.facing * (half - 34);
    ctx.save();
    ctx.translate(x, top - 18);
    ctx.scale(castle.facing, 1);
    ctx.fillStyle = '#7a4f2c';
    ctx.fillRect(-8, 2, 16, 8);
    ctx.strokeStyle = '#4a4f5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(2, 0, 13, -1.2, 1.2);
    ctx.stroke();
    rr(ctx, -12, -3, 30, 5, 2);
    inked(ctx, '#9b6a3e', 1.6);
    ctx.restore();
  }
  if (castle.perks.gargoyle) {
    const x = back * (half + 2);
    ctx.save();
    ctx.translate(x, top + 4);
    ctx.scale(back, 1);
    circle(ctx, 2, -8, 7);
    inked(ctx, '#8f94a6', 2);
    poly(ctx, [[-2, -10], [-14, -26], [-8, -10], [-16, -12], [-6, -2]]);
    inked(ctx, '#7a7f92', 1.8);
    circle(ctx, 5, -9, 1.6);
    inked(ctx, '#ff5d4a', 0);
    ctx.restore();
  }
}

function hpPip(ctx, x, y, hero) {
  const w = 30;
  rr(ctx, x - w / 2 - 1, y - 1, w + 2, 7, 3);
  ctx.fillStyle = 'rgba(20,12,24,0.8)';
  ctx.fill();
  const k = hero.hp / hero.max;
  rr(ctx, x - w / 2 + 0.5, y + 0.5, Math.max(1, (w - 1) * k), 4, 2);
  ctx.fillStyle = k > 0.55 ? '#6fe05a' : k > 0.25 ? '#ffc43d' : '#ff5a4a';
  ctx.fill();
}

/**
 * Draws one side's castle. `cutaway` turns the front wall see-through (only ever
 * for the player who owns it, during their turn).
 */
export function drawCastle(ctx, side, opts = {}) {
  const { castle, crew } = side;
  const { t = 0, cutaway = false, selected = -1, facingOverride } = opts;
  const paint = PAINT_BY_ID[castle.paint] || PAINT_BY_ID.classic;
  const half = (castle.cols * CELL_W) / 2;
  const top = -(BASE_H + castle.rows * CELL_H);
  ctx.save();
  ctx.translate(castle.x, castle.y);
  ctx.rotate(castle.tilt);

  undercarriage(ctx, castle, half, t);

  const heroAt = new Map();
  crew.forEach((hero, i) => {
    if (hero.alive) heroAt.set(hero.cell, { hero, i });
  });

  castle.cells.forEach((cell, index) => {
    const x = -half + cell.c * CELL_W;
    const y = -(BASE_H + (cell.r + 1) * CELL_H);
    const seed = castle.side * 97 + index * 13;
    const open = cell.hp <= 0;
    const occupant = heroAt.get(index);
    if (open || cutaway) interior(ctx, x, y, CELL_W, CELL_H, seed);
    if ((open || cutaway) && occupant) {
      const { hero, i } = occupant;
      if (selected === i) {
        const pulse = 0.6 + 0.4 * Math.sin(t * 6);
        ctx.fillStyle = `rgba(255,224,102,${0.35 * pulse})`;
        ctx.fillRect(x + 2, y + 2, CELL_W - 4, CELL_H - 4);
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 2, y + 2, CELL_W - 4, CELL_H - 4);
      }
      drawHero(ctx, hero.type, x + CELL_W / 2 - 3 * castle.facing, y + CELL_H - 5, {
        facing: facingOverride || castle.facing, t, phase: i * 1.7, selected: selected === i, scale: 0.95,
      });
      if (hero.stun > 0) {
        rr(ctx, x + 12, y + 6, CELL_W - 24, CELL_H - 10, 8);
        inked(ctx, 'rgba(160,225,255,0.5)', 2, '#d8f4ff');
      }
      if (hero.burn > 0) flame(ctx, x + CELL_W / 2, y + CELL_H - 6, 18, t, index);
    }
    if (!open) {
      ctx.save();
      if (cutaway) ctx.globalAlpha = 0.13;
      material(ctx, castle.tier, x, y, CELL_W, CELL_H, seed);
      if (castle.tier === 4) runes(ctx, x, y, CELL_W, CELL_H, seed, t);
      shutter(ctx, x, y, CELL_W, paint);
      ctx.restore();
      cracks(ctx, x, y, CELL_W, CELL_H, cell.hp / cell.max, seed);
      if (cutaway) {
        // Keep the room's health readable through the see-through wall.
        const k = cell.hp / cell.max;
        ctx.fillStyle = 'rgba(20,12,24,0.55)';
        ctx.fillRect(x + 8, y + CELL_H - 5, CELL_W - 16, 3);
        ctx.fillStyle = k > 0.55 ? '#6fe05a' : k > 0.25 ? '#ffc43d' : '#ff5a4a';
        ctx.fillRect(x + 8, y + CELL_H - 5, (CELL_W - 16) * k, 3);
      }
    } else {
      jaggedRim(ctx, castle.tier, x, y, CELL_W, CELL_H, seed);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x, y, CELL_W, CELL_H);
    if (cell.burn > 0) {
      flame(ctx, x + 14, y + CELL_H - 2, 26, t, seed);
      flame(ctx, x + CELL_W - 16, y + CELL_H * 0.6, 19, t, seed + 4);
    }
    if (cell.acid > 0) {
      ctx.fillStyle = 'rgba(150,235,50,0.8)';
      for (let i = 0; i < 4; i++) {
        const dx = x + 8 + i * 14;
        const len = 8 + noise(seed, i) * 16 + Math.sin(t * 3 + i) * 3;
        rr(ctx, dx, y, 5, len, 2.5);
        ctx.fill();
      }
    }
  });

  roofworks(ctx, castle, half, top, paint, t);

  if (castle.perks.buckets) {
    for (const x of [-half - 10, half + 10]) {
      poly(ctx, [[x - 7, -BASE_H - 2], [x + 7, -BASE_H - 2], [x + 5, -BASE_H + 12], [x - 5, -BASE_H + 12]]);
      inked(ctx, '#9b6a3e', 2);
    }
  }
  if (castle.perks.anchor) {
    ctx.strokeStyle = '#4a4f5c';
    ctx.lineWidth = 3;
    const x = -castle.facing * (half + 12);
    ctx.beginPath();
    ctx.moveTo(x, -BASE_H);
    ctx.lineTo(x, -4);
    ctx.moveTo(x - 8, -10);
    ctx.quadraticCurveTo(x, 4, x + 8, -10);
    ctx.stroke();
  }
  if (castle.frozen > 0) {
    rr(ctx, -half - 14, -BASE_H - 4, half * 2 + 28, BASE_H + 6, 10);
    inked(ctx, 'rgba(160,225,255,0.55)', 2, '#e3f7ff');
  }
  if (castle.rooted > 0) {
    ctx.strokeStyle = '#3f9a35';
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const x = -half + 10 + i * ((half * 2 - 20) / 3);
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.quadraticCurveTo(x + 18, -14, x, -BASE_H);
      ctx.quadraticCurveTo(x - 10, -BASE_H - 14, x + 6, -BASE_H - 18);
      ctx.stroke();
    }
  }
  ctx.restore();

  if (castle.ward > 0) {
    const cy = castle.y + top / 2;
    const r = Math.hypot(half, -top / 2) + 30;
    const g = ctx.createRadialGradient(castle.x, cy, r * 0.6, castle.x, cy, r);
    g.addColorStop(0, 'rgba(120,200,255,0)');
    g.addColorStop(1, `rgba(150,215,255,${0.16 + 0.05 * Math.sin(t * 2)})`);
    circle(ctx, castle.x, cy, r);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,235,255,0.45)';
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -t * 18;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Health bars float upright above any hero the viewer can see. */
export function drawHeroBars(ctx, side, opts) {
  const { castle, crew } = side;
  const { cutaway, selected } = opts;
  crew.forEach((hero, i) => {
    if (!hero.alive) return;
    if (!cutaway && castle.cells[hero.cell].hp > 0) return;
    const p = heroPos(castle, hero);
    const local = toLocal(castle, p.x, p.y);
    if (!Number.isFinite(local.x)) return;
    hpPip(ctx, p.x, p.y - 34, hero);
    if (selected === i) {
      const bounce = Math.sin(performance.now() / 160) * 3;
      poly(ctx, [[p.x - 8, p.y - 58 + bounce], [p.x + 8, p.y - 58 + bounce], [p.x, p.y - 46 + bounce]]);
      inked(ctx, '#ffe066', 2);
    }
  });
}

export { rgba };
