// The catapult you aim with, kept small so that the keep stays in view: two pegs by the
// hero, two thin bands, a pouch holding whatever is about to fly, and a whisper of the
// numbers beside it. The full reading lives in the shot meter at the top of the screen.
import { clamp, lerp } from '../core/config.js';
import { INK, circle, inked, pill } from './draw.js';
import { drawProjectile } from './worldart.js';

const PEG = 12; // half the gap between the pegs the bands are tied to
const POUCH = 8;
const NEAR = 18; // how far back the pouch sits with no strength in it
const DRAW = 54; // and how much further at full strength
const GOLD = '#ffd23f';
const GEAR_BLUE = '#8fdcff';

/** Degrees above the horizontal, towards the enemy. */
export const elevationOf = (angle, facing) => Math.round((Math.atan2(-Math.sin(angle), Math.cos(angle) * facing) * 180) / Math.PI);

/** Tan leather at rest, through orange, to an angry red at full stretch. */
export const tension = (power) => `hsl(${Math.round(36 - power * 32)} ${Math.round(62 + power * 33)}% ${Math.round(62 - power * 4)}%)`;

/** Where the pouch is drawn for an aim: close to the hero, however long the drag was. */
export const pouchAt = (hero, { angle, power }) => ({
  x: hero.x - Math.cos(angle) * (NEAR + power * DRAW),
  y: hero.y - Math.sin(angle) * (NEAR + power * DRAW),
});

/** Two points square to the line of the shot, `half` either side of `at`. */
const astride = (at, angle, half) => [1, -1].map((s) => ({
  x: at.x - Math.sin(angle) * half * s,
  y: at.y + Math.cos(angle) * half * s,
}));

function pegs(ctx, hero, angle, glow) {
  for (const peg of astride(hero, angle, PEG)) {
    circle(ctx, peg.x, peg.y, 3.5);
    inked(ctx, glow ? GOLD : '#d9aa4a', 2);
  }
}

/** A band from a peg to the pouch: it sags when slack and thins as it stretches. */
function band(ctx, from, to, power, t) {
  const sag = (1 - clamp(power * 2.4, 0, 1)) * 7;
  const shiver = power > 0.96 ? Math.sin(t * 70 + from.x) * 0.9 : 0;
  const mid = { x: (from.x + to.x) / 2 + shiver, y: (from.y + to.y) / 2 + sag + shiver };
  const width = lerp(3.4, 2.2, power);
  ctx.lineCap = 'round';
  for (const [w, color] of [[width + 2.4, INK], [width, tension(power)]]) {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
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
  for (const [w, color] of [[6.5, INK], [3.8, '#a36c3c']]) {
    ctx.beginPath();
    ctx.arc(1, 0, POUCH, Math.PI * 0.52, Math.PI * 1.48);
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}

/** What sits in the pouch: the very thing this hero throws. */
function ammo(ctx, at, angle, kind, fury) {
  if (kind === 'beam') {
    const glow = ctx.createRadialGradient(at.x, at.y, 1, at.x, at.y, 9);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.45, '#ff6a5a');
    glow.addColorStop(1, 'rgba(255,80,60,0)');
    ctx.fillStyle = glow;
    circle(ctx, at.x, at.y, 9);
    ctx.fill();
    return;
  }
  drawProjectile(ctx, { id: 1, kind, fury, size: 0.75, x: at.x, y: at.y, vx: Math.cos(angle), vy: Math.sin(angle) }, 0);
}

/** Dots marching along the start of the flight, evenly spaced on screen. */
function flight(ctx, points, color, { weak, t, size, skip }) {
  const lengths = points.map((p, i) => (i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0));
  const total = lengths.reduce((a, b) => a + b, 0);
  const gap = 14;
  let next = skip + ((t * 30) % gap);
  let gone = 0;
  for (let i = 1; i < points.length; i++) {
    while (lengths[i] > 0 && next <= gone + lengths[i]) {
      const u = (next - gone) / lengths[i];
      const k = next / Math.max(1, total);
      ctx.globalAlpha = (weak ? 0.45 : 1) * (1 - k * 0.7);
      circle(ctx, lerp(points[i - 1].x, points[i].x, u), lerp(points[i - 1].y, points[i].y, u), size * (1 - k * 0.45));
      inked(ctx, color, 1.5);
      next += gap;
    }
    gone += lengths[i];
  }
  ctx.globalAlpha = 1;
}

/** A faint protractor: level ground, and the sweep up to the shot. */
function protractor(ctx, hero, angle, facing, last) {
  const level = facing > 0 ? 0 : Math.PI;
  const turn = Math.atan2(Math.sin(angle - level), Math.cos(angle - level));
  const r = 30;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  ctx.moveTo(hero.x + Math.cos(level) * PEG, hero.y);
  ctx.lineTo(hero.x + Math.cos(level) * (r + 10), hero.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(hero.x, hero.y, r, level, level + turn, turn < 0);
  ctx.stroke();
  if (!last) return;
  // Where the last shot's angle was.
  for (const [w, color] of [[5, INK], [2.5, '#ffffff']]) {
    ctx.beginPath();
    ctx.moveTo(hero.x + Math.cos(last.angle) * (r - 5), hero.y + Math.sin(last.angle) * (r - 5));
    ctx.lineTo(hero.x + Math.cos(last.angle) * (r + 6), hero.y + Math.sin(last.angle) * (r + 6));
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

/** The numbers, small, just past the pouch. */
function whisper(ctx, at, aim, W) {
  const { angle, power, facing, weak, matched } = aim;
  const words = weak ? 'Pull further' : `${Math.round(power * 100)}% · ${elevationOf(angle, facing)}°`;
  const x = clamp(at.x - Math.cos(angle) * 16, 46, W - 46);
  const y = at.y - Math.sin(angle) * 10 + 19;
  ctx.globalAlpha = 0.88;
  pill(ctx, words, x, y, matched ? GOLD : '#ffffff', 11);
  ctx.globalAlpha = 1;
}

/** The shadow of the last shot: how far the pouch was drawn, and which way. */
export function drawShadow(ctx, { hero, at, angle }) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#ffffff';
  const tied = astride(hero, angle, PEG);
  astride(at, angle, POUCH).forEach((lip, i) => {
    ctx.beginPath();
    ctx.moveTo(tied[i].x, tied[i].y);
    ctx.lineTo(lip.x, lip.y);
    ctx.stroke();
  });
  circle(ctx, at.x, at.y, POUCH + 1);
  ctx.stroke();
  ctx.restore();
}

/**
 * aim: { hero, handle, angle, power, facing, weak, kind, fury, path (screen points),
 * gear (paths of the weapons that go with the throw), last, matched, idle }.
 */
export function drawCatapult(ctx, aim, W, t) {
  const { hero, handle, angle, power, facing, weak, matched } = aim;
  const color = weak ? '#c9c6e8' : tension(power);
  ctx.save();
  ctx.lineJoin = 'round';
  // Waiting to be drawn, it stands back a little so that the keep can be seen.
  if (aim.idle) ctx.globalAlpha = 0.92;
  for (const path of aim.gear || []) flight(ctx, path, GEAR_BLUE, { weak, t, size: 3.4, skip: 22 });
  if (aim.path) flight(ctx, aim.path, color, { weak, t, size: 4.2, skip: 26 });
  pegs(ctx, hero, angle, matched);
  const shake = power > 0.96 ? Math.sin(t * 61) * 0.8 : 0;
  const at = { x: handle.x + shake, y: handle.y - shake };
  const tied = astride(hero, angle, PEG);
  astride(at, angle, POUCH).forEach((lip, i) => band(ctx, tied[i], lip, power, t));
  pouch(ctx, at, angle);
  ammo(ctx, at, angle, aim.kind, aim.fury);
  if (!aim.idle) {
    protractor(ctx, hero, angle, facing, aim.last);
    whisper(ctx, at, aim, W);
  }
  ctx.restore();
}

/** The snap after letting go: the empty pouch flies through and settles. */
export function drawRelease(ctx, { hero, angle, power, age }, t) {
  const stretch = (NEAR + power * DRAW) * Math.exp(-age * 9) * Math.cos(age * 34);
  const at = { x: hero.x - Math.cos(angle) * stretch, y: hero.y - Math.sin(angle) * stretch };
  ctx.save();
  ctx.globalAlpha = clamp((0.5 - age) / 0.18, 0, 1);
  pegs(ctx, hero, angle, false);
  const tied = astride(hero, angle, PEG);
  astride(at, angle, POUCH).forEach((lip, i) => band(ctx, tied[i], lip, Math.abs(stretch) / (NEAR + DRAW), t));
  pouch(ctx, at, angle);
  if (age < 0.18) {
    // Lines of speed off the pegs, the way the shot went.
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    for (const from of astride(hero, angle, PEG)) {
      const out = 14 + age * 320;
      ctx.beginPath();
      ctx.moveTo(from.x + Math.cos(angle) * out, from.y + Math.sin(angle) * out);
      ctx.lineTo(from.x + Math.cos(angle) * (out + 18), from.y + Math.sin(angle) * (out + 18));
      ctx.stroke();
    }
  }
  ctx.restore();
}
