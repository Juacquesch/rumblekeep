// Puts one frame of a battle together and owns the camera.
import { WORLD_W, clamp, lerp } from '../core/config.js';
import { createBackground, drawBackground, drawAmbient } from './background.js';
import { drawTerrain, drawLiquid, drawObstacles, drawFields, drawBalloons, drawProjectile } from './worldart.js';
import { drawCastle, drawHeroBars } from './castleart.js';
import { createEffects, updateEffects, drawEffects } from './effects.js';
import { INK } from './draw.js';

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

/** A view that holds both castles. */
export function overview(scene, state, W, H) {
  const [a, b] = state.sides.map((s) => s.castle);
  const span = Math.abs(b.x - a.x) + 520;
  const zoom = clamp(Math.min(W / span, H / 820), zoomLimits(W).min, 1.15);
  focus(scene, (a.x + b.x) / 2, Math.min(a.y, b.y) - 150, zoom);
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
  c.tx = halfW * 2 > WORLD_W + 400 ? WORLD_W / 2 : clamp(c.tx, halfW - 200, WORLD_W - halfW + 200);
  c.ty = clamp(c.ty, 150, 1180);
  const k = 1 - Math.exp(-dt * (c.manual > 0 ? 30 : 5.5));
  c.manual = Math.max(0, c.manual - dt);
  c.x = lerp(c.x, c.tx, k);
  c.y = lerp(c.y, c.ty, k);
  c.zoom = lerp(c.zoom, c.tz, k);
}

function drawAim(ctx, aim, t) {
  const { path, from, drag, power } = aim;
  ctx.save();
  ctx.lineCap = 'round';
  if (drag) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.setLineDash([7, 9]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(drag.x, drag.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(drag.x, drag.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.stroke();
  }
  const n = path.length;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    ctx.globalAlpha = 1 - k * 0.75;
    ctx.beginPath();
    ctx.arc(path[i].x, path[i].y, 5.5 - k * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${55 - power * 55} 100% 68%)`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.font = '900 21px "Trebuchet MS", system-ui';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  const label = `${Math.round(power * 100)}%`;
  ctx.strokeText(label, from.x, from.y - 58 + Math.sin(t * 5));
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, from.x, from.y - 58 + Math.sin(t * 5));
  ctx.restore();
}

/**
 * view: { cutaway: side|null, selected: {side, crew}|null, aim, shake: boolean }
 */
export function drawScene(ctx, scene, state, view, W, H, dt) {
  scene.t += dt;
  const { t, camera, fx, bg } = scene;
  updateCamera(scene, W, H, dt);
  updateEffects(fx, dt);
  for (const o of state.obstacles) if (o.squash) o.squash = Math.max(0, o.squash - dt * 0.9);

  drawBackground(ctx, bg, camera, W, H, t, dt);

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
  state.sides.forEach((side, i) => {
    drawCastle(ctx, side, {
      t,
      cutaway: view.cutaway === i,
      selected: view.selected && view.selected.side === i ? view.selected.crew : -1,
    });
  });
  drawLiquid(ctx, state, bounds);
  drawFields(ctx, state, bounds);
  drawBalloons(ctx, state, bounds);
  state.sides.forEach((side, i) => {
    drawHeroBars(ctx, side, {
      cutaway: view.cutaway === i,
      selected: view.selected && view.selected.side === i ? view.selected.crew : -1,
    });
  });
  for (const p of state.projectiles) if (!p.dead) drawProjectile(ctx, p, t);
  drawEffects(ctx, fx, t);
  if (view.aim) drawAim(ctx, view.aim, t);
  ctx.restore();

  drawAmbient(ctx, bg, camera, W, H, t, state.wind);

  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(235,240,255,${fx.flash})`;
    ctx.fillRect(0, 0, W, H);
  }

  // An arrow at the top edge shows shots that fly out of view.
  for (const p of state.projectiles) {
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
