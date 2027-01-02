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

  // Quill: a porcupine, who carries the whole quiver on its back.
  porcupine(ctx, { t, recoil, charge }) {
    const fur = '#8f6a4e';
    const muzzle = '#f0cfa4';
    const spine = '#4d372b';
    // The spines stand up as the shot is drawn, and shiver as it leaves.
    const bristle = 1 + charge * 0.16 + recoil * 0.2;
    for (const [ring, reach, turn] of [[9.5, 11, 0], [7, 8, 0.035]]) {
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (0.84 + turn + i * 0.076);
        const long = (reach + (i % 3) * 1.8) * bristle + Math.sin(t * 3 + i * 1.7) * 0.4;
        const [cos, sin] = [Math.cos(a), Math.sin(a)];
        const x0 = -2.5 + cos * ring;
        const y0 = -15.5 + sin * ring;
        const x1 = -2.5 + cos * (ring + long);
        const y1 = -15.5 + sin * (ring + long);
        poly(ctx, [[x0 - sin * 2.8, y0 + cos * 2.8], [x1, y1], [x0 + sin * 2.8, y0 - cos * 2.8]]);
        inked(ctx, spine, 1.1);
        stroke(ctx, '#fff1d6', 1.3, () => {
          ctx.moveTo(x1 - cos * 4, y1 - sin * 4);
          ctx.lineTo(x1 - cos, y1 - sin);
        });
      }
    }
    feet(ctx, '#5a3a2a', -4.5, 5.5);
    ball(ctx, -0.5, -11, 9.4, 9.2, fur);
    ball(ctx, 2.4, -9.4, 5.4, 6, muzzle, 1);
    ball(ctx, 2.6, -22.5, 9.6, 8.8, muzzle);
    blob(ctx, fur, -33, -23, () => {
      ctx.moveTo(-7, -21);
      ctx.bezierCurveTo(-9, -34, 9, -34.5, 11.8, -26);
      ctx.quadraticCurveTo(6, -29.5, 3, -26);
      ctx.quadraticCurveTo(-2.5, -28, -7, -21);
    }, 1.3);
    ball(ctx, -3, -30.5, 2.8, 3, fur, 1.2);
    ball(ctx, 11.6, -20.4, 3.2, 2.7, muzzle, 1.1);
    ball(ctx, 14.2, -21.2, 1.9, 1.7, '#3b2a2e', 0.6);
    face(ctx, t, 2.4, -23.4, 6);
    smile(ctx, 7.6, -18.4, 1.5);
    // One quill held like a dart, drawn back and flicked.
    const hand = 11 - charge * 6 + recoil * 5;
    limb(ctx, fur, 2.4, 3, -12, hand, -11);
    if (recoil < 0.4) {
      stroke(ctx, INK, 3, () => {
        ctx.moveTo(hand - 5, -11);
        ctx.lineTo(hand + 9, -11);
      });
      stroke(ctx, '#fff1d6', 1.2, () => {
        ctx.moveTo(hand - 4, -11);
        ctx.lineTo(hand + 8, -11);
      });
    }
    ball(ctx, hand, -11, 2.5, 2.5, muzzle, 1.2);
    flash(ctx, 20, -13, recoil, '#f4dcb8');
  },

  // Sorrel: a fox with a long scarf, a full quiver and a bow held out front.
  fox(ctx, { t, recoil, charge }) {
    const fur = '#e8823c';
    const cream = '#fff0d8';
    const scarf = '#2bb0a6';
    const wag = Math.sin(t * 2.8) * 1.6;
    blob(ctx, fur, -22, -2, () => {
      ctx.moveTo(-5, -5);
      ctx.bezierCurveTo(-16, 1, -23, -9, -16 + wag, -22);
      ctx.bezierCurveTo(-15, -13, -10, -13, -5, -12);
    }, 1.4);
    blob(ctx, cream, -22, -14, () => {
      ctx.moveTo(-16 + wag, -22);
      ctx.quadraticCurveTo(-20 + wag * 0.5, -17, -19.4, -13.6);
      ctx.quadraticCurveTo(-16, -15, -14.6 + wag * 0.3, -15.6);
      ctx.quadraticCurveTo(-15.6 + wag * 0.6, -18, -16 + wag, -22);
    }, 0.9);
    // Arrows over the shoulder.
    for (const [dx, lean] of [[-10.5, -0.5], [-7.5, -0.3], [-4.5, -0.1]]) {
      stroke(ctx, INK, 2.4, () => {
        ctx.moveTo(dx + 3, -12);
        ctx.lineTo(dx + lean * 6, -26);
      });
      ball(ctx, dx + lean * 6, -27, 1.7, 2.8, scarf, 1, lean);
    }
    feet(ctx, '#5a3a2a', -4.5, 5.5);
    ball(ctx, 0.5, -10, 7.6, 7.6, fur);
    ball(ctx, 2.6, -9, 4.4, 5.2, cream, 1);
    for (const [pts, tip] of [[[[-9, -26], [-8.6, -37], [-1, -30]], [[-8.9, -31.5], [-8.6, -37], [-4.8, -33.6]]], [[[5, -30.5], [11.4, -36.5], [12, -25]], [[8, -33.3], [11.4, -36.5], [11.7, -31]]]]) {
      poly(ctx, pts);
      inked(ctx, fur, 1.5);
      poly(ctx, tip);
      inked(ctx, '#5a3a2a', 0.8);
    }
    ball(ctx, 1.5, -23, 10.4, 9, fur);
    blob(ctx, cream, -22, -14, () => {
      ctx.moveTo(-6, -19.5);
      ctx.quadraticCurveTo(1, -23.5, 6, -21.4);
      ctx.quadraticCurveTo(11, -21.4, 16, -19.4);
      ctx.quadraticCurveTo(11, -14.6, 4, -15);
      ctx.quadraticCurveTo(-2, -15, -6, -19.5);
    }, 1);
    ball(ctx, 15.4, -19.8, 1.8, 1.5, '#3b2a2e', 0.6);
    face(ctx, t, 1.6, -25.4, 6.4);
    smile(ctx, 8.6, -18.6, 1.4);
    // The scarf streams out behind as the arrow goes.
    const fly = Math.sin(t * 6) * 1.4 - recoil * 4;
    blob(ctx, scarf, -18, -9, () => {
      ctx.moveTo(-6.5, -16);
      ctx.quadraticCurveTo(1, -11.5, 9.5, -15.6);
      ctx.lineTo(8.4, -12.4);
      ctx.quadraticCurveTo(1, -9.4, -4.6, -12);
      ctx.quadraticCurveTo(-9, -9 + fly, -15 - recoil * 3, -10.4 + fly);
      ctx.quadraticCurveTo(-11, -14, -6.5, -16);
    }, 1.2);
    const bx = 14;
    const pull = bx - 3 - charge * 7;
    for (const [width, color] of [[4.4, INK], [2, '#9a6b42']]) {
      stroke(ctx, color, width, () => {
        ctx.moveTo(bx - 3, -24);
        ctx.quadraticCurveTo(bx + 8 + charge * 2, -12, bx - 3, 0);
      });
    }
    stroke(ctx, '#f4ead8', 0.9, () => {
      ctx.moveTo(bx - 3, -24);
      ctx.lineTo(recoil < 0.4 ? pull : bx - 3, -12);
      ctx.lineTo(bx - 3, 0);
    });
    if (recoil < 0.4) {
      stroke(ctx, INK, 2.6, () => {
        ctx.moveTo(pull, -12);
        ctx.lineTo(pull + 15, -12);
      });
      poly(ctx, [[pull + 13, -15], [pull + 19, -12], [pull + 13, -9]]);
      inked(ctx, '#d7dfea', 1.1);
    }
    ball(ctx, recoil < 0.4 ? pull : 8, -11.6, 2.6, 2.6, '#5a3a2a', 1.2);
    ball(ctx, bx + 1.6, -11.8, 2.6, 2.7, '#5a3a2a', 1.2);
    flash(ctx, 21, -14, recoil, '#ffd9a0');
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

  // Joss: a kangaroo joey with a boomerang nearly as big as the arm that throws it.
  joey(ctx, { t, recoil, charge }) {
    const fur = '#d89a5b';
    limb(ctx, fur, 4.4, -5, -6, -17, -3 + Math.sin(t * 3), 2);
    ball(ctx, -3, -2.3, 6.4, 2.7, fur);
    ball(ctx, 7, -2.3, 5.4, 2.7, fur);
    ball(ctx, 0.5, -10.5, 8, 8.4, fur);
    ball(ctx, 2.5, -9, 4.8, 5.6, '#f6dcb4', 1);
    stroke(ctx, INK, 1.2, () => {
      ctx.moveTo(-1.8, -9.4);
      ctx.quadraticCurveTo(2.5, -6, 6.9, -9.4);
    });
    for (const [x, turn] of [[-5, -0.38], [3, 0.12]]) {
      ball(ctx, x, -34, 2.8, 6.8, fur, 1.4, turn);
      ball(ctx, x, -34, 1.2, 4.4, '#f3a891', 0, turn);
    }
    ball(ctx, 1.5, -23, 9.8, 9, fur);
    ball(ctx, 6.6, -19.6, 5, 3.8, '#f6dcb4', 1.1);
    ball(ctx, 9.8, -21, 1.7, 1.3, '#4a2f22', 0.8);
    beadEye(ctx, t, 1.6, -25);
    beadEye(ctx, t, 8, -25.4);
    cheek(ctx, -1.2, -21);
    smile(ctx, 7.2, -19.2, 1.4);
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(12.5 - charge * 10, -13 - charge * 9);
      ctx.rotate(-0.45 - charge * 0.9);
      blob(ctx, '#e8603c', -10, 9, () => {
        ctx.moveTo(-3, -10);
        ctx.quadraticCurveTo(10, -3, 8.5, 10);
        ctx.lineTo(3.8, 9);
        ctx.quadraticCurveTo(4, 0, -5.6, -6);
      }, 1.4);
      stroke(ctx, '#ffe36e', 1.7, () => {
        ctx.moveTo(-2.6, -7.8);
        ctx.lineTo(0.4, -6);
        ctx.moveTo(5.4, 4);
        ctx.lineTo(7, 7);
      });
      ctx.restore();
    }
    ball(ctx, 8.8 - charge * 7, -10 - charge * 5, 2.8, 2.7, fur, 1.2);
    flash(ctx, 17, -16, recoil, '#ff9b6a');
  },

  // Clover: a bunny in green dungarees with a carrot that fizzes.
  bunny(ctx, { t, recoil, charge }) {
    const fur = '#f3eef8';
    ctx.translate(0, -Math.max(0, Math.sin(t * 3.4)) * 1.2);
    ball(ctx, -8.4, -8.6, 3.6, 3.6, '#ffffff', 1.2);
    feet(ctx, fur, -4.5, 5.5);
    ball(ctx, 0.5, -9.5, 7.4, 7.4, fur);
    blob(ctx, '#5bb96a', -12, -3, () => {
      ctx.moveTo(-6, -11.4);
      ctx.lineTo(7, -11.4);
      ctx.quadraticCurveTo(9.4, -5, 6.4, -3);
      ctx.lineTo(-5, -3);
      ctx.quadraticCurveTo(-8.4, -6, -6, -11.4);
    }, 1.3);
    const flop = -1.2 + Math.sin(t * 2) * 0.1;
    ball(ctx, -8.6, -29, 3, 7.4, fur, 1.4, flop);
    ball(ctx, -8.6, -29, 1.2, 4.8, '#f5a8c0', 0, flop);
    ball(ctx, -1.6, -34, 3, 7.4, fur, 1.4, -0.1);
    ball(ctx, -1.5, -34, 1.3, 5, '#f5a8c0', 0, -0.1);
    ball(ctx, 1.5, -22.4, 10.4, 9.2, fur);
    face(ctx, t, 2, -23.6, 6.6);
    poly(ctx, [[5, -20.8], [7.4, -20.8], [6.2, -19.4]]);
    inked(ctx, '#ef7fa8', 0.9);
    rr(ctx, 5, -18.4, 2.8, 2.8, 0.7);
    inked(ctx, '#ffffff', 0.9);
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(13 - charge * 4, -9 - charge * 5);
      ctx.rotate(0.55);
      for (const [x, turn] of [[-2.4, -0.6], [0, 0], [2.4, 0.6]]) ball(ctx, x, -8.4, 1.5, 3.4, '#4fae54', 1, turn);
      poly(ctx, [[-4.2, -5.6], [4.2, -5.6], [0, 9.4]]);
      inked(ctx, '#ff8a2f', 1.4);
      stroke(ctx, '#c85f14', 1, () => {
        ctx.moveTo(-2.6, -2);
        ctx.lineTo(0.6, -1.4);
        ctx.moveTo(2, 2);
        ctx.lineTo(-0.6, 2.6);
      });
      glint(ctx, 0, -13, 2.6 + charge * 2 + Math.sin(t * 20) * 0.6, '#ffe36e');
      ctx.restore();
    }
    ball(ctx, 9, -7.6, 2.8, 2.6, fur, 1.2);
    flash(ctx, 17, -13, recoil, '#ffb13d');
  },

  // Bandit: a raccoon who has found where the fireworks are kept.
  raccoon(ctx, { t, recoil, charge }) {
    const fur = '#9aa0ad';
    const dark = '#474b59';
    const wag = Math.sin(t * 3) * 1.6;
    for (let i = 4; i >= 0; i--) ball(ctx, -8 - i * 2.3, -6 - i * 2.7 + wag * (i / 5), 4.6 - i * 0.2, 4.4 - i * 0.2, i % 2 ? dark : fur, 1.2);
    feet(ctx, dark, -4.5, 5.5);
    ball(ctx, 0, -10, 8, 7.8, fur);
    ball(ctx, 1.6, -8.6, 4.6, 5, '#e6e8ee', 1);
    for (const pts of [[[-9, -25], [-8, -35], [-0.5, -30]], [[5, -31], [11.5, -35], [12.4, -24]]]) {
      poly(ctx, pts);
      inked(ctx, dark, 1.5);
    }
    ball(ctx, 1.5, -22.5, 10.8, 9.2, fur);
    blob(ctx, dark, -29, -20, () => {
      ctx.moveTo(-7.6, -22);
      ctx.quadraticCurveTo(-2, -31, 5, -26);
      ctx.quadraticCurveTo(11, -30, 12.2, -23);
      ctx.quadraticCurveTo(9, -19.6, 5.2, -22);
      ctx.quadraticCurveTo(0, -18, -7.6, -22);
    }, 0);
    for (const x of [1, 8.6]) {
      ball(ctx, x, -24.4, 2.7, 3, '#ffffff', 0.6);
      beadEye(ctx, t, x + 0.2, -24.2, 0.95);
    }
    ball(ctx, 6.6, -18.4, 4.6, 3, '#f4f5f8', 1);
    ball(ctx, 9, -19.6, 1.6, 1.2, INK, 0.4);
    smile(ctx, 6.8, -18, 1.3);
    cheek(ctx, -3.4, -19);
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(13.5, -10 - charge * 3);
      ctx.rotate(0.3 + charge * 0.25);
      stroke(ctx, INK, 3, () => {
        ctx.moveTo(0, 7);
        ctx.lineTo(0, -4);
      });
      stroke(ctx, '#d6a970', 1.4, () => {
        ctx.moveTo(0, 7);
        ctx.lineTo(0, -4);
      });
      rr(ctx, -3.4, -15, 6.8, 11.4, 1.6);
      inked(ctx, '#e4525c', 1.4);
      ctx.fillStyle = '#ffe36e';
      ctx.fillRect(-3.2, -11.4, 6.4, 2.6);
      poly(ctx, [[-4.4, -15], [0, -21.4], [4.4, -15]]);
      inked(ctx, '#4a8ff0', 1.4);
      glint(ctx, 0, 8, 1.4 + charge * 3 + Math.sin(t * 24) * 0.5, '#ffd23f');
      ctx.restore();
    }
    ball(ctx, 9.4, -8, 2.8, 2.6, dark, 1.2);
    flash(ctx, 18, -19, recoil, '#ff7ac0');
  },

  // Bloop: a pufferfish bobbing in mid-air, prickly and pleased about it.
  puffer(ctx, { t, recoil, charge }) {
    ctx.translate(0, -4 + Math.sin(t * 2.6) * 1.6);
    const puff = 1 + charge * 0.16 - recoil * 0.1;
    const fin = Math.sin(t * 9) * 2;
    blob(ctx, '#ff9a4d', -24, -8, () => {
      ctx.moveTo(-9, -15);
      ctx.lineTo(-19, -23 + fin);
      ctx.quadraticCurveTo(-15, -15, -19, -8 + fin);
    }, 1.4);
    ctx.save();
    ctx.translate(0.5, -16);
    ctx.scale(puff, puff);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.26;
      poly(ctx, [[Math.cos(a - 0.16) * 11.5, Math.sin(a - 0.16) * 11.5], [Math.cos(a) * 16.6, Math.sin(a) * 16.6], [Math.cos(a + 0.16) * 11.5, Math.sin(a + 0.16) * 11.5]]);
      inked(ctx, '#f0b93a', 1.2);
    }
    ball(ctx, 0, 0, 12.8, 12.2, '#ffd65a');
    ball(ctx, 1.4, 4.4, 9.2, 6.4, '#fff3c4', 0);
    ctx.restore();
    face(ctx, t, 2.2, -19.4, 7);
    ball(ctx, 6.6, -13, 1.9 + charge, 2 + charge, '#c8607a', 1.1);
    ball(ctx, -5.5, -12.5, 2.8, 4.6, '#ff9a4d', 1.2, 0.8 + Math.sin(t * 7) * 0.2);
    flash(ctx, 17, -13, recoil, '#9fe8ff');
  },

  // Nutmeg: a squirrel, mostly tail, clutching an acorn that ticks.
  squirrel(ctx, { t, recoil, charge }) {
    const fur = '#c56a34';
    const flick = Math.sin(t * 2.8) * 1.4;
    blob(ctx, '#dd8a48', -38, -3, () => {
      ctx.moveTo(-3, -4);
      ctx.bezierCurveTo(-21, -1, -22, -19, -16, -26);
      ctx.bezierCurveTo(-13, -31, -19, -35 + flick, -12, -37 + flick);
      ctx.bezierCurveTo(-2, -38, -1, -28, -7, -22);
      ctx.bezierCurveTo(-11, -17, -8, -12, -3, -12);
    }, 1.6);
    stroke(ctx, '#f4bb84', 1.8, () => {
      ctx.moveTo(-9.5, -33);
      ctx.bezierCurveTo(-17, -27, -17, -15, -10, -8);
    });
    feet(ctx, fur, -2.6, 6.4);
    ball(ctx, 1.5, -10, 6.8, 7.6, fur);
    ball(ctx, 3.4, -9, 4, 5.2, '#f6d9b4', 1);
    for (const x of [-2.6, 7.6]) {
      poly(ctx, [[x - 3, -28], [x, -36], [x + 3, -28]]);
      inked(ctx, fur, 1.4);
      stroke(ctx, INK, 0.9, () => {
        ctx.moveTo(x, -36);
        ctx.lineTo(x, -38.4);
      });
    }
    ball(ctx, 2.6, -22.4, 9.8, 8.8, fur);
    ball(ctx, 6.2, -19, 5.4, 3.8, '#f6d9b4', 0);
    face(ctx, t, 2.6, -23.4, 6.4);
    ball(ctx, 7.6, -20, 1.4, 1, '#4a2f22', 0.6);
    rr(ctx, 6.2, -17.8, 2.8, 2.6, 0.6);
    inked(ctx, '#ffffff', 0.9);
    if (recoil < 0.4) {
      const x = 12.6 - charge * 5;
      const y = -9 - charge * 9;
      ball(ctx, x, y + 1.6, 4.6 + charge, 5 + charge, '#d9a04a', 1.4);
      blob(ctx, '#7a4a28', y - 7, y - 1, () => ctx.ellipse(x, y - 1.8, 5.6 + charge, 3.6, 0, Math.PI, TAU), 1.4);
      stroke(ctx, INK, 1.4, () => {
        ctx.moveTo(x, y - 5.4);
        ctx.lineTo(x + 1.6, y - 8);
      });
      if (Math.sin(t * 9) > -0.2) dot(ctx, x + 1.6, y + 2, 1.3, '#ff3a2a');
    }
    ball(ctx, 9, -7.8, 2.5, 2.4, fur, 1.2);
    flash(ctx, 18, -12, recoil, '#ffb13d');
  },

  // Pinch: a crab in a captain's cap, never without an anchor to hand.
  crab(ctx, { t, recoil, charge }) {
    const shell = '#ec6a54';
    for (const [x0, x1] of [[-8, -15], [-5, -10], [6, 11], [9, 15]]) limb(ctx, shell, 2, x0, -8, x1, -0.8);
    ball(ctx, -13.5, -16, 3.8, 3.2, shell, 1.3);
    ball(ctx, 0.5, -12, 12.6, 9, shell);
    ball(ctx, 0.5, -8.6, 8, 4.2, '#ffb7a0', 0);
    for (const x of [-3, 6]) {
      const y = -27 + Math.sin(t * 3 + x) * 0.6;
      limb(ctx, shell, 2.6, x, -19, x + 0.5, y + 2);
      ball(ctx, x + 0.5, y, 3.8, 4, '#ffffff', 1.3);
      beadEye(ctx, t, x + 1.3, y, 0.95);
    }
    blob(ctx, '#f4f1e6', -39, -32, () => {
      ctx.moveTo(-6, -32.4);
      ctx.quadraticCurveTo(-4, -39.6, 2.4, -39);
      ctx.quadraticCurveTo(9, -39.6, 10.6, -32.4);
    }, 1.3);
    rr(ctx, -6.4, -34, 17.4, 2.8, 1.2);
    inked(ctx, '#2f4b86', 1.2);
    dot(ctx, 2.4, -36.4, 1.4, '#ffc93a');
    cheek(ctx, -5, -12.6);
    cheek(ctx, 8.4, -12.6);
    smile(ctx, 1.8, -13.6, 2.6);
    const cx = 14 + recoil * 3;
    const cy = -13 - charge * 6;
    limb(ctx, shell, 3.4, 9, -10, cx, cy);
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(cx + 2, cy - 9);
      ctx.rotate(Math.sin(t * 2) * 0.08 - charge * 0.3);
      const iron = () => {
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 7);
        ctx.moveTo(-3.6, -3);
        ctx.lineTo(3.6, -3);
        ctx.moveTo(-6, 2);
        ctx.quadraticCurveTo(-4, 8, 0, 7.4);
        ctx.quadraticCurveTo(4, 8, 6, 2);
      };
      stroke(ctx, INK, 4.4, iron);
      stroke(ctx, '#c3ccd8', 2, iron);
      stroke(ctx, INK, 1.6, () => ctx.arc(0, -8, 2.2, 0, TAU));
      ctx.restore();
    }
    ball(ctx, cx + 1, cy - 1, 4.8, 4, shell);
    flash(ctx, 19, -20, recoil, '#cfe6ff');
  },

  // Vesper: a small bat with a smart collar and two very small fangs.
  bat(ctx, { t, recoil, charge }) {
    ctx.translate(0, -6 + Math.sin(t * 4) * 1.8);
    const fur = '#7c66b0';
    const flap = Math.sin(t * 9) * 4.4 - charge * 4;
    for (const s of [-1, 1]) {
      blob(ctx, '#4b3a7a', -28, -4, () => {
        ctx.moveTo(s * 5, -16);
        ctx.quadraticCurveTo(s * 13, -30 + flap, s * 20, -20 + flap);
        ctx.quadraticCurveTo(s * 15.5, -19 + flap * 0.6, s * 17, -11 + flap * 0.4);
        ctx.quadraticCurveTo(s * 12, -14, s * 10.5, -7);
        ctx.quadraticCurveTo(s * 8, -11, s * 4, -8);
      }, 1.4);
    }
    for (const x of [-1.6, 3.6]) ball(ctx, x, -2.6, 1.9, 2.2, fur, 1.1);
    ball(ctx, 0.8, -9.4, 6.4, 6.8, fur);
    for (const [outer, lining] of [
      [[[-9, -23], [-8, -36], [-0.5, -28]], [[-7, -26], [-7, -32], [-3, -28]]],
      [[[4, -28], [11.6, -36], [11.6, -23]], [[6.6, -28], [9.8, -32], [9.8, -26]]],
    ]) {
      poly(ctx, outer);
      inked(ctx, fur, 1.4);
      poly(ctx, lining);
      inked(ctx, '#f3a7c4', 0);
    }
    ball(ctx, 1, -20.4, 10.2, 9.2, fur);
    ball(ctx, 3.6, -17.4, 5.4, 3.6, '#d8c9f2', 0);
    face(ctx, t, 1.2, -21.6, 7);
    smile(ctx, 4.6, -18.4, 2);
    for (const x of [3, 6.2]) {
      poly(ctx, [[x - 1, -16.6], [x, -14], [x + 1, -16.6]]);
      inked(ctx, '#ffffff', 0.7);
    }
    poly(ctx, [[-4.6, -12.6], [1, -9.4], [6.8, -12.6], [6, -8], [1, -9.4], [-4, -8]]);
    inked(ctx, '#d23a55', 1.1);
    flash(ctx, 17, -16, recoil, '#ff6a8a');
  },

  // Dusty: a sandworm pup, goggles up, half out of its own little hill.
  worm(ctx, { t, recoil, charge }) {
    const skin = '#eba9a2';
    const sway = Math.sin(t * 2.4) * 1.2 - charge * 2.4;
    const duck = charge * 3;
    ball(ctx, -11.5, -8.4, 3.4, 3.2, skin, 1.3);
    ball(ctx, -0.5, -8, 7.4, 6, skin);
    ball(ctx, 0.5 + sway * 0.4, -13.4, 7.2, 6, skin);
    ball(ctx, 2 + sway, -22.4 + duck, 10, 9.4, skin);
    face(ctx, t, 2.6 + sway, -23.4 + duck, 6.6);
    ball(ctx, 6 + sway, -18 + duck, 1.8 + recoil * 2.4, 1.4 + recoil * 3, '#8a3a4a', 1);
    stroke(ctx, '#c97f7a', 1.2, () => {
      ctx.moveTo(-4.4 + sway * 0.4, -14.4);
      ctx.quadraticCurveTo(1, -11.8, 6, -15);
    });
    stroke(ctx, '#7a4a28', 2, () => {
      ctx.moveTo(-6.6 + sway, -28 + duck);
      ctx.quadraticCurveTo(2 + sway, -33 + duck, 11 + sway, -29 + duck);
    });
    for (const x of [0, 7.4]) {
      ball(ctx, x + sway, -30.8 + duck, 3.2, 3, '#9fe8ff', 1.5);
      dot(ctx, x + sway - 1, -31.8 + duck, 0.9, '#ffffff');
    }
    blob(ctx, '#cda06a', -9, 0, () => {
      ctx.moveTo(-15.5, 0);
      ctx.quadraticCurveTo(-11, -9, -1, -6.6);
      ctx.quadraticCurveTo(9, -10, 15.5, 0);
    }, 1.4);
    for (const [x, y, r] of [[-9, -2.6, 1.8], [7.4, -3, 2.2], [0, -1.8, 1.4]]) ball(ctx, x, y, r, r * 0.8, '#a87a4a', 0.8);
    flash(ctx, 16, -16, recoil, '#e8c58a');
  },

  // Wisp: a shy little ghost with a lantern, looking for company.
  ghost(ctx, { t, recoil, charge }) {
    ctx.translate(0, -5 + Math.sin(t * 2.2) * 2);
    const w = Math.sin(t * 5);
    ctx.save();
    ctx.globalAlpha *= 0.94;
    blob(ctx, '#e4f8ff', -36, 0, () => {
      ctx.moveTo(-10.5, -18);
      ctx.bezierCurveTo(-11, -39, 14, -39, 13, -18);
      ctx.lineTo(12.6, -6);
      ctx.quadraticCurveTo(9.6, -1 + w, 6.6, -5);
      ctx.quadraticCurveTo(3.4, -w, 0, -4);
      ctx.quadraticCurveTo(-3.6, 1 + w, -6.6, -3);
      ctx.quadraticCurveTo(-12 - recoil * 6, 1, -18 - recoil * 6, -4 + w);
      ctx.quadraticCurveTo(-11, -8, -10.5, -18);
    });
    ctx.restore();
    face(ctx, t, 1.4, -24, 7.4);
    ball(ctx, 5.4, -17.4, 1.9 + charge * 1.4, 2.4 + charge * 1.4, '#3a2a4e', 0.8);
    ball(ctx, -8.6, -13, 3, 4.2, '#e4f8ff', 1.2, 0.6);
    const lx = 14;
    const ly = -10 - charge * 5 + Math.sin(t * 2.2 + 1) * 1.2;
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 12 + charge * 5);
    glow.addColorStop(0, 'rgba(150,255,220,0.75)');
    glow.addColorStop(1, 'rgba(150,255,220,0)');
    ctx.fillStyle = glow;
    circle(ctx, lx, ly, 12 + charge * 5);
    ctx.fill();
    stroke(ctx, INK, 1.2, () => ctx.arc(lx, ly - 4.6, 2.8, Math.PI, 0));
    rr(ctx, lx - 4, ly - 4.6, 8, 10, 2);
    inked(ctx, '#56687c', 1.4);
    ball(ctx, lx, ly + 0.4, 2.4, 3, '#b9ffe8', 0.8);
    ball(ctx, 10.6, ly - 5, 2.8, 2.6, '#e4f8ff', 1.2);
    flash(ctx, 18, -16, recoil, '#9ff5d8');
  },

  // Zizi: an electric eel standing on its own coils, crackling.
  eel(ctx, { t, recoil, charge }) {
    const skin = '#3fb7c9';
    const sway = Math.sin(t * 3) * 1.2;
    const body = () => {
      ctx.moveTo(-16, -10);
      ctx.bezierCurveTo(-18, -1, -4, -1, 3, -4.6);
      ctx.bezierCurveTo(11, -9, -7, -12, -1 + sway * 0.5, -18);
      ctx.quadraticCurveTo(1 + sway, -21, 2 + sway, -23);
    };
    stroke(ctx, INK, 10.6, body);
    stroke(ctx, skin, 7.8, body);
    stroke(ctx, '#c9f3e6', 2, body);
    for (const [x, y] of [[-13, -4], [-3, -2.6]]) dot(ctx, x, y, 1.1, '#ffe36e');
    poly(ctx, [[-5 + sway, -30], [-2.4 + sway, -39], [1.6 + sway, -33.4], [5.4 + sway, -39.4], [8.4 + sway, -31]]);
    inked(ctx, '#ffe36e', 1.4);
    ball(ctx, 2.6 + sway, -25, 10, 8.8, skin);
    face(ctx, t, 3 + sway, -26.4, 6.6);
    smile(ctx, 7 + sway, -22.6, 2);
    const power = Math.max(charge, recoil);
    for (let i = 0; i < 3; i++) {
      const a = t * 7 + i * 2.1;
      const x = 6 + Math.cos(a) * (13 + power * 3);
      const y = -19 + Math.sin(a * 1.4) * 12;
      stroke(ctx, '#fff6a8', 1.2 + power, () => {
        ctx.moveTo(x - 2.4, y - 2.6);
        ctx.lineTo(x + 0.6, y - 0.4);
        ctx.lineTo(x - 0.8, y + 0.8);
        ctx.lineTo(x + 2.2, y + 3);
      });
    }
    flash(ctx, 17, -22, recoil, '#fff6a8');
  },

  // Shelby: a turtle knight who fights with bubbles.
  turtle(ctx, { t, recoil, charge }) {
    const skin = '#8ccf6e';
    blob(ctx, '#3f9a72', -28, -4, () => {
      ctx.moveTo(-15, -6.4);
      ctx.bezierCurveTo(-19, -27, 3, -31, 6.6, -12);
      ctx.lineTo(5, -6);
      ctx.quadraticCurveTo(-5, -2.6, -15, -6.4);
    });
    stroke(ctx, '#2b7254', 1.3, () => {
      ctx.moveTo(-11, -20);
      ctx.lineTo(-6, -16);
      ctx.lineTo(0, -20);
      ctx.moveTo(-6, -16);
      ctx.lineTo(-7, -7);
      ctx.moveTo(-6, -16);
      ctx.lineTo(3, -12);
    });
    feet(ctx, skin, -7, 6);
    ball(ctx, 1.4, -9, 6.6, 6.4, skin);
    ball(ctx, 2.8, -8, 4, 4.4, '#f3e6a8', 1);
    ball(ctx, 3.6, -21.6, 10, 9, skin);
    face(ctx, t, 3.8, -22.4, 6.4);
    smile(ctx, 7.4, -18.4, 2);
    ball(ctx, 3, -37.4, 2.6, 3, '#e66a52', 1.2);
    blob(ctx, '#bcc5d3', -36, -27, () => ctx.arc(3.2, -27, 8.6, Math.PI, 0));
    rr(ctx, -6.4, -28.4, 19.4, 3, 1.4);
    inked(ctx, '#939db0', 1.3);
    const wx = 14.6;
    const wy = -12 - charge * 4;
    limb(ctx, '#d6a970', 1.4, 10, -8, wx, wy);
    stroke(ctx, INK, 3.2, () => ctx.arc(wx + 1, wy - 4.6, 4, 0, TAU));
    stroke(ctx, '#ff9bd2', 1.6, () => ctx.arc(wx + 1, wy - 4.6, 4, 0, TAU));
    if (recoil < 0.4) {
      const r = 3.4 + charge * 3.4 + Math.sin(t * 5) * 0.4;
      circle(ctx, wx + 2, wy - 5, r);
      inked(ctx, 'rgba(180,230,255,0.55)', 0.9, 'rgba(255,255,255,0.95)');
      dot(ctx, wx + 2 - r * 0.35, wy - 5 - r * 0.35, r * 0.22, '#ffffff');
    }
    ball(ctx, 9.8, -8, 2.6, 2.5, skin, 1.2);
    flash(ctx, 19, -18, recoil, '#9fd8ff');
  },

  // Timber: a beaver in a hard hat, with a spinning blade and a flat tail.
  beaver(ctx, { t, recoil, charge }) {
    const fur = '#9a6338';
    ball(ctx, -12, -4.6, 8, 3.8, '#6a4632', 1.4, -0.3);
    stroke(ctx, '#3f2a1e', 0.9, () => {
      for (const x of [-16, -12, -8]) {
        ctx.moveTo(x - 1.6, -6.4);
        ctx.lineTo(x + 2.4, -3);
      }
    });
    feet(ctx, fur, -4, 6);
    ball(ctx, 0, -10, 8.6, 8, fur);
    ball(ctx, 1.8, -9, 5, 5.2, '#e3bf92', 1);
    for (const x of [-7, 10]) ball(ctx, x, -27.4, 3.2, 3.2, fur, 1.4);
    ball(ctx, 1.5, -21.4, 10.6, 9, fur);
    ball(ctx, 5.8, -18.2, 5.4, 3.8, '#e3bf92', 1.1);
    ball(ctx, 7.8, -20.4, 2, 1.5, '#4a2f22', 0.8);
    rr(ctx, 4.8, -16.6, 4.8, 4.6, 0.8);
    inked(ctx, '#ffffff', 1);
    stroke(ctx, INK, 0.8, () => {
      ctx.moveTo(7.2, -16);
      ctx.lineTo(7.2, -12.4);
    });
    beadEye(ctx, t, 1, -23.8);
    beadEye(ctx, t, 8.8, -24);
    cheek(ctx, -2.2, -19.6);
    blob(ctx, '#ffd23f', -37, -28, () => {
      ctx.moveTo(-6.6, -28.4);
      ctx.bezierCurveTo(-6, -39, 9.6, -39, 10.6, -28.4);
    }, 1.4);
    rr(ctx, -8.4, -29.6, 22, 2.8, 1.3);
    inked(ctx, '#f2b32e', 1.2);
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(14.5, -10 - charge * 4);
      ctx.rotate(t * (2.4 + charge * 20));
      star(ctx, 0, 0, 8 + charge, 10, 0.74);
      inked(ctx, '#d9e0ea', 1.2);
      ball(ctx, 0, 0, 2.4, 2.4, '#e0643c', 1);
      ctx.restore();
    }
    ball(ctx, 9.6, -7, 2.8, 2.6, fur, 1.2);
    flash(ctx, 18, -12, recoil, '#e8eef8');
  },

  // Morel: a mushroom witch whose hat is very much part of her.
  myconid(ctx, { t, recoil, charge }) {
    const stem = '#f4e6cc';
    feet(ctx, '#d3b084', -4, 5);
    blob(ctx, stem, -22, -3, () => {
      ctx.moveTo(-8, -4);
      ctx.bezierCurveTo(-10, -14, -7, -23, 1, -23);
      ctx.bezierCurveTo(9, -23, 11.4, -13, 9.4, -4);
      ctx.quadraticCurveTo(0, -1, -8, -4);
    });
    face(ctx, t, 0.8, -15.4, 6.8);
    smile(ctx, 4.2, -11.4, 1.7);
    blob(ctx, '#9556c9', -40, -20, () => {
      ctx.moveTo(-15, -21);
      ctx.quadraticCurveTo(-11, -30, -4, -31);
      ctx.quadraticCurveTo(-3, -39, -10 + Math.sin(t * 2) * 1.2, -39);
      ctx.quadraticCurveTo(6, -42, 7.4, -31);
      ctx.quadraticCurveTo(13.6, -29, 17, -21);
      ctx.quadraticCurveTo(1, -26, -15, -21);
    });
    for (const [x, y, r] of [[-7, -26, 2.2], [2.6, -33.4, 1.8], [9, -25.6, 2]]) ball(ctx, x, y, r, r * 0.85, '#f8ecff', 0.8);
    const wx = 14;
    const wy = -12 - charge * 5;
    limb(ctx, '#8a5a36', 1.6, 9, -7, wx, wy);
    ball(ctx, wx + 0.6, wy - 2.6, 3 + charge * 1.6, 3 + charge * 1.6, '#b4f06a', 1.2);
    for (let i = 0; i < 4; i++) {
      const a = t * 1.6 + i * 1.7;
      dot(ctx, 13 + Math.cos(a) * 8, -15 + Math.sin(a * 1.3) * 9, 1.1 + charge * 0.6, '#b4f06a');
    }
    ball(ctx, 9.4, -7.4, 2.4, 2.3, stem, 1.2);
    flash(ctx, 18, -16, recoil, '#b4f06a');
  },

  // Oona: an owl astronomer in spectacles and a starry hat, spyglass at the ready.
  stargazer(ctx, { t, recoil, charge }) {
    const feather = '#8f74d6';
    for (const x of [-4, 5]) {
      stroke(ctx, '#e8922f', 1.8, () => {
        ctx.moveTo(x, -3);
        ctx.lineTo(x - 1.6, 0);
        ctx.moveTo(x, -3);
        ctx.lineTo(x + 2.4, 0);
      });
    }
    ball(ctx, -10, -13, 3.6, 8, '#6d55ad', 1.4, 0.35);
    blob(ctx, feather, -30, -2, () => {
      ctx.moveTo(-10, -6);
      ctx.bezierCurveTo(-13, -22, -10, -31, 1.5, -31);
      ctx.bezierCurveTo(12, -31, 14.6, -21, 11, -6);
      ctx.quadraticCurveTo(0, 1, -10, -6);
    });
    ball(ctx, 2.6, -9.6, 6.6, 6.6, '#efe6ff', 1);
    stroke(ctx, '#b6a0e8', 1, () => {
      for (const [x, y] of [[-0.6, -11], [3.6, -9.6], [0.6, -7]]) {
        ctx.moveTo(x - 1.4, y);
        ctx.lineTo(x, y + 1.4);
        ctx.lineTo(x + 1.4, y);
      }
    });
    for (const x of [-0.4, 8.4]) ball(ctx, x, -21.6, 5, 5.6, '#f9f4ff', 0.8);
    beadEye(ctx, t, 0.2, -21.6, 1.35);
    beadEye(ctx, t, 8.4, -21.6, 1.35);
    for (const x of [0, 8.6]) stroke(ctx, '#e8a82a', 1, () => ctx.arc(x, -21.6, 4.2, 0, TAU));
    poly(ctx, [[2.8, -18], [6, -18], [4.4, -14.8]]);
    inked(ctx, '#ffa23a', 1);
    cheek(ctx, -3.4, -15.6);
    blob(ctx, '#2f3478', -42, -27, () => {
      ctx.moveTo(-9, -27.6);
      ctx.quadraticCurveTo(-1, -33, -7 - Math.sin(t * 1.8), -40.4);
      ctx.quadraticCurveTo(7, -38, 11.4, -27.6);
      ctx.quadraticCurveTo(1, -30.6, -9, -27.6);
    });
    glint(ctx, -0.6, -33, 2.2, '#ffe680');
    glint(ctx, 5.6, -30.6, 1.5, '#ffe680');
    ctx.save();
    ctx.translate(11.4, -8.4 - charge * 4);
    ctx.rotate(-0.55 - recoil * 0.25);
    rr(ctx, -3, -2.4, 9, 4.8, 1.4);
    inked(ctx, '#c99a3a', 1.3);
    rr(ctx, 5, -3.4, 7, 6.8, 1.4);
    inked(ctx, '#e8b94e', 1.3);
    ctx.restore();
    ball(ctx, 9, -7.4, 3, 4, feather, 1.2, -0.5);
    flash(ctx, 22, -17, recoil, '#ffb86a');
  },

  // Nox: a jellyfish from the dark between the stars, friendlier than it sounds.
  voidjelly(ctx, { t, recoil, charge }) {
    ctx.translate(0, -5 + Math.sin(t * 2) * 2);
    for (let i = 0; i < 5; i++) {
      const x = -8 + i * 4.4;
      const wave = Math.sin(t * 3 + i) * 2.6;
      limb(ctx, i % 2 ? '#c2aaff' : '#8a6cf0', 1.8, x, -14, x + wave - recoil * 6, -1 + (i % 2) * 2, wave * 0.8);
    }
    blob(ctx, '#513498', -37, -11, () => {
      ctx.moveTo(-12.6, -14);
      ctx.bezierCurveTo(-14, -41, 16, -41, 15, -14);
      ctx.quadraticCurveTo(11.6, -10.6, 8, -14);
      ctx.quadraticCurveTo(4.6, -10.4, 1.2, -14);
      ctx.quadraticCurveTo(-2.4, -10.4, -5.6, -14);
      ctx.quadraticCurveTo(-9, -10.6, -12.6, -14);
    });
    for (const [x, y, r] of [[-7, -27, 2], [-2, -32, 1.3], [8, -31, 1.6], [-8.6, -19, 1.2]]) glint(ctx, x, y, r, '#e8dcff');
    for (const x of [1.6, 9.2]) {
      ball(ctx, x, -22, 3.2, 3.7, '#ffffff', 1);
      beadEye(ctx, t, x + 0.6, -21.8, 1);
    }
    cheek(ctx, -2.2, -17.6);
    cheek(ctx, 12.4, -17.6);
    smile(ctx, 5.6, -18.2, 1.8);
    const power = Math.max(charge, recoil);
    const ox = 16;
    const oy = -33 + Math.sin(t * 3) * 1.2;
    const glow = ctx.createRadialGradient(ox, oy, 2, ox, oy, 11 + power * 6);
    glow.addColorStop(0, 'rgba(190,150,255,0.85)');
    glow.addColorStop(1, 'rgba(190,150,255,0)');
    ctx.fillStyle = glow;
    circle(ctx, ox, oy, 11 + power * 6);
    ctx.fill();
    ball(ctx, ox, oy, 4 + power * 2.6, 4 + power * 2.6, '#1d1038', 1.4);
    stroke(ctx, '#d9c4ff', 1, () => ctx.arc(ox, oy, 2.2 + power * 1.6, t * 6, t * 6 + 4));
  },

  // Marlo: an otter who has been a captain ever since finding the hat, and the bottle.
  otter(ctx, { t, recoil, charge }) {
    const fur = '#9a6b48';
    const belly = '#e9c9a0';
    limb(ctx, fur, 5, -5, -5, -16, -4 + Math.sin(t * 2.6) * 1.6, -3);
    feet(ctx, '#7c5236', -4, 5);
    ball(ctx, 0.5, -10, 7.8, 8.2, fur);
    ball(ctx, 2.4, -8.6, 4.6, 5.6, belly, 1);
    // A sea coat, worn open.
    blob(ctx, '#2f5f8f', -17, -4, () => {
      ctx.moveTo(-5.6, -16);
      ctx.quadraticCurveTo(-10.4, -8, -7, -3.4);
      ctx.lineTo(-1.6, -4.6);
      ctx.quadraticCurveTo(-3, -11, -0.6, -15.6);
    }, 1.2);
    dot(ctx, -3.6, -9, 1, '#ffd23f');
    for (const x of [-6.6, 9.6]) ball(ctx, x, -27.6, 2.5, 2.6, fur, 1.3);
    ball(ctx, 1.6, -22.6, 10.2, 8.8, fur);
    ball(ctx, 4.4, -20, 6.6, 4.4, belly, 1);
    beadEye(ctx, t, 0.4, -24);
    beadEye(ctx, t, 8, -24);
    cheek(ctx, -3, -20);
    ball(ctx, 5.4, -21.4, 2, 1.4, '#4a2f22', 0.8);
    smile(ctx, 5.2, -19.4, 1.6);
    stroke(ctx, INK, 0.8, () => {
      for (const y of [-20.4, -18.6]) {
        ctx.moveTo(8.6, y);
        ctx.lineTo(14, y - 1);
      }
    });
    blob(ctx, '#27334a', -39, -29, () => {
      ctx.moveTo(-11.6, -29.6);
      ctx.quadraticCurveTo(-9, -36, -3, -33);
      ctx.quadraticCurveTo(2, -41.6, 7.6, -33);
      ctx.quadraticCurveTo(13.4, -36.4, 15, -29.4);
      ctx.quadraticCurveTo(2, -32.4, -11.6, -29.6);
    }, 1.4);
    ball(ctx, 2.2, -35, 2.1, 2.1, '#f6f1e4', 0.8);
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(13 - charge * 9, -11 - charge * 8);
      ctx.rotate(-0.5 - charge * 0.7);
      rr(ctx, -6.4, -4.4, 11.4, 8.8, 3.6);
      inked(ctx, '#a8e6d6', 1.3);
      rr(ctx, 4.6, -2, 4, 4, 1);
      inked(ctx, '#c89158', 1);
      poly(ctx, [[-4, 1], [3, 1], [1, 3], [-2.6, 3]]);
      inked(ctx, '#8a5a34', 0.8);
      poly(ctx, [[-0.6, -3], [2.4, 0], [-0.6, 0]]);
      inked(ctx, '#ffffff', 0.7);
      ctx.restore();
    }
    ball(ctx, 9.4 - charge * 7, -8.4 - charge * 5, 2.7, 2.6, fur, 1.2);
    flash(ctx, 17, -15, recoil, '#8ff0d8');
  },

  // Tansy: an anteater who gave up eating them and took to herding instead.
  anteater(ctx, { t, recoil, charge }) {
    const fur = '#8f7f8c';
    // The great brush of a tail.
    blob(ctx, '#6d5c6c', -27, -2, () => {
      ctx.moveTo(-4, -6);
      ctx.bezierCurveTo(-22, -2, -20 + Math.sin(t * 2) * 1.4, -30, -9, -26);
      ctx.bezierCurveTo(-13, -19, -8, -13, -3, -12);
    }, 1.4);
    feet(ctx, '#6d5c6c', -3.6, 5.4);
    ball(ctx, 0.5, -10.4, 7.6, 8.2, fur);
    stroke(ctx, '#3d3240', 3.4, () => {
      ctx.moveTo(-6, -14.6);
      ctx.quadraticCurveTo(-0.6, -10, 5.6, -7);
    });
    for (const x of [-5, 2]) ball(ctx, x, -30.4, 2.4, 3.2, fur, 1.3);
    ball(ctx, -0.6, -23, 8.8, 8.4, fur);
    // A long nose with a mind of its own.
    const sniff = Math.sin(t * 5) * 0.9;
    blob(ctx, fur, -25, -13, () => {
      ctx.moveTo(3.4, -27);
      ctx.quadraticCurveTo(14, -24, 18.6, -14 + sniff);
      ctx.quadraticCurveTo(17, -11.6 + sniff, 14.6, -13.6 + sniff);
      ctx.quadraticCurveTo(10, -19, 2.4, -17);
    }, 1.3);
    dot(ctx, 17, -13.4 + sniff, 1.5, '#3d3240');
    beadEye(ctx, t, -1.6, -24.4);
    beadEye(ctx, t, 4.4, -24.8);
    cheek(ctx, -4.4, -20.4);
    // A herder's straw hat.
    ball(ctx, -1, -31, 11, 2.6, '#e8c766', 1.3, -0.08);
    blob(ctx, '#f2d57e', -38, -31, () => {
      ctx.moveTo(-6.4, -31.4);
      ctx.quadraticCurveTo(-1, -40, 5, -31.8);
    }, 1.3);
    stroke(ctx, '#c2503a', 1.8, () => {
      ctx.moveTo(-5.4, -32.8);
      ctx.lineTo(4, -33.2);
    });
    if (recoil < 0.4) {
      ctx.save();
      ctx.translate(11 - charge * 10, -6 - charge * 9);
      ctx.rotate(-charge * 0.8);
      rr(ctx, -4.6, -5.4, 9.2, 10.4, 3.2);
      inked(ctx, '#e4f2fb', 1.3);
      rr(ctx, -3.6, -8, 7.2, 3, 1);
      inked(ctx, '#b9743f', 1);
      for (const [x, y] of [[-1.8, -0.6], [1.8, 1.8], [0, -2.8], [-1.4, 2.6]]) {
        dot(ctx, x + Math.sin(t * 14 + y) * 0.5, y, 1.1, '#c8442f');
      }
      ctx.restore();
    }
    ball(ctx, 7.6 - charge * 6, -6.6 - charge * 6, 2.6, 2.5, fur, 1.2);
    // One of the flock, out for a walk.
    const at = Math.sin(t * 1.3) * 6;
    for (const dx of [-1.8, 0, 1.8]) dot(ctx, -9 + at + dx, -1.6, 1.2, '#c8442f');
    flash(ctx, 17, -14, recoil, '#ff8a5a');
  },

  // Glim: a firefly who lights the lamps, and does not always stop at lamps.
  firefly(ctx, { t, recoil, charge }) {
    ctx.translate(0, -3 + Math.sin(t * 2.6) * 1.4);
    const shine = 0.5 + Math.sin(t * 3) * 0.2 + charge * 0.5;
    const glow = ctx.createRadialGradient(-9, -8, 2, -9, -8, 14 + charge * 5);
    glow.addColorStop(0, rgba('#fff3a0', Math.min(1, shine + 0.2)));
    glow.addColorStop(1, rgba('#ffd23f', 0));
    ctx.fillStyle = glow;
    circle(ctx, -9, -8, 14 + charge * 5);
    ctx.fill();
    const beat = Math.sin(t * 20) * 0.2;
    for (const [x, y, turn] of [[-8, -20, -0.9], [-3, -23, -0.3]]) {
      ball(ctx, x, y, 4.4, 8.6, '#dff1ff', 1.1, turn + beat);
    }
    ball(ctx, -7.4, -8, 6.4, 5.6, '#ffe36e', 1.5, -0.4);
    stroke(ctx, '#e0a722', 1.1, () => {
      ctx.moveTo(-9.6, -12.4);
      ctx.quadraticCurveTo(-7, -8, -9, -3.2);
    });
    for (const x of [-1, 4.6]) stroke(ctx, INK, 1.6, () => {
      ctx.moveTo(x, -6);
      ctx.lineTo(x + 1.2, -1);
      ctx.lineTo(x + 3.4, -0.6);
    });
    ball(ctx, 0.6, -11, 6.4, 6.8, '#4a4466');
    ball(ctx, 2, -23, 9.6, 9, '#5d557e');
    for (const [x, tip] of [[-1.6, -6], [5.6, 12]]) {
      stroke(ctx, INK, 1.2, () => {
        ctx.moveTo(x, -31);
        ctx.quadraticCurveTo(x - 1, -37, tip * 0.6, -38);
      });
      dot(ctx, tip * 0.6, -38, 1.7, '#ffe36e');
    }
    for (const x of [1, 8]) {
      ball(ctx, x, -23.6, 3.2, 3.6, '#ffffff', 1);
      beadEye(ctx, t, x + 0.5, -23.4, 0.95);
    }
    cheek(ctx, -2.6, -19);
    cheek(ctx, 11, -19);
    smile(ctx, 4.6, -19.4, 1.7);
    // The lamplighter's pole, with the lantern at its end until it is let go.
    ctx.save();
    ctx.translate(8.6, -9);
    ctx.rotate(0.35 - charge * 1.1 + recoil * 0.8);
    stroke(ctx, INK, 3.8, () => {
      ctx.moveTo(0, 5);
      ctx.lineTo(1, -22);
    });
    stroke(ctx, '#c08a54', 1.8, () => {
      ctx.moveTo(0, 5);
      ctx.lineTo(1, -22);
    });
    if (recoil < 0.4) {
      rr(ctx, -2.6, -29, 7.4, 8.4, 3);
      inked(ctx, '#ffd45a', 1.3);
      glint(ctx, 1, -25, 3 + charge * 2, '#ffffff');
    }
    ctx.restore();
    ball(ctx, 8.4, -10, 2.4, 2.3, '#5d557e', 1.1);
    flash(ctx, 16, -30, recoil, '#fff3a0');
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
