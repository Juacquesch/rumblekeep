// All sound is synthesised here: no audio files.
let ac = null;
let sfxBus = null;
let musicBus = null;
let noiseBuffer = null;
const volume = { sfx: 0.7, music: 0.35 };
const lastPlayed = new Map();

export function setVolumes(sfx, music) {
  volume.sfx = sfx;
  volume.music = music;
  if (sfxBus) sfxBus.gain.value = sfx;
  if (musicBus) musicBus.gain.value = music * 0.5;
}

/** Browsers only allow audio after a click or key press, so call this from one. */
export function unlockAudio() {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctx) return;
  if (!ac) {
    ac = new Ctx();
    sfxBus = ac.createGain();
    musicBus = ac.createGain();
    sfxBus.connect(ac.destination);
    musicBus.connect(ac.destination);
    setVolumes(volume.sfx, volume.music);
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}

function tone(bus, { at = 0, freq, to, type = 'sine', len = 0.2, gain = 0.3, attack = 0.005 }) {
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(amp).connect(bus);
  osc.start(t);
  osc.stop(t + len + 0.02);
}

function hiss(bus, { at = 0, len = 0.3, gain = 0.3, from = 2000, to = 200, type = 'lowpass' }) {
  const t = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(filter).connect(amp).connect(bus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.02);
}

const SOUNDS = {
  click: (b) => tone(b, { freq: 520, to: 780, type: 'triangle', len: 0.07, gain: 0.16 }),
  deny: (b) => tone(b, { freq: 190, to: 130, type: 'square', len: 0.16, gain: 0.12 }),
  cannon: (b) => {
    tone(b, { freq: 160, to: 42, len: 0.34, gain: 0.55 });
    hiss(b, { len: 0.3, gain: 0.4, from: 1600, to: 90 });
  },
  bow: (b) => {
    tone(b, { freq: 340, to: 130, type: 'triangle', len: 0.16, gain: 0.3 });
    hiss(b, { len: 0.18, gain: 0.14, from: 800, to: 4200, type: 'bandpass' });
  },
  magic: (b) => {
    [520, 780, 1040].forEach((f, i) => tone(b, { at: i * 0.045, freq: f, to: f * 1.4, len: 0.22, gain: 0.14 }));
  },
  boom: (b) => {
    tone(b, { freq: 110, to: 30, len: 0.55, gain: 0.55 });
    hiss(b, { len: 0.6, gain: 0.5, from: 2400, to: 60 });
  },
  crack: (b) => {
    hiss(b, { len: 0.14, gain: 0.45, from: 5200, to: 900, type: 'highpass' });
    hiss(b, { at: 0.05, len: 0.3, gain: 0.25, from: 900, to: 90 });
  },
  hit: (b) => tone(b, { freq: 330, to: 90, type: 'square', len: 0.13, gain: 0.16 }),
  death: (b) => {
    tone(b, { freq: 440, to: 110, type: 'sawtooth', len: 0.5, gain: 0.16 });
  },
  thunder: (b) => {
    hiss(b, { len: 0.12, gain: 0.6, from: 9000, to: 2000, type: 'highpass' });
    hiss(b, { at: 0.05, len: 1.1, gain: 0.55, from: 900, to: 45 });
  },
  splash: (b) => hiss(b, { len: 0.42, gain: 0.34, from: 3600, to: 320, type: 'bandpass' }),
  bounce: (b) => tone(b, { freq: 180, to: 420, len: 0.14, gain: 0.25 }),
  ring: (b) => {
    tone(b, { freq: 880, len: 0.3, gain: 0.16 });
    tone(b, { at: 0.07, freq: 1320, len: 0.35, gain: 0.14 });
  },
  hex: (b) => tone(b, { freq: 300, to: 110, type: 'sawtooth', len: 0.3, gain: 0.14 }),
  heal: (b) => [392, 494, 587, 784].forEach((f, i) => tone(b, { at: i * 0.07, freq: f, len: 0.25, gain: 0.14 })),
  ward: (b) => {
    tone(b, { freq: 620, to: 300, len: 0.45, gain: 0.25 });
    tone(b, { freq: 930, to: 450, len: 0.45, gain: 0.12 });
  },
  coin: (b) => {
    tone(b, { freq: 1050, type: 'square', len: 0.07, gain: 0.09 });
    tone(b, { at: 0.06, freq: 1580, type: 'square', len: 0.16, gain: 0.09 });
  },
  turn: (b) => {
    tone(b, { freq: 660, len: 0.5, gain: 0.18 });
    tone(b, { at: 0.02, freq: 990, len: 0.4, gain: 0.1 });
  },
  omen: (b) => [220, 262, 208].forEach((f, i) => tone(b, { at: i * 0.22, freq: f, type: 'sawtooth', len: 0.45, gain: 0.13 })),
  upgrade: (b) => {
    for (let i = 0; i < 3; i++) hiss(b, { at: i * 0.12, len: 0.07, gain: 0.35, from: 4000, to: 1200, type: 'bandpass' });
    [523, 659, 784].forEach((f, i) => tone(b, { at: 0.36 + i * 0.08, freq: f, type: 'triangle', len: 0.3, gain: 0.2 }));
  },
  chest: (b) => {
    hiss(b, { len: 0.3, gain: 0.3, from: 600, to: 2600, type: 'bandpass' });
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(b, { at: 0.18 + i * 0.07, freq: f, type: 'triangle', len: 0.4, gain: 0.16 }));
  },
  victory: (b) => {
    [[392, 0], [523, 0.16], [659, 0.32], [784, 0.48], [659, 0.72], [784, 0.86]].forEach(([f, at]) => {
      tone(b, { at, freq: f, type: 'triangle', len: 0.4, gain: 0.25 });
      tone(b, { at, freq: f / 2, type: 'sine', len: 0.45, gain: 0.18 });
    });
  },
  defeat: (b) => [392, 370, 330, 262].forEach((f, i) => tone(b, { at: i * 0.26, freq: f, type: 'triangle', len: 0.55, gain: 0.2 })),
  drive: (b) => hiss(b, { len: 0.16, gain: 0.12, from: 340, to: 120 }),
};

export function play(name) {
  if (!ac || !SOUNDS[name] || volume.sfx <= 0) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) || 0) < (name === 'drive' ? 140 : 45)) return;
  lastPlayed.set(name, now);
  SOUNDS[name](sfxBus);
}

const FIRE_SOUNDS = { ball: 'cannon', bomb: 'cannon', mortar: 'cannon', arrow: 'bow', bolt: 'bow', drill: 'cannon', egg: 'cannon' };

export function playEvent(ev) {
  switch (ev.type) {
    case 'fire': play(FIRE_SOUNDS[ev.kind] || 'magic'); break;
    case 'explosion': play(ev.kind === 'arrow' || ev.kind === 'bolt' ? 'hit' : 'boom'); break;
    case 'breach': play('crack'); break;
    case 'death': play('death'); break;
    case 'lightning': play('thunder'); break;
    case 'splash': play('splash'); break;
    case 'bounce': play('bounce'); break;
    case 'ring': play(['weaken', 'heavy', 'jinx', 'mirror'].includes(ev.ring) ? 'hex' : 'ring'); break;
    case 'repair': case 'heal': play('heal'); break;
    case 'ward': case 'gargoyle': play('ward'); break;
    case 'loot': play('coin'); break;
    case 'omen': case 'sudden': play('omen'); break;
    case 'drill': case 'mound': play('crack'); break;
    default: break;
  }
}

// ---- Music: a small generative tune with a different mood per world. ----

const MOODS = {
  menu: { root: 220, scale: [0, 2, 4, 7, 9], beat: 0.34, wave: 'triangle' },
  vale: { root: 261.6, scale: [0, 2, 4, 7, 9], beat: 0.34, wave: 'triangle' },
  frost: { root: 220, scale: [0, 2, 3, 7, 10], beat: 0.44, wave: 'sine' },
  ember: { root: 146.8, scale: [0, 1, 5, 7, 8], beat: 0.3, wave: 'sawtooth' },
  glowcap: { root: 196, scale: [0, 3, 5, 6, 10], beat: 0.36, wave: 'sine' },
  depths: { root: 164.8, scale: [0, 2, 3, 7, 8], beat: 0.46, wave: 'sine' },
  skyreach: { root: 293.7, scale: [0, 2, 4, 6, 9], beat: 0.32, wave: 'triangle' },
  dunes: { root: 207.7, scale: [0, 1, 4, 5, 8], beat: 0.33, wave: 'triangle' },
  mire: { root: 174.6, scale: [0, 3, 5, 7, 10], beat: 0.42, wave: 'sine' },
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
  const state = { name, step: 0, next: 0, walk: 2 };
  const pattern = [0, 2, 4, 2, 1, 3, 4, 3];
  const bass = [0, 0, -2, -1];
  state.timer = setInterval(() => {
    if (!ac || ac.state !== 'running' || volume.music <= 0) return;
    if (state.next < ac.currentTime) state.next = ac.currentTime + 0.05;
    while (state.next < ac.currentTime + 0.4) {
      const i = state.step++;
      const at = state.next - ac.currentTime;
      const bar = Math.floor(i / 8) % 4;
      if (i % 8 === 0) tone(musicBus, { at, freq: note(bass[bar], -1), type: 'sine', len: mood.beat * 6, gain: 0.3, attack: 0.08 });
      if (i % 2 === 0) tone(musicBus, { at, freq: note(pattern[(i / 2) % 8] + bass[bar]), type: 'triangle', len: mood.beat * 1.6, gain: 0.09 });
      if (i % 4 === 2 || (i % 16 > 8 && i % 2 === 1)) {
        state.walk = Math.max(0, Math.min(8, state.walk + Math.floor(Math.random() * 5) - 2));
        if (Math.random() < 0.6) tone(musicBus, { at, freq: note(state.walk, 1), type: mood.wave, len: mood.beat * 2.2, gain: 0.07, attack: 0.02 });
      }
      state.next += mood.beat;
    }
  }, 120);
  music = state;
}
