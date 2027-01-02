// Aiming, kept quiet: a short string of dots along the start of the flight. The harder the
// pull, the further apart they lie; how they bend shows the arc. A hero who throws more
// than one thing also gets a faint band along the dots: opening out as wide as the shots
// scatter, or two lines running alongside when they all take the same path. The last throw
// stays behind as hollow dots to lay the new ones over. Everything is a fixed size on screen.
import { clamp, lerp } from '../core/config.js';
import { circle, INK } from './draw.js';

const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui';
const NEAR = 4.8; // radius of the first dot
const FAR = 2.4; // and of the last
const BAND = 150; // how far the band reaches before it has faded out
const GOLD = '#ffd23f';
const GEAR_BLUE = '#8fdcff';

/** Degrees above the horizontal, towards the enemy. */
const elevationOf = (angle, facing) => Math.round((Math.atan2(-Math.sin(angle), Math.cos(angle) * facing) * 180) / Math.PI);

const sizeOf = (i, count, scale) => lerp(NEAR, FAR, count > 1 ? i / (count - 1) : 0) * scale;

function dots(ctx, points, color, scale) {
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = color;
  points.forEach((p, i) => {
    circle(ctx, p.x, p.y, sizeOf(i, points.length, scale));
    ctx.fill();
    ctx.stroke();
  });
}

/** Where the last throw went: the same string of dots, hollow. */
function shadow(ctx, points, scale) {
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  points.forEach((p, i) => {
    circle(ctx, p.x, p.y, sizeOf(i, points.length, scale));
    ctx.stroke();
  });
}

/** The first `reach` pixels of the way through `points`, carried straight on if they stop short. */
function spine(points, reach) {
  const out = [{ ...points[0], s: 0 }];
  for (let i = 1; i < points.length; i++) {
    const from = out.at(-1);
    const length = Math.hypot(points[i].x - from.x, points[i].y - from.y);
    if (!length) continue;
    const u = Math.min(1, (reach - from.s) / length);
    out.push({ x: from.x + (points[i].x - from.x) * u, y: from.y + (points[i].y - from.y) * u, s: from.s + length * u });
    if (u < 1) break;
  }
  const end = out.at(-1);
  if (end.s < reach && out.length > 1) {
    const before = out.at(-2);
    const u = (reach - end.s) / (end.s - before.s);
    out.push({ x: end.x + (end.x - before.x) * u, y: end.y + (end.y - before.y) * u, s: reach });
  }
  return out;
}

/**
 * The shape of a volley, laid along the dots: two thin edges with a breath of light between.
 * `half` is half the angle the shots scatter over; none, and the edges run alongside.
 */
function band(ctx, { hero, angle, spread: half, dots: points }, scale) {
  const start = { x: hero.x + Math.cos(angle) * 14 * scale, y: hero.y + Math.sin(angle) * 14 * scale };
  const reach = BAND * scale;
  // Dots that start behind the hand would fold the band back on itself.
  const ahead = points.filter((p) => (p.x - start.x) * Math.cos(angle) + (p.y - start.y) * Math.sin(angle) > 4);
  const way = spine([start, ...(ahead.length ? ahead : [{ x: start.x + Math.cos(angle) * reach, y: start.y + Math.sin(angle) * reach }])], reach);
  const edges = [1, -1].map((side) => way.map((p, i) => {
    const a = way[Math.max(0, i - 1)];
    const b = way[Math.min(way.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const wide = side * ((half ? 6 : 9) * scale + Math.tan(half) * p.s);
    return [p.x - ((b.y - a.y) / length) * wide, p.y + ((b.x - a.x) / length) * wide];
  }));
  const end = way.at(-1);
  const fade = (alpha) => {
    const g = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(255, 255, 255, ${alpha * 0.7})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    return g;
  };
  const trace = (line) => line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.beginPath();
  trace(edges[0]);
  for (const [x, y] of [...edges[1]].reverse()) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fade(half ? 0.3 : 0.18);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = fade(0.75);
  for (const line of edges) {
    ctx.beginPath();
    trace(line);
    ctx.stroke();
  }
}

/** The paths of the castle weapons that go with the throw, as small blue dots. */
function weapons(ctx, path) {
  const gap = 20;
  let next = 56; // clear of the keep
  let gone = 0;
  ctx.fillStyle = GEAR_BLUE;
  for (let i = 1; i < path.length; i++) {
    const length = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    while (length > 0 && next <= gone + length) {
      const u = (next - gone) / length;
      circle(ctx, lerp(path[i - 1].x, path[i].x, u), lerp(path[i - 1].y, path[i].y, u), 2.2);
      ctx.fill();
      next += gap;
    }
    gone += length;
  }
}

function words(ctx, text, x, y, size, color) {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(18, 13, 46, 0.7)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/**
 * Strength and angle, in small print, in one fixed spot: straight under your own keep,
 * going wherever it goes. Only the cards along the bottom of the screen can push it up.
 */
function figures(ctx, aim, W, H) {
  const { foot, angle, power, facing, weak, matched, last } = aim;
  const x = clamp(foot.x, 70, W - 70);
  const y = Math.min(foot.y + 22, H - (last ? 146 : 132));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (weak) {
    words(ctx, 'Pull further', x, y, 11, '#c9c6e8');
    return;
  }
  words(ctx, `${Math.round(power * 100)}%  ${elevationOf(angle, facing)}°`, x, y, 12, matched ? GOLD : '#ffffff');
  if (last) words(ctx, `last ${Math.round(last.power * 100)}%  ${elevationOf(last.angle, facing)}°`, x, y + 14, 10, '#b9b4e8');
}

/**
 * aim: { hero, foot (under the middle of the keep), angle, power, facing, weak, matched, spread (null for one shot, else half
 * the scatter in radians), dots, ghost (dots of the last throw), gear (paths of the weapons), last, idle }, with
 * every point in screen pixels.
 */
export function drawAim(ctx, aim, W, H, zoom) {
  const scale = clamp(zoom, 0.75, 1.15);
  ctx.save();
  if (aim.ghost) shadow(ctx, aim.ghost, scale);
  if (!aim.idle) {
    ctx.globalAlpha = aim.weak ? 0.4 : 1;
    if (aim.spread !== null) band(ctx, aim, scale);
    for (const path of aim.gear || []) weapons(ctx, path);
    dots(ctx, aim.dots, aim.matched ? GOLD : '#ffffff', scale);
    ctx.globalAlpha = 1;
    figures(ctx, aim, W, H);
  }
  ctx.restore();
}
