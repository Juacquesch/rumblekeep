// Who is ahead, by the rules of the mode being played. The same reckoning feeds the
// score on screen during a battle and the verdict when its rounds run out.
import { SUDDEN_DEATH_ROUND } from './config.js';
import { castleHealth } from './castle.js';
import { CROWNS } from './data/modes.js';

/** Which of two is ahead: 0, 1, or null when they are level. */
const lead = (a, b) => (Math.abs(a - b) < 0.0005 ? null : a > b ? 0 : 1);

const sum = (list, key) => list.reduce((n, item) => n + item[key], 0);

/** Everything a side started with that can be destroyed: its walls and its crew. */
export const poolOf = (side) => sum(side.castle.cells, 'max') + sum(side.crew, 'max');

export function standing(state) {
  const castle = state.sides.map((s) => castleHealth(s.castle));
  const alive = state.sides.map((s) => s.crew.filter((h) => h.alive).length);
  const health = state.sides.map((s) => sum(s.crew, 'hp') / Math.max(1, sum(s.crew, 'max')));
  // Repairs can be destroyed all over again, so this may pass the whole of what was there.
  const destroyed = state.sides.map((s, i) => s.tally.dmgDealt / Math.max(1, state.sides[1 - i].pool));
  const crowns = {
    castle: lead(...castle),
    crew: lead(...alive) ?? lead(...health),
    destroyed: lead(...destroyed),
  };
  const held = [0, 1].map((side) => CROWNS.filter((c) => crowns[c.id] === side).length);
  let leader;
  if (state.mode === 'conquest') leader = crowns.destroyed ?? crowns.castle ?? lead(...health);
  else if (state.mode === 'crowns') leader = lead(...held) ?? crowns.destroyed ?? crowns.castle;
  else leader = crowns.castle ?? lead(...state.sides.map((s) => sum(s.crew, 'hp')));
  return { castle, alive, health, destroyed, crowns, held, leader };
}

/** Last Stand: once sudden death sets in, nothing heals or repairs any more. */
export const noHealing = (state) => state.mode === 'laststand'
  && state.round >= SUDDEN_DEATH_ROUND
  && (!state.rules || state.rules.events);

/** Throws still to come in the whole match, this turn's included. */
export const throwsLeft = (state, rounds) => Math.max(0, rounds - state.round + 1);
