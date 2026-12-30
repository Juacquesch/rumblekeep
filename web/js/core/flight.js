// How a shot moves. The real thing, the computer's search and the aim line all use this,
// so that what one of them expects is what another does.
import { GRAVITY, DT, CELL_W } from './config.js';
import { heightAt } from './terrain.js';
import { castleWidth } from './castle.js';

const BURROW_SPEED = 430;
const BURROW_DEPTH = 16;

/** The flight numbers of a new shot. */
export const flightOf = (spec, x, y, angle, speed) => {
  const vx = Math.cos(angle) * speed;
  return {
    x, y, vx, vy: Math.sin(angle) * speed, age: 0,
    gravity: spec.gravity,
    windMult: spec.wind,
    fuel: spec.fuel || 0, // a rocket flies dead straight while it lasts
    pull: spec.returns ? -Math.sign(vx) * spec.returns : 0, // a boomerang is drawn back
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
