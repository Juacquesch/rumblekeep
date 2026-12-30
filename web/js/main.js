// Boots the game: load the save, draw the living backdrop, show the menu.
import { app, loadProfile, show, save, flushSave, refreshCalendar, rerender, toast } from './ui/app.js';
import './ui/screens/menu.js';
import './ui/screens/warroom.js';
import './ui/screens/workshop.js';
import './ui/screens/barracks.js';
import './ui/screens/rewards.js';
import './ui/screens/profile.js';
import './ui/screens/online.js';
import './ui/battle.js';
import { lookForUpdate } from './ui/screens/settings.js';
import { createBattle, resolveAll } from './core/battle.js';
import { loadoutOf } from './core/profile.js';
import { aiLoadout } from './core/ai.js';
import { playerSummary } from './ui/battle.js';
import { createScene, drawScene, focus, overview } from './render/scene.js';
import { unlockAudio, startMusic, play } from './audio/sound.js';
import { isNative, report } from './platform.js';

window.addEventListener('error', (e) => report(`${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => report(`Unhandled: ${e.reason?.stack || e.reason}`));

const canvas = document.getElementById('game');

/** Two keeps idling in a random world behind the menus. */
function createBackdrop() {
  const mine = loadoutOf(app.profile);
  const foe = aiLoadout(playerSummary(app.profile), app.rng);
  const state = createBattle({
    seed: (Math.random() * 1e9) >>> 0,
    sides: [{ loadout: mine }, { loadout: foe }],
    first: 0,
  });
  resolveAll(state);
  state.fields = [];
  const scene = createScene(state);
  return { state, scene, clock: 0 };
}

let backdrop = null;
let last = performance.now();

function idle(now) {
  requestAnimationFrame(idle);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (app.inBattle) {
    backdrop = null;
    return;
  }
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  if (!backdrop) {
    backdrop = createBackdrop();
    overview(backdrop.scene, backdrop.state, W, H);
    Object.assign(backdrop.scene.camera, { x: backdrop.scene.camera.tx, y: backdrop.scene.camera.ty, zoom: backdrop.scene.camera.tz });
  }
  backdrop.clock += dt;
  const [a, b] = backdrop.state.sides.map((s) => s.castle);
  const sway = Math.sin(backdrop.clock * 0.12);
  // Keep the keeps in the middle of the screen, clear of the buttons below.
  const zoom = Math.max(0.62, Math.min(0.9, W / 1700));
  focus(backdrop.scene, (a.x + b.x) / 2 + sway * 220, Math.min(a.y, b.y) + (H * 0.01) / zoom + Math.cos(backdrop.clock * 0.09) * 24, zoom);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, backdrop.scene, backdrop.state, { cutaway: null }, W, H, dt);
}

/** Counts time only while the player is actually there. */
function trackPlayTime() {
  let lastInput = Date.now();
  const touched = () => { lastInput = Date.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(type, touched, { passive: true });
  let unsaved = 0;
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    if (Date.now() - lastInput > 90000) return;
    app.profile.stats.playSeconds += 1;
    if (++unsaved >= 20) {
      unsaved = 0;
      save();
    }
  }, 1000);
}

async function main() {
  app.root = document.getElementById('ui');
  await loadProfile();
  trackPlayTime();

  const unlock = () => {
    unlockAudio();
    if (!app.inBattle) startMusic('menu');
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('pointerover', (e) => {
    if (e.target.closest?.('.tile, .btn.huge')) e.target.closest('.tile, .btn.huge').dataset.hover = '1';
  });
  window.addEventListener('beforeunload', flushSave);
  window.addEventListener('pagehide', flushSave);
  window.addEventListener('blur', flushSave);

  // A new day brings new quests, even if the game was left open overnight.
  setInterval(() => {
    if (!app.inBattle && refreshCalendar()) {
      save();
      if (app.current !== 'online') rerender();
    }
  }, 30000);

  show('menu');
  requestAnimationFrame(idle);
  document.body.classList.add('ready');

  if (isNative) {
    setTimeout(async () => {
      const res = await lookForUpdate(true);
      if (res?.available && app.current === 'menu') rerender();
    }, 1200);
  }
  // Used by the Mac app's menu items and when it quits.
  const openSettings = () => {
    if (app.inBattle) {
      toast('Return to the main menu first.');
      return false;
    }
    // Coming from the online lobby, Back leads to the room again.
    const back = app.current === 'settings' ? app.params?.back
      : app.current === 'online' ? () => show('online', { resume: true }) : undefined;
    show('settings', { back });
    return true;
  };
  window.__openSettings = openSettings;
  window.__openUpdates = async () => {
    if (!openSettings()) return;
    await lookForUpdate();
    if (app.current === 'settings') rerender();
  };
  window.__flush = flushSave;
  if (isNative) {
    // No browser menu ("Reload") inside the app.
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest?.('input, textarea')) e.preventDefault();
    });
  }
  globalThis.__app = app;
  globalThis.__show = show;
  play('click');
}

main().catch((e) => {
  report(`Boot failed: ${e.stack || e}`);
  document.body.append(Object.assign(document.createElement('pre'), { textContent: `Rumblekeep could not start:\n${e.stack || e}` }));
});
