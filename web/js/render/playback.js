// How a throw is shown: a little slower than life so that it can be followed, and drawn
// between two steps of the rules so that it glides at any screen rate. The rules never see it.

/** Seconds of the match per second on screen: a throw is about a quarter longer to watch. */
export const PACE = 0.8;
/** For the moments worth watching. */
export const SLOW_PACE = 0.4;
const LEAP = 80; // further than anything flies in one step: it was set down there

/** A lantern waiting for the word is not slowed: nothing there needs longer to be seen. */
export const paceOf = (state) => (state.projectiles.some((p) => p.hovering && !p.dead) ? 1 : PACE);

/** `p` as it is to be drawn, `alpha` of the way from its last step to its latest. */
export function between(p, alpha) {
  if (!(alpha >= 0) || alpha >= 1 || p.px === undefined || p.kind === 'beam') return p;
  const dx = p.x - p.px;
  const dy = p.y - p.py;
  if (dx * dx + dy * dy > LEAP * LEAP) return p;
  return { ...p, x: p.px + dx * alpha, y: p.py + dy * alpha };
}
