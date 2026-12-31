// World and rules constants. World units are pixels at zoom 1; y grows downward.
export const WORLD_W = 3200;
export const WORLD_H = 1500;
export const COL_W = 4;
export const GROUND_BASE = 1000;
export const CEIL_Y = 560; // terrain can never rise above this
export const BEDROCK_Y = 1300; // craters can never dig below this
export const LIQUID_Y = 1215;

export const GRAVITY = 900;
export const DT = 1 / 120;

export const MAX_ROUNDS = 28; // a round is one player's attack
export const SUDDEN_DEATH_ROUND = 23;
export const OMEN_ROUNDS = [7, 13, 19];
export const MIN_GAP = 700; // castle centre to castle centre
export const MAX_GAP = 1800;

export const CELL_W = 60;
export const CELL_H = 54;
export const BASE_H = 42; // the hull below the first floor, with its wheels and two spots for gear
export const CHAR_R = 16;
export const CHAR_HP = 125;
export const FURY_MAX = 100;
export const MAX_FOUNDATIONS = 3;
export const MAX_PROJECTILES = 24;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
