// All sound is synthesised here: no audio files.
//
// The palette is deliberately gentle. Only sine and triangle waves, soft attacks,
// wooden taps and small bells, filtered noise for thumps and water, a little room
// reverb, and a low-pass and compressor over everything so nothing bites.
let live = null; // the audio graph, once the player has clicked
const volume = { sfx: 0.7, music: 0.35 };
const lastPlayed = new Map();

/** Smooth, deep-leaning noise: much softer on the ear than white noise. */
function softNoise(ac, seconds = 2) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.06 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = Math.max(-1, Math.min(1, last * 5));
  }
  return buffer;
}

/** A small warm room: decaying noise with its top end rolled off. */
function room(ac, seconds = 1.8) {
  const length = Math.ceil(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(2, length, ac.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let held = 0;
    for (let i = 0; i < length; i++) {
      held += 0.35 * ((Math.random() * 2 - 1) - held);
      data[i] = held * (1 - i / length) ** 3;
    }
  }
  return buffer;
}

function buildGraph(ac) {
  const gain = (value, to) => {
    const node = ac.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const squash = ac.createDynamicsCompressor();
  squash.threshold.value = -20;
  squash.knee.value = 18;
  squash.ratio.value = 3;
  squash.attack.value = 0.008;
  squash.release.value = 0.25;
  squash.connect(ac.destination);
  const tame = ac.createBiquadFilter();
  tame.type = 'lowpass';
  tame.frequency.value = 6200;
  tame.Q.value = 0.4;
  tame.connect(squash);

  const convolver = ac.createConvolver();
  convolver.buffer = room(ac);
  convolver.connect(gain(0.5, tame));

  const sfx = gain(volume.sfx, tame);
  const music = gain(volume.music * 0.55, tame);
  const sfxSend = gain(volume.sfx, convolver);
  const musicSend = gain(volume.music * 0.55, convolver);
  return { ac, sfx, music, sfxSend, musicSend, noise: softNoise(ac) };
}

export function setVolumes(sfx, music) {
  volume.sfx = sfx;
  volume.music = music;
  if (!live) return;
  const now = live.ac.currentTime;
  for (const [node, value] of [[live.sfx, sfx], [live.sfxSend, sfx], [live.music, music * 0.55], [live.musicSend, music * 0.55]]) {
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(value, now, 0.03);
  }
}

/** Browsers only allow audio after a click or key press, so call this from one. */
export function unlockAudio() {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctx) return;
  if (!live) live = buildGraph(new Ctx());
  if (live.ac.state === 'suspended') live.ac.resume();
}

/** One soft note. `wet` is how much of it goes to the room. */
function tone(g, { at = 0, freq, to, type = 'sine', len = 0.2, gain = 0.2, attack = 0.012, wet = 0, music = false }) {
  const t = g.ac.currentTime + at;
  const osc = g.ac.createOscillator();
  const amp = g.ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + Math.min(attack, len * 0.6));
  amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(amp);
  amp.connect(music ? g.music : g.sfx);
  if (wet) {
    const send = g.ac.createGain();
    send.gain.value = wet;
    amp.connect(send).connect(music ? g.musicSend : g.sfxSend);
  }
  osc.start(t);
  osc.stop(t + len + 0.02);
}

/** A breath of filtered noise: thumps, rumbles, water and air. */
function air(g, { at = 0, len = 0.3, gain = 0.2, from = 900, to = 120, type = 'lowpass', attack = 0.012, wet = 0 }) {
  const t = g.ac.currentTime + at;
  const src = g.ac.createBufferSource();
  src.buffer = g.noise;
  const filter = g.ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len);
  const amp = g.ac.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(filter).connect(amp);
  amp.connect(g.sfx);
  if (wet) {
    const send = g.ac.createGain();
    send.gain.value = wet;
    amp.connect(send).connect(g.sfxSend);
  }
  src.start(t, Math.random() * 0.8);
  src.stop(t + len + 0.02);
}

/** A marimba bar: a warm fundamental with a brief glint two octaves up. */
function bar(g, freq, { at = 0, gain = 0.16, len = 0.34, wet = 0.25, music = false } = {}) {
  tone(g, { at, freq, len, gain, attack: 0.006, wet, music });
  tone(g, { at, freq: freq * 4, len: len * 0.22, gain: gain * 0.12, attack: 0.004, music });
}

/** A small bell with a long, soft tail. */
function bell(g, freq, { at = 0, gain = 0.1, len = 0.9 } = {}) {
  tone(g, { at, freq, len, gain, attack: 0.01, wet: 0.5 });
  tone(g, { at, freq: freq * 2.76, len: len * 0.4, gain: gain * 0.16, attack: 0.008, wet: 0.4 });
}

/** Knuckle on wood. */
function knock(g, freq, { at = 0, gain = 0.18 } = {}) {
  tone(g, { at, freq, to: freq * 0.7, len: 0.08, gain, attack: 0.004 });
  air(g, { at, len: 0.05, gain: gain * 0.5, from: 1400, to: 600, attack: 0.003 });
}

const C5 = 523.25;
const step = (semitones) => C5 * 2 ** (semitones / 12);

const SOUNDS = {
  click: (g) => knock(g, 400, { gain: 0.14 }),
  select: (g) => bar(g, step(4), { gain: 0.14, len: 0.26 }),
  tab: (g) => bar(g, step(-3), { gain: 0.13, len: 0.26 }),
  back: (g) => {
    bar(g, step(-1), { gain: 0.11, len: 0.2 });
    bar(g, step(-5), { at: 0.07, gain: 0.11, len: 0.26 });
  },
  place: (g) => {
    knock(g, 250, { gain: 0.2 });
    bar(g, step(0), { at: 0.05, gain: 0.08, len: 0.22 });
  },
  deny: (g) => {
    tone(g, { freq: 233, len: 0.16, gain: 0.14 });
    tone(g, { at: 0.11, freq: 196, len: 0.22, gain: 0.14 });
  },
  cannon: (g) => {
    tone(g, { freq: 140, to: 46, len: 0.36, gain: 0.42, attack: 0.006, wet: 0.2 });
    air(g, { len: 0.34, gain: 0.3, from: 850, to: 90, attack: 0.006, wet: 0.25 });
  },
  pixie: (g) => [12, 16, 19, 23, 26].forEach((n, i) => bell(g, step(n), { at: i * 0.035, gain: 0.045, len: 0.4 })),
  beam: (g) => {
    // A warm chord that hums while the beam holds, with a rush of air under it.
    tone(g, { freq: 900, to: 300, type: 'triangle', len: 0.22, gain: 0.1, attack: 0.006, wet: 0.3 });
    for (const [freq, gain] of [[196, 0.14], [197.6, 0.12], [294, 0.07], [392, 0.04]]) {
      tone(g, { freq, to: freq * 0.92, type: 'triangle', len: 0.95, gain, attack: 0.07, wet: 0.25 });
    }
    air(g, { len: 0.9, gain: 0.1, from: 1900, to: 700, type: 'bandpass', attack: 0.1, wet: 0.2 });
  },
  sizzle: (g) => air(g, { len: 0.14, gain: 0.13, from: 2600 + Math.random() * 900, to: 900, type: 'bandpass', attack: 0.01 }),
  // Two nearly matched notes beating against each other: a soft buzz.
  buzz: (g) => [[174, 0.09], [183, 0.09], [262, 0.04]].forEach(([freq, gain]) => tone(g, { freq, to: freq * 1.12, type: 'triangle', len: 0.7, gain, attack: 0.08, wet: 0.2 })),
  sting: (g) => tone(g, { freq: 520 + Math.random() * 160, to: 300, type: 'triangle', len: 0.07, gain: 0.08, attack: 0.004 }),
  phoenix: (g) => {
    tone(g, { freq: 660, to: 1180, type: 'triangle', len: 0.34, gain: 0.09, attack: 0.03, wet: 0.45 });
    air(g, { len: 0.6, gain: 0.18, from: 400, to: 1600, type: 'bandpass', attack: 0.12, wet: 0.3 });
  },
  magic: (g) => [0, 4, 7, 11].forEach((n, i) => bell(g, step(n), { at: i * 0.05, gain: 0.07, len: 0.6 })),
  boom: (g) => {
    const k = 0.86 + Math.random() * 0.28; // no two blasts quite alike
    tone(g, { freq: 96 * k, to: 34, len: 0.8, gain: 0.46, attack: 0.008, wet: 0.3 });
    tone(g, { freq: 188 * k, to: 58, type: 'triangle', len: 0.22, gain: 0.2, attack: 0.004 });
    air(g, { len: 0.9, gain: 0.36, from: 1100 * k, to: 60, attack: 0.008, wet: 0.45 });
    air(g, { at: 0.12, len: 0.7, gain: 0.14, from: 420, to: 70, attack: 0.08, wet: 0.5 });
  },
  crumble: (g) => [0, 0.05, 0.12].forEach((at) => knock(g, 90 + Math.random() * 110, { at, gain: 0.07 + Math.random() * 0.05 })),
  collapse: (g) => {
    air(g, { len: 1.6, gain: 0.42, from: 620, to: 50, attack: 0.04, wet: 0.5 });
    tone(g, { freq: 74, to: 30, len: 1.3, gain: 0.4, attack: 0.03, wet: 0.35 });
    [0.05, 0.16, 0.24, 0.37, 0.5, 0.68, 0.9].forEach((at, i) => knock(g, 190 - i * 16, { at, gain: 0.2 - i * 0.018 }));
  },
  crack: (g) => {
    knock(g, 170, { gain: 0.2 });
    air(g, { at: 0.02, len: 0.24, gain: 0.22, from: 1200, to: 260, type: 'bandpass', wet: 0.2 });
    knock(g, 120, { at: 0.08, gain: 0.14 });
  },
  hit: (g) => {
    tone(g, { freq: 210, to: 95, len: 0.14, gain: 0.22, attack: 0.005 });
    air(g, { len: 0.09, gain: 0.12, from: 900, to: 250 });
  },
  death: (g) => {
    tone(g, { freq: step(-5), to: step(-17), len: 0.6, gain: 0.14, attack: 0.04, wet: 0.5 });
    tone(g, { at: 0.02, freq: step(-17), to: step(-29), type: 'triangle', len: 0.6, gain: 0.1, attack: 0.05, wet: 0.4 });
  },
  thunder: (g) => {
    air(g, { len: 1.5, gain: 0.36, from: 700, to: 45, attack: 0.05, wet: 0.5 });
    tone(g, { at: 0.04, freq: 62, to: 34, len: 1.1, gain: 0.24, attack: 0.08, wet: 0.3 });
  },
  splash: (g) => {
    air(g, { len: 0.5, gain: 0.2, from: 1500, to: 320, type: 'bandpass', attack: 0.03, wet: 0.3 });
    [0, 0.09, 0.17].forEach((at, i) => tone(g, { at, freq: 300 + i * 70, to: 620 + i * 90, len: 0.08, gain: 0.06 }));
  },
  bounce: (g) => tone(g, { freq: 190, to: 390, len: 0.17, gain: 0.18, wet: 0.2 }),
  ring: (g) => {
    bell(g, step(7), { gain: 0.09 });
    bell(g, step(12), { at: 0.08, gain: 0.08 });
  },
  hex: (g) => {
    tone(g, { freq: 262, to: 150, len: 0.45, gain: 0.13, attack: 0.03, wet: 0.4 });
    tone(g, { freq: 271, to: 146, len: 0.45, gain: 0.1, attack: 0.03, wet: 0.4 });
  },
  heal: (g) => [-5, -1, 2, 7].forEach((n, i) => bar(g, step(n), { at: i * 0.08, gain: 0.1, len: 0.5, wet: 0.5 })),
  ward: (g) => {
    tone(g, { freq: 330, len: 0.7, gain: 0.13, attack: 0.09, wet: 0.5 });
    tone(g, { freq: 494, len: 0.7, gain: 0.08, attack: 0.09, wet: 0.5 });
  },
  coin: (g) => {
    bar(g, step(11), { gain: 0.09, len: 0.18 });
    bar(g, step(16), { at: 0.07, gain: 0.09, len: 0.4, wet: 0.4 });
  },
  turn: (g) => {
    bell(g, step(4), { gain: 0.1, len: 0.8 });
    bell(g, step(11), { at: 0.12, gain: 0.07, len: 0.9 });
  },
  omen: (g) => [-19, -16, -20].forEach((n, i) => tone(g, { at: i * 0.28, freq: step(n), type: 'triangle', len: 0.7, gain: 0.16, attack: 0.12, wet: 0.5 })),
  upgrade: (g) => {
    for (let i = 0; i < 3; i++) knock(g, 330, { at: i * 0.11, gain: 0.14 });
    [0, 4, 7, 12].forEach((n, i) => bar(g, step(n), { at: 0.36 + i * 0.075, gain: 0.12, len: 0.6, wet: 0.45 }));
  },
  rattle: (g) => [0, 0.13, 0.25, 0.4, 0.52, 0.66].forEach((at, i) => knock(g, 230 + (i % 3) * 45, { at, gain: 0.1 + i * 0.012 })),
  chest: (g) => {
    air(g, { len: 0.5, gain: 0.1, from: 400, to: 1800, type: 'bandpass', attack: 0.15, wet: 0.4 });
    [0, 4, 7, 12, 16].forEach((n, i) => bell(g, step(n), { at: 0.1 + i * 0.08, gain: 0.07, len: 1.1 }));
  },
  march: (g) => {
    [0, 0.14, 0.28].forEach((at, i) => tone(g, { at, freq: 120 + i * 10, to: 70, len: 0.22, gain: 0.22, wet: 0.25 }));
    bell(g, step(7), { at: 0.42, gain: 0.09 });
  },
  victory: (g) => {
    const tune = [[-5, 0], [0, 0.17], [4, 0.34], [7, 0.51], [4, 0.8], [12, 0.97]];
    for (const [n, at] of tune) bar(g, step(n), { at, gain: 0.15, len: 0.7, wet: 0.45 });
    for (const n of [-12, -8, -5]) tone(g, { at: 0.97, freq: step(n), type: 'triangle', len: 1.6, gain: 0.08, attack: 0.15, wet: 0.5 });
  },
  defeat: (g) => [0, -2, -5, -9].forEach((n, i) => tone(g, { at: i * 0.3, freq: step(n - 12), type: 'triangle', len: 0.9, gain: 0.13, attack: 0.05, wet: 0.5 })),
  tick: (g) => knock(g, 620, { gain: 0.09 }),
  drive: (g) => air(g, { len: 0.2, gain: 0.13, from: 300, to: 110, attack: 0.04 }),
  // A firework going off, well up and a little way away.
  pop: (g) => {
    air(g, { len: 0.34, gain: 0.11, from: 2600 + Math.random() * 1400, to: 500, type: 'bandpass', attack: 0.004, wet: 0.45 });
    tone(g, { freq: 150 + Math.random() * 70, to: 60, len: 0.22, gain: 0.1, attack: 0.004, wet: 0.3 });
  },
  // A bell that means it: the last throws are being counted.
  toll: (g) => [[-7, 0], [-7, 0.34]].forEach(([n, at]) => {
    bell(g, step(n), { at, gain: 0.13, len: 1.4 });
    tone(g, { at, freq: step(n - 12), type: 'triangle', len: 0.9, gain: 0.09, attack: 0.01, wet: 0.5 });
  }),
  // The ropes let go: a low thwack with the leather slapping after it.
  snap: (g) => {
    tone(g, { freq: 190, to: 62, type: 'triangle', len: 0.2, gain: 0.2, attack: 0.002 });
    air(g, { len: 0.12, gain: 0.16, from: 3200, to: 700, type: 'bandpass', attack: 0.002 });
    knock(g, 300, { at: 0.05, gain: 0.09 });
  },
  // The sling tightens: the further it is drawn, the higher it sings.
  creak: (g, drawn = 0) => tone(g, { freq: 150 + drawn * 230, to: (150 + drawn * 230) * 1.3, type: 'triangle', len: 0.09, gain: 0.05 + drawn * 0.02, attack: 0.02 }),
};

// Each prize in a row rings a step higher than the last.
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let rung = 0;
let rungAt = 0;
Object.assign(SOUNDS, {
  whoosh: (g) => air(g, { len: 0.3, gain: 0.17, from: 420, to: 2100, type: 'bandpass', attack: 0.06 }),
  twang: (g) => {
    tone(g, { freq: 310, to: 150, type: 'triangle', len: 0.24, gain: 0.15, attack: 0.003, wet: 0.25 });
    air(g, { len: 0.22, gain: 0.09, from: 1500, to: 3800, type: 'bandpass', attack: 0.03 });
  },
  rocket: (g) => {
    air(g, { len: 0.6, gain: 0.16, from: 900, to: 3200, type: 'bandpass', attack: 0.05 });
    tone(g, { freq: 420, to: 1150, type: 'triangle', len: 0.45, gain: 0.05, attack: 0.04 });
  },
  blub: (g) => [0, 0.08, 0.15].forEach((at, i) => tone(g, { at, freq: 220 + i * 60, to: 520 + i * 90, len: 0.1, gain: 0.11, attack: 0.008, wet: 0.3 })),
  squeak: (g) => [0, 0.07, 0.13].forEach((at) => tone(g, { at, freq: 1250 + Math.random() * 300, to: 1800, len: 0.06, gain: 0.05, attack: 0.004 })),
  spooky: (g) => [0, 3, 6].forEach((n, i) => tone(g, { at: i * 0.09, freq: step(n), to: step(n - 3), len: 0.55, gain: 0.07, attack: 0.09, wet: 0.6 })),
  zap: (g) => {
    tone(g, { freq: 1500, to: 180, type: 'sawtooth', len: 0.16, gain: 0.06, attack: 0.003 });
    air(g, { len: 0.12, gain: 0.1, from: 5000, to: 1500, type: 'bandpass', attack: 0.003 });
  },
  clank: (g) => [0, 0.09].forEach((at, i) => [420, 1130].forEach((freq) => tone(g, { at, freq: freq - i * 60, len: 0.3, gain: 0.07, attack: 0.003, wet: 0.35 }))),
  sawcut: (g) => {
    tone(g, { freq: 640, to: 780, type: 'sawtooth', len: 0.14, gain: 0.035, attack: 0.01 });
    air(g, { len: 0.14, gain: 0.11, from: 3400, to: 1700, type: 'bandpass', attack: 0.01 });
  },
  void: (g) => {
    tone(g, { freq: 210, to: 46, type: 'sine', len: 1.1, gain: 0.28, attack: 0.14, wet: 0.4 });
    air(g, { len: 1, gain: 0.09, from: 1600, to: 180, type: 'bandpass', attack: 0.2 });
  },
});

SOUNDS.reveal = (g) => {
  const now = performance.now();
  rung = now - rungAt > 900 ? 0 : Math.min(LADDER.length - 1, rung + 1);
  rungAt = now;
  bar(g, step(LADDER[rung] - 5), { gain: 0.11, len: 0.4, wet: 0.4 });
};

export const SOUND_NAMES = Object.keys(SOUNDS);

// The least time, in milliseconds, between two of the same sound.
const GAPS = { drive: 160, sizzle: 95, crumble: 130, collapse: 400, sting: 90, zap: 110, sawcut: 110, ward: 140, clank: 200 };

export function play(name, amount) {
  if (!live || !SOUNDS[name] || volume.sfx <= 0) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) || 0) < (GAPS[name] || 45)) return;
  lastPlayed.set(name, now);
  SOUNDS[name](live, amount);
}

/** Renders one effect to samples without playing it, so loudness can be measured. */
export async function renderSound(name, seconds = 2.5, sampleRate = 44100) {
  const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  SOUNDS[name](buildGraph(ac));
  return (await ac.startRendering()).getChannelData(0);
}

const FIRE_SOUNDS = { ball: 'cannon', arrow: 'twang', bomb: 'cannon', mortar: 'cannon', pixie: 'pixie', beam: 'beam', drill: 'cannon', egg: 'cannon', roller: 'cannon', hive: 'buzz', phoenix: 'phoenix',
  boomerang: 'whoosh', hopper: 'whoosh', rocket: 'rocket', puffer: 'blub', acorn: 'whoosh', anchor: 'clank', bats: 'squeak',
  worm: 'cannon', phantom: 'spooky', chain: 'zap', bubble: 'blub', saw: 'sawcut', vortex: 'void',
};

export function playEvent(ev) {
  switch (ev.type) {
    case 'fire':
      play('snap');
      play(FIRE_SOUNDS[ev.kind] || 'magic');
      break;
    case 'explosion': play(ev.kind === 'pixie' || ev.kind === 'arrow' ? 'hit' : 'boom'); break;
    case 'sear': if (ev.on !== 'air') play('sizzle'); break;
    case 'breach': play('crack'); break;
    case 'damage': if (ev.target === 'room') play('crumble'); break;
    case 'collapse': play('collapse'); break;
    case 'perkdown': play('crack'); break;
    case 'gearwork': play(ev.id === 'sapper' ? 'crumble' : 'zap'); break;
    case 'lucky': play('heal'); break;
    case 'gearshot': play(ev.id === 'mortar' ? 'cannon' : 'twang'); break;
    case 'death': play('death'); break;
    case 'lightning': play('thunder'); break;
    case 'splash': play('splash'); break;
    case 'bounce': play('bounce'); break;
    case 'ring': play(['weaken', 'heavy', 'jinx', 'mirror'].includes(ev.ring) ? 'hex' : 'ring'); break;
    case 'repair': case 'heal': play('heal'); break;
    case 'ward': case 'gargoyle': play('ward'); break;
    case 'loot': case 'sigil': play('coin'); break;
    case 'swarm': play('buzz'); break;
    case 'sting': play('sting'); break;
    case 'wish': play('ring'); break;
    case 'flare': play('ring'); break;
    case 'vortex': play('void'); break;
    case 'boo': play('spooky'); break;
    case 'spikes': play('crack'); break;
    case 'poke': case 'dig': play('crumble'); break;
    case 'stuck': play('tick'); break;
    case 'spore': play('blub'); break;
    case 'yank': play('clank'); break;
    case 'shield': case 'absorb': play('ward'); break;
    case 'drain': play('heal'); break;
    case 'sawcut': play('sawcut'); break;
    case 'arc': play('zap'); break;
    case 'claim': play('ring'); break;
    case 'omen': case 'sudden': play('omen'); break;
    case 'drill': case 'mound': play('crack'); break;
    default: break;
  }
}

// ---- Music: slow warm chords with a sparse music-box line, different in each world. ----

const MOODS = {
  menu: { root: 220, scale: [0, 2, 4, 7, 9], beat: 0.46 },
  vale: { root: 261.6, scale: [0, 2, 4, 7, 9], beat: 0.46 },
  frost: { root: 220, scale: [0, 2, 3, 7, 10], beat: 0.58 },
  ember: { root: 146.8, scale: [0, 2, 3, 7, 8], beat: 0.44 },
  glowcap: { root: 196, scale: [0, 3, 5, 7, 10], beat: 0.5 },
  depths: { root: 164.8, scale: [0, 2, 3, 7, 8], beat: 0.6 },
  skyreach: { root: 293.7, scale: [0, 2, 4, 7, 9], beat: 0.44 },
  dunes: { root: 207.7, scale: [0, 2, 4, 5, 9], beat: 0.46 },
  mire: { root: 174.6, scale: [0, 3, 5, 7, 10], beat: 0.56 },
};

let music = null;

export function stopMusic() {
  if (music) clearInterval(music.timer);
  music = null;
}

export function startMusic(name) {
  if (music && music.name === name) return;
  stopMusic();
  const mood = MOODS[name] || MOODS.menu;
  const note = (degree, octave = 0) => {
    const len = mood.scale.length;
    const d = ((degree % len) + len) % len;
    return mood.root * 2 ** ((mood.scale[d] + 12 * (octave + Math.floor(degree / len))) / 12);
  };
  const state = { name, step: 0, next: 0, walk: 3 };
  const roots = [0, -2, -1, -3];
  state.timer = setInterval(() => {
    const g = live;
    if (!g || g.ac.state !== 'running' || volume.music <= 0) return;
    if (state.next < g.ac.currentTime) state.next = g.ac.currentTime + 0.05;
    while (state.next < g.ac.currentTime + 0.5) {
      const i = state.step++;
      const at = state.next - g.ac.currentTime;
      const root = roots[Math.floor(i / 8) % roots.length];
      if (i % 8 === 0) {
        // A chord that swells and fades across the whole bar, over a soft bass note.
        const len = mood.beat * 9;
        for (const [degree, level] of [[0, 0.085], [2, 0.06], [4, 0.05]]) {
          tone(g, { at, freq: note(root + degree), len, gain: level, attack: len * 0.35, wet: 0.5, music: true });
          tone(g, { at, freq: note(root + degree) * 1.004, type: 'triangle', len, gain: level * 0.3, attack: len * 0.4, music: true });
        }
        tone(g, { at, freq: note(root, -1), len: mood.beat * 7, gain: 0.14, attack: 0.3, music: true });
      }
      if (i % 2 === 0 && Math.random() < 0.55) {
        state.walk = Math.max(0, Math.min(9, state.walk + Math.floor(Math.random() * 5) - 2));
        bar(g, note(state.walk, 1), { at, gain: 0.055, len: mood.beat * 3, wet: 0.7, music: true });
      }
      state.next += mood.beat;
    }
  }, 120);
  music = state;
}
