// The things that move in each world: landmarks on the parallax layers and visitors in the sky.
import { circle, poly, inked, rgba, noise, star, INK } from './draw.js';

const TAU = Math.PI * 2;
const wrap = (v, span) => ((v % span) + span) % span;

function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  circle(ctx, x, y, r);
  ctx.fill();
}

/** Slowly turning shafts of light from the sun. */
function sunRays(ctx, W, H, t, color) {
  const sx = W * 0.78;
  const sy = H * 0.17;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(t * 0.025);
  const g = ctx.createRadialGradient(0, 0, 30, 0, 0, H * 0.9);
  g.addColorStop(0, rgba(color, 0.16));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, H * 0.9, a, a + 0.16 + 0.08 * Math.sin(t * 0.4 + i));
    ctx.fill();
  }
  ctx.restore();
}

/** A flight of birds (or bats) that crosses the sky now and then. */
function flock(ctx, W, H, t, { color, height, every, size }) {
  const lap = t / every;
  const k = lap % 1;
  const seed = Math.floor(lap);
  const dir = noise(seed, 3) > 0.5 ? 1 : -1;
  const lead = dir > 0 ? k * (W * 1.7) - W * 0.35 : W * 1.35 - k * (W * 1.7);
  const top = H * (height + noise(seed, 4) * 0.14);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.4 * size;
  for (let i = 0; i < 7; i++) {
    const row = Math.ceil(i / 2);
    const x = lead - dir * row * 26 * size;
    const y = top + row * (i % 2 ? -13 : 13) * size + Math.sin(t * 1.3 + i) * 4;
    const flap = Math.sin(t * 9 + i * 1.7) * 6 * size;
    ctx.beginPath();
    ctx.moveTo(x - 9 * size, y - flap);
    ctx.quadraticCurveTo(x - 4 * size, y - 3, x, y);
    ctx.quadraticCurveTo(x + 4 * size, y - 3, x + 9 * size, y - flap);
    ctx.stroke();
  }
}

function skyWhale(ctx, W, H, t) {
  const x = wrap(t * 9 + W * 0.3, W + 520) - 260;
  const y = H * 0.24 + Math.sin(t * 0.35) * 18;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.78;
  const tail = Math.sin(t * 1.1) * 10;
  poly(ctx, [[-84, 0], [-134, -26 + tail], [-118, 2 + tail * 0.5], [-134, 26 + tail]]);
  ctx.fillStyle = '#6f8fd0';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 100, 36, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#cfe0fb';
  ctx.beginPath();
  ctx.ellipse(12, 15, 76, 18, 0, 0, Math.PI);
  ctx.fill();
  poly(ctx, [[0, 10], [-28 - Math.sin(t) * 6, 52], [20, 20]]);
  ctx.fillStyle = '#5c7cc0';
  ctx.fill();
  ctx.fillStyle = INK;
  circle(ctx, 62, -4, 4);
  ctx.fill();
  // A tiny village rides on its back.
  for (const [dx, w, h] of [[-34, 16, 18], [-10, 22, 28], [20, 14, 16]]) {
    ctx.fillStyle = '#e9ddc4';
    ctx.fillRect(dx, -32 - h, w, h);
    poly(ctx, [[dx - 3, -32 - h], [dx + w / 2, -46 - h], [dx + w + 3, -32 - h]]);
    ctx.fillStyle = '#c4586a';
    ctx.fill();
  }
  ctx.restore();
}

function shootingStar(ctx, W, H, t) {
  const every = 5.5;
  const k = (t % every) / 0.9;
  if (k > 1) return;
  const seed = Math.floor(t / every);
  const x = W * (0.15 + noise(seed, 8) * 0.6) + k * 180;
  const y = H * (0.05 + noise(seed, 9) * 0.2) + k * 80;
  const g = ctx.createLinearGradient(x - 90, y - 40, x, y);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, `rgba(255,255,255,${1 - k})`);
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 90, y - 40);
  ctx.lineTo(x, y);
  ctx.stroke();
}

/** Now and then the moor lights up, and a fork of lightning shows why. */
function storm(ctx, W, H, t) {
  const every = 7.3;
  const k = t % every;
  if (k > 0.5) return;
  const seed = Math.floor(t / every);
  const flicker = k < 0.08 ? 1 : k < 0.14 ? 0.2 : k < 0.22 ? 0.75 : Math.max(0, (0.5 - k) * 1.4);
  ctx.fillStyle = `rgba(190, 205, 255, ${0.24 * flicker})`;
  ctx.fillRect(0, 0, W, H);
  if (k > 0.22) return;
  let x = W * (0.12 + noise(seed, 5) * 0.76);
  let y = 0;
  ctx.strokeStyle = `rgba(235, 240, 255, ${flicker})`;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < 9; i++) {
    x += (noise(seed, 20 + i) - 0.5) * 70;
    y += H * 0.048;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/** Drawn over the sky and behind every layer of scenery, in screen pixels. */
export function drawSkyLife(ctx, biomeId, W, H, t) {
  ctx.save();
  switch (biomeId) {
    case 'vale':
      sunRays(ctx, W, H, t, '#fff6c8');
      flock(ctx, W, H, t, { color: 'rgba(40,60,90,0.6)', height: 0.14, every: 19, size: 0.9 });
      break;
    case 'skyreach':
      sunRays(ctx, W, H, t, '#fff0d0');
      skyWhale(ctx, W, H, t);
      flock(ctx, W, H, t + 7, { color: 'rgba(60,80,130,0.55)', height: 0.34, every: 23, size: 0.7 });
      break;
    case 'dunes':
      sunRays(ctx, W, H, t * 1.6, '#fff2c0');
      flock(ctx, W, H, t, { color: 'rgba(90,50,30,0.6)', height: 0.2, every: 27, size: 1.3 });
      break;
    case 'frost':
      shootingStar(ctx, W, H, t);
      break;
    case 'mire':
      shootingStar(ctx, W, H, t + 2.7);
      break;
    case 'ember':
      flock(ctx, W, H, t, { color: 'rgba(20,5,10,0.7)', height: 0.22, every: 21, size: 1.1 });
      break;
    case 'blossom':
      sunRays(ctx, W, H, t, '#ffe9f0');
      flock(ctx, W, H, t, { color: 'rgba(255,255,255,0.8)', height: 0.16, every: 24, size: 0.9 });
      break;
    case 'rustleaf':
      sunRays(ctx, W, H, t * 0.7, '#ffd9a0');
      flock(ctx, W, H, t, { color: 'rgba(60,30,30,0.65)', height: 0.17, every: 17, size: 1.2 });
      break;
    case 'sugarloaf':
      sunRays(ctx, W, H, t * 1.3, '#ffffff');
      break;
    case 'coral':
      sunRays(ctx, W, H, t, '#fff4d0');
      flock(ctx, W, H, t, { color: 'rgba(255,255,255,0.9)', height: 0.2, every: 15, size: 1 });
      flock(ctx, W, H, t + 9, { color: 'rgba(240,250,255,0.75)', height: 0.36, every: 22, size: 0.6 });
      break;
    case 'thunder':
      storm(ctx, W, H, t);
      flock(ctx, W, H, t, { color: 'rgba(8,10,18,0.85)', height: 0.24, every: 16, size: 0.9 });
      break;
    case 'depths':
      // Light falling through cracks in the cavern roof.
      for (let i = 0; i < 4; i++) {
        const x = W * (0.12 + i * 0.25) + Math.sin(t * 0.2 + i) * 20;
        const g = ctx.createLinearGradient(0, 0, 0, H * 0.75);
        g.addColorStop(0, `rgba(190,160,255,${0.18 + 0.06 * Math.sin(t * 0.9 + i * 2)})`);
        g.addColorStop(1, 'rgba(190,160,255,0)');
        ctx.fillStyle = g;
        poly(ctx, [[x - 16, 0], [x + 26, 0], [x - 40, H * 0.75], [x - 150, H * 0.75]]);
        ctx.fill();
      }
      flock(ctx, W, H, t, { color: 'rgba(10,6,20,0.85)', height: 0.18, every: 13, size: 0.8 });
      break;
    default:
      break;
  }
  ctx.restore();
}

function windmill(ctx, x, y, s, t, speed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  poly(ctx, [[-22, 4], [-14, -76], [14, -76], [22, 4]]);
  ctx.fillStyle = '#e8dcc0';
  ctx.fill();
  poly(ctx, [[-20, -76], [0, -102], [20, -76]]);
  ctx.fillStyle = '#b65a54';
  ctx.fill();
  ctx.fillStyle = '#7a5a40';
  ctx.fillRect(-6, -18, 12, 22);
  ctx.translate(0, -76);
  ctx.rotate(t * speed);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = 'rgba(255,250,235,0.92)';
    ctx.fillRect(3, -13, 52, 12);
    ctx.strokeStyle = '#7a5a40';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(58, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function volcano(ctx, x, y, t) {
  poly(ctx, [[x - 330, y + 40], [x - 70, y - 270], [x + 70, y - 270], [x + 340, y + 40]]);
  ctx.fillStyle = '#4a1c28';
  ctx.fill();
  const pulse = 0.65 + 0.35 * Math.sin(t * 2.3);
  glow(ctx, x, y - 272, 150, '#ff7a1f', 0.45 * pulse);
  ctx.strokeStyle = rgba('#ff8a2a', 0.6 + 0.3 * pulse);
  ctx.lineCap = 'round';
  for (const [dx, lean, w] of [[-40, -70, 7], [10, 40, 10], [44, 150, 5]]) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x + dx, y - 268);
    ctx.quadraticCurveTo(x + dx + lean * 0.2, y - 160, x + dx + lean, y - 40);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd66b';
  ctx.beginPath();
  ctx.ellipse(x, y - 270, 68, 9, 0, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const k = (t * 0.09 + i / 9) % 1;
    ctx.fillStyle = `rgba(70,45,55,${0.55 * (1 - k)})`;
    circle(ctx, x + Math.sin(i * 2.4 + t * 0.5) * 22 + k * 110, y - 292 - k * 250, 20 + k * 52);
    ctx.fill();
  }
}

function wizardTower(ctx, x, y, t) {
  ctx.fillStyle = '#3d5a86';
  ctx.fillRect(x - 17, y - 130, 34, 136);
  ctx.fillRect(x - 24, y - 138, 48, 12);
  poly(ctx, [[x - 30, y - 136], [x + 2, y - 206], [x + 30, y - 136]]);
  ctx.fill();
  const flicker = 0.8 + 0.2 * Math.sin(t * 6) * Math.sin(t * 2.3);
  glow(ctx, x, y - 104, 40, '#ffd36a', 0.7 * flicker);
  ctx.fillStyle = '#ffe9a8';
  for (const dy of [-112, -66]) {
    ctx.beginPath();
    ctx.arc(x, y + dy, 6, Math.PI, 0);
    ctx.lineTo(x + 6, y + dy + 12);
    ctx.lineTo(x - 6, y + dy + 12);
    ctx.fill();
  }
  ctx.fillStyle = '#fff3b0';
  star(ctx, x + 2, y - 214, 8 + Math.sin(t * 3) * 2, 4, 0.3);
  ctx.fill();
}

/** The lighthouse lamp sweeping round. */
function beacon(ctx, x, y, t) {
  const swing = Math.sin(t * 0.7);
  const reach = 260 * swing;
  const g = ctx.createLinearGradient(x, y, x + reach, y);
  g.addColorStop(0, `rgba(255, 240, 180, ${0.45 * Math.abs(swing)})`);
  g.addColorStop(1, 'rgba(255, 240, 180, 0)');
  ctx.fillStyle = g;
  poly(ctx, [[x, y - 5], [x + reach, y - 34], [x + reach, y + 30], [x, y + 5]]);
  ctx.fill();
  glow(ctx, x, y, 30, '#fff0b0', 0.6);
}

/** A great obelisk whose capstone floats free and turns. */
function obelisk(ctx, x, y, t) {
  poly(ctx, [[x - 34, y + 20], [x - 20, y - 130], [x + 20, y - 130], [x + 34, y + 20]]);
  ctx.fillStyle = '#a8683f';
  ctx.fill();
  const lift = Math.sin(t * 0.8) * 9;
  const turn = Math.abs(Math.cos(t * 0.5));
  glow(ctx, x, y - 168 + lift, 60, '#7ff0ff', 0.35);
  poly(ctx, [[x - 24 * turn - 3, y - 146 + lift], [x, y - 196 + lift], [x + 24 * turn + 3, y - 146 + lift]]);
  ctx.fillStyle = '#ffd97a';
  ctx.fill();
  ctx.fillStyle = `rgba(150,245,255,${0.5 + 0.5 * Math.sin(t * 2)})`;
  for (let i = 0; i < 4; i++) ctx.fillRect(x - 4, y - 112 + i * 26, 8, 12);
}

function wisps(ctx, around, y, t, color, count) {
  for (let i = 0; i < count; i++) {
    const x = around + (noise(i, 11) - 0.5) * 2200 + Math.sin(t * 0.3 + i) * 60;
    const k = (t * (0.02 + noise(i, 12) * 0.02) + noise(i, 13)) % 1;
    const rise = y + 40 - k * 260;
    ctx.globalAlpha = Math.sin(k * Math.PI);
    glow(ctx, x, rise, 24, color, 0.6);
    ctx.fillStyle = '#ffffff';
    circle(ctx, x, rise, 3.2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Lantern jellies that bob about the mushroom forest. */
function jellies(ctx, around, t) {
  for (let i = 0; i < 6; i++) {
    const x = around + (noise(i, 21) - 0.5) * 1900 + Math.sin(t * 0.18 + i * 2) * 90;
    const y = 430 + noise(i, 22) * 140 + Math.sin(t * 0.9 + i) * 16;
    const color = i % 2 ? '#ff9be0' : '#8ff5ff';
    const squeeze = 1 + Math.sin(t * 2.4 + i) * 0.12;
    glow(ctx, x, y, 46, color, 0.3);
    ctx.fillStyle = rgba(color, 0.75);
    ctx.beginPath();
    ctx.ellipse(x, y, 17 * squeeze, 15 / squeeze, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = rgba(color, 0.55);
    ctx.lineWidth = 2;
    for (let j = -2; j <= 2; j++) {
      ctx.beginPath();
      ctx.moveTo(x + j * 6, y);
      ctx.quadraticCurveTo(x + j * 8 + Math.sin(t * 2 + j + i) * 7, y + 18, x + j * 6, y + 34);
      ctx.stroke();
    }
  }
}

function mist(ctx, around, t, y, color) {
  for (let i = 0; i < 9; i++) {
    const x = around - 1200 + wrap(i * 290 + t * (7 + (i % 3) * 4), 2400);
    ctx.fillStyle = rgba(color, 0.1 + 0.05 * (i % 2));
    ctx.beginPath();
    ctx.ellipse(x, y + noise(i, 31) * 50, 230, 24, 0, 0, TAU);
    ctx.fill();
  }
}

/** Crystals in the cavern roof that breathe with light. */
function hangingCrystals(ctx, around, t) {
  for (let i = 0; i < 8; i++) {
    const x = around + (i - 3.5) * 270 + noise(i, 41) * 90;
    const length = 60 + noise(i, 42) * 110;
    const top = 250;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.3);
    glow(ctx, x, top + length, 46, '#c79bff', 0.25 + 0.3 * pulse);
    poly(ctx, [[x - 14, top - 40], [x + 14, top - 40], [x + 9, top + length - 16], [x, top + length], [x - 9, top + length - 16]]);
    ctx.fillStyle = rgba('#9d7bff', 0.75);
    ctx.fill();
  }
}

/**
 * Drawn right after parallax layer `layer`, in that layer's own coordinates.
 * `centre` is the layer x in the middle of the world; `ground(x)` is the ridge height there.
 */
export function drawLayerLife(ctx, biomeId, layer, { centre, ground, t, wind }) {
  switch (biomeId) {
    case 'vale':
      if (layer === 1) {
        for (const [dx, s] of [[-330, 0.95], [420, 0.7]]) {
          windmill(ctx, centre + dx, ground(centre + dx) + 8, s, t, 0.3 + Math.abs(wind) * 0.006);
        }
      }
      break;
    case 'ember':
      if (layer === 0) volcano(ctx, centre + 120, ground(centre + 120) + 60, t);
      break;
    case 'frost':
      if (layer === 1) wizardTower(ctx, centre - 340, ground(centre - 340) + 10, t);
      break;
    case 'dunes':
      if (layer === 1) obelisk(ctx, centre + 300, ground(centre + 300) + 10, t);
      break;
    case 'glowcap':
      if (layer === 1) jellies(ctx, centre, t);
      if (layer === 2) wisps(ctx, centre, 680, t, '#8ff5d2', 14);
      break;
    case 'mire':
      if (layer === 1) mist(ctx, centre, t, 650, '#bfe8d8');
      if (layer === 2) wisps(ctx, centre, 700, t, '#d6ff78', 10);
      break;
    case 'depths':
      if (layer === 1) hangingCrystals(ctx, centre, t);
      break;
    case 'coral':
      if (layer === 1) beacon(ctx, centre + 270, ground(centre + 270) - 165, t);
      break;
    case 'blossom':
      if (layer === 2) wisps(ctx, centre, 700, t, '#ffd59a', 7); // paper lanterns
      break;
    case 'rustleaf':
      if (layer === 2) mist(ctx, centre, t, 700, '#ffd9b0');
      break;
    case 'sugarloaf':
      if (layer === 2) wisps(ctx, centre, 690, t, '#ffffff', 9);
      break;
    default:
      break;
  }
}

/** Little comic speech bubble, in world coordinates. */
export function speechBubble(ctx, x, y, text, alpha) {
  ctx.globalAlpha = alpha;
  ctx.font = '900 17px "Trebuchet MS", system-ui';
  const w = ctx.measureText(text).width + 22;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 34, w, 28, 12);
  inked(ctx, '#fffaf0', 2.6);
  poly(ctx, [[x - 7, y - 8], [x - 2, y + 4], [x + 7, y - 8]]);
  inked(ctx, '#fffaf0', 2.6);
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(x - 8, y - 12, 16, 5);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 19.5);
}
