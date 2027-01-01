// Aiming: one gauge round your hero, made like the fuel gauge, that reads the whole
// shot. The ring fills with the strength, the wedge and arrowhead give the angle, and
// the two figures sit on the rim. A small sling inside it gives the feel of a draw.
// Everything is a fixed size on screen.
import { clamp, lerp } from '../core/config.js';
import { INK, circle, inked, rr } from './draw.js';
import { drawProjectile } from './worldart.js';

const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui';
const R = 44; // radius of the gauge
const BAND = 8; // and the width of its track
const GAP = Math.PI / 2; // left open at the bottom, where the figures sit
const SWEEP = Math.PI * 2 - GAP;
const PEG = 12; // half the gap between the two ends the sling is tied to
const POUCH = 8;
const NEAR = 18; // how far back the pouch sits with no strength in it
const DRAW = 54; // and how much further at full strength
const GOLD = '#ffd23f';
const GEAR_BLUE = '#8fdcff';
const TRACK = 'rgba(14, 10, 40, 0.78)';

/** Degrees above the horizontal, towards the enemy. */
export const elevationOf = (angle, facing) => Math.round((Math.atan2(-Math.sin(angle), Math.cos(angle) * facing) * 180) / Math.PI);

/** Gold at a soft draw, through orange, to an angry red at full stretch. */
export const tension = (power) => `hsl(${Math.round(46 - power * 42)} ${Math.round(88 + power * 8)}% ${Math.round(60 - power * 4)}%)`;

/** Where the pouch is drawn for an aim: close to the hero, however long the drag was. */
export const pouchAt = (hero, { angle, power }) => ({
  x: hero.x - Math.cos(angle) * (NEAR + power * DRAW),
  y: hero.y - Math.sin(angle) * (NEAR + power * DRAW),
});

/** The place on the gauge `share` of the way round: from behind the hero, over the top, to the front. */
const dial = (facing, share) => (facing > 0
  ? Math.PI / 2 + GAP / 2 + SWEEP * share
  : Math.PI / 2 - GAP / 2 - SWEEP * share);

const along = (at, angle, out, side = 0) => ({
  x: at.x + Math.cos(angle) * out - Math.sin(angle) * side,
  y: at.y + Math.sin(angle) * out + Math.cos(angle) * side,
});

function stroke(ctx, width, color) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function arc(ctx, at, radius, from, to) {
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, from, to, to < from);
}

/** A stroke across the track, `share` of the way round. */
function notch(ctx, hero, facing, share, reach, width, color) {
  const a = dial(facing, share);
  const from = along(hero, a, R - reach);
  const to = along(hero, a, R + reach);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  stroke(ctx, width, color);
}

/** The ring itself: its track, how full it is, and where it was filled to last time. */
function gauge(ctx, hero, facing, { power, color, edge, last }) {
  ctx.lineCap = 'round';
  arc(ctx, hero, R, dial(facing, 0), dial(facing, 1));
  stroke(ctx, BAND + 5, edge);
  stroke(ctx, BAND, TRACK);
  if (power > 0) {
    arc(ctx, hero, R, dial(facing, 0), dial(facing, power));
    stroke(ctx, BAND - 2, color);
  }
  ctx.lineCap = 'butt';
  for (let i = 1; i < 10; i++) notch(ctx, hero, facing, i / 10, BAND / 2 - 1, 1.2, 'rgba(255, 255, 255, 0.3)');
  if (last === undefined) return;
  ctx.lineCap = 'round';
  notch(ctx, hero, facing, last, BAND / 2 + 3, 5, INK);
  notch(ctx, hero, facing, last, BAND / 2 + 3, 2.4, '#ffffff');
}

/** The angle, as on a protractor: from level ground up to the shot. */
function wedge(ctx, hero, angle, facing) {
  const level = facing > 0 ? 0 : Math.PI;
  const turn = Math.atan2(Math.sin(angle - level), Math.cos(angle - level));
  ctx.beginPath();
  ctx.moveTo(hero.x, hero.y);
  ctx.arc(hero.x, hero.y, R - BAND / 2 - 3, level, level + turn, turn < 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fill();
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(hero.x, hero.y);
  ctx.lineTo(hero.x + Math.cos(level) * (R - BAND), hero.y);
  stroke(ctx, 1.6, 'rgba(255, 255, 255, 0.75)');
  ctx.setLineDash([]);
}

/** An arrowhead riding the outside of the ring, the way the shot will go. */
function arrow(ctx, hero, angle, fill) {
  const tip = along(hero, angle, R + 19);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  for (const side of [8, -8]) {
    const base = along(hero, angle, R + 8, side);
    ctx.lineTo(base.x, base.y);
  }
  ctx.closePath();
  if (fill) inked(ctx, fill, 2.5);
  else {
    // Only an outline: where the last shot pointed.
    stroke(ctx, 4, INK);
    stroke(ctx, 1.8, '#ffffff');
  }
}

/** The figures, on a small dark plate like every other label in the game. */
function plate(ctx, x, y, parts, edge) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const widths = parts.map(([words, , size]) => {
    ctx.font = `900 ${size}px ${FONT}`;
    return ctx.measureText(words).width;
  });
  const gap = 7;
  const w = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + 20;
  rr(ctx, x - w / 2, y - 11, w, 22, 11);
  ctx.fillStyle = 'rgba(18, 13, 46, 0.95)';
  ctx.fill();
  stroke(ctx, 2, edge);
  let left = x - w / 2 + 10;
  parts.forEach(([words, color, size], i) => {
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(words, left, y + 1);
    left += widths[i] + gap;
  });
}

/** Two points square to the line of the shot, `half` either side of `at`. */
const astride = (at, angle, half) => [1, -1].map((s) => along(at, angle, 0, half * s));

/** A band from the hero's side to the pouch: it sags when slack and thins as it stretches. */
function band(ctx, from, to, power, t) {
  const sag = (1 - clamp(power * 2.4, 0, 1)) * 7;
  const shiver = power > 0.96 ? Math.sin(t * 70 + from.x) * 0.9 : 0;
  const width = lerp(3.4, 2.2, power);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo((from.x + to.x) / 2 + shiver, (from.y + to.y) / 2 + sag + shiver, to.x, to.y);
  stroke(ctx, width + 2.4, INK);
  stroke(ctx, width, tension(power));
}

function pouch(ctx, at, angle) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(...Object.values(along(at, angle, 1)), POUCH, angle + Math.PI * 0.52, angle + Math.PI * 1.48);
  stroke(ctx, 6.5, INK);
  stroke(ctx, 3.8, '#a36c3c');
}

function sling(ctx, hero, at, angle, power, t) {
  const tied = astride(hero, angle, PEG);
  astride(at, angle, POUCH).forEach((lip, i) => band(ctx, tied[i], lip, power, t));
  pouch(ctx, at, angle);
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

/** The shadow of the last shot: how far the pouch was drawn, and which way. */
export function drawShadow(ctx, { hero, at, angle }) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([4, 4]);
  const tied = astride(hero, angle, PEG);
  astride(at, angle, POUCH).forEach((lip, i) => {
    ctx.beginPath();
    ctx.moveTo(tied[i].x, tied[i].y);
    ctx.lineTo(lip.x, lip.y);
    stroke(ctx, 1.8, '#ffffff');
  });
  circle(ctx, at.x, at.y, POUCH + 1);
  stroke(ctx, 1.8, '#ffffff');
  ctx.restore();
}

/** The figures sit in the gap under the ring, and make way for the pouch when it is drawn down there. */
function platePlace(hero, handle, W) {
  const base = hero.y + R - 3;
  const near = clamp((76 - Math.abs(handle.x - hero.x)) / 24, 0, 1);
  return { x: clamp(hero.x, 62, W - 62), y: base + near * Math.max(0, handle.y + 22 - base) };
}

function figures(aim) {
  const { angle, power, facing, weak, matched, idle, last } = aim;
  if (idle) {
    if (!last) return [['Drag to aim', '#b9b4e8', 12]];
    return [['LAST', '#8f89c9', 9], [`${Math.round(last.power * 100)}%`, '#d8d4ff', 13], [`${elevationOf(last.angle, facing)}°`, '#d8d4ff', 13]];
  }
  if (weak) return [['Pull further', '#c9c6e8', 12]];
  return [
    [`${Math.round(power * 100)}%`, matched ? GOLD : tension(power), 15],
    [`${elevationOf(angle, facing)}°`, matched ? GOLD : '#ffffff', 15],
  ];
}

/**
 * aim: { hero, handle, angle, power, facing, weak, kind, fury, path (screen points),
 * gear (paths of the weapons that go with the throw), last, matched, idle }.
 */
export function drawAim(ctx, aim, W, t) {
  const { hero, handle, angle, power, facing, weak, matched, idle, last } = aim;
  const color = weak ? '#c9c6e8' : tension(power);
  const edge = matched ? GOLD : INK;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const path of aim.gear || []) flight(ctx, path, GEAR_BLUE, { weak, t, size: 3.4, skip: R + 22 });
  if (aim.path) flight(ctx, aim.path, color, { weak, t, size: 4.2, skip: R + 30 });

  // Waiting to be drawn, it stands back so that the keep can be seen.
  ctx.globalAlpha = idle ? 0.6 : 1;
  gauge(ctx, hero, facing, idle
    ? { power: last?.power || 0, color: 'rgba(216, 212, 255, 0.55)', edge: INK }
    : { power, color, edge, last: last?.power });
  if (!idle) wedge(ctx, hero, angle, facing);
  ctx.globalAlpha = 1;

  const shake = power > 0.96 ? Math.sin(t * 61) * 0.8 : 0;
  const at = { x: handle.x + shake, y: handle.y - shake };
  sling(ctx, hero, at, angle, power, t);
  ammo(ctx, at, angle, aim.kind, aim.fury);

  if (!idle) {
    if (last) arrow(ctx, hero, last.angle, null);
    arrow(ctx, hero, angle, color);
  }
  const label = platePlace(hero, handle, W);
  plate(ctx, label.x, label.y, figures(aim), matched ? GOLD : 'rgba(255, 255, 255, 0.24)');
  ctx.restore();
}

/** The snap after letting go: the pouch flies through and settles, and the ring bursts. */
export function drawRelease(ctx, { hero, angle, power, age }, t) {
  const stretch = (NEAR + power * DRAW) * Math.exp(-age * 9) * Math.cos(age * 34);
  const at = { x: hero.x - Math.cos(angle) * stretch, y: hero.y - Math.sin(angle) * stretch };
  ctx.save();
  ctx.globalAlpha = clamp((0.5 - age) / 0.18, 0, 1);
  sling(ctx, hero, at, angle, Math.abs(stretch) / (NEAR + DRAW), t);
  if (age < 0.28) {
    ctx.globalAlpha = 1 - age / 0.28;
    circle(ctx, hero.x, hero.y, R + age * 70);
    stroke(ctx, BAND * (1 - age / 0.28) + 1, tension(power));
  }
  ctx.restore();
}
