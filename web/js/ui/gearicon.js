// A specialty as it stands under the keep, small enough for a list or a chip.
import { h } from './dom.js';
import { drawGear, GEAR_W } from '../render/gearart.js';

export function gearIcon(id, size = 22) {
  const canvas = h('canvas', { width: size * 2, height: size * 2, class: 'gear-icon', style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  const scale = (size * 2) / (GEAR_W + 2);
  ctx.translate(size, size * 2 - (size * 2 - 32 * scale) / 2 - 2 * scale);
  ctx.scale(scale, scale);
  drawGear(ctx, id, { t: 0 });
  return canvas;
}
