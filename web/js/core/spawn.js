// Making one thing in flight out of another.
import { MAX_PROJECTILES } from './config.js';

/** What the small pieces that come off a shot do not carry away with them. */
export const PLAIN_PIECE = { cluster: 0, thunder: 0, springs: 0, seek: 0, leech: 0, chill: false, kindled: false };
/** The tricks that belong to one hero each: a shot carries only those its hero has. */
export const TRICKS = [
  'lights', 'steal', 'flash', 'harden', 'knock', 'venom', 'reel', 'fright', 'ramp', 'home', 'fungus', 'melt', 'cloud', 'seeker', 'swallow',
];
const NO_TRICKS = Object.fromEntries(TRICKS.map((name) => [name, 0]));
/** Every hero's own way of flying, switched off. */
const STRAIGHT = {
  drag: 0, weave: 0, zigzag: 0, pulse: 0, leaf: 0, leafAt: undefined, blink: 0, stoop: 0, pounce: 0, split: 0,
  puffs: 0, markAt: undefined, markX: undefined, braid: 0, ox: 0, oy: 0,
};
/** Nor do they fly or land the way their parent did: a piece is only a piece. */
export const PLAIN_CHILD = {
  ...PLAIN_PIECE, ...NO_TRICKS, ...STRAIGHT, puffed: false, loop: 0, plunge: 0, hops: 0, fuse: 0, resting: false, bullseye: 0, drip: 0, wildfire: 0, reborn: 0,
};

export const copy = (state, p) => ({
  ...p, doomedBy: undefined, id: state.nextId++, rings: [...p.rings], skip: [...p.skip], seen: [...p.seen],
  // A beam split by a ring remembers the way it came.
  ...(p.legs ? { legs: p.legs.map((leg) => ({ ...leg })), hurt: [], felled: [...p.felled], bored: [...p.bored] } : {}),
});

/** Puts one more thing in the air, unless the sky is already full. */
export function addChild(state, child) {
  const live = state.projectiles.reduce((n, q) => n + (q.dead ? 0 : 1), 0);
  if (live >= MAX_PROJECTILES) return false;
  state.projectiles.push(child);
  return true;
}

/** A plain new thing that takes its side and strength from `parent`, or null if there is no room. */
export function spawn(state, parent, props) {
  const child = Object.assign(copy(state, parent), PLAIN_CHILD, { dead: false, age: 0, leftOwn: true, ...props });
  return addChild(state, child) ? child : null;
}
