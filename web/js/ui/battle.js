// The battle screen: input, camera, HUD, computer turns and a friend's turns.
import { h, heroPortrait, bar, clear, icon } from './dom.js';
import { app, register, show, modal, confirmBox, toast, save } from './app.js';
import { howToPlay } from './screens/help.js';
import { showResults, showLocalResults } from './results.js';
import { createFinale } from './finale.js';
import { percent } from './verdictwords.js';
import { guestLoadout } from '../core/guest.js';
import { leaveRoom } from './screens/online.js';
import { DT, MAX_ROUNDS, SUDDEN_DEATH_ROUND, FURY_MAX, clamp } from '../core/config.js';
import {
  createBattle, step, fire, skip, drive, forfeit, suddenDeath, OMENS, usableHeroes, favouriteCrew, strikeNow, waitingShot,
} from '../core/battle.js';
import { syncSigils } from '../core/rings.js';
import { planShot, planDrive, aiLoadout, aiNextSeed } from '../core/ai.js';
import { DIFFICULTY_BY_ID } from '../core/data/difficulties.js';
import { castleHealth } from '../core/castle.js';
import { standing, noHealing, throwsLeft } from '../core/verdict.js';
import { MODE_BY_ID, CROWNS } from '../core/data/modes.js';
import { MIN_POWER, aimPixels, heroScreen as heroOnScreen, pull, aimOverlay, idleOverlay } from './slingshot.js';
import { utilityBadges } from './utilities.js';
import { HERO_BY_ID, RARITIES, KINDS } from '../core/data/heroes.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { BANNER_BY_ID } from '../core/data/cosmetics.js';
import { loadoutOf } from '../core/profile.js';
import { recordMatch } from '../core/progression.js';
import { createScene, drawScene, overview, focus, screenToWorld, worldToScreen, zoomLimits } from '../render/scene.js';
import { SLOW_PACE, paceOf, between } from '../render/playback.js';
import { drawEmblem } from '../render/castleart.js';
import { handleEvent, trail, floatText } from '../render/effects.js';
import { play, playEvent, startMusic, setTension } from '../audio/sound.js';
import { packState, applyState } from '../net/snapshot.js';
import { toLoadout } from '../core/bench.js';
import { benchTools, keepNumbers } from './creator/match.js';

const DRIVE_SPEED = 130;
const ONLINE_TURN_SECONDS = 25;
const FUEL_RING = 2 * Math.PI * 29;
const CLOCK_RING = 2 * Math.PI * 23;

/** A summary of the player, used to size the computer opponent. */
export function playerSummary(p) {
  return {
    level: p.level,
    rankPoints: p.rankPoints,
    castleLevel: p.castle.level,
    rooms: p.castle.rooms.length,
    walls: p.castle.rooms.map((room) => room.w),
    foundations: p.castle.beams.length,
    crew: p.castle.crew.map((m) => ({ type: m.type, level: p.heroes[m.type].level })),
    wheelLevel: p.wheels.owned[p.wheels.equipped],
    perkLevels: p.equipped.reduce((a, id) => a + p.perks[id], 0),
  };
}

function newMatch(params) {
  const p = app.profile;
  if (params.mode === 'online') {
    return createBattle(params.setup);
  }
  if (params.mode === 'creator') {
    const { mine, foe, setup } = app.bench;
    return createBattle({
      seed: params.seed, // kept, so that a rebuild finds the same ground
      biomeId: setup.world === 'random' ? undefined : setup.world,
      first: 0,
      rules: { endless: true, rings: setup.rings, events: setup.events, wind: setup.wind },
      mode: p.siegeMode,
      sides: [{ name: 'You', loadout: toLoadout(mine) }, { name: 'Opponent', loadout: toLoadout(foe) }],
    });
  }
  const mine = loadoutOf(p);
  const foe = params.mode === 'ai' ? aiLoadout(playerSummary(p), app.rng, p.difficulty) : guestLoadout(p);
  const biomeId = params.biomeId;
  return createBattle({
    seed: aiNextSeed(app.rng),
    biomeId,
    mode: p.siegeMode,
    sides: [
      { name: p.name, loadout: mine },
      { name: foe.name, loadout: foe, isAI: params.mode === 'ai' },
    ],
  });
}

/** A side's coat of arms. */
function crest(banner) {
  const def = BANNER_BY_ID[banner] || BANNER_BY_ID.lion;
  const canvas = h('canvas', { class: 'crest', width: 104, height: 116 });
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.lineTo(48, 4);
  ctx.lineTo(48, 30);
  ctx.quadraticCurveTo(46, 47, 26, 55);
  ctx.quadraticCurveTo(6, 47, 4, 30);
  ctx.closePath();
  ctx.fillStyle = def.color;
  ctx.fill();
  const shine = ctx.createLinearGradient(0, 4, 0, 55);
  shine.addColorStop(0, 'rgba(255,255,255,0.35)');
  shine.addColorStop(0.45, 'rgba(255,255,255,0)');
  shine.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = shine;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1a1233';
  ctx.stroke();
  ctx.translate(26, 26);
  ctx.scale(1.9, 1.9);
  drawEmblem(ctx, def.symbol, 0, 0);
  return canvas;
}

/** One commander's corner of the screen. Built once so its bars can glide. */
function fighterPanel(side, i, mine) {
  const ghost = h('div', { class: 'ghost' });
  const fill = h('div', { class: 'fill' });
  const text = h('span', null);
  const hp = h('div', { class: 'bar hp' }, ghost, fill, text);
  const faces = side.crew.map((m) => h('div', { class: 'face', title: HERO_BY_ID[m.type].name }, heroPortrait(m.type, 26)));
  const fury = bar(0, '', 'fury');
  const score = h('div', { class: 'score' });
  const utils = utilityBadges();
  const el = h('div', { class: `fighter${i ? ' right' : ''}` },
    crest(side.castle.banner),
    h('div', { class: 'body' },
      h('div', { class: 'name' }, h('b', null, side.name), mine ? h('em', null, 'YOU') : null, score),
      hp,
      h('div', { class: `under${faces.length > 7 ? ' many' : ''}` }, faces, fury)),
    utils.el);
  let last = null;
  let scored = '';
  return {
    el,
    utils,
    update(s, active, mode, now, at) {
      el.classList.toggle('on', active);
      // What the mode counts besides health: destruction done, or crowns held.
      const key = mode === 'conquest' ? `${percent(now.destroyed[at])}:${now.leader === at}`
        : mode === 'crowns' ? CROWNS.map((crown) => now.crowns[crown.id] === at).join() : '';
      if (key !== scored) {
        scored = key;
        clear(score);
        if (mode === 'conquest') {
          score.append(h('span', {
            class: `tally${now.leader === at ? ' ahead' : ''}`,
            title: `Destroyed ${percent(now.destroyed[at])} of the other side`,
          }, icon('flame', 14), percent(now.destroyed[at])));
        } else if (mode === 'crowns') {
          for (const crown of CROWNS) {
            const held = now.crowns[crown.id] === at;
            score.append(h('span', {
              class: `crown-slot${held ? ' held' : ''}`,
              title: `${crown.name} crown: ${held ? 'held' : 'not held'}. ${crown.desc}.`,
            }, icon('crown', 17)));
          }
        }
      }
      const health = castleHealth(s.castle);
      const pct = `${Math.ceil(health * 100)}%`;
      fill.style.width = `${health * 100}%`;
      ghost.style.width = `${health * 100}%`;
      text.textContent = pct;
      hp.className = `bar hp ${health > 0.55 ? 'good' : health > 0.25 ? 'mid' : 'low'}`;
      if (last !== null && health < last - 0.001) {
        el.classList.remove('hurt');
        void el.offsetWidth; // restart the shake
        el.classList.add('hurt');
      }
      last = health;
      s.crew.forEach((m, k) => faces[k]?.classList.toggle('down', !m.alive));
      const full = s.fury >= FURY_MAX;
      fury.className = `bar fury${full ? ' ready' : ''}`;
      fury.firstChild.style.width = `${clamp(s.fury / FURY_MAX, 0, 1) * 100}%`;
      fury.lastChild.textContent = full ? 'FURY READY' : '';
    },
  };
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
  // Set for a test battle only. Who plays the other keep can be changed as it goes.
  const setup = mode === 'creator' ? app.bench.setup : null;
  // Settled as the battle starts. The test bench always plays against a sharp one.
  const difficulty = setup ? 'warlord' : app.profile.difficulty;
  const { skill, hand: aiHand } = DIFFICULTY_BY_ID[difficulty];
  startMusic(state.biomeId);
  app.inBattle = true;

  const c = {
    selected: [0, 0],
    lastThrown: [null, null], // who each keep last threw with
    aim: null, // { angle, power }
    lastAim: [null, null],
    pointer: null, // { mode: 'aim'|'pan', x, y }
    keyAim: null,
    driving: 0,
    fury: false,
    ai: null,
    turnDelay: 0,

    hitStop: 0,
    slow: 0, // seconds of slow motion left, for the moments worth watching
    paused: false,
    finished: false,
    acc: 0,
    trailClock: 0,
    turnEnds: 0, // wall clock, so a slow or hidden window cannot stretch a turn
    shownSecond: -1,
    netQueue: [],
    netSentX: null,
    sigils: [], // sigils to announce once the view has settled
    lostModal: null,
    lostSnooze: 0,
    frame: 0,
    clock: 0,
    last: performance.now(),
    hudKey: '',
    creakAt: 0,
    hintStep: settings.tutorialDone || mode === 'local' || setup ? 99 : 0,
    stillFor: 0, // how long a still opponent has been standing
  };

  const controlsSide = (side) => mode === 'local' || side === mySide || setup?.foe === 'you';
  const myTurn = () => state.phase === 'aim' && controlsSide(state.active)
    && c.turnDelay <= 0 && !c.finished && !c.paused;
  const cutawaySide = () => (controlsSide(state.active) && state.phase !== 'over' && c.turnDelay <= 0
    ? state.active : null);
  const hero = () => state.sides[state.active].crew[c.selected[state.active]];
  /** True while a shot of yours (a hanging lantern, a drifting pufferfish) waits for the word. */
  const awaitingWord = () => state.phase === 'resolve' && !c.finished && !c.paused
    && !!state.shot && controlsSide(state.shot.side) && !!waitingShot(state);
  const viewport = () => ({ W: canvas.clientWidth, H: canvas.clientHeight });
  /** How far you drag for full strength: a little shorter in a narrow window. */
  /** Frames both keeps, leaving room behind whoever is about to pull. */
  const showAll = () => {
    const { W, H } = viewport();
    const shooter = state.phase !== 'over' && controlsSide(state.active) ? state.active : null;
    overview(scene, state, W, H, shooter, aimPixels(W) + 30);
    c.userCamera = false;
  };

  // ---- HUD scaffolding (contents are filled in by updateHud) ----

  const fighters = state.sides.map((s, i) => fighterPanel(s, i, mode !== 'local' && i === mySide));
  const roundNumber = h('b', null);
  const gauge = h('i', null);
  const windText = h('span', null);
  const chips = h('div', { class: 'omens' });
  const clockFace = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  clockFace.setAttribute('viewBox', '0 0 56 56');
  clockFace.innerHTML = `<circle class="face" cx="28" cy="28" r="27"/><circle class="track-c" cx="28" cy="28" r="23"/><circle class="left" cx="28" cy="28" r="23" stroke-dasharray="${CLOCK_RING}"/>`;
  const clockText = h('b', null);
  const clock = h('div', { class: 'turn-clock', title: 'Time left for this turn', style: 'display:none' }, clockFace, clockText);
  const medallion = h('div', { class: 'medallion' },
    h('div', { class: 'round-box' }, h('small', null, 'ROUND'), roundNumber),
    h('div', { class: 'wind', title: 'Wind pushes your shots' }, h('div', { class: 'gauge' }, gauge), windText),
    h('div', { class: 'world', title: MODE_BY_ID[state.mode].desc },
      h('b', null, MODE_BY_ID[state.mode].name), ` · ${BIOME_BY_ID[state.biomeId].name}`),
    chips, clock);

  const driveButton = (dir) => h('button', {
    class: 'round-btn',
    title: dir < 0 ? 'Drive left (A)' : 'Drive right (D)',
    'aria-label': dir < 0 ? 'Drive left' : 'Drive right',
    onpointerdown: () => {
      c.driving = dir;
      c.lastBlocked = null;
    },
  }, icon(dir < 0 ? 'left' : 'right', 24));
  const drives = [driveButton(-1), driveButton(1)];
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '0 0 68 68');
  ring.setAttribute('class', 'ring');
  ring.innerHTML = `<circle class="track-c" cx="34" cy="34" r="29"/><circle class="fill-c" cx="34" cy="34" r="29" stroke-dasharray="${FUEL_RING}"/>`;
  const fuelText = h('small', null, 'FUEL');
  const drivePad = h('div', { class: 'drive-pad' }, drives[0], h('div', { class: 'fuel-ring' }, ring, icon('wheel', 36), fuelText), drives[1]);

  const hand = h('div', { class: 'hand' });

  const action = (cls, art, label, run, title) => {
    const button = h('button', { class: 'round-btn', title, 'aria-label': label, onclick: run }, icon(art, 28));
    return { button, el: h('div', { class: `action ${cls}` }, button, h('span', null, label)) };
  };
  const furyAction = action('fury', 'flame', 'FURY', () => toggleFury(), 'Royal Fury (F)');
  const skipAction = action('', 'skip', 'SKIP', () => skipTurn(), 'Skip your turn');
  const viewAction = action('', 'eye', 'VIEW', showAll, 'Show both castles (C)');
  const pauseAction = action('', 'pause', 'MENU', () => pause(), 'Pause (Esc)');
  const actions = h('div', { class: 'actions' }, furyAction.el, skipAction.el, viewAction.el, pauseAction.el);

  const banner = h('div', { class: 'banner' });
  const coach = h('div', { class: 'coach' });
  const hud = h('div', { class: 'hud' },
    h('div', { class: 'hud-top' }, fighters[0].el, medallion, fighters[1].el),
    banner, coach,
    h('div', { class: 'hud-bottom' }, drivePad, hand, actions));
  root.append(hud);

  const tools = setup ? benchTools({
    state,
    params,
    controller: c,
    onFoe() {
      c.ai = null;
      c.aim = null;
      c.pointer = null;
      c.driving = 0;
      c.stillFor = 0;
      c.hudKey = '';
    },
    onFury() {
      if (setup.fury) readyFury();
      else c.fury = false;
      c.hudKey = '';
    },
  }) : null;
  if (tools) hud.append(tools.bar, tools.report);

  /** In a test, Royal Fury can be had on every turn. */
  function readyFury() {
    if (setup?.fury) state.sides[state.active].fury = FURY_MAX;
  }

  /** Starts a keep on the hero you use most, of those standing in it. */
  function selectFavourite(side) {
    const next = favouriteCrew(state, side, app.profile.stats.heroShots);
    if (next >= 0) c.selected[side] = next;
  }

  /** A new turn goes back to whoever threw last; failing that, to someone who can. */
  function selectUsable(side) {
    const ready = usableHeroes(state, side);
    if (ready.includes(c.lastThrown[side])) c.selected[side] = c.lastThrown[side];
    else if (!ready.includes(c.selected[side])) selectFavourite(side);
  }
  selectFavourite(0);
  selectFavourite(1);

  let bannerTimers = [];
  let finale = null; // runs from the last throw to the results
  function showBanner(title, sub = '', cls = '', ms = 1600) {
    if (c.finished) return;
    raise(h('div', { class: `ribbon ${cls}` }, h('b', null, title), sub ? h('small', null, sub) : null), ms);
  }

  /** Puts one notice across the field and takes it away again. */
  function raise(notice, ms) {
    bannerTimers.forEach(clearTimeout);
    clear(banner);
    banner.append(notice);
    bannerTimers = [
      setTimeout(() => notice.classList.add('leaving'), ms),
      setTimeout(() => notice.remove(), ms + 320),
    ];
  }

  /** Who is ahead by the rules of this mode, in a few words. */
  function leadLine() {
    const now = standing(state);
    if (state.mode === 'crowns') return `Crowns: ${state.sides[0].name} ${now.held[0]}, ${state.sides[1].name} ${now.held[1]}`;
    if (now.leader === null) return 'Dead level';
    const who = mode !== 'local' && !setup && now.leader === mySide ? 'You lead' : `${state.sides[now.leader].name} leads`;
    const by = state.mode === 'conquest' && now.crowns.destroyed === now.leader ? now.destroyed : now.castle;
    const what = by === now.destroyed ? 'destruction' : 'castle health';
    return `${who} on ${what}: ${percent(by[now.leader])} to ${percent(by[1 - now.leader])}`;
  }

  /** The last three throws are counted down, so that the end never comes as a surprise. */
  function countDown(left) {
    const mine = (side) => (mode === 'local' || setup ? side === 0 : side === mySide);
    const yours = !(mode === 'local' || setup) && state.active === mySide;
    const whose = yours ? 'Your throw' : `${state.sides[state.active].name}'s throw`;
    play('toll');
    raise(h('div', { class: `countdown${left === 1 ? ' final' : ''}` },
      h('b', null, left === 1 ? 'FINAL THROW' : `${left} THROWS LEFT`),
      h('div', { class: 'pips', 'aria-hidden': 'true' }, Array.from({ length: left }, (_, k) => h('i', {
        class: `${mine(k % 2 ? 1 - state.active : state.active) ? 'mine' : 'theirs'}${k ? '' : ' now'}`,
      }))),
      h('span', null, whose),
      h('small', null, leadLine())), 2300);
  }

  function beginTurn(side) {
    for (const ev of c.sigils.splice(0)) {
      handleEvent(scene.fx, ev, state);
      playEvent(ev);
    }
    c.aim = null;
    c.pointer = null;
    c.keyAim = null;
    c.fury = false;
    c.driving = 0;
    c.ai = null;
    c.turnEnds = performance.now() + ONLINE_TURN_SECONDS * 1000;
    c.shownSecond = -1;
    c.stillFor = 0;
    readyFury();
    selectUsable(side);
    showAll();
    const name = state.sides[side].name;
    const sub = setup ? `Round ${state.round}` : `Round ${state.round} of ${MAX_ROUNDS}`;
    const left = throwsLeft(state, MAX_ROUNDS);
    setTension(!state.rules?.endless && (left <= 3 || state.round >= SUDDEN_DEATH_ROUND
      || state.sides.some((s) => castleHealth(s.castle) < 0.35)));
    if (left <= 3 && !state.rules?.endless && !c.finished) {
      countDown(left);
    } else if (mode === 'local' || setup) {
      play('turn');
      showBanner(setup && !side ? 'Your turn' : `${name}'s turn`, sub, side ? 'theirs' : 'mine', 1100);
    } else if (side === mySide) {
      play('turn');
      showBanner('Your turn', sub, 'mine', 1300);
    } else {
      showBanner(`${name}'s turn`, sub, 'theirs', 1100);
    }
  }

  function process(events) {
    for (const ev of events) {
      if (ev.type === 'sigil') {
        c.sigils.push(ev);
        continue;
      }
      handleEvent(scene.fx, ev, state);
      playEvent(ev);
      // Your friend's lantern is waiting to hear where yours struck.
      if ((ev.type === 'lance' || ev.type === 'puff') && net && ev.side === mySide) net.send({ t: 'mark', id: ev.id, at: ev.at });
      if (ev.type === 'turn' || ev.type === 'over') tools?.landed();
      if (ev.type === 'turn') {
        // Let the last blast be seen before the view moves on.
        c.turnDelay = state.round > 1 ? 1 : 0.4;
        c.pendingTurn = ev.side;
        c.aim = null;
      } else if (ev.type === 'explosion' && ev.radius > 55) {
        c.hitStop = Math.max(c.hitStop, 0.05);
      } else if (ev.type === 'collapse') {
        // Let a keep coming down be seen. No freeze: a saw on its way up would stutter.
        c.slow = 0.7;
      } else if (ev.type === 'death') {
        // A beat of stillness so a knock-out lands.
        c.hitStop = 0.16;
        floatText(scene.fx, ev.x, ev.y - 40, 'K.O.!', '#ffe066', 34);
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
    c.slow = 2.2; // the last throw lands in its own time
    c.aim = null;
    c.ai = null;
    c.pointer = null;
    c.driving = 0;
    bannerTimers.forEach(clearTimeout);
    clear(banner);
    c.userCamera = true;
    const won = ev.winner === mySide;
    const draw = ev.winner === null;
    const shared = mode === 'local' || !!setup; // nobody at this screen is "the loser"
    const celebrate = (then) => {
      finale = createFinale({ state, scene, root, hud, canvas }, ev, shared ? null : mySide, then);
    };

    // A test is only shown: nothing is booked, paid or remembered.
    if (setup) {
      const title = draw ? 'A draw!' : `${state.sides[ev.winner].name} ${ev.winner === 0 ? 'win' : 'wins'}!`;
      celebrate(() => {
        hud.classList.remove('finale-on'); // the bench tools are wanted again
        tools.over(title);
      });
      return;
    }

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
        difficulty,
      };
      // Booked at once so closing the game cannot undo a result.
      const beforeXp = { level: app.profile.level, xp: app.profile.xp };
      outcome = { info, beforeXp, summary: recordMatch(app.profile, info, app.rng) };
      app.profile.settings.tutorialDone = true;
      save();
    }
    celebrate(() => {
      if (mode === 'local') showLocalResults(state, ev, params);
      else showResults(state, ev, outcome, params);
    });
  }

  // ---- Actions ----

  function shoot(angle, power) {
    if (!myTurn()) return;
    const side = state.active;
    const move = { crew: c.selected[side], angle, power, fury: c.fury, t: state.ringT };
    const pre = net ? packState(state) : null;
    const events = [];
    tools?.noteShot(move);
    const res = fire(state, move, events);
    if (!res.ok) {
      toast(res.error, 'bad');
      play('deny');
      return;
    }
    c.lastThrown[side] = move.crew;
    if (net) net.send({ t: 'fire', action: move, pre });
    if (c.hintStep < 2) c.hintStep += 1;
    else if (c.hintStep < 99) c.hintStep = 99;
    c.lastAim[side] = { angle, power };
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

  /** The circle ran out: a shot already drawn back flies, otherwise the turn is passed. */
  function timeUp() {
    const held = c.pointer?.mode === 'aim' && c.aim?.power >= MIN_POWER ? c.aim : null;
    c.pointer = null;
    c.driving = 0;
    c.aim = null;
    showBanner("Time's up!", '', 'theirs', 900);
    if (held) shoot(held.angle, held.power);
    else skipTurn();
  }

  function updateClock() {
    const timed = mode === 'online' && state.phase === 'aim' && !c.finished && c.turnDelay <= 0;
    clock.style.display = timed ? '' : 'none';
    if (!timed) return;
    const left = Math.max(0, (c.turnEnds - performance.now()) / 1000);
    clockFace.lastChild.style.strokeDashoffset = String(CLOCK_RING * (1 - left / ONLINE_TURN_SECONDS));
    clock.classList.toggle('soon', left <= 12);
    clock.classList.toggle('low', left <= 6);
    const second = Math.ceil(left);
    if (second === c.shownSecond) return;
    c.shownSecond = second;
    clockText.textContent = String(second);
    if (second > 0 && second <= 5 && myTurn()) play('tick');
  }

  function driveStep(distance) {
    const res = drive(state, distance);
    process(res.events || []);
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
    if (c.selected[state.active] !== i) play('select');
    c.selected[state.active] = i;
    return true;
  }

  function pause() {
    if (setup) {
      c.paused = true;
      modal({
        title: 'Test battle',
        body: h('p', null, 'Nothing here counts for your profile.'),
        locked: true,
        actions: [
          { label: 'Back to my game', kind: 'plain', run: () => { app.inCreator = false; show('menu'); } },
          { label: 'Change keeps', kind: 'plain', run: () => show('creator') },
          { label: 'Resume', kind: 'green', run: () => { c.paused = false; } },
        ],
      });
      return;
    }
    if (c.finished) return;
    c.paused = mode !== 'online';
    const early = state.round < 6;
    modal({
      title: 'Paused',
      body: h('p', null, mode === 'local' ? 'Two players practice.' : early ? 'Leaving now counts as a loss with no payout.' : 'Leaving now counts as a loss with a reduced payout.'),
      locked: true,
      actions: [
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
        { label: 'How to play', kind: 'plain', keep: true, run: howToPlay },
        { label: 'Resume', kind: 'green', run: () => { c.paused = false; } },
      ],
    });
  }

  // ---- Friend's messages ----

  function peerAction(msg) {
    const events = [];
    if (msg.pre && (state.active === mySide || !applyState(state, msg.pre))) return;
    if (msg.t === 'fire') {
      c.selected[state.active] = Number(msg.action?.crew) || 0;
      // Their lantern waits longer for the word, which has to cross the network.
      if (fire(state, msg.action, events).ok) state.shot.remote = true;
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
      process(syncSigils(state));
      play('drive');
    } else if (msg.t === 'sync') {
      c.netQueue.push(msg);
    } else if (msg.t === 'mark') {
      if (Number.isFinite(msg.at) && msg.at >= 0 && msg.at < 30 && Number.isInteger(msg.id)) c.netQueue.push(msg);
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
    // The word to a lantern cannot wait its turn: it is meant for the shot in the air.
    c.netQueue = c.netQueue.filter((msg) => !(msg.t === 'mark' && strikeNow(state, msg.at, msg.id)));
    // Everything else is applied only between shots, in the order it arrived.
    while (c.netQueue.length && state.phase !== 'resolve' && !c.finished) {
      const msg = c.netQueue.shift();
      if (msg.t === 'mark') continue; // its lantern has already gone
      if (msg.t === 'sync') {
        // A correction from the shooter, in case the two machines drifted apart.
        const { ringT } = state; // keep our own rings gliding; the shot carries its own clock
        if (msg.round === state.round && state.active === mySide && c.aim === null && applyState(state, msg.state)) state.ringT = ringT;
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
    const computers = mode === 'ai' || setup?.foe === 'computer';
    if (!computers || state.active === mySide || state.phase !== 'aim' || c.turnDelay > 0 || c.finished) return;
    if (!c.ai) c.ai = { stage: 'think', t: 0.7 };
    const ai = c.ai;
    ai.t -= dt;
    if (ai.stage === 'think' && ai.t <= 0) {
      ai.left = planDrive(state, { skill, rng: app.rng });
      ai.stage = 'drive';
    } else if (ai.stage === 'drive') {
      const d = Math.sign(ai.left) * Math.min(Math.abs(ai.left), DRIVE_SPEED * dt);
      const res = d ? drive(state, d) : { moved: 0 };
      process(res.events || []);
      ai.left -= res.moved;
      if (res.moved) play('drive');
      if (!res.moved || Math.abs(ai.left) < 1) {
        ai.stage = 'plan';
        ai.run = planShot(state, { skill, hand: aiHand, rng: app.rng, t: state.ringT + 1.8 });
      }
    } else if (ai.stage === 'plan') {
      const start = performance.now();
      let r = ai.run.next();
      while (!r.done && performance.now() - start < 9) r = ai.run.next();
      if (r.done) {
        ai.action = r.value;
        ai.stage = 'aim';
        ai.t = 0.55;
        // Weaker opponents mistime the rings.
        if (ai.action) {
          c.selected[state.active] = ai.action.crew;
          ai.fireAt = ai.action.t + (Math.random() - 0.5) * 1.6 * (1 - skill);
        }
      }
    } else if (ai.stage === 'aim' && ai.t <= 0 && !(state.ringT < ai.fireAt)) {
      const events = [];
      const move = ai.action && { ...ai.action, t: state.ringT };
      if (move) tools?.noteShot(move);
      if (move && fire(state, move, events).ok) c.selected[state.active] = move.crew;
      else skip(state, events);
      c.ai = null;
      process(events);
    }
  }

  // ---- Input ----
  // Aiming is a relative pull: wherever you press near your keep, drag back and let go.
  // A click on its own never fires.

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const heroScreen = (side, i) => {
    const { W, H } = viewport();
    return heroOnScreen(scene, state, side, i, W, H);
  };

  /** The hero under the pointer, or -1. */
  function heroAt(at) {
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
    return picked;
  }

  /** Close to the hero, or anywhere reasonably behind them, pulls the sling; elsewhere pans. */
  function inAimZone(at) {
    const m = hero();
    if (!m || !m.alive || m.stun > 0) return false;
    const p = heroScreen(state.active, c.selected[state.active]);
    const ahead = (at.x - p.x) * state.sides[state.active].castle.facing;
    const far = Math.hypot(p.x - at.x, p.y - at.y);
    return far < 260 || (ahead < 0 && far < 520);
  }

  function cancelAim() {
    if (c.pointer?.mode === 'aim') c.pointer = null;
    c.aim = null;
    c.keyAim = null;
  }

  function onDown(e) {
    if (c.finished) return;
    // A hanging lantern takes the next click, wherever it lands.
    if (e.button === 0 && awaitingWord()) {
      strikeNow(state);
      return;
    }
    const at = local(e);
    canvas.setPointerCapture?.(e.pointerId);
    if (e.button === 2 && c.pointer?.mode === 'aim') {
      cancelAim();
      return;
    }
    if (e.button === 0 && myTurn()) {
      const picked = heroAt(at);
      if (picked >= 0 && !chooseHero(picked)) return;
      if (picked >= 0 || inAimZone(at)) {
        c.aim = null;
        c.keyAim = null;
        c.creakAt = 0;
        c.pointer = { mode: 'aim', x: at.x, y: at.y };
        canvas.style.cursor = 'grabbing';
        return;
      }
    }
    c.pointer = { mode: 'pan', x: at.x, y: at.y };
    canvas.style.cursor = 'grabbing';
  }

  function onMove(e) {
    const at = local(e);
    if (!c.pointer) {
      canvas.style.cursor = !myTurn() ? 'grab' : heroAt(at) >= 0 ? 'pointer' : inAimZone(at) ? 'crosshair' : 'grab';
      return;
    }
    if (c.pointer.mode === 'aim') {
      if (!myTurn()) return;
      c.aim = pull(c.pointer, at, viewport().W);
      if (c.aim && Math.abs(c.aim.power - c.creakAt) > 0.11) {
        c.creakAt = c.aim.power;
        play('creak', c.aim.power);
      }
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

  function onUp(e) {
    const was = c.pointer;
    // The release point counts, even if no move was reported for it.
    if (was?.mode === 'aim' && e) onMove(e);
    c.pointer = null;
    canvas.style.cursor = '';
    if (was?.mode !== 'aim' || !c.aim) return;
    if (c.aim.power >= MIN_POWER) shoot(c.aim.angle, c.aim.power);
    else c.aim = null;
  }

  function zoomAt(at, zoom) {
    const { W, H } = viewport();
    const cam = scene.camera;
    const before = screenToWorld(cam, W, H, at.x, at.y);
    const limits = zoomLimits(W);
    cam.tz = clamp(zoom, limits.min, limits.max);
    cam.tx = before.x - (at.x - W / 2) / cam.tz;
    cam.ty = before.y - (at.y - H / 2) / cam.tz;
    cam.manual = 0.2;
    c.userCamera = true;
  }

  function onWheel(e) {
    e.preventDefault();
    // A sideways swipe on a trackpad pans; up and down (or a pinch) zooms.
    if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      const cam = scene.camera;
      cam.tx += e.deltaX / cam.zoom;
      cam.manual = 0.2;
      c.userCamera = true;
      return;
    }
    zoomAt(local(e), scene.camera.tz * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)));
  }

  // Safari and WKWebView report a trackpad pinch as gesture events.
  const onGestureStart = (e) => {
    e.preventDefault();
    c.pinch = scene.camera.tz;
  };
  const onGestureChange = (e) => {
    e.preventDefault();
    zoomAt(local(e), (c.pinch || scene.camera.tz) * e.scale);
  };

  const onContext = (e) => {
    e.preventDefault();
    cancelAim();
  };
  const onCancel = () => {
    cancelAim();
    c.pointer = null;
  };

  function keyAim(dAngle, dPower) {
    if (!myTurn()) return;
    const facing = state.sides[state.active].castle.facing;
    if (!c.keyAim) c.keyAim = { ...(c.lastAim[state.active] || { angle: facing > 0 ? -Math.PI / 4 : -Math.PI * 0.75, power: 0.7 }) };
    c.keyAim.angle += dAngle * facing;
    c.keyAim.power = clamp(c.keyAim.power + dPower, MIN_POWER, 1);
    c.aim = { ...c.keyAim };
  }

  function onKey(e) {
    if (document.querySelector('.modal-back') || c.finished) return;
    const key = e.key.toLowerCase();
    if (key === ' ') {
      // Space fires; it must never press whichever button was clicked last.
      e.preventDefault();
      document.activeElement?.blur?.();
      // Not the repeat of a Space still held from the throw.
      if (!e.repeat && awaitingWord()) {
        strikeNow(state);
        return;
      }
    }
    if (key === 'escape') {
      if (c.aim) cancelAim();
      else pause();
    } else if (key === 'p') {
      pause();
    } else if (key === 'c') {
      showAll();
    } else if (!myTurn()) {
      return;
    } else if (key >= '0' && key <= '9' && key.length === 1) {
      chooseHero((Number(key) + 9) % 10); // 1 to 9, and 0 for the tenth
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
    if (!myTurn() || state.sides[state.active].fury < FURY_MAX) return;
    c.fury = !c.fury;
    play(c.fury ? 'ring' : 'click');
    c.hudKey = '';
  }

  const listeners = [
    [canvas, 'pointerdown', onDown],
    [canvas, 'pointermove', onMove],
    [canvas, 'pointerup', onUp],
    [canvas, 'pointercancel', onCancel],
    [canvas, 'wheel', onWheel, { passive: false }],
    [canvas, 'gesturestart', onGestureStart],
    [canvas, 'gesturechange', onGestureChange],
    [canvas, 'contextmenu', onContext],
    [window, 'keydown', onKey],
    [window, 'keyup', onKeyUp],
    [window, 'pointerup', stopDriving],
    [window, 'blur', stopDriving],
  ];
  for (const [target, type, fn, options] of listeners) target.addEventListener(type, fn, options);

  // ---- HUD ----

  function crewCards(side, live) {
    const s = state.sides[side];
    clear(hand);
    hand.classList.toggle('many', s.crew.length > 6);
    hand.append(...s.crew.map((m, i) => {
      const def = HERO_BY_ID[m.type];
      const on = c.selected[side] === i && live;
      return h('button', {
        class: `crew-card${on ? ' on' : ''}${m.alive ? '' : ' dead'}${m.stun > 0 ? ' frozen' : ''}`,
        style: `--tone:${RARITIES[def.rarity].color}`,
        disabled: !live || !m.alive,
        'aria-label': `${def.name} the ${def.title}`,
        onclick: () => chooseHero(i),
      },
      h('kbd', null, String((i + 1) % 10)),
      heroPortrait(m.type, 54),
      h('b', null, def.name),
      bar(m.hp / m.max, m.alive ? `${m.hp}` : 'down', m.hp / m.max > 0.55 ? 'good' : m.hp / m.max > 0.25 ? 'mid' : 'low'),
      m.burn > 0 ? h('i', { class: 'status' }, 'burning') : m.stun > 0 ? h('i', { class: 'status ice' }, 'frozen')
        : m.venom > 0 ? h('i', { class: 'status poison' }, 'poisoned') : null,
      h('span', { class: 'tip' }, h('b', null, [def.name, KINDS[def.kind].tag, ...def.tags].join(' · ')), def.desc));
    }));
  }

  function updateMedallion() {
    roundNumber.replaceChildren(String(state.round), h('i', null, setup ? '' : ` / ${MAX_ROUNDS}`));
    const biome = BIOME_BY_ID[state.biomeId];
    const strength = Math.abs(state.wind);
    const share = clamp(strength / Math.max(1, biome.windMax), 0, 1) * 50;
    gauge.style.left = state.wind < 0 ? `${50 - share}%` : '50%';
    gauge.style.width = `${share}%`;
    windText.textContent = strength < 5 ? 'Calm' : `${state.wind < 0 ? '◀ ' : ''}${Math.round(strength / 10)}${state.wind > 0 ? ' ▶' : ''}`;
    clear(chips);
    const omen = state.omen && state.round < state.omen.until ? OMENS[state.omen.id] : null;
    if (omen) chips.append(h('div', { class: 'omen-chip', title: omen.desc }, omen.name));
    if (suddenDeath(state)) chips.append(h('div', { class: 'omen-chip hot' }, 'Sudden death'));
    if (noHealing(state)) chips.append(h('div', { class: 'omen-chip hot' }, 'No healing'));
    const left = throwsLeft(state, MAX_ROUNDS);
    if (left <= 3 && !state.rules?.endless && state.phase !== 'over') {
      chips.append(h('div', { class: 'omen-chip last' }, left === 1 ? 'Final throw' : `${left} throws left`));
    }
  }

  const TIPS = [
    'Press near your hero, drag back like a slingshot, and let go.',
    'Nice shot! Next time, try driving with the arrows (or A and D) before you fire.',
    'The rings move, so time your release. Drive onto your sigil before the turn ends to raise a ring of your own.',
  ];
  let tipShown = -1;
  function updateCoach(live) {
    const tip = live && c.hintStep < TIPS.length ? c.hintStep : -1;
    if (tip === tipShown) return;
    tipShown = tip;
    clear(coach);
    if (tip < 0) return;
    coach.append(h('div', null,
      h('em', null, `TIP ${tip + 1}/${TIPS.length}`),
      h('span', null, TIPS[tip]),
      h('button', {
        class: 'btn small plain',
        onclick: () => {
          c.hintStep = 99;
          settings.tutorialDone = true;
          save();
          c.hudKey = '';
        },
      }, 'Got it')));
  }

  const fuelLeft = () => {
    const castle = state.sides[state.active].castle;
    return clamp(castle.driveLeft / castle.wheels.drive, 0, 1);
  };

  function updateHud() {
    const live = myTurn();
    const side = controlsSide(state.active) ? state.active : mySide;
    const s = state.sides[side];
    const key = [
      state.round, state.active, state.phase, live, c.selected.join(), c.fury,
      state.sides.map((x) => `${castleHealth(x.castle).toFixed(3)}:${Math.round(x.fury)}:${x.crew.map((m) => `${m.hp}/${m.stun}/${m.burn}/${m.venom}/${m.cell}`).join()}`).join('|'),
      c.finished, c.hintStep,
    ].join('~');
    if (key !== c.hudKey) {
      c.hudKey = key;
      const now = standing(state);
      fighters.forEach((f, i) => f.update(state.sides[i], state.active === i && !c.finished, state.mode, now, i));
      updateMedallion();
      crewCards(side, live);
      const stuck = s.castle.frozen > 0 ? 'FROZEN' : s.castle.rooted > 0 ? 'SNARED' : null;
      for (const button of drives) button.disabled = !live || !!stuck;
      fuelText.textContent = stuck || 'FUEL';
      const ready = s.fury >= FURY_MAX;
      furyAction.el.classList.toggle('ready', ready && live);
      furyAction.el.classList.toggle('armed', c.fury);
      furyAction.button.style.setProperty('--charge', clamp(s.fury / FURY_MAX, 0, 1));
      furyAction.button.disabled = !live || !ready;
      furyAction.el.lastChild.textContent = c.fury ? 'ARMED' : 'FURY';
      skipAction.button.disabled = !live;
      updateCoach(live);
    }
    fighters.forEach((f, i) => f.utils.update(state, i));
    const fill = ring.lastChild;
    if (fill) fill.style.strokeDashoffset = String(FUEL_RING * (1 - fuelLeft()));
  }

  // ---- Frame loop ----

  /** What the renderer needs to draw the aim, the last shot under it and the first lesson. */
  function aimView(view) {
    const { W, H } = viewport();
    const m = state.phase === 'aim' && !c.finished ? hero() : null;
    // Only ever your own: the other side's aim stays a secret until the shot is away.
    if (!m?.alive || !myTurn()) return;
    const side = state.active;
    const last = c.lastAim[side];
    const fury = !!c.fury;
    if (c.aim) {
      view.aim = aimOverlay(scene, state, side, c.selected[side], c.aim, W, H, { last, fury });
    } else {
      view.aim = idleOverlay(scene, state, side, c.selected[side], W, H, { last, fury });
      if (c.hintStep === 0 && !c.pointer) {
        view.lesson = { hero: heroScreen(side, c.selected[side]), facing: state.sides[side].castle.facing, t: c.clock };
      }
    }
  }

  /** Moves the match along by `dt` seconds. */
  function advance(dt) {
    if (!c.paused) {
      if (state.phase === 'aim' && !c.finished) state.ringT += dt;
      if (c.turnDelay > 0) {
        c.turnDelay -= dt;
        if (c.turnDelay <= 0 && c.pendingTurn !== undefined && !c.finished) {
          beginTurn(c.pendingTurn);
          c.pendingTurn = undefined;
        }
      }
      if (c.hitStop > 0) {
        c.hitStop -= dt;
      } else if (state.phase === 'resolve' && c.turnDelay <= 0) {
        c.acc += dt * (c.slow > 0 ? SLOW_PACE : paceOf(state));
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
      // A still opponent lets its turn go by: its fires burn and its gear still shoots.
      if (setup?.foe === 'still' && state.active !== mySide && state.phase === 'aim' && c.turnDelay <= 0 && !c.finished) {
        c.stillFor += dt;
        if (c.stillFor > 0.6) {
          c.stillFor = 0;
          const events = [];
          skip(state, events);
          process(events);
        }
      }
    }

    if (net) {
      pumpNet();
      watchFriend();
      if (performance.now() >= c.turnEnds && myTurn()) timeUp();
    }
  }

  let raf = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    // A slow or half-hidden window gets bigger steps, not slow motion.
    const dt = Math.min(0.12, Math.max(0, (now - c.last) / 1000));
    c.last = now;
    c.clock += dt;
    const { W, H } = viewport();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      c.hudKey = '';
    }

    advance(dt);
    if (!c.paused) c.slow = Math.max(0, c.slow - dt);

    // Between shots the view follows the keeps as they drive, or as the window changes.
    if (state.phase === 'aim' && !c.userCamera && !c.finished && c.turnDelay <= 0 && c.pointer?.mode !== 'aim') showAll();
    if (finale && !c.paused) finale.update(dt);

    // The camera chases whatever is flying unless the player has taken over.
    // A beam is the exception: it joins the two keeps, so the view holds still and shows both.
    const alpha = Math.min(1, c.acc / DT);
    const flying = state.projectiles.filter((p) => !p.dead && !(p.hold > 0) && p.kind !== 'beam')
      .map((p) => between(p, alpha));
    if (state.phase === 'resolve' && flying.length && !c.userCamera && c.turnDelay <= 0) {
      let x = flying.reduce((a, p) => a + p.x, 0) / flying.length;
      let y = flying.reduce((a, p) => a + p.y, 0) / flying.length + 60;
      // Over a sweeping lantern the view holds the whole of the keep it is choosing from.
      const lantern = flying.find((p) => p.hovering);
      if (lantern) {
        const foe = state.sides[1 - lantern.side].castle;
        x = foe.x;
        y = (lantern.hoverY + foe.y) / 2 + 20;
      }
      focus(scene, x, Math.min(y, 940), clamp(W / 1500, zoomLimits(W).min, 1.1));
    }

    const cheer = finale?.cheer ?? null;
    const view = {
      // In a test both keeps stand open, so that every hit can be seen.
      cutaway: setup ? 'both' : cheer ?? cutawaySide(),
      cheer,
      selected: cutawaySide() !== null && state.phase === 'aim' ? { side: state.active, crew: c.selected[state.active] } : null,
      shake: settings.shake,
      charge: c.aim?.power || 0,
      plates: c.finished ? null : { active: state.active },
      bars: !c.finished,
      tidy: finale?.told || false,
      strike: awaitingWord(),
      alpha,
    };
    aimView(view);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, scene, state, view, W, H, c.paused ? 0 : c.slow > 0 ? dt * 0.55 : dt);
    if (setup?.numbers) {
      const project = (x, y) => worldToScreen(scene.camera, W, H, x, y);
      for (const s of state.sides) keepNumbers(ctx, s, project, scene.camera.zoom);
    }
    updateClock();
    if (++c.frame % 4 === 1 || c.hudKey === '') updateHud();
  }

  // Start the match.
  {
    const { W, H } = viewport();
    canvas.width = Math.round(W * (window.devicePixelRatio || 1));
    canvas.height = Math.round(H * (window.devicePixelRatio || 1));
    showAll();
    Object.assign(scene.camera, { x: scene.camera.tx, y: scene.camera.ty, zoom: scene.camera.tz });
    const opening = state.openingEvents || [];
    delete state.openingEvents;
    process(opening);
    updateHud();
    if (net) {
      net.onMessage(handleNet);
      net.onStatus?.((what) => toast(what === 'lost' ? 'Connection lost. Reconnecting…' : 'Reconnected.', what === 'lost' ? 'bad' : 'good'));
    }
  }
  raf = requestAnimationFrame(tick);
  // A friend is waiting: if this window stops drawing (hidden, minimised), keep playing.
  const heartbeat = net ? setInterval(() => {
    const now = performance.now();
    const gap = (now - c.last) / 1000;
    if (gap < 0.5) return;
    c.last = now;
    advance(Math.min(gap, 2));
  }, 250) : null;
  // A handle for automated checks.
  app.battle = { state, scene, controller: c, shoot, skipTurn, aimPoint: () => heroScreen(state.active, c.selected[state.active]) };

  return () => {
    cancelAnimationFrame(raf);
    clearInterval(heartbeat);
    bannerTimers.forEach(clearTimeout);
    finale?.cancel();
    for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
    canvas.style.cursor = '';
    app.inBattle = false;
    app.battle = null;
    if (net && !params.keepNet) net.onMessage(null);
  };
});
