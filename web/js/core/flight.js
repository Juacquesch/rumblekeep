// How a shot moves. The real thing, the computer's search and the aim line all use this,
// so that what one of them expects is what another does.
import { GRAVITY, DT, CELL_W } from './config.js';
import { heightAt } from './terrain.js';
import { castleWidth } from './castle.js';

const BURROW_SPEED = 430;
const BURROW_DEPTH = 16;
const WEAVE_RATE = 9; // radians a second, for a shot that snakes
const LOOP_RATE = 15; // and for one that loops the loop
const PLUNGE_PACE = 260; // how fast an anchor is already falling as it lets go

/** The flight numbers of a new shot. */
export const flightOf = (spec, x, y, angle, speed) => {
  const vx = Math.cos(angle) * speed;
  return {
    x, y, vx, vy: Math.sin(angle) * speed, age: 0,
    gravity: spec.gravity,
    windMult: spec.wind,
    fuel: spec.fuel || 0, // a rocket flies dead straight while it lasts
    pull: spec.returns ? -Math.sign(vx) * spec.returns : 0, // a boomerang is drawn back
    weave: spec.weave || 0,
    phase: 0, // where in its weave a shot sets off
    loop: spec.loop || 0,
    plunge: spec.plunge || 0,
  };
};

/** One frame in the air. */
export function fly(state, p) {
  p.age += DT;
  if (p.age > p.fuel) {
    p.vy += GRAVITY * state.gravityMult * p.gravity * DT;
    p.vx += state.wind * p.windMult * DT;
  }
  p.vx += p.pull * DT;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  // Weaving and looping are laid over the arc: they move the shot without bending its course.
  if (p.weave) {
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const side = p.weave * (Math.sin(p.age * WEAVE_RATE + p.phase) - Math.sin((p.age - DT) * WEAVE_RATE + p.phase));
    p.x -= (p.vy / speed) * side;
    p.y += (p.vx / speed) * side;
  }
  if (p.loop) {
    const now = p.age * LOOP_RATE;
    const before = (p.age - DT) * LOOP_RATE;
    p.x += (Math.sign(p.vx) || 1) * p.loop * (Math.sin(now) - Math.sin(before));
    p.y += p.loop * (Math.cos(now) - Math.cos(before));
  }
  // At the top of its arc an anchor stops going anywhere but down.
  if (p.plunge && p.vy >= 0 && p.age > 0.15) {
    Object.assign(p, { plunge: 0, plunging: true, vx: 0, vy: PLUNGE_PACE, windMult: 0, gravity: p.gravity * 2.2 });
  }
}

/** A worm that has met the ground carries on underneath it, the way it was flying. */
export function startBurrow(ball, vx) {
  ball.burrow = true;
  ball.dir = Math.sign(vx) || 1;
  ball.dug = 0;
}

/** One frame underground. True once it is time to come up: under a keep, or worn out. */
export function burrowStep(state, ball, owner, reach) {
  ball.x += ball.dir * BURROW_SPEED * DT;
  ball.dug += BURROW_SPEED * DT;
  ball.y = heightAt(state.h, ball.x) + BURROW_DEPTH;
  const under = state.sides.findIndex(({ castle }, side) => side !== owner
    && Math.abs(ball.x - castle.x) <= castleWidth(castle) / 2 - CELL_W * 0.4);
  return under >= 0 || ball.dug >= reach;
}
