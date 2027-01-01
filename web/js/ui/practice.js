// "Test character": a pop-up range where one hero shoots at a copy of your own keep.
import { h } from './dom.js';
import { app, modal } from './app.js';
import { DT, FURY_MAX, WORLD_W, clamp } from '../core/config.js';
import { createBattle, fire, step, practiceAgain } from '../core/battle.js';
import { settle, castleHealth } from '../core/castle.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { loadoutOf } from '../core/profile.js';
import { createScene, drawScene, overview } from '../render/scene.js';
import { handleEvent, trail } from '../render/effects.js';
import { play, playEvent } from '../audio/sound.js';
import { MIN_POWER, aimPixels, heroScreen, pull, aimOverlay, idleOverlay, shadowOverlay } from './slingshot.js';
import { shotMeter } from './shotmeter.js';

const GROUND = 1000;
const APART = 760; // a middling gap between the two keeps

/** Your keep with only this hero aboard, facing a copy of your keep and crew. */
function rangeBattle(profile, type) {
  const mine = loadoutOf(profile);
  // Where the hero sits already, or else near the front and one floor up.
  const [front] = mine.rooms.filter((room) => room.r <= 1).sort((a, b) => b.r - a.r || b.c - a.c);
  const slot = mine.crew.find((m) => m.type === type) || { col: front.c, row: front.r };
  const state = createBattle({
    seed: 7,
    biomeId: 'vale',
    first: 0,
    sides: [
      { name: 'You', loadout: { ...mine, crew: [{ ...slot, type, level: profile.heroes[type].level }] } },
      { name: 'Target', loadout: { ...mine, paint: mine.paint === 'azure' ? 'classic' : 'azure' } },
    ],
  });
  // A level, still field, so that only the aim is being tested.
  state.h.fill(GROUND);
  state.obstacles = [];
  state.balloons = [];
  state.wind = 0;
  state.simulate = true;
  delete state.openingEvents;
  state.sides.forEach((side, i) => {
    side.castle.x = WORLD_W / 2 + (i ? 1 : -1) * (APART / 2);
    side.castle.y = 0;
    settle(side.castle, state.h);
  });
  return state;
}

export function openRange(type) {
  const def = HERO_BY_ID[type];
  const width = Math.round(clamp(innerWidth - 90, 640, 1040));
  const height = Math.round(clamp(innerHeight - 260, 340, 560));
  const canvas = h('canvas', { class: 'range-view', style: `width:${width}px;height:${height}px` });
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  const report = h('p', { class: 'hint center range-report' }, 'Press near your hero, drag back, and let go. Shoot as often as you like.');
  const meter = shotMeter();

  let state;
  let scene;
  let aim = null;
  let press = null;
  let ghost = null;
  let release = null;
  let fury = false;
  let rebuildIn = 0;
  let fuse = 0; // lets a stuck acorn be seen ticking before it goes off
  let before = null; // the tally as the shot left

  const reset = () => {
    state = rangeBattle(app.profile, type);
    scene = createScene(state);
    overview(scene, state, width, height, 0, aimPixels(width) + 20);
    Object.assign(scene.camera, { x: scene.camera.tx, y: scene.camera.ty, zoom: scene.camera.tz });
    aim = press = null;
    rebuildIn = 0;
    fuse = 0;
  };
  reset();

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.phase !== 'aim') {
      aim = press = null; // a right click thinks better of it
      return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    press = local(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (press) aim = pull(press, local(e), width);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!press) return;
    aim = pull(press, local(e), width);
    press = null;
    if (!aim || aim.power < MIN_POWER) {
      aim = null;
      return;
    }
    if (fury) state.sides[0].fury = FURY_MAX;
    const events = [];
    before = { ...state.sides[0].tally };
    if (fire(state, { crew: 0, ...aim, fury, t: state.ringT }, events).ok) {
      ghost = aim;
      release = { ...aim, age: 0 };
      for (const ev of events) {
        handleEvent(scene.fx, ev, state);
        playEvent(ev);
      }
    }
    aim = null;
  });

  let last = performance.now();
  let acc = 0;
  let clock = 0;
  const frame = (now) => {
    if (!canvas.isConnected) return; // closed
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.12);
    last = now;
    const events = [];
    if (state.phase === 'resolve') {
      acc += dt;
      while (acc >= DT && state.phase === 'resolve') {
        acc -= DT;
        step(state, events);
        if (++clock % 3 === 0) for (const p of state.projectiles) trail(scene.fx, p);
      }
    } else {
      acc = 0;
      state.ringT += dt;
    }
    // What waits for your next turn is given a moment to be seen before it happens.
    const waiting = state.phase === 'done' && !fuse && state.hazards.find((z) => z.type === 'acorn' || z.type === 'drip');
    if (waiting) {
      fuse = 1.3;
      report.textContent = waiting.type === 'drip'
        ? 'The acid eats down a floor when your next turn begins.'
        : 'Tick… tick… it goes off when your next turn begins.';
    }
    if (fuse > dt) fuse -= dt;
    else if (state.phase === 'done') {
      fuse = 0;
      // Acorns, spores and fires take their toll first, so that they are counted too.
      practiceAgain(state, events);
      const { tally } = state.sides[0];
      const damage = tally.dmgDealt - before.dmgDealt;
      const kills = tally.heroesDefeated - before.heroesDefeated;
      before = { ...tally };
      report.textContent = damage > 0
        ? `That shot did ${Math.round(damage)} damage${kills ? ` and knocked out ${kills}` : ''}. Target keep: ${Math.ceil(castleHealth(state.sides[1].castle) * 100)}%.`
        : 'A miss. The dotted line only shows the first part of the flight.';
      const target = state.sides[1];
      if (castleHealth(target.castle) <= 0 || target.crew.every((m) => !m.alive)) rebuildIn = 1.8;
    }
    for (const ev of events) {
      handleEvent(scene.fx, ev, state);
      playEvent(ev);
    }
    if (rebuildIn > 0) {
      rebuildIn -= dt;
      if (rebuildIn <= 0) {
        reset();
        report.textContent = 'Flattened! A fresh target has been rolled out.';
      }
    }

    const view = { cutaway: 0, selected: { side: 0, crew: 0 }, charge: aim?.power || 0, plates: { active: 0 }, shake: app.profile.settings.shake };
    const at = heroScreen(scene, state, 0, 0, width, height);
    if (release && (release.age += dt) > 0.5) release = null;
    if (release) view.release = { hero: at, ...release };
    const ready = state.phase === 'aim' && state.sides[0].crew[0].alive;
    meter.update(ready ? { state, side: 0, aim, last: ghost } : null);
    if (ready) {
      const set = { last: ghost, fury };
      if (ghost) view.ghost = shadowOverlay(at, ghost);
      view.aim = aim
        ? aimOverlay(scene, state, 0, 0, aim, width, height, set)
        : idleOverlay(scene, state, 0, 0, width, height, set);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawScene(ctx, scene, state, view, width, height, dt);
  };

  const furyButton = { label: 'Royal Fury: off', kind: 'plain', keep: true, run: () => {
    fury = !fury;
    const button = [...dialog.box.querySelectorAll('button')].find((b) => b.textContent.startsWith('Royal Fury'));
    button.textContent = `Royal Fury: ${fury ? 'on' : 'off'}`;
    button.classList.toggle('plain', !fury);
  } };
  const dialog = modal({
    title: `Test range: ${def.name} the ${def.title}`,
    body: [h('div', { class: 'range-stage' }, canvas, meter.el), report],
    actions: [
      furyButton,
      { label: 'Rebuild', kind: 'plain', keep: true, run: () => { reset(); ghost = null; } },
      { label: 'Done' },
    ],
  });
  dialog.box.classList.add('range');
  play('march');
  requestAnimationFrame(frame);
}
