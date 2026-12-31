// A keep drawn inside a screen, with room for buttons laid over it.
import { h } from './dom.js';
import { sanitizeLoadout, buildCastle, buildCrew, portX, PORT_W, PORT_H, BASE_PORT_Y } from '../core/castle.js';
import { baseOf, MAX_FLOORS } from '../core/shape.js';
import { drawCastle } from '../render/castleart.js';
import { CELL_W, CELL_H, BASE_H } from '../core/config.js';

/** Redraws a canvas while it is on screen. */
export function animate(canvas, paint) {
  paint(performance.now() / 1000);
  const timer = setInterval(() => {
    if (!canvas.isConnected) clearInterval(timer);
    else paint(performance.now() / 1000);
  }, 66);
  return canvas;
}

const FOOT = 24; // canvas below the ground line

/**
 * How large the keep is drawn: its grid, plus the floor above where a + may sit. `close`
 * shows the foot of the keep large, and lets whatever stands higher run off the top.
 */
const scaleFor = (cols, floors, width, height, close) => (close
  ? Math.min(2.5, (width - 16) / ((cols - 2) * CELL_W + 72), (height - FOOT - 8) / (BASE_H + CELL_H * 1.2))
  // 80 above the top floor: the tallest roof with the flag on it
  : Math.min(2, (width - 20) / (cols * CELL_W + 16), (height - 32) / (floors * CELL_H + BASE_H + 80)));

/**
 * cutaway: the walls facing you are opened, with the crew inside.
 * close: only the foot of the keep, for looking over what is mounted there.
 * wide: how many columns to fit, where not all of the grid is wanted.
 */
export function castlePreview(loadout, { width = 400, height = 360, floors = 0, wide = 0, cutaway = false, close = false } = {}) {
  const canvas = h('canvas', { width: width * 2, height: height * 2, style: `width:${width}px;height:${height}px`, class: 'preview' });
  const ctx = canvas.getContext('2d');
  const clean = sanitizeLoadout(loadout);
  const castle = buildCastle(clean, 0, 0);
  const side = { castle, crew: buildCrew(clean, castle, 0) };
  const k = scaleFor(wide || castle.cols, Math.max(floors, castle.rows), width, height, close);
  return animate(canvas, (t) => {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(width / 2, height - FOOT);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 3, (castle.base * CELL_W) / 2 + 40, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    drawCastle(ctx, side, { t, cutaway, dome: false }); // the ward's bubble would be cropped
  });
}

export const stageSize = () => ({
  width: Math.round(Math.max(440, Math.min(760, innerWidth - 540))),
  height: Math.round(Math.max(330, Math.min(580, innerHeight * 0.6))),
});

/**
 * The keep with a layer of buttons over it. `buttons` get `place`, to lay one over a
 * room (column, floor), and `port`, to lay one over the offence or defence spot.
 */
export function keepStage(rooms, loadout, buttons, { spare = 0, size = stageSize(), cutaway = false, close = false, fill = false } = {}) {
  const { width, height } = size;
  const { from, to, width: base } = baseOf(rooms);
  const cols = base + 2;
  const floors = Math.min(MAX_FLOORS, 1 + Math.max(...rooms.map((room) => room.r)) + spare);
  // fill: the rooms as large as they go, giving up the space beside the base unless one hangs out there.
  const wide = fill && !rooms.some((room) => room.c < from || room.c > to) ? base : cols;
  const k = scaleFor(wide, floors, width, height, close);
  /** The style for a box this big, in world units, its left edge and top from the middle of the ground. */
  const box = (x, top, w, tall) => `left:${((width / 2 + k * x) / width) * 100}%;top:${((height - FOOT - k * top) / height) * 100}%;width:${((k * w) / width) * 100}%;height:${((k * tall) / height) * 100}%`;
  const place = (c, r, top = BASE_H + (r + 1) * CELL_H, tall = CELL_H) => box((c - from + 1 - cols / 2) * CELL_W, top, CELL_W, tall);
  const port = (side) => box(portX(base, side) - PORT_W / 2, BASE_PORT_Y + PORT_H, PORT_W, PORT_H);
  // --k: how large the keep is drawn, for lettering laid over it
  return h('div', { class: 'build-stage', style: `width:${width}px;aspect-ratio:${width}/${height};--k:${k.toFixed(2)}` },
    castlePreview(loadout, { width, height, floors, wide, cutaway, close }), buttons(place, port));
}

export function roomName(rooms, c, r) {
  const { from, to } = baseOf(rooms);
  const where = c < from ? 'beside the back' : c > to ? 'beside the front' : `column ${c - from + 1}`;
  return `${where}, floor ${r + 1}`;
}
