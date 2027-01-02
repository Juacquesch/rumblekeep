// How good the computer is, and what beating it is worth. The keep and crew it brings
// always match yours; what changes is how well it chooses and how steady its hand is.
//
// skill: how shrewdly it picks targets, drives and times the rings (0 to 1).
// hand: the spread of its angle (radians) and of its draw, the share of that spread it
//       keeps once it has found its range, and how often it settles for a lesser shot.
// wary: the chance it takes in a shield or air defence standing against it this turn.
// lag: the chance each of its heroes is a level behind yours.
// pay: what the purse is multiplied by, win or lose.
export const DIFFICULTIES = [
  {
    id: 'squire', name: 'Squire', blurb: 'Still finding their range. Room to try a new hero.',
    skill: 0.12, lag: 1, pay: 0.7, hand: { angle: 0.16, power: 0.14, settles: 0.82, blunder: 0.7, wary: 0 },
  },
  {
    id: 'knight', name: 'Knight', blurb: 'A fair fight. Misses often enough to punish.',
    skill: 0.26, lag: 0.6, pay: 1, hand: { angle: 0.095, power: 0.078, settles: 0.72, blunder: 0.45, wary: 0.45 },
  },
  {
    id: 'warlord', name: 'Warlord', blurb: 'Rarely wastes a shot once they have your range.',
    skill: 0.55, lag: 0.15, pay: 1.5, hand: { angle: 0.042, power: 0.032, settles: 0.55, blunder: 0.18, wary: 0.85 },
  },
  {
    id: 'legend', name: 'Legend', blurb: 'Aims like a surveyor and forgets nothing.',
    skill: 0.92, lag: 0, pay: 2.2, hand: { angle: 0.009, power: 0.007, settles: 0.5, blunder: 0, wary: 1 },
  },
];

export const DIFFICULTY_BY_ID = Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d]));
export const DEFAULT_DIFFICULTY = 'knight';
export const cleanDifficulty = (id) => (DIFFICULTY_BY_ID[id] ? id : DEFAULT_DIFFICULTY);
