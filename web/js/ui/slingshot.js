// Drag-back aiming, shared by real battles and the practice range.
import { clamp } from '../core/config.js';
import { heroPos, halfSpan } from '../core/castle.js';
import { previewPath, previewGear, shotSpec } from '../core/battle.js';
import { worldToScreen } from '../render/scene.js';

export const MIN_POWER = 0.15; // a shorter pull is a change of mind, not a shot

/** How far to drag for full power, in screen pixels. */
export const aimPixels = (W) => clamp(Math.round(W * 0.15), 130, 190);

export function heroScreen(scene, state, side, crew, W, H) {
  const s = state.sides[side];
  const p = heroPos(s.castle, s.crew[crew]);
  return worldToScreen(scene.camera, W, H, p.x, p.y - 4);
}

/** The aim made by pressing at `from` and dragging to `to`, or null if barely moved. */
export function pull(from, to, W) {
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  const length = Math.hypot(dx, dy);
  if (length < 6) return null;
  return { angle: Math.atan2(dy, dx), power: clamp(length / aimPixels(W), 0, 1) };
}

/** Close enough to the last shot to call it the same one. */
const sameShot = (a, b) => !!a && !!b && Math.abs(a.power - b.power) < 0.015
  && Math.abs(Math.atan2(Math.sin(a.angle - b.angle), Math.cos(a.angle - b.angle))) < 0.022;

/**
 * How a hero's volley lies about the dots: null for a single throw, half the angle of the
 * fan (in radians) for shots that scatter, and zero for a stream down one path.
 */
function spreadOf(state, side, crew, fury) {
  const { count, spread } = shotSpec(state, side, state.sides[side].crew[crew], fury);
  return count > 1 ? (((count - 1) / 2) * (spread || 0) * Math.PI) / 180 : null;
}

/** The aim dots of a pull, where they appear on screen. */
const dotsOf = (scene, state, side, crew, aim, W, H) => previewPath(state, crew, aim.angle, aim.power, side)
  .map((p) => worldToScreen(scene.camera, W, H, p.x, p.y));

/** What the scene needs to draw an aim being drawn, and the last shot under it. */
export function aimOverlay(scene, state, side, crew, aim, W, H, { last = null, fury = false } = {}) {
  const { castle } = state.sides[side];
  return {
    hero: heroScreen(scene, state, side, crew, W, H),
    facing: castle.facing,
    // The edge of the keep that faces the enemy: the figures go just past it.
    front: worldToScreen(scene.camera, W, H, castle.x + castle.facing * halfSpan(castle), castle.y).x,
    angle: aim.angle,
    power: aim.power,
    weak: aim.power < MIN_POWER,
    spread: spreadOf(state, side, crew, fury),
    dots: dotsOf(scene, state, side, crew, aim, W, H),
    ghost: last && dotsOf(scene, state, side, crew, last, W, H),
    // The weapons follow the angle; their strength is their own.
    gear: previewGear(state, aim.angle, side).map((g) => g.points.map((p) => worldToScreen(scene.camera, W, H, p.x, p.y))),
    last,
    matched: sameShot(aim, last),
  };
}

/** Before a pull there is only the shadow of the last shot, if there was one. */
export function idleOverlay(scene, state, side, crew, W, H, { last = null } = {}) {
  return last ? { idle: true, ghost: dotsOf(scene, state, side, crew, last, W, H) } : null;
}
