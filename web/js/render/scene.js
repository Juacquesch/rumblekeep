// Puts one frame of a battle together and owns the camera.
import { WORLD_W, BASE_H, CELL_H, clamp, lerp } from '../core/config.js';
import { castleHealth, halfSpan } from '../core/castle.js';
import { createBackground, drawBackground, drawAmbient } from './background.js';
import { drawTerrain, drawLiquid, drawObstacles, drawSigils, drawSigilTokens, drawFields, drawBalloons, drawHazards, drawProjectile } from './worldart.js';
import { drawCastle, drawHeroBars } from './castleart.js';
import { createEffects, updateEffects, drawEffects, shed, liftOf } from './effects.js';
import { INK, pill, trailing } from './draw.js';
import { drawAim } from './aimline.js';
import { between } from './playback.js';
import { waitingShot } from '../core/battle.js';

export function createScene(state) {
  const mid = (state.sides[0].castle.x + state.sides[1].castle.x) / 2;
  return {
    bg: createBackground(state.biomeId, state.seed),
    fx: createEffects(),
    camera: { x: mid, y: 800, zoom: 0.6, tx: mid, ty: 800, tz: 0.6, manual: 0 },
    t: 0,
  };
}

export const zoomLimits = (W) => ({ min: clamp(W / (WORLD_W + 200), 0.28, 0.6), max: 1.7 });

export function focus(scene, x, y, zoom) {
  const c = scene.camera;
  c.tx = x;
  c.ty = y;
  if (zoom) c.tz = zoom;
}

/** From a keep's middle to just past its outer wall. */
const reach = (castle) => Math.max(130, halfSpan(castle) + 40);
const EDGE_ROOM = 60; // screen pixels left beyond a keep nobody is pulling from

/**
 * A view that holds both keeps: close up when they are near, wider when they are far apart.
 * `shooter` is the side about to aim (or null) and `pull` the screen space it needs behind
 * its keep for a full-strength drag. The keeps stand about two thirds of the way down:
 * clear of the hero cards below and leaving the sky, where the rings float, above.
 */
export function overview(scene, state, W, H, shooter = null, pull = EDGE_ROOM) {
  const [a, b] = state.sides.map((s) => s.castle);
  const westmost = a.x <= b.x ? 0 : 1;
  const roomLeft = shooter === westmost ? pull : EDGE_ROOM;
  const roomRight = shooter === 1 - westmost ? pull : EDGE_ROOM;
  const left = Math.min(a.x - reach(a), b.x - reach(b));
  const right = Math.max(a.x + reach(a), b.x + reach(b));
  const fit = Math.min((W - roomLeft - roomRight) / (right - left), H / (760 + Math.abs(a.y - b.y)));
  const zoom = clamp(fit, zoomLimits(W).min, 1.15);
  // Centred, unless that would leave the shooter without room.
  let x = (left + right) / 2;
  if (shooter === westmost) x = Math.min(x, left + (W / 2 - roomLeft) / zoom);
  else if (shooter !== null) x = Math.max(x, right - (W / 2 - roomRight) / zoom);
  const y = Math.max((a.y + b.y) / 2 - (H * 0.2) / zoom, Math.max(a.y, b.y) - (H * 0.25) / zoom);
  focus(scene, x, y, zoom);
}

export function screenToWorld(camera, W, H, sx, sy) {
  return { x: (sx - W / 2) / camera.zoom + camera.x, y: (sy - H / 2) / camera.zoom + camera.y };
}

export function worldToScreen(camera, W, H, x, y) {
  return { x: (x - camera.x) * camera.zoom + W / 2, y: (y - camera.y) * camera.zoom + H / 2 };
}

export function updateCamera(scene, W, H, dt) {
  const c = scene.camera;
  const limits = zoomLimits(W);
  c.tz = clamp(c.tz, limits.min, limits.max);
  const halfW = W / 2 / c.tz;
  // Scenery carries on past the world's edges, so the view may too.
  c.tx = halfW * 2 > WORLD_W + 1400 ? WORLD_W / 2 : clamp(c.tx, halfW - 700, WORLD_W - halfW + 700);
  c.ty = clamp(c.ty, 150, 1180);
  const k = 1 - Math.exp(-dt * (c.manual > 0 ? 30 : 5.5));
  c.manual = Math.max(0, c.manual - dt);
  c.x = lerp(c.x, c.tx, k);
  c.y = lerp(c.y, c.ty, k);
  c.zoom = lerp(c.zoom, c.tz, k);
}

/** A hand showing the pull-back gesture until the first shot. */
function drawLesson(ctx, { hero, facing, t }) {
  const beat = (t % 2.4) / 2.4;
  const pull = beat < 0.15 ? 0 : beat < 0.65 ? (1 - Math.cos(((beat - 0.15) / 0.5) * Math.PI)) / 2 : 1;
  const x = hero.x - facing * pull * 110;
  const y = hero.y + pull * 72;
  ctx.save();
  ctx.globalAlpha = beat > 0.85 ? (1 - beat) / 0.15 : Math.min(1, beat / 0.1);
  ctx.lineCap = 'round';
  ctx.setLineDash([3, 10]);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(hero.x, hero.y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Press ripple.
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 10 + (beat < 0.15 ? beat * 120 : 4), 0, Math.PI * 2);
  ctx.stroke();
  // Pointer.
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 30);
  ctx.lineTo(8, 23);
  ctx.lineTo(13, 35);
  ctx.lineTo(20, 32);
  ctx.lineTo(15, 21);
  ctx.lineTo(25, 20);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
  pill(ctx, 'drag back', 16, 56, '#ffe066', 14);
  ctx.restore();
}

/** Name and health floating over each keep. */
function drawPlates(ctx, state, camera, W, H, active) {
  state.sides.forEach((side, i) => {
    const { castle } = side;
    const top = castle.y - BASE_H - castle.rows * CELL_H - 96; // over the tower roofs
    const at = worldToScreen(camera, W, H, castle.x, top);
    if (at.x < -60 || at.x > W + 60 || at.y > H) return;
    const y = Math.max(at.y, 150);
    const health = castleHealth(castle);
    const trail = trailing(castle, health, 1);
    ctx.save();
    pill(ctx, side.name, at.x, y - 20, i === active ? '#ffe066' : '#ffffff', 12);
    const bar = (share, color) => {
      ctx.beginPath();
      ctx.roundRect(at.x - 50, y - 6, Math.max(6, 100 * share), 13, 6);
      ctx.fillStyle = color;
      ctx.fill();
    };
    bar(1, 'rgba(18,13,46,0.9)');
    if (trail > 0.001) bar(trail, 'rgba(255,255,255,0.85)');
    if (health > 0) bar(health, health > 0.55 ? '#48c23c' : health > 0.25 ? '#e7a415' : '#e23c31');
    ctx.beginPath();
    ctx.roundRect(at.x - 50, y - 6, 100, 13, 6);
    ctx.lineWidth = 2;
    ctx.strokeStyle = i === active ? '#ffe066' : INK;
    ctx.stroke();
    ctx.font = '900 10px "Trebuchet MS", system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeText(`${Math.ceil(health * 100)}%`, at.x, y + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.ceil(health * 100)}%`, at.x, y + 1);
    ctx.restore();
  });
}

/**
 * view: { cutaway: side|null, selected: {side, crew}|null, shake, plates, aim, ghost, release, lesson, cheer }
 */
export function drawScene(ctx, scene, state, view, W, H, dt) {
  scene.t += dt;
  const { t, camera, fx, bg } = scene;
  updateCamera(scene, W, H, dt);
  shed(fx, state);
  updateEffects(fx, dt);
  for (const o of state.obstacles) if (o.squash) o.squash = Math.max(0, o.squash - dt * 0.9);

  drawBackground(ctx, bg, camera, W, H, t, dt, state.wind);

  const shake = view.shake === false ? 0 : fx.shake;
  const sx = shake ? (Math.random() - 0.5) * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * shake : 0;
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  const bounds = {
    left: camera.x - W / 2 / camera.zoom,
    right: camera.x + W / 2 / camera.zoom,
    top: camera.y - H / 2 / camera.zoom,
    bottom: camera.y + H / 2 / camera.zoom,
    t,
  };

  drawObstacles(ctx, state, bounds);
  drawTerrain(ctx, state, bounds);
  if (!view.tidy) drawSigils(ctx, state, bounds);
  // The shooter acts out the shot for a moment after letting go.
  const recoil = state.phase === 'resolve' && state.resolveKind === 'shot' && state.shot ? 1 - state.resolveTime / 0.8 : 0;
  state.sides.forEach((side, i) => {
    const firing = recoil > 0 && state.shot.side === i ? { index: state.shot.crew, recoil } : null;
    // The whole keep rocks back on its wheels as a shot leaves.
    const kick = firing && recoil > 0.62 ? Math.sin(((1 - recoil) / 0.38) * Math.PI) * 6 : 0;
    ctx.save();
    ctx.translate(-kick * side.castle.facing, -liftOf(fx, i));
    drawCastle(ctx, side, {
      t,
      cutaway: view.cutaway === i || view.cutaway === 'both',
      selected: view.selected && view.selected.side === i ? view.selected.crew : -1,
      charge: view.charge || 0,
      firing,
      cheer: view.cheer === i,
      tidy: view.tidy,
    });
    ctx.restore();
  });
  drawLiquid(ctx, state, bounds);
  // Over the keeps, so that a sigil beside one can still be read.
  if (!view.tidy) drawSigilTokens(ctx, state, bounds);
  drawFields(ctx, state, bounds);
  if (!view.tidy) drawBalloons(ctx, state, bounds);
  drawHazards(ctx, state, t);
  if (view.bars !== false) state.sides.forEach((side, i) => {
    drawHeroBars(ctx, side, {
      cutaway: view.cutaway === i || view.cutaway === 'both',
      selected: view.selected && view.selected.side === i ? view.selected.crew : -1,
    });
  });
  for (const p of state.projectiles) if (!p.dead && !(p.hold > 0)) drawProjectile(ctx, between(p, view.alpha), t, state);
  drawEffects(ctx, fx, t);
  ctx.restore();

  drawAmbient(ctx, bg, camera, W, H, t, state.wind);
  if (view.plates) drawPlates(ctx, state, camera, W, H, view.plates.active);
  if (view.aim) drawAim(ctx, view.aim, W, H, camera.zoom);
  if (view.lesson) drawLesson(ctx, view.lesson);
  if (view.strike) drawStrikePrompt(ctx, state, camera, W, H, view.alpha);

  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(235,240,255,${fx.flash})`;
    ctx.fillRect(0, 0, W, H);
  }

  // An arrow at the top edge shows shots that fly out of view.
  for (const q of state.projectiles) {
    const p = between(q, view.alpha);
    const at = worldToScreen(camera, W, H, p.x, p.y);
    if (at.y < 0 && at.x > 0 && at.x < W) {
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(at.x, 84);
      ctx.lineTo(at.x - 11, 104);
      ctx.lineTo(at.x + 11, 104);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** Over a shot that waits for the word: how to give it. */
function drawStrikePrompt(ctx, state, camera, W, H, alpha) {
  const waiting = waitingShot(state);
  if (!waiting) return;
  const lantern = between(waiting, alpha);
  const at = worldToScreen(camera, W, H, lantern.x, lantern.y);
  const text = 'CLICK or SPACE';
  ctx.save();
  ctx.font = '800 14px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeText(text, at.x, at.y - 40);
  ctx.fillStyle = '#fff3c4';
  ctx.fillText(text, at.x, at.y - 40);
  ctx.restore();
}
