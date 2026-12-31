// Health in figures, on every room, hero and perk.
import { cellRect, toWorld, mountPos } from '../../core/castle.js';
import { clamp } from '../../core/config.js';

function pill(ctx, text, x, y, size, color, align) {
  ctx.font = `900 ${size}px ui-rounded, "SF Pro Rounded", system-ui`;
  const w = ctx.measureText(text).width + size * 0.6;
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  ctx.fillStyle = 'rgba(14,10,38,0.82)';
  ctx.beginPath();
  ctx.roundRect(left, y - size * 0.68, w, size * 1.36, size * 0.5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + size * 0.3, y + 0.5);
}

/**
 * One keep's figures. `project` turns a world point into a canvas point; `scale` is
 * its zoom. With `onlyHurt`, whatever is still whole goes unlabelled.
 */
export function keepNumbers(ctx, { castle, crew }, project, scale, onlyHurt = false) {
  const size = clamp(Math.round(13 * scale), 8, 14);
  ctx.save();
  // Placed from the room's own edges by a set number of pixels, so that however far
  // the view is out, a figure stays inside its room: the room's low down, the hero's high up.
  const inset = size * 0.74;
  castle.cells.forEach((cell) => {
    if (cell.void || cell.hp <= 0 || (onlyHurt && cell.hp >= cell.max)) return;
    const r = cellRect(castle, cell);
    const at = toWorld(castle, r.x0, r.y1);
    const p = project(at.x, at.y);
    pill(ctx, String(Math.ceil(cell.hp)), p.x + 1, p.y - inset, size, cell.hp < cell.max ? '#ffd66b' : '#ffffff', 'left');
  });
  for (const hero of crew) {
    if (!hero.alive || (onlyHurt && hero.hp >= hero.max)) continue;
    const r = cellRect(castle, castle.cells[hero.cell]);
    const at = toWorld(castle, (r.x0 + r.x1) / 2 + (hero.nudge || 0), r.y0);
    const p = project(at.x, at.y);
    pill(ctx, `♥${Math.ceil(hero.hp)}`, p.x, p.y + inset, size, '#ff9db0', 'center');
  }
  for (const mount of castle.mounts) {
    if (mount.hp <= 0 || (onlyHurt && mount.hp >= mount.max)) continue;
    const at = mountPos(castle, mount.col);
    const p = project(at.x, at.y + 18);
    pill(ctx, String(Math.ceil(mount.hp)), p.x, p.y, size, '#9fd8ff', 'center');
  }
  ctx.restore();
}
