// The heroes: a troupe of comic fantasy creatures, drawn with their feet at (0, 0),
// facing right, about 45 units tall.
//
// Every creature gets the same few numbers to act with:
//   t       time, for idle wobble          recoil  1 at the moment of firing, fading to 0
//   charge  0..1 while the shot is being drawn back
import { HERO_BY_ID } from '../core/data/heroes.js';
import { rr, circle, poly, inked, shade, rgba, star, flame, INK } from './draw.js';

function oval(ctx, x, y, rx, ry, fill, width = 2.2, turn = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  inked(ctx, fill, width);
}

const dot = (ctx, x, y, r, fill) => {
  circle(ctx, x, y, r);
  ctx.fillStyle = fill;
  ctx.fill();
};

/** A big cartoon eye, pupil turned the way the creature faces. */
function eye(ctx, x, y, r, iris = INK) {
  oval(ctx, x, y, r, r * 1.08, '#ffffff', 1.5);
  dot(ctx, x + r * 0.32, y + r * 0.1, r * 0.52, iris);
  dot(ctx, x + r * 0.48, y - r * 0.18, r * 0.17, '#ffffff');
}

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
  stroke(ctx, INK, width + 3.4, path);
  stroke(ctx, color, width, path);
}

const boots = (ctx, color, a = -7, b = 4) => {
  for (const x of [a, b]) oval(ctx, x + 2, -2.5, 5.5, 3.6, color, 1.8);
};

/** Flash at the business end while the shot leaves. */
function flash(ctx, x, y, k, color) {
  if (k <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  star(ctx, x, y, 5 + 11 * k, 8, 0.45);
  inked(ctx, color, 1.5);
  dot(ctx, x, y, 2 + 3 * k, '#ffffff');
  ctx.restore();
}

function glint(ctx, x, y, r, color) {
  star(ctx, x, y, r, 4, 0.3);
  ctx.fillStyle = color;
  ctx.fill();
}

const CREATURES = {
  // Brom: an ogre in a helmet several sizes too small, cannon under one arm.
  cannoneer(ctx, { recoil }) {
    const skin = '#93b36b';
    boots(ctx, '#5b3b22', -10, 5);
    oval(ctx, -1, -15, 15, 13, '#a8553a', 2.6);
    oval(ctx, 1, -11, 10, 7, shade(skin, 0.12), 1.8);
    limb(ctx, '#7a4f2c', 3, -12, -23, 9, -8);
    oval(ctx, 1, -32, 11.5, 10, skin, 2.6);
    for (const x of [-10, 12]) oval(ctx, x, -33, 3.6, 3, skin, 1.8);
    eye(ctx, 1, -35, 3.1);
    eye(ctx, 8.5, -35, 3.6);
    stroke(ctx, INK, 2.2, () => {
      ctx.moveTo(-2, -40);
      ctx.lineTo(4, -38.5);
      ctx.lineTo(12, -40.5);
    });
    oval(ctx, 5, -27, 8.5, 4.6, shade(skin, -0.1), 2);
    for (const x of [1, 9.5]) {
      poly(ctx, [[x - 1.8, -27], [x, -32], [x + 1.8, -27]]);
      inked(ctx, '#fff6dc', 1.2);
    }
    ctx.beginPath();
    ctx.arc(0, -41, 6.5, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#aeb7c4', 2);
    dot(ctx, 0, -48, 2.4, '#d2503c');
    ctx.save();
    ctx.translate(2 - recoil * 6, -15);
    ctx.rotate(-0.2 - recoil * 0.15);
    rr(ctx, -4, -6.5, 27, 13, 6);
    inked(ctx, '#4a4f5c', 2.4);
    rr(ctx, 20, -8.5, 7, 17, 3);
    inked(ctx, '#2f333d', 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(0, -4, 17, 2.5);
    flash(ctx, 34, 0, recoil, '#ffb13d');
    ctx.restore();
    limb(ctx, skin, 6, -3, -20, 8, -11, 2);
  },

  // Wren: a pixie who never stops fluttering, with a star on a stick.
  bowyer(ctx, { t, recoil, charge }) {
    ctx.translate(0, -5 + Math.sin(t * 5) * 1.6);
    const beat = 0.75 + Math.abs(Math.sin(t * 17)) * 0.35;
    for (const [dy, len, turn] of [[-26, 17, -0.55], [-15, 12, 0.35]]) {
      ctx.save();
      ctx.translate(-5, dy);
      ctx.rotate(turn);
      oval(ctx, -len / 2 - 1, 0, (len / 2 + 2) * beat, len / 3.2, 'rgba(190,240,255,0.82)', 1.6);
      ctx.restore();
    }
    for (const x of [-4, 3]) {
      limb(ctx, '#f6cfae', 2.6, x, -8, x + 1.5, 2);
      oval(ctx, x + 3, 2.5, 3.6, 2.2, '#4fae5a', 1.4);
    }
    poly(ctx, [[-10, -6], [-6, -11], [-7, -21], [6, -21], [6, -11], [11, -5], [5, -8], [1, -3], [-3, -8]]);
    inked(ctx, '#57c46b', 2.2);
    oval(ctx, 1, -30, 9.5, 9.5, '#f9d7bb', 2.4);
    poly(ctx, [[-7, -31], [-17, -38], [-7, -25]]);
    inked(ctx, '#f9d7bb', 1.8);
    ctx.beginPath();
    ctx.moveTo(-10, -28);
    ctx.quadraticCurveTo(-12, -44, 3, -42);
    ctx.quadraticCurveTo(13, -41, 11, -31);
    ctx.quadraticCurveTo(3, -38, -3, -34);
    ctx.quadraticCurveTo(-6, -28, -10, -28);
    inked(ctx, '#ff7fb6', 2.2);
    oval(ctx, -5, -43, 5, 4.6, '#ff7fb6', 2);
    eye(ctx, 2, -30, 2.9, '#2f8f5a');
    eye(ctx, 8.5, -30, 3, '#2f8f5a');
    dot(ctx, 9, -25, 2, 'rgba(255,110,140,0.55)');
    stroke(ctx, INK, 1.5, () => ctx.arc(5.5, -25.5, 2.4, 0.2, Math.PI - 0.5));
    const tip = [19 + recoil * 4, -25 - charge * 4];
    limb(ctx, '#c99a62', 1.6, 8, -13, tip[0], tip[1]);
    limb(ctx, '#f9d7bb', 2.6, 2, -18, 10, -14, 2);
    star(ctx, tip[0], tip[1] - 2, 6 + charge * 2);
    inked(ctx, '#ffe066', 1.6);
    for (let i = 0; i < 3 + Math.round(charge * 4); i++) {
      const a = t * 4 + i * 1.9;
      glint(ctx, tip[0] + Math.cos(a) * (9 + i), tip[1] - 2 + Math.sin(a) * 8, 2.6, i % 2 ? '#ffd1f0' : '#fff6a8');
    }
    flash(ctx, tip[0] + 5, tip[1] - 3, recoil, '#ff9bd2');
  },

  // Mortimer: a gnome who is mostly beard.
  mason(ctx, { recoil }) {
    boots(ctx, '#4a3320', -8, 3);
    oval(ctx, -1, -11, 10.5, 9, '#4f7fa8', 2.4);
    oval(ctx, 1, -25, 9.5, 8.5, '#f0bd93', 2.2);
    ctx.beginPath();
    ctx.moveTo(-9, -26);
    ctx.quadraticCurveTo(-13, -12, -2, -6);
    ctx.quadraticCurveTo(1, -12, 4, -6);
    ctx.quadraticCurveTo(15, -10, 11, -24);
    ctx.quadraticCurveTo(3, -17, -9, -26);
    inked(ctx, '#f4f1e8', 2.2);
    eye(ctx, 1.5, -28, 2.5);
    eye(ctx, 8, -28, 2.6);
    oval(ctx, 8, -23.5, 4.6, 3.8, '#e8957a', 1.8);
    poly(ctx, [[-11, -30], [-6, -47], [-13, -53], [2, -51], [12, -31]]);
    inked(ctx, '#d8443a', 2.4);
    rr(ctx, -11.5, -33, 24, 4.4, 2);
    inked(ctx, '#a8302b', 1.8);
    ctx.save();
    ctx.translate(9, -13);
    ctx.rotate(-recoil * 1.1);
    limb(ctx, '#8a5a34', 3, 0, 0, 9, -5);
    poly(ctx, [[8, -6], [21, -13], [17, 1]]);
    inked(ctx, '#c9d2de', 2);
    flash(ctx, 20, -8, recoil, '#e8d3a0');
    ctx.restore();
    oval(ctx, 8, -12, 3.8, 3.8, '#f0bd93', 1.8);
  },

  // Captain Sela: cape, chin, and eyes that cut through walls.
  sharpshooter(ctx, { t, recoil, charge }) {
    // The harder the recoil, the further the cape streams out behind.
    const reach = 12 + recoil * 16;
    const lift = -recoil * 9;
    const wave = Math.sin(t * 6) * 2 + Math.sin(t * 19) * recoil * 3;
    ctx.beginPath();
    ctx.moveTo(-3, -23);
    ctx.quadraticCurveTo(-reach, -22 + wave + lift, -reach - 8, -5 + wave + lift * 1.6);
    ctx.quadraticCurveTo(-reach + 1, -8 - wave + lift, -reach + 3, -1 - wave * 0.5 + lift);
    ctx.quadraticCurveTo(-9, -5, -2, -8);
    ctx.closePath();
    inked(ctx, '#e2463c', 2.4);
    for (const x of [-6, 3]) {
      limb(ctx, '#2c58b8', 5, x, -10, x, -4);
      oval(ctx, x + 2, -2.5, 5, 3.2, '#e2463c', 1.8);
    }
    poly(ctx, [[-10, -24], [11, -24], [6, -8], [-6, -8]]);
    inked(ctx, '#3a6fd8', 2.4);
    poly(ctx, [[0, -20], [4, -16], [0, -12], [-4, -16]]);
    inked(ctx, '#ffd23f', 1.6);
    oval(ctx, 1, -32, 9.5, 10, '#c98f66', 2.4);
    oval(ctx, 5, -26, 6.5, 4, '#c98f66', 1.8);
    ctx.beginPath();
    ctx.moveTo(-9, -32);
    ctx.quadraticCurveTo(-11, -48, 6, -45);
    ctx.quadraticCurveTo(16, -47, 15, -39);
    ctx.quadraticCurveTo(8, -40, 6, -38);
    ctx.quadraticCurveTo(-4, -40, -5, -28);
    ctx.closePath();
    inked(ctx, '#2b2038', 2.2);
    rr(ctx, -6, -37, 18, 7.5, 3.5);
    inked(ctx, '#1f2a5c', 1.8);
    const power = Math.max(charge, recoil);
    for (const x of [1.5, 8.5]) {
      if (power > 0.05) dot(ctx, x, -33.3, 3.5 + power * 3, `rgba(255,80,60,${0.45 * power})`);
      dot(ctx, x, -33.3, 2.1, power > 0.05 ? '#ff5a3c' : '#ffffff');
      if (power <= 0.05) dot(ctx, x + 0.7, -33.3, 1.1, INK);
    }
    stroke(ctx, INK, 1.5, () => {
      ctx.moveTo(3, -26);
      ctx.quadraticCurveTo(7, -24.5, 10, -27);
    });
    if (recoil > 0.05) {
      for (const x of [1.5, 8.5]) {
        stroke(ctx, `rgba(255,70,50,${recoil})`, 3.6, () => {
          ctx.moveTo(x, -33.3);
          ctx.lineTo(x + 34, -35);
        });
        stroke(ctx, `rgba(255,255,255,${recoil})`, 1.4, () => {
          ctx.moveTo(x, -33.3);
          ctx.lineTo(x + 34, -35);
        });
      }
    }
    limb(ctx, '#3a6fd8', 4.4, -8, -21, -11, -12, -2);
    limb(ctx, '#3a6fd8', 4.4, 8, -21, 10, -13, 3);
    dot(ctx, -10, -11, 3.2, '#c98f66');
    dot(ctx, 10, -12, 3.2, '#c98f66');
  },

  // Pippa: a goblin grinning far too widely for someone holding that.
  bombardier(ctx, { t, recoil }) {
    const skin = '#8fcf4e';
    boots(ctx, '#4a3320');
    poly(ctx, [[-9, -5], [-7, -20], [7, -20], [9, -5]]);
    inked(ctx, '#d9772b', 2.4);
    for (const [dx, tip] of [[-9, -23], [10, 24]]) {
      poly(ctx, [[dx, -33], [tip, -40 + Math.sin(t * 3) * 1.5], [dx, -26]]);
      inked(ctx, skin, 2);
    }
    oval(ctx, 1, -30, 11, 10, skin, 2.4);
    eye(ctx, 0, -33, 3.6, '#7a2f12');
    eye(ctx, 8, -33, 3.9, '#7a2f12');
    ctx.beginPath();
    ctx.moveTo(-3, -26.5);
    ctx.quadraticCurveTo(4, -17, 11.5, -27);
    ctx.quadraticCurveTo(4, -23.5, -3, -26.5);
    inked(ctx, '#4a1c24', 1.8);
    for (const x of [0, 7]) {
      poly(ctx, [[x - 1.4, -25], [x, -22.2], [x + 1.4, -25]]);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    rr(ctx, -10, -42, 21, 4.6, 2);
    inked(ctx, '#6b4326', 1.6);
    for (const x of [-3, 6]) oval(ctx, x, -40.5, 3.8, 3.8, '#9fe3ff', 1.8);
    if (recoil < 0.5) {
      oval(ctx, 16, -15, 8.5, 8.5, '#3c3f4c', 2.2);
      dot(ctx, 13, -18, 2, 'rgba(255,255,255,0.5)');
      stroke(ctx, '#d9b26a', 2, () => {
        ctx.moveTo(19, -22);
        ctx.quadraticCurveTo(21, -30, 26, -27);
      });
      star(ctx, 26, -27, 3.4 + Math.sin(t * 30) * 1.2, 6);
      inked(ctx, '#ffd23f', 0);
    }
    flash(ctx, 17, -17, recoil, '#ff8a3d');
    limb(ctx, skin, 3.6, 4, -18, 10, -11, 2);
  },

  // Tock: a mole with a drill strapped to his hat.
  tinker(ctx, { t, recoil }) {
    const fur = '#8d6a55';
    for (const x of [-7, 6]) oval(ctx, x + 1, -2.5, 5.5, 3.4, '#f0a7a0', 1.8);
    oval(ctx, -1, -18, 13, 16, fur, 2.6);
    oval(ctx, 3, -12, 8, 9, '#d9b99b', 1.6);
    oval(ctx, 11, -24, 7.5, 5.5, '#d9b99b', 2);
    oval(ctx, 18, -25, 3.6, 3.2, '#ff8f95', 1.8);
    for (const x of [1, 9]) {
      oval(ctx, x, -31, 4.2, 4.2, '#c99a3c', 1.8);
      dot(ctx, x, -31, 2.7, '#cdeeff');
      dot(ctx, x + 0.9, -31, 1.3, INK);
    }
    stroke(ctx, INK, 1.2, () => {
      for (const dy of [-23, -20]) {
        ctx.moveTo(12, dy);
        ctx.lineTo(22, dy + 2);
      }
    });
    ctx.beginPath();
    ctx.arc(-1, -33, 10, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#e8b13d', 2.2);
    ctx.save();
    ctx.translate(-1, -43 - recoil * 5);
    poly(ctx, [[-6, 0], [0, -14], [6, 0]]);
    inked(ctx, '#c3ccd8', 2);
    for (let i = 0; i < 3; i++) {
      const y = -((i * 4 + t * (8 + recoil * 60)) % 11) - 1;
      stroke(ctx, '#5f6876', 1.6, () => {
        ctx.moveTo(-5 - y * 0.35, y);
        ctx.lineTo(5 + y * 0.35, y - 2);
      });
    }
    ctx.restore();
    for (const x of [-11, 9]) {
      oval(ctx, x, -11, 4.5, 4, '#f0a7a0', 1.8);
      stroke(ctx, INK, 1.4, () => {
        for (let i = 0; i < 3; i++) {
          ctx.moveTo(x + 1 + i * 1.8, -9);
          ctx.lineTo(x + 2 + i * 2.4, -5.5);
        }
      });
    }
    flash(ctx, 24, -18, recoil, '#ffc063');
  },

  // Hemlock: a toad in a tall hat who brews things he should not.
  alchemist(ctx, { t, recoil, charge }) {
    const skin = '#8a9c3f';
    for (const x of [-11, 9]) oval(ctx, x, -3, 8, 4, shade(skin, -0.15), 2);
    oval(ctx, 0, -15, 15, 12.5, skin, 2.6);
    oval(ctx, 3, -11, 9.5, 8 + Math.sin(t * 3) * 0.8 + charge * 2, '#e6dc9a', 1.8);
    for (const [x, y, r] of [[-10, -17, 2.2], [-8, -10, 1.5], [-12, -12, 1.2]]) oval(ctx, x, y, r, r, shade(skin, -0.25), 1);
    stroke(ctx, INK, 2, () => {
      ctx.moveTo(-6, -19);
      ctx.quadraticCurveTo(4, -15 + recoil * 4, 14, -20);
    });
    for (const x of [-4, 8]) {
      oval(ctx, x, -27, 5.6, 5.6, skin, 2.2);
      eye(ctx, x + 0.5, -27.5, 3.6, '#c2410c');
    }
    oval(ctx, 1, -33, 13, 3, '#3b2a4f', 2);
    poly(ctx, [[-7, -34], [-5, -49], [9, -49], [10, -34]]);
    inked(ctx, '#4a3566', 2.2);
    rr(ctx, -7, -39, 17, 3.6, 1);
    inked(ctx, '#9be33a', 1.2);
    ctx.save();
    ctx.translate(16, -16 - recoil * 6);
    ctx.rotate(-recoil);
    rr(ctx, -2.5, -13, 5, 8, 1.5);
    inked(ctx, '#cfe8ee', 1.5);
    oval(ctx, 0, 0, 7, 7, '#b3f23d', 2);
    dot(ctx, -2, -2, 1.8, '#f2ffd0');
    for (let i = 0; i < 3; i++) {
      const rise = (t * 14 + i * 7) % 18;
      dot(ctx, Math.sin(t * 3 + i * 2) * 3, -14 - rise, 2.4 - rise / 12, `rgba(180,242,61,${1 - rise / 18})`);
    }
    ctx.restore();
    flash(ctx, 24, -22, recoil, '#b3f23d');
    limb(ctx, skin, 4, 7, -17, 13, -11, 3);
  },

  // Ivy: a sapling with opinions, blossoms and all.
  druid(ctx, { t, recoil, charge }) {
    const bark = '#9a6b42';
    for (const [x, tip] of [[-6, -12], [4, 12]]) limb(ctx, bark, 5, x, -9, tip, -1, 0);
    poly(ctx, [[-8, -6], [-9, -28], [8, -29], [8, -6], [0, -9]]);
    inked(ctx, bark, 2.4);
    stroke(ctx, shade(bark, -0.3), 1.4, () => {
      ctx.moveTo(-5, -12);
      ctx.quadraticCurveTo(-3, -18, -6, -24);
    });
    eye(ctx, -1, -23, 3, '#2f6b34');
    eye(ctx, 6, -23, 3.3, '#2f6b34');
    stroke(ctx, INK, 1.8, () => ctx.arc(3, -16.5, 3.4, 0.2, Math.PI - 0.4));
    const sway = Math.sin(t * 2) * 1.4;
    for (const [x, y, r, tone] of [[-10, -34, 8, -0.15], [10, -35, 8, -0.05], [-2, -42, 10, 0.1], [1, -33, 8, 0]]) {
      oval(ctx, x + sway, y, r + charge, r * 0.82 + charge, shade('#5cbf4a', tone), 2.2);
    }
    for (const [x, y] of [[-10, -37], [4, -46], [11, -33]]) {
      for (let i = 0; i < 5; i++) dot(ctx, x + sway + Math.cos(i * 1.257) * 2.6, y + Math.sin(i * 1.257) * 2.6, 1.9, '#ffc4de');
      dot(ctx, x + sway, y, 1.5, '#ffe066');
    }
    limb(ctx, bark, 3, -8, -18, -16, -22 - recoil * 6, -2);
    limb(ctx, bark, 3, 7, -17, 17 + recoil * 4, -23, 3);
    oval(ctx, 19 + recoil * 4, -26, 3.6, 2.4, '#8fe05a', 1.4, -0.6);
    flash(ctx, 22, -24, recoil, '#a8f785');
  },

  // Ignatius: a small red imp who is delighted about fire.
  pyromancer(ctx, { t, recoil, charge }) {
    const skin = '#e2503c';
    stroke(ctx, INK, 6, () => {
      ctx.moveTo(-7, -8);
      ctx.bezierCurveTo(-22, -2, -22, -20, -15, -22 + Math.sin(t * 4) * 2);
    });
    stroke(ctx, skin, 2.8, () => {
      ctx.moveTo(-7, -8);
      ctx.bezierCurveTo(-22, -2, -22, -20, -15, -22 + Math.sin(t * 4) * 2);
    });
    poly(ctx, [[-15, -29], [-10, -21], [-19, -21]]);
    inked(ctx, skin, 1.8);
    poly(ctx, [[-6, -20], [-22, -36], [-16, -26], [-23, -24], [-8, -13]]);
    inked(ctx, '#8d2a38', 2);
    for (const x of [-4, 4]) {
      limb(ctx, skin, 3.6, x, -9, x + 1, -3);
      oval(ctx, x + 3, -2, 4.2, 2.6, '#4a1c24', 1.6);
    }
    oval(ctx, 0, -14, 8.5, 8, skin, 2.4);
    oval(ctx, 2, -29, 11, 10, skin, 2.4);
    for (const [x, d] of [[-5, -1], [9, 1]]) {
      poly(ctx, [[x - 3, -36], [x + d * 4, -47], [x + 3, -37]]);
      inked(ctx, '#ffe7a3', 1.8);
    }
    eye(ctx, 1, -31, 3.3, '#c2410c');
    eye(ctx, 8.5, -31, 3.5, '#c2410c');
    stroke(ctx, INK, 2, () => {
      ctx.moveTo(-3, -37);
      ctx.lineTo(3, -34.5);
      ctx.moveTo(13, -37);
      ctx.lineTo(7, -34.5);
    });
    ctx.beginPath();
    ctx.moveTo(-1, -25);
    ctx.quadraticCurveTo(5, -19, 11, -26);
    ctx.quadraticCurveTo(5, -23, -1, -25);
    inked(ctx, '#ffffff', 1.6);
    limb(ctx, skin, 3.4, 5, -18, 16, -17 - recoil * 5, 3);
    flame(ctx, 17, -18 - recoil * 5, 13 + charge * 9, t, 2);
    flash(ctx, 24, -22, recoil, '#ff9b3d');
  },

  // Yrsa: a yeti, very soft, very cold.
  frostweaver(ctx, { t, recoil, charge }) {
    const fur = '#f2f7ff';
    for (const x of [-9, 7]) oval(ctx, x, -3, 7, 4.4, '#8fc4e8', 2);
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = i % 2 ? 1 : 1.12;
      ctx.lineTo(Math.cos(a) * 14 * r, -21 + Math.sin(a) * 18 * r);
    }
    ctx.closePath();
    inked(ctx, fur, 2.4);
    oval(ctx, 3, -27, 9, 8, '#9fd0f2', 2);
    for (const [x, d] of [[-6, -1], [8, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x - 2, -37);
      ctx.quadraticCurveTo(x + d * 8, -40, x + d * 7, -49);
      ctx.quadraticCurveTo(x + d * 2, -43, x + 3, -39);
      ctx.closePath();
      inked(ctx, '#6f8fb0', 1.8);
    }
    eye(ctx, 1, -29, 2.8, '#1d4a7a');
    eye(ctx, 8, -29, 3, '#1d4a7a');
    oval(ctx, 5, -22, 4.6, 2.4 + recoil * 2.5, '#27456b', 1.6);
    for (const x of [3, 7]) {
      poly(ctx, [[x - 1, -23.5], [x, -20.5], [x + 1, -23.5]]);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    limb(ctx, fur, 6, -10, -20, -15, -9, -3);
    limb(ctx, fur, 6, 9, -19, 16 + recoil * 3, -18, 2);
    poly(ctx, [[15, -18], [20, -33 - charge * 4], [25, -18], [20, -12]]);
    inked(ctx, '#bfefff', 2, '#3a6c93');
    for (let i = 0; i < 4; i++) {
      const fall = (t * 9 + i * 11) % 40;
      glint(ctx, -14 + i * 11 + Math.sin(t + i) * 3, -44 + fall, 2.4, `rgba(220,245,255,${1 - fall / 40})`);
    }
    flash(ctx, 25, -25, recoil, '#9fe3ff');
  },

  // Zephyr: a djinn who is all chest and whirlwind.
  gale(ctx, { t, recoil, charge }) {
    ctx.translate(0, -3 + Math.sin(t * 3) * 2);
    const sky = '#5fc6e8';
    ctx.beginPath();
    ctx.moveTo(-9, -18);
    ctx.bezierCurveTo(-8, -8, 9, -9, -2, -2);
    ctx.bezierCurveTo(-8, 2, -14, -1, -12 + Math.sin(t * 7) * 3, 5);
    ctx.bezierCurveTo(4, 5, 13, -10, 9, -18);
    ctx.closePath();
    inked(ctx, sky, 2.4);
    stroke(ctx, 'rgba(255,255,255,0.8)', 1.6, () => {
      ctx.arc(-2, -7, 6, t * 5, t * 5 + 2.4);
    });
    poly(ctx, [[-13, -30], [13, -30], [8, -17], [-8, -17]]);
    inked(ctx, sky, 2.4);
    rr(ctx, -9, -19, 18, 4, 2);
    inked(ctx, '#ffcf3d', 1.6);
    oval(ctx, 1, -37, 8.5, 8, sky, 2.4);
    eye(ctx, 1.5, -39, 2.6);
    eye(ctx, 7.5, -39, 2.8);
    // Cheeks puff to blow.
    const puff = Math.max(charge, recoil);
    oval(ctx, 6, -33.5, 2 + puff * 3.5, 1.6 + puff * 3, shade(sky, 0.2), 1.4);
    ctx.beginPath();
    ctx.ellipse(-1, -45, 10, 6, -0.12, Math.PI, 0);
    ctx.closePath();
    inked(ctx, '#8b5ad6', 2.2);
    oval(ctx, -1, -51, 2.6, 3.4, '#ffcf3d', 1.4);
    dot(ctx, -7, -33, 2.2, '#ffcf3d');
    limb(ctx, sky, 4.6, -11, -28, 8, -21, -3);
    limb(ctx, sky, 4.6, 11, -28, -4, -22, 4);
    if (recoil > 0.05) {
      for (let i = 0; i < 3; i++) {
        stroke(ctx, `rgba(255,255,255,${recoil})`, 2.4, () => {
          ctx.moveTo(12, -34 + i * 5);
          ctx.quadraticCurveTo(26, -38 + i * 7, 40 - recoil * 6, -34 + i * 6);
        });
      }
    }
  },

  // Kaz: a whelp minding an egg that is nearly ready.
  drakekeeper(ctx, { t, recoil }) {
    const hide = '#3fb8a0';
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.quadraticCurveTo(-24, -2, -23, -15);
    ctx.quadraticCurveTo(-18, -8, -8, -16);
    inked(ctx, hide, 2.2);
    const flap = Math.sin(t * 8) * 3 - recoil * 6;
    poly(ctx, [[-6, -22], [-24, -37 + flap], [-18, -26 + flap], [-24, -20 + flap], [-10, -15]]);
    inked(ctx, '#2b7f72', 2.2);
    for (const x of [-5, 6]) oval(ctx, x, -3, 6, 4, hide, 2);
    oval(ctx, -1, -15, 10.5, 11, hide, 2.4);
    oval(ctx, 2, -13, 6, 8, '#ffe7a3', 1.6);
    stroke(ctx, '#d9b56a', 1.2, () => {
      for (const y of [-17, -13, -9]) {
        ctx.moveTo(-2, y);
        ctx.lineTo(7, y);
      }
    });
    oval(ctx, 1, -32, 11, 10, hide, 2.4);
    oval(ctx, 11, -29, 7.5, 5.6, hide, 2.2);
    dot(ctx, 15, -31, 1.2, INK);
    for (const x of [-6, 0]) {
      poly(ctx, [[x - 2, -40], [x - 5, -48], [x + 3, -42]]);
      inked(ctx, '#ffe7a3', 1.6);
    }
    eye(ctx, 1, -35, 3.8, '#c2410c');
    eye(ctx, 8.5, -35.5, 3.4, '#c2410c');
    if (recoil < 0.5) {
      const rock = Math.sin(t * 9) * 0.09;
      ctx.save();
      ctx.translate(17, -12);
      ctx.rotate(rock);
      oval(ctx, 0, 0, 7, 9, '#c9f2e2', 2);
      for (const [x, y] of [[-2, -4], [3, 1], [-2, 4]]) dot(ctx, x, y, 1.7, '#2c8f78');
      ctx.restore();
    }
    flash(ctx, 22, -22, recoil, '#ff9b3d');
    limb(ctx, hide, 3.8, 4, -19, 12, -11, 2);
  },

  // Thora: a stocky storm unicorn with a mane like weather.
  stormcaller(ctx, { t, recoil, charge }) {
    const coat = '#eef0ff';
    for (const x of [-12, -5, 5, 11]) {
      limb(ctx, coat, 4.6, x, -12, x + (x > 0 ? 1 : -1) - recoil * 2, -3);
      rr(ctx, x - 3.5 + (x > 0 ? 1 : -1) - recoil * 2, -5, 7, 5, 2);
      inked(ctx, '#5a67b0', 1.6);
    }
    const wave = Math.sin(t * 5) * 2;
    ctx.beginPath();
    ctx.moveTo(-13, -19);
    ctx.quadraticCurveTo(-28 - recoil * 6, -22 + wave, -24 - recoil * 8, -5 - wave);
    ctx.quadraticCurveTo(-18, -12, -12, -12);
    inked(ctx, '#7d6bf0', 2);
    oval(ctx, -2, -16, 13.5, 9, coat, 2.4);
    poly(ctx, [[1, -20], [7, -35], [15, -31], [11, -16]]);
    inked(ctx, coat, 2.2);
    ctx.beginPath();
    ctx.moveTo(10, -41);
    ctx.quadraticCurveTo(-6, -40 + wave, -2, -30);
    ctx.quadraticCurveTo(-12 - recoil * 8, -28 - wave, -7, -18);
    ctx.quadraticCurveTo(0, -26, 6, -25);
    ctx.quadraticCurveTo(2, -34, 10, -35);
    ctx.closePath();
    inked(ctx, '#7d6bf0', 2);
    stroke(ctx, '#ffe066', 1.8, () => {
      ctx.moveTo(3, -37);
      ctx.lineTo(-1, -32);
      ctx.lineTo(2, -31);
      ctx.lineTo(-4, -22);
    });
    oval(ctx, 14, -34, 9, 8, coat, 2.4);
    oval(ctx, 21, -30, 5.6, 4.4, '#ffd6e8', 2);
    dot(ctx, 23, -31, 1, INK);
    poly(ctx, [[8, -40], [9, -49], [14, -42]]);
    inked(ctx, coat, 1.8);
    poly(ctx, [[15, -41], [23, -55], [20, -39]]);
    inked(ctx, '#ffcf3d', 1.8);
    eye(ctx, 15, -35, 3.4, '#4a3ab0');
    const power = Math.max(charge, recoil);
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * 2.1;
      glint(ctx, 23 + Math.cos(a) * (5 + power * 5), -54 + Math.sin(a) * (4 + power * 5), 2.6 + power * 2, '#fff6a8');
    }
    flash(ctx, 24, -55, recoil, '#b9a8ff');
  },
};

/** A soft ring of colour underfoot for the creature being commanded. */
function aura(ctx, color, t) {
  const g = ctx.createRadialGradient(0, -2, 2, 0, -2, 22);
  g.addColorStop(0, rgba(color, 0.7));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, -2, 22 + Math.sin(t * 6) * 2, 8, 0, 0, Math.PI * 2);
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
