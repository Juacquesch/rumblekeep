// The battle screen: input, camera, HUD, computer turns and a friend's turns.
import { h, heroPortrait, bar, clear, icon } from './dom.js';
import { app, register, show, modal, confirmBox, toast, save } from './app.js';
import { howToPlay } from './screens/help.js';
import { showResults, showLocalResults } from './results.js';
import { leaveRoom } from './screens/online.js';
import { DT, MAX_ROUNDS, FURY_MAX, SUDDEN_DEATH_ROUND, clamp } from '../core/config.js';
import {
  createBattle, step, fire, skip, drive, forfeit, previewPath, muzzle, OMENS,
} from '../core/battle.js';
import { planShot, planDrive, aiLoadout, aiSkill, aiNextSeed } from '../core/ai.js';
import { castleHealth, heroPos } from '../core/castle.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { loadoutOf } from '../core/profile.js';
import { recordMatch } from '../core/progression.js';
import { createScene, drawScene, overview, focus, screenToWorld, worldToScreen, zoomLimits } from '../render/scene.js';
import { handleEvent, trail, floatText } from '../render/effects.js';
import { play, playEvent, startMusic } from '../audio/sound.js';
import { packState, applyState } from '../net/snapshot.js';

const AIM_PIXELS = 190; // drag length for full power
const DRIVE_SPEED = 130;
const ONLINE_TURN_SECONDS = 75;

/** A summary of the player, used to size the computer opponent. */
export function playerSummary(p) {
  const crew = p.castle.crew.map((m) => p.heroes[m.type].level);
  return {
    level: p.level,
    rankPoints: p.rankPoints,
    castleLevel: p.castle.level,
    fort: p.castle.fort,
    heroLevel: crew.reduce((a, b) => a + b, 0) / Math.max(1, crew.length),
    perkLevels: p.equipped.reduce((a, id) => a + p.perks[id], 0),
    owned: Object.keys(p.heroes).filter((id) => p.heroes[id].unlocked),
  };
}

function newMatch(params) {
  const p = app.profile;
  if (params.mode === 'online') {
    return createBattle(params.setup);
  }
  const mine = loadoutOf(p);
  const foe = params.mode === 'ai'
    ? aiLoadout(playerSummary(p), app.rng)
    : { ...mine, name: 'Player 2', paint: mine.paint === 'azure' ? 'classic' : 'azure', banner: mine.banner === 'star' ? 'lion' : 'star' };
  const biomeId = params.biomeId;
  return createBattle({
    seed: aiNextSeed(app.rng),
    biomeId,
    sides: [
      { name: p.name, loadout: mine },
      { name: foe.name, loadout: foe, isAI: params.mode === 'ai' },
    ],
  });
}

register('battle', (root, params) => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const { mode } = params;
  const net = params.net || null;
  const mySide = mode === 'online' ? params.side : 0;
  const state = newMatch(params);
  const scene = createScene(state);
  const settings = app.profile.settings;
  const skill = aiSkill(app.profile.level, app.profile.rankPoints);
  startMusic(state.biomeId);
  app.inBattle = true;

  const c = {
    selected: [0, 0],
    aim: null, // { angle, power, drag }
    pointer: null, // { mode: 'aim'|'pan', x, y }
    keyAim: null,
    driving: 0,
    fury: false,
    ai: null,
    turnDelay: 0,
    handover: false,
    paused: false,
    finished: false,
    acc: 0,
    trailClock: 0,
    turnClock: 0,
    netQueue: [],
    netSentX: null,
    lostModal: null,
    lostSnooze: 0,
    frame: 0,
    last: performance.now(),
    hudKey: '',
    hintStep: settings.tutorialDone || mode === 'local' ? 99 : 0,
  };

  const hud = h('div', { class: 'hud' });
  const top = h('div', { class: 'hud-top' });
  const bottom = h('div', { class: 'hud-bottom' });
  const banner = h('div', { class: 'banner' });
  const hint = h('div', { class: 'bubble' });
  const curtain = h('div', { class: 'curtain', style: 'display:none' });
  hud.append(top, bottom, banner, hint, curtain);
  root.append(hud);

  const controlsSide = (side) => mode === 'local' || side === mySide;
  const myTurn = () => state.phase === 'aim' && controlsSide(state.active)
    && c.turnDelay <= 0 && !c.handover && !c.finished && !c.paused;
  const cutawaySide = () => (controlsSide(state.active) && !c.handover && state.phase !== 'over' && c.turnDelay <= 0
    ? state.active : null);
  const hero = () => state.sides[state.active].crew[c.selected[state.active]];
  const viewport = () => ({ W: canvas.clientWidth, H: canvas.clientHeight });

  function selectUsable(side) {
    const crew = state.sides[side].crew;
    const now = crew[c.selected[side]];
    if (now && now.alive && now.stun <= 0) return;
    const next = crew.findIndex((m) => m.alive && m.stun <= 0);
    if (next >= 0) c.selected[side] = next;
  }

  let bannerTimer = 0;
  function showBanner(title, sub = '', cls = '', ms = 1600) {
    clear(banner);
    banner.append(h('div', { class: `ribbon ${cls}` }, h('b', null, title), sub ? h('small', null, sub) : null));
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => clear(banner), ms);
  }

  function beginTurn(side) {
    c.aim = null;
    c.pointer = null;
    c.keyAim = null;
    c.fury = false;
    c.driving = 0;
    c.ai = null;
    c.turnClock = ONLINE_TURN_SECONDS;
    selectUsable(side);
    const { W, H } = viewport();
    overview(scene, state, W, H);
    const name = state.sides[side].name;
    if (mode === 'local') {
      c.handover = true;
      clear(curtain);
      curtain.append(h('div', { class: 'panel center' },
        h('h2', null, `${name}, you're up`),
        h('p', null, 'Only your own walls turn see-through, so no peeking by the other player.'),
        h('button', {
          class: 'btn big',
          onclick: () => {
            c.handover = false;
            curtain.style.display = 'none';
            play('turn');
            c.hudKey = '';
          },
        }, "I'm ready")));
      curtain.style.display = '';
    } else if (side === mySide) {
      play('turn');
      showBanner('Your turn', `Round ${state.round} of ${MAX_ROUNDS}`, 'mine');
    } else {
      showBanner(`${name}'s turn`, `Round ${state.round} of ${MAX_ROUNDS}`, 'theirs');
    }
  }

  function process(events) {
    for (const ev of events) {
      handleEvent(scene.fx, ev, state);
      playEvent(ev);
      if (ev.type === 'turn') {
        // Let the last blast be seen before the view moves on.
        c.turnDelay = state.round > 1 ? 1.25 : 0.4;
        c.pendingTurn = ev.side;
        c.aim = null;
      } else if (ev.type === 'omen') {
        setTimeout(() => showBanner(OMENS[ev.id].name, OMENS[ev.id].desc, 'omen', 2800), 1500);
      } else if (ev.type === 'sudden') {
        setTimeout(() => showBanner('Sudden death!', 'Every shot now hits 30% harder.', 'omen', 2800), 1500);
      } else if (ev.type === 'over') {
        finish(ev);
      }
    }
  }

  function finish(ev) {
    if (c.finished) return;
    c.finished = true;
    c.aim = null;
    c.ai = null;
    const won = ev.winner === mySide;
    const draw = ev.winner === null;
    showBanner(draw ? 'A draw!' : mode === 'local' ? `${state.sides[ev.winner].name} wins!` : won ? 'Victory!' : 'Defeat', '', won || mode === 'local' ? 'mine' : 'theirs', 2400);
    play(draw ? 'turn' : won || mode === 'local' ? 'victory' : 'defeat');

    let outcome = null;
    if (mode !== 'local') {
      const me = state.sides[mySide];
      const info = {
        mode,
        result: draw ? 'draw' : won ? 'win' : 'loss',
        forfeit: ev.reason === 'forfeit' && !won,
        walkover: ev.reason === 'forfeit' && won,
        rounds: state.round,
        tally: me.tally,
        flawless: me.crew.every((m) => m.alive),
        opponent: state.sides[1 - mySide].name,
        biome: state.biomeId,
      };
      // Booked at once so closing the game cannot undo a result.
      const beforeXp = { level: app.profile.level, xp: app.profile.xp };
      outcome = { info, beforeXp, summary: recordMatch(app.profile, info, app.rng) };
      app.profile.settings.tutorialDone = true;
      save();
    }
    c.resultTimer = setTimeout(() => {
      if (mode === 'local') showLocalResults(state, ev, params);
      else showResults(state, ev, outcome, params);
    }, 2200);
  }

  // ---- Actions ----

  function shoot(angle, power) {
    if (!myTurn()) return;
    const action = { crew: c.selected[state.active], angle, power, fury: c.fury };
    const pre = net ? packState(state) : null;
    const events = [];
    const res = fire(state, action, events);
    if (!res.ok) {
      toast(res.error, 'bad');
      play('deny');
      return;
    }
    if (net) net.send({ t: 'fire', action, pre });
    if (c.hintStep === 0) c.hintStep = 1;
    else if (c.hintStep === 1) c.hintStep = 2;
    else if (c.hintStep < 99) c.hintStep = 99;
    c.aim = null;
    c.keyAim = null;
    c.driving = 0;
    process(events);
  }

  function skipTurn() {
    if (!myTurn()) return;
    const events = [];
    if (net) net.send({ t: 'skip', pre: packState(state) });
    skip(state, events);
    process(events);
  }

  function driveStep(distance) {
    const res = drive(state, distance);
    if (Math.abs(res.moved) > 0) {
      play('drive');
      const castle = state.sides[state.active].castle;
      if (net && (c.netSentX === null || Math.abs(castle.x - c.netSentX) > 24)) sendPosition();
    } else if (res.blocked && c.lastBlocked !== res.blocked) {
      const castle = state.sides[state.active].castle;
      const words = {
        'too steep': 'Too steep for these wheels', 'too close': 'Too close to the enemy', 'too far': 'Too far away',
        'out of fuel': 'Out of fuel', liquid: 'Not into that!', edge: 'Edge of the world', frozen: 'Wheels are frozen', rooted: 'Wheels are snared',
      };
      floatText(scene.fx, castle.x, castle.y - 150, words[res.blocked] || res.blocked, '#ffe066', 22);
    }
    c.lastBlocked = res.blocked;
  }

  function sendPosition() {
    const castle = state.sides[state.active].castle;
    c.netSentX = castle.x;
    net.send({ t: 'drive', x: castle.x, y: castle.y, tilt: castle.tilt, travel: castle.travel });
  }

  function chooseHero(i) {
    const m = state.sides[state.active].crew[i];
    if (!m || !m.alive) return false;
    if (m.stun > 0) {
      toast(`${HERO_BY_ID[m.type].name} is frozen this turn.`, 'bad');
      return false;
    }
    c.selected[state.active] = i;
    play('click');
    return true;
  }

  function pause() {
    if (c.finished) return;
    c.paused = mode !== 'online';
    const early = state.round < 6;
    modal({
      title: 'Paused',
      body: h('p', null, mode === 'local' ? 'Two players practice.' : early ? 'Leaving now counts as a loss with no payout.' : 'Leaving now counts as a loss with a reduced payout.'),
      locked: true,
      actions: [
        { label: 'Resume', run: () => { c.paused = false; } },
        { label: 'How to play', kind: 'plain', keep: true, run: howToPlay },
        {
          label: mode === 'local' ? 'Quit' : 'Surrender',
          kind: 'danger',
          run: async () => {
            const sure = await confirmBox('Leave the battle?', mode === 'local' ? 'This match will be forgotten.' : 'This will be recorded as a loss.', 'Leave', 'danger');
            c.paused = false;
            if (!sure || c.finished) return;
            if (mode === 'local') {
              show('menu');
              return;
            }
            if (net) net.send({ t: 'forfeit' });
            const events = [];
            forfeit(state, mySide, events);
            process(events);
          },
        },
      ],
    });
  }

  // ---- Friend's messages ----

  function peerAction(msg) {
    const events = [];
    if (msg.pre && (state.active === mySide || !applyState(state, msg.pre))) return;
    if (msg.t === 'fire') {
      c.selected[state.active] = Number(msg.action?.crew) || 0;
      fire(state, msg.action, events);
    } else if (msg.t === 'skip') {
      skip(state, events);
    }
    process(events);
  }

  function handleNet(msg) {
    if (msg.t === 'fire' || msg.t === 'skip') {
      c.netQueue.push(msg);
    } else if (msg.t === 'drive' && state.phase === 'aim' && state.active !== mySide) {
      const castle = state.sides[state.active].castle;
      for (const k of ['x', 'y', 'tilt', 'travel']) if (Number.isFinite(msg[k])) castle[k] = msg[k];
      play('drive');
    } else if (msg.t === 'sync') {
      c.netQueue.push(msg);
    } else if (msg.t === 'forfeit' && !c.finished) {
      const events = [];
      forfeit(state, 1 - mySide, events);
      process(events);
    } else if (msg.t === 'bye') {
      leaveRoom();
      if (c.finished) return;
      c.finished = true;
      modal({ title: 'Your friend left', body: h('p', null, 'The battle ended early, so nothing was recorded.'), locked: true, actions: [{ label: 'Back to menu', run: () => show('menu') }] });
    }
  }

  function pumpNet() {
    // Apply queued messages only between shots, in the order they arrived.
    while (c.netQueue.length && state.phase !== 'resolve' && !c.finished) {
      const msg = c.netQueue.shift();
      if (msg.t === 'sync') {
        // A correction from the shooter, in case the two machines drifted apart.
        if (msg.round === state.round && state.active === mySide && c.aim === null) applyState(state, msg.state);
      } else {
        peerAction(msg);
      }
    }
  }

  /** Offers a way out when the other side goes silent. */
  function watchFriend() {
    if (c.finished) return;
    const quiet = net.quietFor?.() ?? 0;
    if (c.lostModal) {
      if (quiet < 8000) {
        c.lostModal.close();
        c.lostModal = null;
        toast('Your friend is back.', 'good');
      }
    } else if (quiet > 25000 && Date.now() > c.lostSnooze) {
      c.lostModal = modal({
        title: 'No word from your friend',
        body: h('p', null, 'Their connection, or yours, seems to have dropped. You can wait, or leave: nothing is recorded.'),
        locked: true,
        actions: [
          { label: 'Keep waiting', run: () => { c.lostModal = null; c.lostSnooze = Date.now() + 40000; } },
          { label: 'Leave', kind: 'danger', run: () => { c.finished = true; leaveRoom(); show('menu'); } },
        ],
      });
    }
  }

  // ---- Computer turns ----

  function runAI(dt) {
    if (mode !== 'ai' || state.active === mySide || state.phase !== 'aim' || c.turnDelay > 0 || c.finished) return;
    if (!c.ai) c.ai = { stage: 'think', t: 0.7 };
    const ai = c.ai;
    ai.t -= dt;
    if (ai.stage === 'think' && ai.t <= 0) {
      ai.left = planDrive(state, { skill, rng: app.rng });
      ai.stage = 'drive';
    } else if (ai.stage === 'drive') {
      const d = Math.sign(ai.left) * Math.min(Math.abs(ai.left), DRIVE_SPEED * dt);
      const res = d ? drive(state, d) : { moved: 0 };
      ai.left -= res.moved;
      if (res.moved) play('drive');
      if (!res.moved || Math.abs(ai.left) < 1) {
        ai.stage = 'plan';
        ai.run = planShot(state, { skill, rng: app.rng });
      }
    } else if (ai.stage === 'plan') {
      const start = performance.now();
      let r = ai.run.next();
      while (!r.done && performance.now() - start < 9) r = ai.run.next();
      if (r.done) {
        ai.action = r.value;
        ai.stage = 'aim';
        ai.t = 0.55;
      }
    } else if (ai.stage === 'aim' && ai.t <= 0) {
      const events = [];
      if (ai.action && fire(state, ai.action, events).ok) c.selected[state.active] = ai.action.crew;
      else skip(state, events);
      c.ai = null;
      process(events);
    }
  }

  // ---- Input ----

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const heroScreen = (side, i) => {
    const { W, H } = viewport();
    const s = state.sides[side];
    const p = heroPos(s.castle, s.crew[i]);
    return worldToScreen(scene.camera, W, H, p.x, p.y - 4);
  };

  function onDown(e) {
    if (c.finished) return;
    const at = local(e);
    canvas.setPointerCapture?.(e.pointerId);
    if (e.button === 2 && c.pointer?.mode === 'aim') {
      c.pointer = null;
      c.aim = null;
      return;
    }
    if (e.button === 0 && myTurn()) {
      const side = state.active;
      let picked = -1;
      let best = Math.max(22, 30 * scene.camera.zoom);
      state.sides[side].crew.forEach((m, i) => {
        if (!m.alive) return;
        const p = heroScreen(side, i);
        const d = Math.hypot(p.x - at.x, p.y - at.y);
        if (d < best) {
          best = d;
          picked = i;
        }
      });
      if (picked >= 0 && !chooseHero(picked)) return;
      const m = hero();
      if (m && m.alive && m.stun <= 0) {
        const p = heroScreen(side, c.selected[side]);
        if (picked >= 0 || Math.hypot(p.x - at.x, p.y - at.y) < 230) {
          c.keyAim = null;
          c.pointer = { mode: 'aim', x: at.x, y: at.y };
          onMove(e);
          return;
        }
      }
    }
    c.pointer = { mode: 'pan', x: at.x, y: at.y };
  }

  function onMove(e) {
    if (!c.pointer) return;
    const at = local(e);
    if (c.pointer.mode === 'aim') {
      if (!myTurn()) return;
      const from = heroScreen(state.active, c.selected[state.active]);
      const dx = from.x - at.x;
      const dy = from.y - at.y;
      const power = clamp(Math.hypot(dx, dy) / AIM_PIXELS, 0, 1);
      c.aim = { angle: Math.atan2(dy, dx), power, drag: at };
    } else {
      const cam = scene.camera;
      cam.tx -= (at.x - c.pointer.x) / cam.zoom;
      cam.ty -= (at.y - c.pointer.y) / cam.zoom;
      cam.manual = 0.25;
      c.pointer.x = at.x;
      c.pointer.y = at.y;
      c.userCamera = true;
    }
  }

  function onUp() {
    const was = c.pointer;
    c.pointer = null;
    if (was?.mode !== 'aim' || !c.aim) return;
    if (c.aim.power >= 0.15) shoot(c.aim.angle, c.aim.power);
    else c.aim = null;
  }

  function onWheel(e) {
    e.preventDefault();
    const { W, H } = viewport();
    const at = local(e);
    const cam = scene.camera;
    const before = screenToWorld(cam, W, H, at.x, at.y);
    const limits = zoomLimits(W);
    cam.tz = clamp(cam.tz * Math.exp(-e.deltaY * 0.0016), limits.min, limits.max);
    cam.tx = before.x - (at.x - W / 2) / cam.tz;
    cam.ty = before.y - (at.y - H / 2) / cam.tz;
    cam.manual = 0.2;
    c.userCamera = true;
  }

  const onContext = (e) => {
    e.preventDefault();
    c.pointer = null;
    c.aim = null;
    c.keyAim = null;
  };

  function keyAim(dAngle, dPower) {
    if (!myTurn()) return;
    const facing = state.sides[state.active].castle.facing;
    if (!c.keyAim) c.keyAim = { angle: facing > 0 ? -Math.PI / 4 : -Math.PI * 0.75, power: 0.7 };
    c.keyAim.angle += dAngle * facing;
    c.keyAim.power = clamp(c.keyAim.power + dPower, 0.15, 1);
    c.aim = { ...c.keyAim, drag: null };
  }

  function onKey(e) {
    if (document.querySelector('.modal-back') || c.finished) return;
    const key = e.key.toLowerCase();
    if (key === ' ') {
      // Space fires; it must never press whichever button was clicked last.
      e.preventDefault();
      document.activeElement?.blur?.();
    }
    if (key === 'escape') {
      if (c.aim) {
        c.aim = null;
        c.keyAim = null;
        c.pointer = null;
      } else pause();
    } else if (key === 'c') {
      const { W, H } = viewport();
      overview(scene, state, W, H);
      c.userCamera = false;
    } else if (!myTurn()) {
      return;
    } else if (key >= '1' && key <= '6') {
      chooseHero(Number(key) - 1);
    } else if (key === 'tab') {
      const crew = state.sides[state.active].crew;
      for (let k = 1; k <= crew.length; k++) {
        const i = (c.selected[state.active] + k) % crew.length;
        if (crew[i].alive && crew[i].stun <= 0) {
          chooseHero(i);
          break;
        }
      }
    } else if (key === 'a') c.driving = -1;
    else if (key === 'd') c.driving = 1;
    else if (key === 'arrowup') keyAim(-0.02, 0);
    else if (key === 'arrowdown') keyAim(0.02, 0);
    else if (key === 'arrowright') keyAim(0, 0.01);
    else if (key === 'arrowleft') keyAim(0, -0.01);
    else if (key === ' ' && c.aim) shoot(c.aim.angle, c.aim.power);
    else if (key === 'f') toggleFury();
    else return;
    e.preventDefault();
  }

  const onKeyUp = (e) => {
    const key = e.key.toLowerCase();
    if ((key === 'a' && c.driving < 0) || (key === 'd' && c.driving > 0)) {
      c.driving = 0;
      if (net && myTurn()) sendPosition();
    }
  };

  const stopDriving = () => {
    if (c.driving && net && myTurn()) sendPosition();
    c.driving = 0;
  };

  function toggleFury() {
    if (state.sides[state.active].fury < FURY_MAX) return;
    c.fury = !c.fury;
    play(c.fury ? 'ring' : 'click');
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onContext);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContext);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerup', stopDriving);
  window.addEventListener('blur', stopDriving);

  // ---- HUD ----

  function sidePanel(i) {
    const s = state.sides[i];
    const hp = castleHealth(s.castle);
    return h('div', { class: `side ${i ? 'right' : 'left'}${state.active === i ? ' on' : ''}` },
      h('div', { class: 'name' }, h('b', null, s.name), mode !== 'local' && i === mySide ? h('em', null, 'you') : null),
      bar(hp, `Castle ${Math.ceil(hp * 100)}%`, hp > 0.55 ? 'good' : hp > 0.25 ? 'mid' : 'low'),
      h('div', { class: 'pips' }, s.crew.map((m) => h('i', { class: m.alive ? 'full' : '', title: HERO_BY_ID[m.type].name }))),
      bar(s.fury / FURY_MAX, s.fury >= FURY_MAX ? 'FURY READY' : 'Royal Fury', `fury${s.fury >= FURY_MAX ? ' ready' : ''}`));
  }

  function centrePanel() {
    const wind = state.wind;
    const biome = BIOME_BY_ID[state.biomeId];
    const strength = Math.abs(wind);
    const omen = state.omen && state.round < state.omen.until ? OMENS[state.omen.id] : null;
    return h('div', { class: 'centre' },
      h('div', { class: 'round' }, `Round ${state.round} / ${MAX_ROUNDS}`),
      h('div', { class: 'wind', title: 'Wind pushes your shots' },
        h('span', null, strength < 5 ? 'Calm' : `${wind < 0 ? '◀' : ''} Wind ${Math.round(strength / 10)} ${wind > 0 ? '▶' : ''}`)),
      h('div', { class: 'world' }, biome.name),
      omen ? h('div', { class: 'omen-chip', title: omen.desc }, omen.name) : null,
      state.round >= SUDDEN_DEATH_ROUND ? h('div', { class: 'omen-chip hot' }, 'Sudden death') : null,
      mode === 'online' && state.phase === 'aim' && !c.finished ? h('div', { class: 'clock' }, `${Math.max(0, Math.ceil(c.turnClock))}s`) : null);
  }

  const fuelBar = () => {
    const castle = state.sides[state.active].castle;
    return castle.driveLeft / castle.wheels.drive;
  };

  function bottomPanel() {
    clear(bottom);
    const side = controlsSide(state.active) ? state.active : mySide;
    const s = state.sides[side];
    const live = myTurn();
    const stuck = s.castle.frozen > 0 ? 'Frozen' : s.castle.rooted > 0 ? 'Snared' : null;
    const driveButton = (dir, label) => h('button', {
      class: 'btn drive',
      disabled: !live || !!stuck,
      title: dir < 0 ? 'Drive left (A)' : 'Drive right (D)',
      onpointerdown: () => {
        c.driving = dir;
        c.lastBlocked = null;
      },
    }, label);
    bottom.append(
      h('div', { class: 'drive-box' },
        h('div', { class: 'row' }, driveButton(-1, '◀'), icon('wheel', 34), driveButton(1, '▶')),
        h('div', { class: 'bar fuel' }, h('div', { class: 'fill', style: `width:${fuelBar() * 100}%` }), h('span', null, stuck || 'Fuel'))),
      h('div', { class: 'crew' }, s.crew.map((m, i) => {
        const def = HERO_BY_ID[m.type];
        const on = c.selected[side] === i && live;
        return h('button', {
          class: `crew-card${on ? ' on' : ''}${m.alive ? '' : ' dead'}${m.stun > 0 ? ' frozen' : ''}`,
          disabled: !live || !m.alive,
          title: `${def.name} the ${def.title}: ${def.desc}`,
          onclick: () => chooseHero(i),
        },
        h('kbd', null, String(i + 1)),
        heroPortrait(m.type, 54),
        h('b', null, def.name),
        bar(m.hp / m.max, m.alive ? `${m.hp}` : 'down', m.hp / m.max > 0.55 ? 'good' : m.hp / m.max > 0.25 ? 'mid' : 'low'),
        m.burn > 0 ? h('i', { class: 'status' }, 'burning') : m.stun > 0 ? h('i', { class: 'status ice' }, 'frozen') : null);
      })),
      h('div', { class: 'actions' },
        h('button', {
          class: `btn small ${c.fury ? 'gold glow' : 'plain'}`,
          disabled: !live || s.fury < FURY_MAX,
          title: 'Royal Fury (F)',
          onclick: toggleFury,
        }, c.fury ? 'Fury armed' : 'Royal Fury'),
        h('button', { class: 'btn small plain', disabled: !live, onclick: skipTurn }, 'Skip turn'),
        h('button', {
          class: 'btn small plain',
          title: 'Show both castles (C)',
          onclick: () => {
            const { W, H } = viewport();
            overview(scene, state, W, H);
            c.userCamera = false;
          },
        }, 'Overview'),
        h('button', { class: 'btn small plain', onclick: pause }, 'Menu')),
    );
  }

  function updateHud() {
    const key = [
      state.round, state.active, state.phase, myTurn(), c.selected.join(), c.fury,
      state.sides.map((s) => `${castleHealth(s.castle).toFixed(3)}:${Math.round(s.fury)}:${s.crew.map((m) => `${m.hp}/${m.stun}/${m.burn}`).join()}`).join('|'),
      mode === 'online' ? Math.ceil(c.turnClock) : '', c.finished, c.hintStep,
    ].join('~');
    if (key !== c.hudKey) {
      c.hudKey = key;
      clear(top);
      top.append(sidePanel(0), centrePanel(), sidePanel(1));
      if (!c.driving) bottomPanel();
      const texts = [
        'Drag backwards from your hero like a slingshot, then let go to fire.',
        'Nice! You can also drive with ◀ ▶ before shooting. Steep craters block weak wheels.',
        'Shoot through the glowing rings for extra shots and power. Clouds are traps.',
      ];
      clear(hint);
      if (c.hintStep < texts.length && myTurn()) hint.append(h('div', null, texts[c.hintStep]));
    }
    const fuel = bottom.querySelector('.fuel .fill');
    if (fuel) fuel.style.width = `${Math.max(0, fuelBar()) * 100}%`;
  }

  // ---- Frame loop ----

  let raf = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    // A slow or half-hidden window gets bigger steps, not slow motion.
    const dt = Math.min(0.12, Math.max(0, (now - c.last) / 1000));
    c.last = now;
    const { W, H } = viewport();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      c.hudKey = '';
    }

    if (!c.paused) {
      if (c.turnDelay > 0) {
        c.turnDelay -= dt;
        if (c.turnDelay <= 0 && c.pendingTurn !== undefined && !c.finished) {
          beginTurn(c.pendingTurn);
          c.pendingTurn = undefined;
          c.userCamera = false;
        }
      }
      if (state.phase === 'resolve' && c.turnDelay <= 0) {
        c.acc += dt;
        const events = [];
        const roundBefore = state.round;
        const mineFired = net && state.resolveKind === 'shot' && state.shot?.side === mySide;
        while (c.acc >= DT && state.phase === 'resolve' && state.round === roundBefore) {
          c.acc -= DT;
          step(state, events);
          if (++c.trailClock % 3 === 0) for (const p of state.projectiles) trail(scene.fx, p);
        }
        if (mineFired && (state.round !== roundBefore || state.phase === 'over')) {
          net.send({ t: 'sync', round: state.round, state: packState(state) });
        }
        process(events);
      } else {
        c.acc = 0;
      }
      if (c.driving && myTurn()) driveStep(c.driving * DRIVE_SPEED * dt);
      runAI(dt);
    }

    if (net) {
      pumpNet();
      watchFriend();
      if (state.phase === 'aim' && !c.finished && c.turnDelay <= 0) {
        c.turnClock -= dt;
        if (c.turnClock <= 0 && myTurn()) skipTurn();
      }
    }

    // The camera chases whatever is flying unless the player has taken over.
    const flying = state.projectiles.filter((p) => !p.dead);
    if (state.phase === 'resolve' && flying.length && !c.userCamera && c.turnDelay <= 0) {
      const x = flying.reduce((a, p) => a + p.x, 0) / flying.length;
      const y = flying.reduce((a, p) => a + p.y, 0) / flying.length;
      focus(scene, x, Math.min(y + 60, 940), clamp(W / 1650, zoomLimits(W).min, 1.05));
    }

    const view = {
      cutaway: cutawaySide(),
      selected: cutawaySide() !== null && state.phase === 'aim' ? { side: state.active, crew: c.selected[state.active] } : null,
      shake: settings.shake,
      aim: null,
    };
    if (c.aim && myTurn()) {
      const side = state.active;
      const m = hero();
      if (m?.alive) {
        const origin = muzzle(state, side, m, c.aim.angle);
        view.aim = {
          from: origin,
          power: c.aim.power,
          path: previewPath(state, c.selected[side], c.aim.angle, c.aim.power),
          drag: c.aim.drag ? screenToWorld(scene.camera, W, H, c.aim.drag.x, c.aim.drag.y) : null,
        };
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, scene, state, view, W, H, c.paused ? 0 : dt);
    if (++c.frame % 6 === 1 || c.hudKey === '') updateHud();
  }

  // Start the match.
  {
    const { W, H } = viewport();
    canvas.width = Math.round(W * (window.devicePixelRatio || 1));
    canvas.height = Math.round(H * (window.devicePixelRatio || 1));
    overview(scene, state, W, H);
    Object.assign(scene.camera, { x: scene.camera.tx, y: scene.camera.ty, zoom: scene.camera.tz });
    const opening = state.openingEvents || [];
    delete state.openingEvents;
    process(opening);
    if (net) {
      net.onMessage(handleNet);
      net.onStatus?.((what) => toast(what === 'lost' ? 'Connection lost. Reconnecting…' : 'Reconnected.', what === 'lost' ? 'bad' : 'good'));
    }
  }
  raf = requestAnimationFrame(tick);
  // A handle for automated checks.
  app.battle = { state, scene, controller: c, shoot, skipTurn };

  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(bannerTimer);
    clearTimeout(c.resultTimer);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onContext);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContext);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointerup', stopDriving);
    window.removeEventListener('blur', stopDriving);
    app.inBattle = false;
    app.battle = null;
    if (net && !params.keepNet) net.onMessage(null);
  };
});
