// The tunes: laid-back loops of electric piano, round bass, warm hand drums and a
// mallet hook. Pure arithmetic, so a test can read them without a sound card.
//
// A loop is 32 bars in four parts: it opens, finds its groove, lifts, then takes a
// breath and comes round again.

export const STEPS = 16; // sixteenth notes to a bar
export const BARS = 32;
export const LOOP = STEPS * BARS;

const CHORDS = {
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m9: [0, 3, 10, 14], nine: [0, 4, 10, 14], sus: [0, 5, 7, 10], add9: [0, 4, 7, 14],
};

// Two progressions per mood, two bars to a chord: [semitones above the key, chord].
const MOODS = {
  sunny: {
    scale: [0, 2, 4, 7, 9],
    home: [[0, 'maj7'], [9, 'm7'], [2, 'm7'], [7, 'nine']],
    away: [[5, 'maj7'], [4, 'm7'], [2, 'm9'], [7, 'sus']],
  },
  dusk: {
    scale: [0, 3, 5, 7, 10],
    home: [[0, 'm7'], [5, 'nine'], [10, 'maj7'], [3, 'maj7']],
    away: [[8, 'maj7'], [3, 'add9'], [5, 'm9'], [7, 'sus']],
  },
};

// A hook is a call and its answer, two bars each: [step, scale degree, length in steps].
const HOOKS = [
  [
    [[0, 4, 3], [3, 5, 3], [6, 7, 4], [12, 5, 2], [14, 4, 2], [16, 2, 6], [26, 3, 2], [28, 4, 4]],
    [[0, 7, 3], [3, 5, 3], [6, 4, 2], [8, 2, 4], [16, 3, 3], [19, 2, 3], [22, 0, 8]],
  ],
  [
    [[2, 2, 2], [4, 4, 2], [6, 5, 4], [12, 4, 3], [18, 5, 2], [20, 7, 2], [22, 8, 6]],
    [[2, 7, 2], [4, 5, 2], [6, 4, 4], [12, 2, 3], [16, 4, 2], [18, 2, 2], [20, 1, 2], [22, 0, 8]],
  ],
  [
    [[0, 5, 6], [6, 4, 2], [8, 2, 4], [14, 4, 2], [16, 5, 4], [22, 7, 2], [24, 5, 6]],
    [[0, 4, 6], [6, 2, 2], [8, 1, 4], [14, 2, 2], [16, 0, 10], [28, 2, 2], [30, 3, 2]],
  ],
];

// Keys are MIDI numbers, so that no two worlds need sit in the same place.
export const SONGS = {
  menu: { mood: 'sunny', key: 60, bpm: 90, hook: 0 },
  vale: { mood: 'sunny', key: 62, bpm: 92, hook: 1 },
  frost: { mood: 'dusk', key: 57, bpm: 80, hook: 2 },
  ember: { mood: 'dusk', key: 62, bpm: 96, hook: 1 },
  glowcap: { mood: 'dusk', key: 55, bpm: 86, hook: 0 },
  depths: { mood: 'dusk', key: 64, bpm: 78, hook: 2 },
  skyreach: { mood: 'sunny', key: 65, bpm: 94, hook: 0 },
  dunes: { mood: 'sunny', key: 58, bpm: 84, hook: 2 },
  mire: { mood: 'dusk', key: 60, bpm: 82, hook: 1 },
  blossom: { mood: 'sunny', key: 67, bpm: 82, hook: 2 },
  rustleaf: { mood: 'dusk', key: 59, bpm: 90, hook: 0 },
  sugarloaf: { mood: 'sunny', key: 64, bpm: 100, hook: 1 },
  coral: { mood: 'sunny', key: 55, bpm: 88, hook: 0 },
  thunder: { mood: 'dusk', key: 53, bpm: 98, hook: 2 },
};

export const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const stepSeconds = (song) => 60 / SONGS[song].bpm / 4;

/**
 * Everything that sounds on one sixteenth of the loop, as
 * { voice, midi?, len (in steps), gain, late (a swing, in steps) }.
 * `tense` adds a driving layer for the closing throws.
 */
export function notesAt(name, index, tense = false) {
  const { mood, key, hook } = SONGS[name];
  const { scale, home, away } = MOODS[mood];
  const i = ((index % LOOP) + LOOP) % LOOP;
  const bar = Math.floor(i / STEPS);
  const s = i % STEPS;
  const part = Math.floor(bar / 8); // 0 opening, 1 groove, 2 lift, 3 breath
  const chords = part === 2 ? away : home;
  const [root, kind] = chords[Math.floor((bar % 8) / 2)];
  const tones = CHORDS[kind].map((n) => key + root + n - (root > 6 ? 12 : 0));
  const bass = key - 24 + root - (root > 6 ? 12 : 0);
  const out = [];
  const late = s % 2 ? 0.24 : 0;
  const play = (voice, len, gain, midi) => out.push({ voice, len, gain, late, ...(midi === undefined ? {} : { midi }) });
  const degree = (d) => key + scale[((d % scale.length) + scale.length) % scale.length] + 12 * Math.floor(d / scale.length);

  // Chords: a soft push on the beat and an answering one off it.
  const strum = (len, gain) => tones.forEach((n) => play('keys', len, gain, n));
  if (part === 0 || part === 3) {
    if (s === 0) strum(12, 0.034);
    if (s === 10 && part === 0) strum(5, 0.02);
    if (s === 0 && bar % 2 === 0) tones.slice(0, 3).forEach((n) => play('pad', 30, 0.018, n));
  } else {
    if (s === 0) strum(6, 0.034);
    if (s === 6) strum(3, 0.022);
    if (s === 11) strum(4, 0.026);
  }

  // Bass: it walks, and leans into the next chord.
  if (s === 0) play('bass', part === 0 ? 9 : 5, 0.17, bass);
  if (part === 1 || part === 2) {
    if (s === 7) play('bass', 2, 0.11, part === 2 ? bass + 12 : bass);
    if (s === 10) play('bass', 3, 0.14, bass + 7);
    if (s === 14) play('bass', 2, 0.1, bar % 2 ? bass + 10 : bass + 12);
  } else if (s === 10) play('bass', 4, 0.11, bass + 7);

  // Drums, warm and unhurried: a soft kick under a hand drum. Nothing bright, nothing that clicks.
  if (part === 1 || part === 2) {
    if (s === 0 || s === 10 || (s === 7 && bar % 2)) play('kick', 1, s ? 0.13 : 0.17);
    if (s === 4 || s === 12) play('drum', 1, 0.11);
    if (s === 14) play('drum', 1, 0.045);
    if (part === 2 && s === 7 && !(bar % 2)) play('drum', 1, 0.04);
  } else {
    if (part === 3 && s === 0) play('kick', 1, 0.12);
    if (part === 3 && s === 12) play('drum', 1, 0.07);
    if (part === 0 && bar >= 4 && s === 8) play('drum', 1, 0.055);
  }
  // A roll on the toms to bring it round.
  if ((bar % 8 === 7) && part !== 0 && s >= 10 && s % 2 === 0) play('tom', 2, 0.05 + (s - 10) * 0.008, key - 12 + (s - 10));

  // The hook: call, answer, call, answer.
  const phrase = HOOKS[hook][Math.floor(bar / 2) % 2];
  const at = (bar % 2) * STEPS + s;
  for (const [step, d, len] of phrase) {
    if (step !== at) continue;
    if (part === 0 && bar >= 4) play('mallet', len, 0.045, degree(d) + 12);
    if (part === 1) play('mallet', len, 0.085, degree(d) + 12);
    if (part === 2) play('whistle', len, 0.052, degree(d + 2) + 12);
    if (part === 3 && bar % 8 < 6) play('mallet', len * 2, 0.05, degree(d) + 12); // left to ring
  }
  // Under the lift, the chord rolls by in quick plucks.
  if (part === 2 && s % 2 === 1) play('pluck', 2, 0.022, tones[(s >> 1) % tones.length] + 12);

  if (tense) {
    if (s % 4 === 0) play('kick', 1, 0.11);
    if (s % 2 === 0) play('pluck', 1, s % 8 === 0 ? 0.055 : 0.036, bass + 24);
    if (s % 4 === 2) play('drum', 1, 0.05);
  }
  return out;
}
