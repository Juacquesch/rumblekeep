// Drag-back aiming, shared by real battles and the practice range.
import { clamp } from '../core/config.js';
import { heroPos } from '../core/castle.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { previewPath } from '../core/battle.js';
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

/** Where the drawn-back handle sits for an aim. */
export const handleAt = (hero, { angle, power }, W) => ({
  x: hero.x - Math.cos(angle) * power * aimPixels(W),
  y: hero.y - Math.sin(angle) * power * aimPixels(W),
});

/** Close enough to the last shot to call it the same one. */
const sameShot = (a, b) => !!b && Math.abs(a.power - b.power) < 0.015
  && Math.abs(Math.atan2(Math.sin(a.angle - b.angle), Math.cos(a.angle - b.angle))) < 0.022;

/** What the catapult holds for a hero. */
const loaded = (state, side, crew, fury) => ({ kind: HERO_BY_ID[state.sides[side].crew[crew].type].shot.kind, fury });

/** What the scene needs to draw the catapult and the short aim line. */
export function aimOverlay(scene, state, side, crew, aim, W, H, { last = null, fury = false } = {}) {
  const hero = heroScreen(scene, state, side, crew, W, H);
  return {
    ...loaded(state, side, crew, fury),
    hero,
    handle: handleAt(hero, aim, W),
    facing: state.sides[side].castle.facing,
    angle: aim.angle,
    power: aim.power,
    weak: aim.power < MIN_POWER,
    path: previewPath(state, crew, aim.angle, aim.power, side),
    last,
    matched: sameShot(aim, last),
    floor: H - 190,
  };
}

/** The catapult waiting to be drawn: loaded, slack, and set as the last shot was. */
export function idleOverlay(scene, state, side, crew, W, H, { last = null, fury = false } = {}) {
  const hero = heroScreen(scene, state, side, crew, W, H);
  const facing = state.sides[side].castle.facing;
  const angle = last ? last.angle : (facing > 0 ? -Math.PI / 5 : (-Math.PI * 4) / 5);
  const power = 46 / aimPixels(W);
  return {
    ...loaded(state, side, crew, fury), hero, handle: handleAt(hero, { angle, power }, W), facing, angle, power, idle: true,
  };
}

/** The last shot's shadow, as it would be drawn around this hero now. */
export function shadowOverlay(hero, last, facing, W, label) {
  return { hero, at: handleAt(hero, last, W), angle: last.angle, power: last.power, facing, label };
}
