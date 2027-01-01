// Boots the game: load the save, draw the living backdrop, show the menu.
import { app, loadProfile, show, save, flushSave, refreshCalendar, rerender, toast } from './ui/app.js';
import './ui/screens/menu.js';
import './ui/screens/warroom.js';
import './ui/screens/local.js';
import './ui/screens/workshop.js';
import './ui/screens/barracks.js';
import './ui/screens/rewards.js';
import './ui/screens/profile.js';
import './ui/screens/online.js';
import './ui/battle.js';
import './ui/creator/builder.js';
import { lookForUpdate } from './ui/screens/settings.js';
import { createBattle, resolveAll } from './core/battle.js';
import { loadoutOf } from './core/profile.js';
import { BASE_H, CELL_W, CELL_H } from './core/config.js';
import { aiLoadout } from './core/ai.js';
import { playerSummary } from './ui/battle.js';
import { createScene, drawScene, focus } from './render/scene.js';
import { unlockAudio, startMusic, play } from './audio/sound.js';
import { isNative, report, appInfo } from './platform.js';

window.addEventListener('error', (e) => report(`${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => report(`Unhandled: ${e.reason?.stack || e.reason}`));

const canvas = document.getElementById('game');

/** Your keep, with its crew at the windows, in a world behind the menus. */
function createBackdrop(seed, loadout) {
  const foe = aiLoadout(playerSummary(app.profile), app.rng);
  const state = createBattle({ seed, sides: [{ loadout }, { loadout: foe }], first: 0 });
  resolveAll(state);
  state.fields = [];
  state.pickups = [];
  state.balloons = [];
  return { state, scene: createScene(state), clock: 0 };
}

let backdrop = null;
const backdropSeed = (Math.random() * 1e9) >>> 0;
let backdropKey = '';
let keyAge = 0;
let spare = false;
let last = performance.now();

function idle(now) {
  requestAnimationFrame(idle);
  // Away from the menu the scene is only a backdrop behind panels: half the frames will do.
  spare = !spare;
  if (spare && app.current !== 'menu' && backdrop) return;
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
  // Rebuilt after an upgrade or a change of crew, in the same world. Looking a few times
  // a second is plenty.
  let fresh = false;
  keyAge += dt;
  if (!backdrop || keyAge > 0.2) {
    keyAge = 0;
    const loadout = loadoutOf(app.profile);
    const key = JSON.stringify(loadout);
    fresh = !backdrop || key !== backdropKey;
    if (fresh) {
      backdropKey = key;
      backdrop = createBackdrop(backdropSeed, loadout);
    }
  }
  backdrop.clock += dt;
  const keep = backdrop.state.sides[0].castle;
  // As large as the window allows, but a tall or wide keep still has to fit between the title and the buttons.
  const zoom = Math.max(0.7, Math.min(1.65, H / 540, (H * 0.5) / (BASE_H + keep.rows * CELL_H + 110), (W * 0.52) / (keep.cols * CELL_W + 40)));
  // The keep stands a little below the middle, under the title and between the buttons.
  focus(backdrop.scene, keep.x + Math.sin(backdrop.clock * 0.16) * 14, keep.y - (H * 0.22) / zoom, zoom);
  const cam = backdrop.scene.camera;
  if (fresh) Object.assign(cam, { x: cam.tx, y: cam.ty, zoom: cam.tz });
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Seen from outside, its walls are shut: they open where heroes are being picked.
  drawScene(ctx, backdrop.scene, backdrop.state, { cutaway: null, bars: false }, W, H, dt);
}

/** Counts time only while the player is actually there. */
function trackPlayTime() {
  let lastInput = Date.now();
  const touched = () => { lastInput = Date.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(type, touched, { passive: true });
  let unsaved = 0;
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    if (app.inCreator) return; // testing is not playing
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
  app.creator = !!(await appInfo()).creator;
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
