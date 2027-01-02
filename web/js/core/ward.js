// The shield a Ward Stone raises: a curved wall standing ahead of a keep, from the ground
// up and over its roof to a little past the middle. It keeps out whatever meets it from
// the front. From behind, or from underneath, there is nothing in the way.
import { halfSpan, castleHeight, toLocal, toWorld } from './castle.js';

/** How far round the curve runs, from the ground in front (0) towards the back. */
export const SHIELD_SWEEP = (100 * Math.PI) / 180;
const LOW = -0.3; // a little under the ground, for what rolls up out of a dip

const curve = (castle) => ({ a: halfSpan(castle) + 34, b: castleHeight(castle) + 44 });

/** A point of the shield, `angle` round from the front and `out` beyond it. */
export function shieldPoint(castle, angle, out = 0) {
  const { a, b } = curve(castle);
  return toWorld(castle, castle.facing * (a + out) * Math.cos(angle), -(b + out) * Math.sin(angle));
}

/** A world point as the shield sees it: `far` under 1 is behind the curve. */
function measure(castle, x, y) {
  const { a, b } = curve(castle);
  const local = toLocal(castle, x, y);
  const u = (local.x * castle.facing) / a;
  const v = -local.y / b;
  return { far: u * u + v * v, angle: Math.atan2(v, u) };
}

const covered = (angle) => angle >= LOW && angle <= SHIELD_SWEEP;

/** Whether something going from (x0, y0) to (x1, y1) comes up against the shield. */
export function meetsShield(castle, x0, y0, x1, y1) {
  if (!(castle.ward > 0)) return false;
  const to = measure(castle, x1, y1);
  return to.far <= 1 && covered(to.angle) && measure(castle, x0, y0).far > 1;
}

/** Whether a blast at (x, y) goes off on the far side of the shield from the keep. */
export function shieldedFrom(castle, x, y) {
  if (!(castle.ward > 0)) return false;
  const at = measure(castle, x, y);
  return at.far > 1 && covered(at.angle);
}
