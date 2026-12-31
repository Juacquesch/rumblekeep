// The catapult you aim with: a wooden yoke around the hero that doubles as the angle
// dial, elastic ropes, a leather pouch holding whatever is about to fly, and a card
// reading how hard and how steep. All at a fixed size on screen.
import { clamp, lerp } from '../core/config.js';
import { INK, circle, inked, pill, rr } from './draw.js';
import { drawProjectile } from './worldart.js';

const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui';
const YOKE = 29; // radius of the yoke, and where the ropes are tied
const POUCH = 14;
const GOLD = '#ffd23f';

/** Degrees above the horizontal, towards the enemy. */
export const elevationOf = (angle, facing) => Math.round((Math.atan2(-Math.sin(angle), Math.cos(angle) * facing) * 180) / Math.PI);

/** Tan leather at rest, through orange, to an angry red at full stretch. */
const tension = (power) => `hsl(${Math.round(36 - power * 32)} ${Math.round(62 + power * 33)}% ${Math.round(62 - power * 4)}%)`;

/** The two ends of the yoke the ropes are tied to, square to the line of the shot. */
const ties = (hero, angle) => [1, -1].map((s) => ({
  x: hero.x - Math.sin(angle) * YOKE * s,
  y: hero.y + Math.cos(angle) * YOKE * s,
}));

/** The two lips of the pouch. */
const lips = (at, angle) => [1, -1].map((s) => ({
  x: at.x - Math.sin(angle) * POUCH * s,
  y: at.y + Math.cos(angle) * POUCH * s,
}));

function text(ctx, words, x, y, size, color, align = 'center') {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(words, x, y);
}

function yoke(ctx, hero, angle, glow) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(hero.x, hero.y, YOKE, 0, Math.PI * 2);
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(18,13,46,0.55)';
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#b0773f';
  ctx.stroke();
  // Fifteen-degree notches, so that an angle can be found again by eye.
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,240,215,0.6)';
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    ctx.beginPath();
    ctx.moveTo(hero.x + Math.cos(a) * (YOKE - 2), hero.y + Math.sin(a) * (YOKE - 2));
    ctx.lineTo(hero.x + Math.cos(a) * (YOKE + 2), hero.y + Math.sin(a) * (YOKE + 2));
    ctx.stroke();
  }
  for (const tie of ties(hero, angle)) {
    circle(ctx, tie.x, tie.y, 7);
    inked(ctx, glow ? GOLD : '#d9aa4a', 2.5);
    circle(ctx, tie.x - 2, tie.y - 2, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
  }
}

/** A rope from the yoke to the pouch: it sags when slack and thins as it stretches. */
function rope(ctx, from, to, power, t) {
  const sag = (1 - clamp(power * 2.4, 0, 1)) * 16;
  const shiver = power > 0.96 ? Math.sin(t * 70 + from.x) * 1.8 : 0;
  const mid = { x: (from.x + to.x) / 2 + shiver, y: (from.y + to.y) / 2 + sag + shiver };
  const width = lerp(8, 4.5, power);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
  };
  ctx.lineCap = 'round';
  for (const [w, color] of [[width + 4, INK], [width, tension(power)], [1.5, 'rgba(255,255,255,0.45)']]) {
    path();
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

function pouch(ctx, at, angle) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  const cradle = () => {
    ctx.beginPath();
    ctx.arc(2, 0, POUCH, Math.PI * 0.52, Math.PI * 1.48);
  };
  cradle();
  ctx.lineWidth = 12;
  ctx.strokeStyle = INK;
  ctx.stroke();
  cradle();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#8a5a30';
  ctx.stroke();
  cradle();
  ctx.setLineDash([2.5, 5]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e8c690';
  ctx.stroke();
  ctx.restore();
}

/** What sits in the pouch: the very thing this hero throws. */
function ammo(ctx, at, angle, kind, fury) {
  if (kind === 'beam') {
    const glow = ctx.createRadialGradient(at.x, at.y, 1, at.x, at.y, 13);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.45, '#ff6a5a');
    glow.addColorStop(1, 'rgba(255,80,60,0)');
    ctx.fillStyle = glow;
    circle(ctx, at.x, at.y, 13);
    ctx.fill();
    return;
  }
  drawProjectile(ctx, { id: 1, kind, fury, size: 1.25, x: at.x, y: at.y, vx: Math.cos(angle), vy: Math.sin(angle) }, 0);
}

/** Dots marching along the start of the flight, evenly spaced on screen. */
function flight(ctx, points, color, weak, t) {
  const lengths = points.map((p, i) => (i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0));
  const total = lengths.reduce((a, b) => a + b, 0);
  const gap = 17;
  let next = YOKE + 8 + ((t * 36) % gap);
  let gone = 0;
  for (let i = 1; i < points.length; i++) {
    while (lengths[i] > 0 && next <= gone + lengths[i]) {
      const u = (next - gone) / lengths[i];
      const k = next / Math.max(1, total);
      ctx.globalAlpha = (weak ? 0.45 : 1) * (1 - k * 0.7);
      circle(ctx, lerp(points[i - 1].x, points[i].x, u), lerp(points[i - 1].y, points[i].y, u), 6 - k * 3);
      inked(ctx, color, 2);
      next += gap;
    }
    gone += lengths[i];
  }
  ctx.globalAlpha = 1;
}

/** The angle, drawn as it would be with a protractor: from level ground up to the shot. */
function protractor(ctx, hero, angle, facing, last, color) {
  const level = facing > 0 ? 0 : Math.PI;
  const turn = Math.atan2(Math.sin(angle - level), Math.cos(angle - level));
  const r = YOKE + 20;
  ctx.lineCap = 'round';
  ctx.setLineDash([3, 6]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(hero.x + Math.cos(level) * YOKE, hero.y);
  ctx.lineTo(hero.x + Math.cos(level) * (r + 16), hero.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(hero.x, hero.y, r, level, level + turn, turn < 0);
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  if (last) {
    // Where the last shot's angle was.
    ctx.beginPath();
    ctx.moveTo(hero.x + Math.cos(last.angle) * (r - 7), hero.y + Math.sin(last.angle) * (r - 7));
    ctx.lineTo(hero.x + Math.cos(last.angle) * (r + 8), hero.y + Math.sin(last.angle) * (r + 8));
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

/** How hard and how steep, side by side, with ten notches of power and what you did last. */
function card(ctx, x, y, aim) {
  const { power, angle, facing, last, matched, weak } = aim;
  const w = 140;
  const tall = weak ? 34 : last ? 80 : 64;
  const top = y - tall / 2;
  rr(ctx, x - w / 2, top, w, tall, 13);
  ctx.fillStyle = 'rgba(18,13,46,0.92)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = matched ? GOLD : 'rgba(255,255,255,0.22)';
  ctx.stroke();
  if (weak) {
    text(ctx, 'Pull further', x, y + 1, 14, '#c9c6e8');
    return;
  }
  const left = x - w / 2 + 12;
  const right = x + w / 2 - 12;
  text(ctx, 'POWER', left, top + 11, 9, '#8f89c9', 'left');
  text(ctx, 'ANGLE', right, top + 11, 9, '#8f89c9', 'right');
  text(ctx, `${Math.round(power * 100)}%`, left, top + 29, 23, tension(Math.max(0.15, power)), 'left');
  text(ctx, `${elevationOf(angle, facing)}°`, right, top + 29, 23, '#ffffff', 'right');
  const span = right - left;
  const step = span / 10;
  for (let i = 0; i < 10; i++) {
    const fill = clamp(power * 10 - i, 0, 1);
    rr(ctx, left + i * step + 1, top + 46, step - 2, 9, 2.5);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    if (fill <= 0) continue;
    rr(ctx, left + i * step + 1, top + 46, (step - 2) * fill, 9, 2.5);
    ctx.fillStyle = `hsl(${Math.round(105 - i * 11.5)} 80% 55%)`;
    ctx.fill();
  }
  if (!last) return;
  const at = left + span * clamp(last.power, 0, 1);
  ctx.beginPath();
  ctx.moveTo(at, top + 47);
  ctx.lineTo(at - 5, top + 40);
  ctx.lineTo(at + 5, top + 40);
  ctx.closePath();
  inked(ctx, '#ffffff', 1.5);
  text(ctx, matched ? 'Same as last throw' : `Last: ${Math.round(last.power * 100)}% · ${elevationOf(last.angle, facing)}°`,
    x, top + 68, 11, matched ? GOLD : '#b9b4e8');
}

/**
 * The shadow of the last shot: how far the pouch was drawn, and which way.
 * `label` is off while aiming, when the card carries the numbers.
 */
export function drawShadow(ctx, { hero, at, angle, power, facing }, label) {
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  const tied = ties(hero, angle);
  lips(at, angle).forEach((lip, i) => {
    ctx.beginPath();
    ctx.moveTo(tied[i].x, tied[i].y);
    ctx.lineTo(lip.x, lip.y);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(at.x, at.y, POUCH + 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.92;
  if (label) pill(ctx, `Last: ${Math.round(power * 100)}% · ${elevationOf(angle, facing)}°`, at.x, at.y + POUCH + 16, '#d8d4ff', 12);
  ctx.restore();
}

/**
 * aim: { hero, handle, angle, power, facing, weak, kind, fury, path (screen points),
 * last, matched, floor }. `floor` is how low the card may sit, clear of the hero cards.
 */
export function drawCatapult(ctx, aim, W, t) {
  const { hero, handle, angle, power, facing, weak, matched } = aim;
  const color = weak ? '#c9c6e8' : tension(power);
  ctx.save();
  ctx.lineJoin = 'round';
  // Waiting to be drawn, it stands back a little so that the keep can be seen.
  if (aim.idle) ctx.globalAlpha = 0.92;
  if (aim.path) flight(ctx, aim.path, color, weak, t);
  yoke(ctx, hero, angle, matched);
  const shake = power > 0.96 ? Math.sin(t * 61) * 1.4 : 0;
  const at = { x: handle.x + shake, y: handle.y - shake };
  const tied = ties(hero, angle);
  lips(at, angle).forEach((lip, i) => rope(ctx, tied[i], lip, power, t));
  pouch(ctx, at, angle);
  ammo(ctx, at, angle, aim.kind, aim.fury);
  if (!aim.idle) {
    protractor(ctx, hero, angle, facing, aim.last, color);
    let x = clamp(handle.x - Math.cos(angle) * 100, 80, W - 80);
    let y = clamp(handle.y - Math.sin(angle) * 66, 150, aim.floor);
    // Held against an edge, it must still not sit on the pouch.
    if (Math.abs(x - handle.x) < 84 && Math.abs(y - handle.y) < 62) y = clamp(handle.y - 74, 150, aim.floor);
    card(ctx, x, y, aim);
  }
  ctx.restore();
}

/** The snap after letting go: the empty pouch flies through and settles. */
export function drawRelease(ctx, { hero, angle, power, pixels, age }, t) {
  const stretch = power * pixels * Math.exp(-age * 9) * Math.cos(age * 34);
  const at = { x: hero.x - Math.cos(angle) * stretch, y: hero.y - Math.sin(angle) * stretch };
  ctx.save();
  ctx.globalAlpha = clamp((0.5 - age) / 0.18, 0, 1);
  yoke(ctx, hero, angle, false);
  const tied = ties(hero, angle);
  lips(at, angle).forEach((lip, i) => rope(ctx, tied[i], lip, Math.abs(stretch) / Math.max(1, pixels), t));
  pouch(ctx, at, angle);
  if (age < 0.18) {
    // Lines of speed off the yoke, the way the shot went.
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    for (const off of [-18, 0, 18]) {
      const from = YOKE + 8 + age * 420;
      const x = hero.x - Math.sin(angle) * off;
      const y = hero.y + Math.cos(angle) * off;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from);
      ctx.lineTo(x + Math.cos(angle) * (from + 26), y + Math.sin(angle) * (from + 26));
      ctx.stroke();
    }
  }
  ctx.restore();
}
