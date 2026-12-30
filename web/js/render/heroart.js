// The heroes: a troupe of small, friendly fantasy creatures, drawn with their feet at
// (0, 0), facing right.
//
// They share one build (big head, little body, bead eyes, rosy cheeks) and stay within
// about 40 units of height and 40 of width, so that each sits in a room of the keep
// with air around it.
//
// Every creature gets the same few numbers to act with:
//   t       time, for idle wobble and blinking
//   recoil  1 at the moment of firing, fading to 0
//   charge  0..1 while the shot is being drawn back
import { HERO_BY_ID } from '../core/data/heroes.js';
import { rr, circle, poly, inked, shade, rgba, star, flame, INK } from './draw.js';

const TAU = Math.PI * 2;
const LINE = 1.6;

/** Fills the current path with a gentle light-to-shade wash and inks its edge. */
function soft(ctx, color, y0, y1, width = LINE) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(color, 0.2));
  g.addColorStop(1, shade(color, -0.1));
  inked(ctx, g, width);
}

function ball(ctx, x, y, rx, ry, color, width = LINE, turn = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  soft(ctx, color, y - ry, y + ry, width);
}

function blob(ctx, color, y0, y1, draw, width = LINE) {
  ctx.beginPath();
  draw();
  ctx.closePath();
  soft(ctx, color, y0, y1, width);
}

const dot = (ctx, x, y, r, fill) => {
  circle(ctx, x, y, r);
  ctx.fillStyle = fill;
  ctx.fill();
};

function stroke(ctx, color, width, draw) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  draw();
  ctx.stroke();
}

/** A limb: a thick inked stroke. */
function limb(ctx, color, width, x0, y0, x1, y1, bend = 0) {
  const path = () => {
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2 + bend, x1, y1);
  };
  stroke(ctx, INK, width + 2.8, path);
  stroke(ctx, color, width, path);
}

const feet = (ctx, color, a = -4.5, b = 5.5) => {
  for (const x of [a, b]) ball(ctx, x, -2.3, 4.6, 2.7, color);
};

// Eyes shut for a moment every few seconds; never at t = 0, which portraits use.
const blinking = (t) => t % 3.7 > 3.57;

function beadEye(ctx, t, x, y, size = 1) {
  if (blinking(t)) {
    stroke(ctx, INK, 1.3, () => {
      ctx.moveTo(x - 1.8 * size, y);
      ctx.lineTo(x + 1.8 * size, y);
    });
    return;
  }
  ctx.beginPath();
  ctx.ellipse(x, y, 1.7 * size, 2.3 * size, 0, 0, TAU);
  ctx.fillStyle = INK;
  ctx.fill();
  dot(ctx, x + 0.55 * size, y - 0.85 * size, 0.75 * size, '#ffffff');
}

function cheek(ctx, x, y) {
  ctx.beginPath();
  ctx.ellipse(x, y, 2.3, 1.4, 0, 0, TAU);
  ctx.fillStyle = 'rgba(255,100,120,0.42)';
  ctx.fill();
}

/** Two bead eyes and two rosy cheeks. */
function face(ctx, t, x, y, gap = 6.5) {
  beadEye(ctx, t, x, y);
  beadEye(ctx, t, x + gap, y);
  cheek(ctx, x - 2.8, y + 3.6);
  cheek(ctx, x + gap + 2.6, y + 3.6);
}

const smile = (ctx, x, y, r = 2.1) => stroke(ctx, INK, 1.3, () => ctx.arc(x, y, r, 0.35, Math.PI - 0.35));

/** Flash at the business end while the shot leaves. */
function flash(ctx, x, y, k, color) {
  if (k <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  star(ctx, x, y, 4 + 9 * k, 8, 0.45);
  inked(ctx, color, 1.3);
  dot(ctx, x, y, 1.6 + 2.6 * k, '#ffffff');
  ctx.restore();
}

function glint(ctx, x, y, r, color) {
  star(ctx, x, y, r, 4, 0.3);
  ctx.fillStyle = color;
  ctx.fill();
}

const CREATURES = {
  // Brom: a gentle lump of an ogre in a pot helmet, hugging a stubby cannon.
  cannoneer(ctx, { t, recoil }) {
    const skin = '#a3c87e';
    feet(ctx, '#80583a', -6.5, 7);
    for (const x of [-13, 14]) ball(ctx, x, -21.5, 3.6, 3.2, skin);
    blob(ctx, skin, -32, -3, () => {
      ctx.moveTo(-11.5, -3.5);
      ctx.bezierCurveTo(-17, -17, -13, -32, 1, -32);
      ctx.bezierCurveTo(15, -32, 18, -17, 13, -3.5);
    });
    blob(ctx, '#bd7650', -13, -3, () => {
      ctx.moveTo(-13.3, -11);
      ctx.quadraticCurveTo(0, -14.5, 14.7, -11);
      ctx.lineTo(13, -3.5);
      ctx.lineTo(-11.5, -3.5);
    });
    face(ctx, t, 3, -23.5);
    stroke(ctx, INK, 1.4, () => {
      ctx.moveTo(1.5, -18);
      ctx.quadraticCurveTo(6.5, -14.5, 11.5, -18);
    });
    for (const x of [3.2, 9.8]) {
      poly(ctx, [[x - 1.2, -16.6], [x, -19.4], [x + 1.2, -16.6]]);
      inked(ctx, '#fff6dc', 0.8);
    }
    blob(ctx, '#bcc5d3', -38, -30, () => ctx.arc(0.5, -30, 7.6, Math.PI, 0));
    rr(ctx, -8.8, -31.4, 18.6, 3, 1.5);
    inked(ctx, '#939db0', 1.3);
    ball(ctx, 0.5, -38, 2.1, 2.1, '#e66a52', 1.2);
    ctx.save();
    ctx.translate(2.5 - recoil * 5, -8.5);
    ctx.rotate(-0.12 - recoil * 0.2);
    rr(ctx, -1, -4.4, 17, 8.8, 4.4);
    soft(ctx, '#6c7489', -4.4, 4.4);
    rr(ctx, 13, -5.8, 4.4, 11.6, 2);
    soft(ctx, '#4f5567', -5.8, 5.8);
    flash(ctx, 22, 0, recoil, '#ffb13d');
    ctx.restore();
    ball(ctx, 5 - recoil * 5, -6.8, 3.4, 3.2, skin);
  },

  // Wren: a pixie who never stops fluttering, with a star on a stick.
  bowyer(ctx, { t, recoil, charge }) {
    ctx.translate(0, -2.2 + Math.sin(t * 4) * 1.1);
    const beat = 0.82 + Math.abs(Math.sin(t * 15)) * 0.22;
    for (const [dy, r, turn] of [[-17, 8, -0.6], [-9, 5.6, 0.45]]) {
      ctx.beginPath();
      ctx.ellipse(-8 - r * 0.35, dy, r * beat, r * 0.55, turn, 0, TAU);
      inked(ctx, 'rgba(208,242,255,0.88)', 1.1);
    }
    for (const x of [-1.5, 4]) {
      limb(ctx, '#f9d6b8', 2, x, -7, x + 0.5, -2);
      ball(ctx, x + 1.4, -1.2, 2.8, 1.8, '#62c46c', 1.2);
    }
    blob(ctx, '#6fcf7b', -16, -4, () => {
      ctx.moveTo(-3, -16);
      ctx.lineTo(6, -16);
      ctx.lineTo(9.5, -5.5);
      ctx.lineTo(5.5, -7.5);
      ctx.lineTo(2, -4.5);
      ctx.lineTo(-1.5, -7.5);
      ctx.lineTo(-6.5, -5.5);
    });
    ball(ctx, -0.5, -23.5, 11.6, 11.2, '#ff94c2');
    ball(ctx, 2.6, -22, 9.4, 9, '#fde0c6', 1.3);
    poly(ctx, [[-6, -23], [-12.5, -26.5], [-6.5, -18.5]]);
    inked(ctx, '#fde0c6', 1.2);
    blob(ctx, '#ff94c2', -34, -26, () => {
      ctx.moveTo(-8, -23.5);
      ctx.bezierCurveTo(-8, -35, 11, -35.5, 12.4, -26);
      ctx.quadraticCurveTo(7.5, -30.5, 3.5, -27.5);
      ctx.quadraticCurveTo(-2, -30, -8, -23.5);
    }, 1.3);
    ball(ctx, -3.5, -34.2, 3.8, 3.6, '#ff94c2');
    face(ctx, t, 2.4, -21.8, 6);
    smile(ctx, 5.6, -19, 1.7);
    const sx = 15 + recoil * 3;
    const sy = -18 - charge * 4;
    limb(ctx, '#d6a970', 1.1, 8, -11, sx, sy);
    ball(ctx, 8, -11.3, 2.1, 2.1, '#fde0c6', 1.2);
    star(ctx, sx, sy - 1.5, 4.4 + charge * 1.6);
    inked(ctx, '#ffe36e', 1.1);
    for (let i = 0; i < 2 + Math.round(charge * 4); i++) {
      const a = t * 4 + i * 2.3;
      glint(ctx, sx + Math.cos(a) * (6 + i), sy - 1.5 + Math.sin(a) * 6, 1.9, i % 2 ? '#ffd1f0' : '#fff6a8');
    }
    flash(ctx, sx + 4, sy - 3, recoil, '#ff9bd2');
  },

  // Mortimer: a gnome who is mostly hat and beard.
  mason(ctx, { t, recoil }) {
    feet(ctx, '#70503a');
    ball(ctx, 0, -9, 9, 7.6, '#6297c6');
    ball(ctx, 2, -21, 9.6, 9, '#f8cda6');
    blob(ctx, '#fbf8f0', -20, -3, () => {
      ctx.moveTo(-7.2, -21);
      ctx.bezierCurveTo(-11, -11, -7, -5.5, -1.5, -7);
      ctx.quadraticCurveTo(2, -2, 6, -6.2);
      ctx.quadraticCurveTo(12, -5.5, 12, -12);
      ctx.quadraticCurveTo(14, -17, 11.5, -21);
      ctx.quadraticCurveTo(8, -15, 3, -17.5);
      ctx.quadraticCurveTo(-3, -15.5, -7.2, -21);
    }, 1.3);
    face(ctx, t, 3, -23.2);
    ball(ctx, 7.2, -19, 3, 2.6, '#f0a58a', 1.2);
    blob(ctx, '#e55a4d', -39, -26, () => {
      ctx.moveTo(-8.5, -27);
      ctx.quadraticCurveTo(-4, -35, -13, -36.5);
      ctx.quadraticCurveTo(3, -44, 11.5, -27);
    });
    rr(ctx, -10, -28.6, 23, 3.4, 1.7);
    inked(ctx, '#bd3f37', 1.3);
    ctx.save();
    ctx.translate(10, -9);
    ctx.rotate(-recoil * 1.1);
    limb(ctx, '#9a6b42', 1.6, 0, 0, 5, -3);
    poly(ctx, [[5, -4], [12.5, -8.5], [10.5, 1]]);
    inked(ctx, '#d7dfea', 1.2);
    flash(ctx, 13, -5, recoil, '#e8d3a0');
    ctx.restore();
    ball(ctx, 9.6, -8.6, 2.9, 2.8, '#f8cda6', 1.3);
  },

  // Captain Sela: cape, swoop of hair, and eyes that cut through walls.
  sharpshooter(ctx, { t, recoil, charge }) {
    // The harder the recoil, the further the cape streams out behind.
    const reach = 11 + recoil * 14;
    const lift = -recoil * 8;
    const wave = Math.sin(t * 5) * 1.5 + Math.sin(t * 19) * recoil * 2.5;
    blob(ctx, '#ee6052', -16, -2, () => {
      ctx.moveTo(-2, -15);
      ctx.quadraticCurveTo(-reach, -14 + wave + lift, -reach - 6, -3 + wave + lift * 1.6);
      ctx.quadraticCurveTo(-reach + 2, -6 - wave + lift, -reach + 3, -1.5 + lift);
      ctx.quadraticCurveTo(-8, -4, -3, -6);
    });
    for (const x of [-3, 4.5]) {
      limb(ctx, '#3f70d4', 3, x, -7, x, -3);
      ball(ctx, x + 1.2, -2.3, 3.9, 2.5, '#ee6052', 1.3);
    }
    blob(ctx, '#5289ea', -16, -5, () => {
      ctx.moveTo(-6.5, -15.5);
      ctx.lineTo(8.5, -15.5);
      ctx.quadraticCurveTo(8, -5, 4.5, -5);
      ctx.lineTo(-2.5, -5);
      ctx.quadraticCurveTo(-6, -5, -6.5, -15.5);
    });
    poly(ctx, [[1, -13.5], [3.8, -11], [1, -8.3], [-1.8, -11]]);
    inked(ctx, '#ffd84a', 1);
    ball(ctx, 1.5, -24, 10.4, 9.8, '#dda67a');
    rr(ctx, -1, -27.6, 13.6, 7.4, 3.7);
    inked(ctx, '#7fb2ff', 1.1);
    blob(ctx, '#45345e', -38, -22, () => {
      ctx.moveTo(-8.8, -21.5);
      ctx.bezierCurveTo(-14, -36, 3, -41, 11.5, -31.5);
      ctx.quadraticCurveTo(8, -33, 7, -29);
      ctx.quadraticCurveTo(1, -32, -3, -28.5);
      ctx.quadraticCurveTo(-7, -27, -8.8, -21.5);
    });
    face(ctx, t, 2.6, -23.8);
    smile(ctx, 6, -19.6, 2);
    const power = Math.max(charge, recoil);
    if (power > 0.05) {
      for (const x of [2.6, 9.1]) {
        dot(ctx, x, -23.8, 2.8 + power * 2.2, `rgba(255,80,60,${0.45 * power})`);
        dot(ctx, x, -23.8, 1.9, '#ff6444');
      }
    }
    limb(ctx, '#5289ea', 2.8, -5.5, -14, -8, -8.5, -2);
    limb(ctx, '#5289ea', 2.8, 7.5, -14, 9, -8.5, 2.5);
    ball(ctx, -7.6, -8, 2.3, 2.3, '#dda67a', 1.2);
    ball(ctx, 9, -8, 2.3, 2.3, '#dda67a', 1.2);
  },

  // Pippa: a cheerful goblin who is far too pleased with that bomb.
  bombardier(ctx, { t, recoil }) {
    const skin = '#a4d866';
    feet(ctx, '#70503a');
    blob(ctx, '#e6903f', -15, -3, () => {
      ctx.moveTo(-6.5, -15);
      ctx.lineTo(8, -15);
      ctx.quadraticCurveTo(10, -3.5, 5.5, -3.5);
      ctx.lineTo(-4.5, -3.5);
      ctx.quadraticCurveTo(-9, -3.5, -6.5, -15);
    });
    const flop = Math.sin(t * 3) * 0.8;
    for (const [dir, base, tip] of [[-1, -7, -17.5], [1, 10, 20]]) {
      blob(ctx, skin, -30, -19, () => {
        ctx.moveTo(base, -27);
        ctx.quadraticCurveTo((base + tip) / 2, -31 + flop, tip, -28.5 + flop);
        ctx.quadraticCurveTo((base + tip) / 2 + dir, -20, base, -19);
      }, 1.4);
    }
    ball(ctx, 1.5, -23, 10.8, 10, skin);
    face(ctx, t, 3, -23.2);
    blob(ctx, '#8a3743', -19.5, -15, () => {
      ctx.moveTo(2.4, -19);
      ctx.quadraticCurveTo(6.4, -12.8, 10.6, -19);
    }, 1.1);
    rr(ctx, 4.2, -19, 2.3, 2, 0.6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    rr(ctx, -9.2, -32.4, 21, 2.8, 1.4);
    inked(ctx, '#80583a', 1);
    for (const x of [-0.5, 7.5]) {
      ball(ctx, x, -31.8, 3.5, 3.5, '#d2a544', 1.2);
      dot(ctx, x, -31.8, 2, '#c4ecff');
      dot(ctx, x + 0.7, -32.5, 0.7, '#ffffff');
    }
    stroke(ctx, INK, 1.3, () => {
      ctx.moveTo(1, -34.5);
      ctx.quadraticCurveTo(2, -39.5, 6, -38);
    });
    if (recoil < 0.5) {
      ball(ctx, 13.5, -8, 5.8, 5.8, '#5b6076');
      dot(ctx, 11.6, -10, 1.4, 'rgba(255,255,255,0.65)');
      stroke(ctx, '#e0b56e', 1.6, () => {
        ctx.moveTo(15, -13.5);
        ctx.quadraticCurveTo(16, -18, 19, -16.5);
      });
      star(ctx, 19, -16.5, 2.6 + Math.sin(t * 30) * 0.8, 6);
      inked(ctx, '#ffd84a', 0);
    }
    flash(ctx, 15, -11, recoil, '#ff8a3d');
    ball(ctx, 9, -6, 2.9, 2.7, skin, 1.3);
  },

  // Tock: a contented mole with a drill on his hard hat.
  tinker(ctx, { t, recoil }) {
    const fur = '#af8876';
    feet(ctx, '#f7bcb2', -5.5, 6);
    blob(ctx, fur, -30, -3, () => {
      ctx.moveTo(-9, -3.5);
      ctx.bezierCurveTo(-16, -15, -11, -30, 1, -30);
      ctx.bezierCurveTo(10, -30, 13.5, -24, 13.5, -18);
      ctx.bezierCurveTo(14.5, -10, 13, -3.5, 8, -3.5);
    });
    ball(ctx, 2.5, -9.5, 6.8, 6, '#e8cbb0', 1.1);
    ball(ctx, 9.4, -18, 6.4, 4.7, '#e8cbb0', 1.2);
    rr(ctx, 8.6, -15, 4, 3, 1);
    inked(ctx, '#ffffff', 0.9);
    stroke(ctx, INK, 0.8, () => {
      ctx.moveTo(10.6, -14.6);
      ctx.lineTo(10.6, -12.2);
    });
    ball(ctx, 14.2, -20, 2.9, 2.6, '#ffa3a8', 1.3);
    for (const x of [2.4, 9]) stroke(ctx, INK, 1.5, () => ctx.arc(x, -21.8, 2, Math.PI + 0.35, TAU - 0.35));
    cheek(ctx, -0.8, -18.6);
    blob(ctx, '#f6c652', -34, -26, () => ctx.arc(0.5, -26, 8.4, Math.PI, 0));
    rr(ctx, -9.8, -27.6, 21.4, 3, 1.5);
    inked(ctx, '#dda52f', 1.2);
    ctx.save();
    ctx.translate(0.5, -34 - recoil * 4);
    poly(ctx, [[-4.2, 0], [0, -7], [4.2, 0]]);
    inked(ctx, '#cbd4e0', 1.3);
    for (let i = 0; i < 2; i++) {
      const y = -((i * 2.8 + t * (5 + recoil * 40)) % 5.4) - 0.6;
      stroke(ctx, '#66707f', 1.1, () => {
        ctx.moveTo(-3.4 - y * 0.5, y);
        ctx.lineTo(3.4 + y * 0.5, y - 1.2);
      });
    }
    ctx.restore();
    for (const x of [-7.5, 8]) ball(ctx, x, -9, 3.3, 3, '#f7bcb2', 1.3);
    flash(ctx, 19, -14, recoil, '#ffc063');
  },

  // Hemlock: a round toad in a little top hat who brews things he should not.
  alchemist(ctx, { t, recoil, charge }) {
    const skin = '#a9be54';
    for (const x of [-8, 8.5]) ball(ctx, x, -2.4, 5.8, 2.9, '#8fa442');
    blob(ctx, skin, -24, -3, () => {
      ctx.moveTo(-11, -3.5);
      ctx.bezierCurveTo(-17, -12, -12, -23, -2, -23);
      ctx.lineTo(8, -23);
      ctx.bezierCurveTo(17, -23, 18.5, -11, 12, -3.5);
    });
    ball(ctx, 2.5, -8.5, 8.4, 5.6 + Math.sin(t * 3) * 0.4 + charge, '#f3e9ac', 1.1);
    for (const x of [-4.5, 9]) {
      ball(ctx, x, -23.5, 5, 5, skin);
      beadEye(ctx, t, x + 0.6, -23.6, 1.15);
    }
    stroke(ctx, INK, 1.4, () => {
      ctx.moveTo(-3.5, -16.8);
      ctx.quadraticCurveTo(3, -13 + recoil * 3, 10.5, -16.8);
    });
    cheek(ctx, -7, -15.8);
    cheek(ctx, 13.2, -15.8);
    rr(ctx, -5, -29, 14.6, 2.8, 1.4);
    inked(ctx, '#4f3a6d', 1.2);
    rr(ctx, -2.2, -38.6, 9, 10, 1.6);
    soft(ctx, '#644b88', -38.6, -28.6);
    rr(ctx, -2.2, -32, 9, 2.3, 0.5);
    inked(ctx, '#bdf252', 0.7);
    ctx.save();
    ctx.translate(14.5, -9.5 - recoil * 5);
    ctx.rotate(-recoil);
    rr(ctx, -1.8, -8.6, 3.6, 5, 1);
    inked(ctx, '#def1f5', 1.1);
    ball(ctx, 0, 0, 4.8, 4.8, '#bdf04c', 1.4);
    dot(ctx, -1.5, -1.6, 1.2, '#f4ffd8');
    for (let i = 0; i < 2; i++) {
      const rise = (t * 9 + i * 6) % 12;
      dot(ctx, Math.sin(t * 3 + i * 2) * 2, -9 - rise, 1.7 - rise / 12, `rgba(189,242,76,${1 - rise / 12})`);
    }
    ctx.restore();
    flash(ctx, 19, -15, recoil, '#b3f23d');
    ball(ctx, 11.5, -7, 3, 2.7, skin, 1.3);
  },

  // Ivy: a shy sapling in full blossom.
  druid(ctx, { t, recoil, charge }) {
    const bark = '#c19166';
    for (const [x, tip] of [[-3.5, -7.5], [5, 8.5]]) limb(ctx, bark, 3.2, x, -6, tip, -1.4);
    blob(ctx, bark, -27, -3, () => {
      ctx.moveTo(-6.5, -5);
      ctx.quadraticCurveTo(-9.5, -18, -6.5, -27);
      ctx.lineTo(9.5, -27);
      ctx.quadraticCurveTo(12.5, -18, 9, -5);
      ctx.quadraticCurveTo(1.5, -1.8, -6.5, -5);
    });
    face(ctx, t, 0.8, -18);
    smile(ctx, 4.2, -14.6, 2);
    const sway = Math.sin(t * 2);
    for (const [x, y, r, color] of [[-8, -28.5, 7, '#62c055'], [10, -28.5, 7, '#6cc95e'], [1, -32.5, 9, '#80d66d']]) {
      ball(ctx, x + sway, y, r + charge, r * 0.8 + charge, color);
    }
    for (const [x, y] of [[-9, -30], [7, -35]]) {
      for (let i = 0; i < 5; i++) dot(ctx, x + sway + Math.cos(i * 1.257) * 2.3, y + Math.sin(i * 1.257) * 2.3, 1.7, '#ffc9e1');
      dot(ctx, x + sway, y, 1.3, '#ffe36e');
    }
    limb(ctx, bark, 1.7, -7, -12, -12.5, -15 - recoil * 5, -1);
    limb(ctx, bark, 1.7, 9.5, -12, 14 + recoil * 3, -15, 1.5);
    ball(ctx, 15.5 + recoil * 3, -16.8, 3, 1.9, '#a1e470', 1.1, -0.6);
    flash(ctx, 18, -17, recoil, '#a8f785');
  },

  // Ignatius: a little coral imp who is delighted about fire.
  pyromancer(ctx, { t, recoil, charge }) {
    const skin = '#f47c66';
    const flick = Math.sin(t * 4) * 1.4;
    const tail = () => {
      ctx.moveTo(-5, -6);
      ctx.bezierCurveTo(-16, -1, -17, -12, -12.5, -15 + flick);
    };
    stroke(ctx, INK, 4.2, tail);
    stroke(ctx, skin, 1.8, tail);
    poly(ctx, [[-12.5, -20 + flick], [-9, -14 + flick], [-16, -14 + flick]]);
    inked(ctx, skin, 1.2);
    poly(ctx, [[-4, -14], [-14.5, -23], [-11, -17.5], [-15.5, -16], [-6, -9]]);
    inked(ctx, '#b14c60', 1.3);
    for (const x of [-2.5, 4]) {
      limb(ctx, skin, 2.6, x, -7, x + 0.5, -3);
      ball(ctx, x + 1.6, -2, 3.4, 2.2, '#8c3440', 1.2);
    }
    ball(ctx, 0.5, -10, 6.8, 6.2, skin);
    for (const [x0, x1, tip] of [[-6, -0.5, -7.5], [5.5, 11, 11.5]]) {
      blob(ctx, '#ffe9ac', -39, -30, () => {
        ctx.moveTo(x0, -30);
        ctx.quadraticCurveTo(x0 - 0.5, -36, tip, -38.5);
        ctx.quadraticCurveTo(x1 + 0.5, -36, x1, -31);
      }, 1.3);
    }
    ball(ctx, 2, -23, 10.6, 9.8, skin);
    face(ctx, t, 3.6, -23.4);
    stroke(ctx, INK, 1.4, () => {
      ctx.moveTo(3.4, -19);
      ctx.quadraticCurveTo(7, -15.6, 10.8, -19);
    });
    poly(ctx, [[7.6, -17.5], [8.8, -15.3], [10, -18]]);
    inked(ctx, '#ffffff', 0.8);
    limb(ctx, skin, 2.4, 4, -11, 12.5, -10 - recoil * 4, 2);
    flame(ctx, 13.5, -11 - recoil * 4, 9 + charge * 7, t, 2);
    flash(ctx, 18, -15, recoil, '#ff9b3d');
  },

  // Yrsa: a yeti, very soft, very cold.
  frostweaver(ctx, { t, recoil, charge }) {
    const fur = '#f3f9ff';
    for (const x of [-6, 7]) ball(ctx, x, -2.5, 5.2, 2.9, '#acd5f0');
    for (const [x, d] of [[-5, -1], [7, 1]]) {
      blob(ctx, '#93b4d4', -40, -30, () => {
        ctx.moveTo(x - 2.5, -30);
        ctx.quadraticCurveTo(x + d * 7, -32, x + d * 6, -39.5);
        ctx.quadraticCurveTo(x + d * 2, -35, x + 2.5, -33);
      }, 1.3);
    }
    // A cloud of fur: bumps all the way round.
    const n = 13;
    const at = (a, rx, ry) => [Math.cos(a) * rx, -18 + Math.sin(a) * ry];
    blob(ctx, fur, -34, -3, () => {
      ctx.moveTo(...at(0, 12.6, 14));
      for (let i = 1; i <= n; i++) {
        ctx.quadraticCurveTo(...at(((i - 0.5) / n) * TAU, 16, 17.6), ...at((i / n) * TAU, 12.6, 14));
      }
    });
    ball(ctx, 4, -20, 8.8, 7.8, '#c5e5fb', 1.1);
    face(ctx, t, 1.8, -22, 6);
    ball(ctx, 4.8, -18.8, 1.9, 1.3, '#5582b2', 1);
    if (recoil > 0.2) ball(ctx, 4.8, -15.4, 2, 2.2, '#48688f', 1.1);
    else smile(ctx, 4.8, -17.4, 1.7);
    ball(ctx, -11.5, -11, 3.6, 4, fur, 1.4);
    poly(ctx, [[12.6, -13], [15.6, -25 - charge * 3], [18.6, -13], [15.6, -9]]);
    inked(ctx, '#cbf1ff', 1.3, '#3f739b');
    ball(ctx, 12 + recoil * 2, -10.5, 3.6, 3.8, fur, 1.4);
    for (let i = 0; i < 3; i++) {
      const fall = (t * 7 + i * 11) % 32;
      glint(ctx, -13 + i * 13 + Math.sin(t + i) * 2, -38 + fall, 1.9, `rgba(222,246,255,${1 - fall / 32})`);
    }
    flash(ctx, 19, -19, recoil, '#9fe3ff');
  },

  // Zephyr: a friendly djinn riding a little whirlwind.
  gale(ctx, { t, recoil, charge }) {
    ctx.translate(0, -1.4 + Math.sin(t * 3) * 1.4);
    const sky = '#7ad1ee';
    blob(ctx, sky, -16, 1, () => {
      ctx.moveTo(-5.5, -13);
      ctx.bezierCurveTo(-5.5, -7, 6, -7, -1, -3);
      ctx.bezierCurveTo(-6, 0, -8, -1, -9 + Math.sin(t * 6) * 2, 1.5);
      ctx.bezierCurveTo(3, 2, 10, -7, 8, -13);
    });
    stroke(ctx, 'rgba(255,255,255,0.8)', 1.2, () => ctx.arc(0, -7, 4.2, t * 5, t * 5 + 2.2));
    blob(ctx, sky, -20, -11, () => {
      ctx.moveTo(-8, -19.5);
      ctx.lineTo(10.5, -19.5);
      ctx.quadraticCurveTo(9, -11.5, 5.5, -11.5);
      ctx.lineTo(-3, -11.5);
      ctx.quadraticCurveTo(-7, -11.5, -8, -19.5);
    });
    rr(ctx, -5.6, -13.6, 13.4, 3, 1.5);
    inked(ctx, '#ffd04a', 1);
    ball(ctx, 1.5, -25, 10, 9.4, sky);
    face(ctx, t, 3, -25.4);
    const puff = Math.max(charge, recoil);
    if (puff > 0.05) ball(ctx, 7, -20.4, 1.4 + puff * 2.6, 1.2 + puff * 2.4, '#ade5f8', 1.1);
    else smile(ctx, 6.2, -21.4, 2);
    blob(ctx, '#a073e4', -40, -30, () => {
      ctx.moveTo(-9, -30);
      ctx.bezierCurveTo(-11, -40.5, 12, -42, 12.5, -30);
      ctx.quadraticCurveTo(2, -35.5, -9, -30);
    });
    ball(ctx, 3.5, -36, 1.9, 2.3, '#ffd04a', 1);
    dot(ctx, -7.4, -21.5, 1.6, '#ffd04a');
    limb(ctx, sky, 2.8, -6.5, -17.5, -10, -12.5, -2);
    limb(ctx, sky, 2.8, 8.5, -17, 13.5, -15 - puff * 3, 1);
    ball(ctx, -10, -12, 2.3, 2.3, sky, 1.2);
    ball(ctx, 14, -15.4 - puff * 3, 2.5, 2.5, sky, 1.2);
    if (recoil > 0.05) {
      for (let i = 0; i < 3; i++) {
        stroke(ctx, `rgba(255,255,255,${recoil})`, 2, () => {
          ctx.moveTo(12, -23 + i * 4.5);
          ctx.quadraticCurveTo(24, -27 + i * 6, 36 - recoil * 5, -23 + i * 5);
        });
      }
    }
  },

  // Kaz: a baby drake minding an egg that is nearly ready.
  drakekeeper(ctx, { t, recoil }) {
    const hide = '#5ccdb3';
    blob(ctx, hide, -15, -2, () => {
      ctx.moveTo(-5, -4);
      ctx.quadraticCurveTo(-18, -1, -17.5, -13);
      ctx.quadraticCurveTo(-13, -6, -6, -11);
    }, 1.4);
    const flap = Math.sin(t * 7) * 1.8 - recoil * 5;
    poly(ctx, [[-4, -14], [-16, -26 + flap], [-12.5, -19 + flap], [-16.5, -14 + flap], [-7, -9]]);
    inked(ctx, '#3fa593', 1.3);
    for (const x of [-4, 5.5]) ball(ctx, x, -2.4, 4.8, 2.8, hide);
    ball(ctx, 0, -10, 8.4, 8, hide);
    ball(ctx, 1.4, -8.8, 5, 5.6, '#fff0bc', 1);
    for (const [x, tip] of [[-5, -8.5], [0.5, -2.5]]) {
      poly(ctx, [[x - 2, -31.5], [tip, -38.5], [x + 3, -33.5]]);
      inked(ctx, '#ffe9ac', 1.3);
    }
    ball(ctx, 1, -24.5, 10.4, 9.8, hide);
    ball(ctx, 9.8, -21, 6.8, 5, hide, 1.4);
    dot(ctx, 14, -22.6, 0.9, INK);
    smile(ctx, 10.6, -20, 2.4);
    beadEye(ctx, t, 1.6, -26, 1.1);
    beadEye(ctx, t, 8.4, -26.4);
    cheek(ctx, -1.4, -22);
    if (recoil < 0.5) {
      ctx.save();
      ctx.translate(12.5, -7.5);
      ctx.rotate(Math.sin(t * 9) * 0.07);
      ball(ctx, 0, 0, 5.2, 6.6, '#d2f6e8', 1.4);
      for (const [x, y] of [[-1.5, -3], [2, 0.5], [-1.5, 3]]) dot(ctx, x, y, 1.3, '#37a08a');
      ctx.restore();
    }
    flash(ctx, 18, -19, recoil, '#ff9b3d');
    ball(ctx, 8, -8, 3, 2.6, hide, 1.3);
  },

  // Thora: a stubby storm unicorn with a mane like weather.
  stormcaller(ctx, { t, recoil, charge }) {
    const coat = '#f4f2ff';
    const mane = '#9b8af7';
    const wave = Math.sin(t * 5) * 1.6;
    blob(ctx, mane, -18, -3, () => {
      ctx.moveTo(-10, -15);
      ctx.quadraticCurveTo(-20 - recoil * 5, -18 + wave, -18.5 - recoil * 6, -4 - wave);
      ctx.quadraticCurveTo(-13, -9, -9, -8);
    }, 1.4);
    for (const x of [-8, -2.5, 3.5, 8.5]) {
      limb(ctx, coat, 3.2, x, -10, x - recoil, -3);
      rr(ctx, x - 2.4 - recoil, -3.8, 4.8, 3.8, 1.5);
      inked(ctx, '#8390d0', 1.2);
    }
    ball(ctx, -0.5, -12, 11, 7.8, coat);
    poly(ctx, [[0.5, -30], [1.5, -37.5], [6.5, -32]]);
    inked(ctx, coat, 1.3);
    ball(ctx, 6.5, -23.5, 9.4, 9, coat);
    poly(ctx, [[8, -31.5], [14, -40], [12.6, -30]]);
    inked(ctx, '#ffd04a', 1.2);
    ball(ctx, 13.8, -19.8, 5.4, 4.4, '#ffdeee', 1.3);
    dot(ctx, 16.4, -21, 0.9, INK);
    smile(ctx, 14.4, -19.4, 1.8);
    blob(ctx, mane, -34, -10, () => {
      ctx.moveTo(10, -32);
      ctx.bezierCurveTo(-4, -35 + wave * 0.5, -6, -27, -2.5, -23);
      ctx.bezierCurveTo(-10 - recoil * 6, -20 - wave, -8.5, -12, -5.5, -10);
      ctx.quadraticCurveTo(-1, -17, 2, -19);
      ctx.quadraticCurveTo(-1.5, -27, 10, -32);
    });
    stroke(ctx, '#ffe36e', 1.4, () => {
      ctx.moveTo(2, -30);
      ctx.lineTo(-2, -25.5);
      ctx.lineTo(0.5, -24.5);
      ctx.lineTo(-4.5, -17);
    });
    beadEye(ctx, t, 9.6, -25.4, 1.15);
    stroke(ctx, INK, 0.9, () => {
      ctx.moveTo(11, -27);
      ctx.lineTo(12.8, -28.4);
    });
    cheek(ctx, 7.6, -20.4);
    const power = Math.max(charge, recoil);
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * 2.1;
      glint(ctx, 14 + Math.cos(a) * (4 + power * 4), -39 + Math.sin(a) * (3 + power * 4), 1.8 + power * 1.8, '#fff6a8');
    }
    flash(ctx, 15, -40, recoil, '#b9a8ff');
  },

  // Pim: a round penguin in a bobble hat, patting the next snowball into shape.
  penguin(ctx, { t, recoil, charge }) {
    const coat = '#3d4f78';
    const sway = Math.sin(t * 3) * 0.8;
    for (const x of [-4.5, 5.5]) ball(ctx, x, -2, 4.6, 2.4, '#ffa23a', 1.3);
    ball(ctx, -9.5, -13 + sway, 3, 7.5, coat, 1.4, 0.45);
    blob(ctx, coat, -31, -3, () => {
      ctx.moveTo(-10, -5);
      ctx.bezierCurveTo(-14, -20, -9, -31, 1.5, -31);
      ctx.bezierCurveTo(12, -31, 15.5, -20, 11, -5);
      ctx.quadraticCurveTo(0.5, -1, -10, -5);
    });
    ball(ctx, 2.8, -13.5, 8.2, 10.4, '#f6fbff', 1.1);
    face(ctx, t, 1.6, -23.6, 7);
    poly(ctx, [[5, -21], [12.6, -18.8], [5.4, -16.8]]);
    inked(ctx, '#ffa23a', 1.2);
    blob(ctx, '#2fb3a8', -38, -28, () => {
      ctx.moveTo(-7.5, -28.5);
      ctx.quadraticCurveTo(-6, -38, 2, -37.5);
      ctx.quadraticCurveTo(10, -38, 11.5, -28.5);
    }, 1.4);
    rr(ctx, -8.6, -30.4, 21.2, 3.6, 1.8);
    inked(ctx, '#f6fbff', 1.2);
    ball(ctx, 2 - recoil * 3, -38.6, 3, 3, '#f6fbff', 1.2);
    if (recoil < 0.4) ball(ctx, 13.5, -8 - charge * 2, 5 + charge * 1.6, 5 + charge * 1.6, '#eef8ff', 1.3);
    ball(ctx, 8.6, -8.6, 2.8, 5.4, coat, 1.3, 0.9 - recoil);
    flash(ctx, 17, -11, recoil, '#cfeeff');
  },

  // Bodil: a bear in a straw hat, carrying a very busy hive.
  beekeeper(ctx, { t, recoil, charge }) {
    const fur = '#b7804f';
    feet(ctx, fur, -5.5, 6);
    ball(ctx, 0, -10, 9.6, 8.4, fur);
    ball(ctx, 1.5, -8.6, 5.4, 5.4, '#e9c9a0', 1);
    for (const x of [-7.2, 10.2]) {
      ball(ctx, x, -29.5, 3.6, 3.6, fur, 1.4);
      dot(ctx, x, -29.5, 1.6, '#e9a98a');
    }
    ball(ctx, 1.5, -23, 10.6, 9.4, fur);
    ball(ctx, 5.4, -19.8, 5.2, 4, '#f0d6b0', 1.2);
    ball(ctx, 7.4, -21.4, 2, 1.5, '#4a2f22', 0.8);
    smile(ctx, 6.6, -19.4, 1.6);
    beadEye(ctx, t, 0.6, -25.4);
    beadEye(ctx, t, 8.4, -25.6);
    cheek(ctx, -2.6, -21.4);
    blob(ctx, '#ffdd7a', -38, -30, () => {
      ctx.moveTo(-6, -30.5);
      ctx.quadraticCurveTo(-5, -38.5, 2, -38);
      ctx.quadraticCurveTo(9, -38.5, 10, -30.5);
    }, 1.3);
    ball(ctx, 2, -30.4, 13.4, 2.4, '#ffdd7a', 1.3);
    stroke(ctx, '#d9772b', 1.6, () => {
      ctx.moveTo(-5.6, -32.8);
      ctx.lineTo(9.6, -32.8);
    });
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(12.5, -9 - charge * 2);
      ctx.rotate(Math.sin(t * 8) * 0.05 * (1 + charge * 3));
      for (const [y, w] of [[3.6, 5.6], [0, 6.6], [-3.6, 5.4], [-6.6, 3.2]]) ball(ctx, 0, y, w, 2.5, '#f2b32e', 1.1);
      dot(ctx, 0.5, 1.8, 1.9, '#5a3a1a');
      ctx.restore();
    }
    ball(ctx, 8.4, -6.6, 3.2, 2.8, fur, 1.3);
    // Two of the girls are already up and about.
    for (const [r, speed, phase] of [[9, 4.2, 0], [6.5, -5.3, 2.2]]) {
      const a = t * speed + phase;
      const x = 12 + Math.cos(a) * r * (1 + charge * 0.5);
      const y = -20 + Math.sin(a * 1.3) * r * 0.7;
      ball(ctx, x - 0.3, y - 2, 1.7, 1.2, '#eaf8ff', 0.7);
      ball(ctx, x, y, 2.3, 1.7, '#ffd23f', 0.9);
      dot(ctx, x + 0.3, y, 0.8, INK);
    }
    flash(ctx, 17, -12, recoil, '#ffd65a');
  },

  // Mirela: a cat in a night-sky cape who keeps a wishing star on a string.
  starcaller(ctx, { t, recoil, charge }) {
    const fur = '#c7b4ee';
    const swish = Math.sin(t * 3.2) * 3;
    limb(ctx, fur, 3.4, -7, -5, -15, -17 + swish, -3);
    feet(ctx, fur, -4, 5);
    blob(ctx, '#3f3a8c', -18, -3, () => {
      ctx.moveTo(-3, -18);
      ctx.lineTo(5, -18);
      ctx.quadraticCurveTo(10, -10, 9.5, -4);
      ctx.quadraticCurveTo(0, -2, -10 - recoil * 5, -4 - recoil * 3);
      ctx.quadraticCurveTo(-7, -11, -3, -18);
    }, 1.4);
    for (const [x, y, r] of [[-4.5, -7, 2], [4, -9, 1.6], [0, -13, 1.3]]) glint(ctx, x, y, r, '#ffe680');
    for (const [outer, lining] of [
      [[[-9, -26], [-7.5, -37], [-0.5, -31.5]], [[-6.8, -29.5], [-6.6, -34], [-3, -31]]],
      [[[4, -32], [11.5, -37], [12, -26.5]], [[6.8, -31.8], [10.2, -34], [10.4, -29.6]]],
    ]) {
      poly(ctx, outer);
      inked(ctx, fur, 1.4);
      poly(ctx, lining);
      inked(ctx, '#f3a7c4', 0);
    }
    ball(ctx, 1.5, -23.5, 11, 9.6, fur);
    ball(ctx, 5.6, -20, 4.6, 3, '#f4eeff', 0);
    face(ctx, t, 1.8, -24.4, 7);
    poly(ctx, [[4.4, -21.4], [6.6, -21.4], [5.5, -20]]);
    inked(ctx, '#ef7fa8', 0.8);
    smile(ctx, 4.2, -19.2, 1.3);
    smile(ctx, 6.8, -19.2, 1.3);
    for (const dy of [-1, 1.4]) {
      stroke(ctx, INK, 0.8, () => {
        ctx.moveTo(10.5, -20.4 + dy);
        ctx.lineTo(15.5, -21 + dy * 2);
      });
    }
    const sx = 15 + recoil * 3;
    const sy = -13 - charge * 7 + Math.sin(t * 2.6) * 1.4;
    stroke(ctx, '#f6e7b0', 0.8, () => {
      ctx.moveTo(8, -11);
      ctx.quadraticCurveTo(12, -10, sx, sy);
    });
    ball(ctx, 8, -11, 2.4, 2.3, fur, 1.2);
    if (recoil < 0.4) {
      star(ctx, sx, sy, 4.6 + charge * 2, 5, 0.48);
      inked(ctx, '#ffe36e', 1.2);
    }
    flash(ctx, sx + 1, sy, recoil, '#ffe36e');
  },

  // Ember: a chick of a phoenix, all fluff and flame, never quite touching the floor.
  phoenix(ctx, { t, recoil, charge }) {
    ctx.translate(0, -3 + Math.sin(t * 4.4) * 1.2);
    const flap = Math.sin(t * 9) * 3.4 - recoil * 6;
    const heat = 1 + charge * 0.5;
    for (const [x, y, size, seed] of [[-10, -8, 13, 1], [-12.5, -13, 10, 2], [-7, -5, 9, 3]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-1.15);
      flame(ctx, 0, 0, size * heat, t, seed);
      ctx.restore();
    }
    blob(ctx, '#ff7a2f', -28, -12, () => {
      ctx.moveTo(-5, -15);
      ctx.quadraticCurveTo(-16, -25 + flap, -18, -19 + flap);
      ctx.quadraticCurveTo(-13, -17 + flap * 0.5, -14, -13 + flap * 0.4);
      ctx.quadraticCurveTo(-9, -12, -5, -10);
    }, 1.4);
    ball(ctx, -0.5, -10.5, 8.8, 8, '#ff9b2f');
    ball(ctx, 1.6, -8.6, 5.2, 5, '#ffd873', 0.9);
    flame(ctx, 1, -28, 12 * heat, t, 4);
    ball(ctx, 1.8, -22, 10.6, 9.8, '#ff9b2f');
    face(ctx, t, 2.4, -23.4, 6.6);
    poly(ctx, [[5.6, -21], [12.4, -19], [6, -17]]);
    inked(ctx, '#ffd23f', 1.2);
    for (const x of [-2.5, 4]) {
      stroke(ctx, '#d9772b', 1.6, () => {
        ctx.moveTo(x, -3);
        ctx.lineTo(x + 0.6, 0.4);
        ctx.lineTo(x + 3, 0.6);
      });
    }
    blob(ctx, '#ffb13d', -18, -5, () => {
      ctx.moveTo(-3, -13);
      ctx.quadraticCurveTo(-13, -14 + flap * 0.6, -11.5, -5 + flap * 0.5);
      ctx.quadraticCurveTo(-4, -5, 1, -9);
    }, 1.2);
    flash(ctx, 15, -19, recoil, '#ff9b3d');
  },
};

/** A soft ring of colour underfoot for the creature being commanded. */
function aura(ctx, color, t) {
  const g = ctx.createRadialGradient(0, -2, 2, 0, -2, 22);
  g.addColorStop(0, rgba(color, 0.7));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, -2, 22 + Math.sin(t * 6) * 2, 8, 0, 0, TAU);
  ctx.fill();
}

export function drawHero(ctx, type, x, y, opts = {}) {
  const def = HERO_BY_ID[type];
  const creature = def && CREATURES[type];
  if (!creature) return;
  const { facing = 1, scale = 1, t = 0, phase = 0, selected = false, recoil = 0, charge = 0 } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);
  if (selected) aura(ctx, '#ffe066', t);
  // Everyone breathes, and rocks back on their heels when they let fly.
  const breath = 1 + Math.sin(t * 2.4 + phase) * (selected ? 0.04 : 0.022);
  ctx.translate(-recoil * 4, 0);
  ctx.rotate(-recoil * 0.16);
  ctx.scale(2 - breath, breath);
  creature(ctx, { t: t + phase, recoil, charge });
  ctx.restore();
}
