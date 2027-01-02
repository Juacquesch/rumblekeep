// The ground, liquid, obstacles, power rings, treasure and everything in flight.
import { hazardAt } from '../core/projectiles.js';
import { COL_W, WORLD_W, WORLD_H, CEIL_Y, clamp } from '../core/config.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { FIELDS, fieldRadius } from '../core/data/fields.js';
import { heightAt, TERRAIN_COLS } from '../core/terrain.js';
import { ringAt, ringClock, standsOn } from '../core/rings.js';
import { rr, circle, poly, inked, pill, shade, rgba, noise, star, flame, INK } from './draw.js';
import { drawAct, prickle, roseLeaf, roseStem } from './actart.js';
import { cellRect, toWorld } from '../core/castle.js';

const EDGE = 1400; // scenery continues past the playable edges

export function drawTerrain(ctx, state, view) {
  const biome = BIOME_BY_ID[state.biomeId];
  const g = biome.ground;
  const x0 = Math.max(-EDGE, Math.floor(view.left / COL_W) * COL_W - COL_W);
  const x1 = Math.min(WORLD_W + EDGE, view.right + COL_W * 2);
  const at = (x) => state.h[clamp(Math.round(x / COL_W), 0, TERRAIN_COLS - 1)];
  const bottom = Math.max(WORLD_H + 500, view.bottom + 40);

  const trace = (offset) => {
    ctx.beginPath();
    for (let x = x0; x <= x1; x += COL_W) {
      if (x === x0) ctx.moveTo(x, at(x) + offset);
      else ctx.lineTo(x, at(x) + offset);
    }
  };
  const fillBelow = (offset, style) => {
    trace(offset);
    ctx.lineTo(x1, bottom);
    ctx.lineTo(x0, bottom);
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  };

  const soil = ctx.createLinearGradient(0, CEIL_Y + 250, 0, WORLD_H);
  soil.addColorStop(0, g.soil);
  soil.addColorStop(1, g.deep);
  fillBelow(0, soil);
  fillBelow(64, rgba(g.deep, 0.45));
  fillBelow(150, rgba(g.deep, 0.55));

  // Pebbles sit at fixed depths, so fresh craters reveal and remove them naturally.
  ctx.fillStyle = rgba(g.speck, biome.id === 'ember' ? 0.75 : 0.5);
  for (let x = Math.floor(x0 / 26) * 26; x <= x1; x += 26) {
    for (let k = 0; k < 4; k++) {
      const py = 820 + noise(x, k) * 520;
      if (py < at(x) + 22) continue;
      const s = 2 + noise(x, k + 9) * 5;
      ctx.beginPath();
      ctx.ellipse(x + noise(x, k + 3) * 22, py, s, s * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  strata(ctx, state, biome, x0, x1, at);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trace(30);
  ctx.lineWidth = 22;
  ctx.strokeStyle = 'rgba(30, 14, 30, 0.16)';
  ctx.stroke();
  trace(12);
  ctx.lineWidth = 16;
  ctx.strokeStyle = g.topDark;
  ctx.stroke();
  trace(4);
  ctx.lineWidth = 12;
  ctx.strokeStyle = g.top;
  ctx.stroke();
  trace(1);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.stroke();
  trace(-2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Tufts, snow lumps and crystals along the surface.
  for (let x = Math.floor(x0 / 34) * 34; x <= x1; x += 34) {
    const n = noise(x, 77);
    if (n < 0.45) continue;
    const gx = x + noise(x, 78) * 20;
    const y = heightAt(state.h, clamp(gx, 0, WORLD_W));
    if (Math.abs(heightAt(state.h, clamp(gx + 8, 0, WORLD_W)) - y) > 10) continue;
    switch (biome.id) {
      case 'vale':
      case 'skyreach':
      case 'mire':
      case 'blossom':
      case 'rustleaf':
      case 'thunder':
        ctx.strokeStyle = g.topDark;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const sway = Math.sin(view.t * 2.1 + x * 0.05) * 2.6;
        for (const d of [-5, 0, 5]) {
          ctx.moveTo(gx, y);
          ctx.quadraticCurveTo(gx + d * 0.6, y - 7, gx + d + sway, y - 9 - n * 6);
        }
        ctx.stroke();
        if (n > 0.86) {
          circle(ctx, gx + sway, y - 14, 3.4);
          inked(ctx, FLOWERS[biome.id]?.[noise(x, 80) > 0.5 ? 0 : 1] || (noise(x, 80) > 0.5 ? '#ffe066' : '#ff9ec4'), 1.4);
        }
        break;
      case 'sugarloaf':
        if (n > 0.8) {
          // A gumdrop stuck in the icing.
          ctx.beginPath();
          ctx.arc(gx, y, 5 + n * 3, Math.PI, 0);
          inked(ctx, ['#6fd6c8', '#a98bff', '#ffd166'][Math.floor(noise(x, 82) * 3)], 1.6);
        } else {
          ctx.fillStyle = ['#fff6ee', '#6fd6c8', '#ffd166'][Math.floor(noise(x, 83) * 3)];
          ctx.fillRect(gx - 4, y + 1 + n * 4, 8, 2.6);
        }
        break;
      case 'coral':
        if (n > 0.84) {
          star(ctx, gx, y - 3, 6.5, 5, 0.45);
          inked(ctx, noise(x, 84) > 0.5 ? '#ff8a6a' : '#ff6f91', 1.4);
        } else if (n > 0.7) {
          ctx.beginPath();
          ctx.arc(gx, y, 5, Math.PI, 0);
          inked(ctx, '#fff4e4', 1.4);
        }
        break;
      case 'frost':
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(gx, y - 1, 11 * n, 4 * n, 0, Math.PI, 0);
        ctx.fill();
        break;
      case 'ember':
        if (n > 0.75) flame(ctx, gx, y, 7, view.t, x);
        break;
      case 'depths':
        poly(ctx, [[gx - 4, y], [gx, y - 8 - n * 9], [gx + 4, y]]);
        inked(ctx, '#d7b3ff', 1.4);
        break;
      case 'glowcap':
        circle(ctx, gx, y - 7, 3 + n * 2 + Math.sin(view.t * 3 + x) * 0.8);
        inked(ctx, noise(x, 81) > 0.5 ? '#ff85b5' : '#8ff5ff', 1.4);
        break;
      default:
        ctx.fillStyle = g.topDark;
        ctx.fillRect(gx - 5, y - 3, 10, 3);
    }
  }
}

/** Flowers that suit their world. */
const FLOWERS = { blossom: ['#ffd3e4', '#ffffff'], rustleaf: ['#ffb02e', '#e2572c'], thunder: ['#b98ae0', '#d7b7f0'], mire: ['#d6ff78', '#e9f5ff'] };

/** What lies in the soil, at fixed depths, so that a crater lays it bare. */
function strata(ctx, state, biome, x0, x1, at) {
  const g = biome.ground;
  ctx.lineCap = 'round';
  // Bands of darker and lighter earth.
  for (const [depth, color, width] of [[1070, 'rgba(255, 236, 214, 0.07)', 14], [1140, 'rgba(20, 8, 24, 0.16)', 20], [1225, 'rgba(255, 236, 214, 0.05)', 11]]) {
    ctx.beginPath();
    let drawing = false;
    for (let x = x0; x <= x1; x += 24) {
      const y = depth + Math.sin(x * 0.011 + depth) * 13 + noise(x / 24, depth) * 8;
      if (y < at(x) + 30) {
        drawing = false;
        continue;
      }
      if (drawing) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      drawing = true;
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  // Each world buries something of its own.
  for (let x = Math.floor(x0 / 150) * 150; x <= x1; x += 150) {
    const n = noise(x, 91);
    if (n < 0.35) continue;
    const bx = x + noise(x, 92) * 110;
    const top = at(bx);
    const by = top + 44 + noise(x, 93) * 120;
    switch (biome.id) {
      case 'vale': case 'rustleaf': case 'blossom': case 'mire':
        // Roots reaching down from the turf.
        ctx.strokeStyle = 'rgba(60, 34, 30, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, top + 16);
        ctx.quadraticCurveTo(bx - 14 + n * 28, top + 40, bx + 6, top + 62 + n * 20);
        ctx.moveTo(bx, top + 30);
        ctx.quadraticCurveTo(bx + 16, top + 38, bx + 22, top + 56);
        ctx.stroke();
        break;
      case 'dunes': case 'coral':
        // Bones and shells.
        ctx.strokeStyle = 'rgba(255, 246, 222, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (n > 0.66) {
          for (let i = 0; i < 5; i++) {
            ctx.moveTo(bx + i * 7, by);
            ctx.quadraticCurveTo(bx + i * 7 + 5, by + 9, bx + i * 7, by + 18 - i * 2);
          }
          ctx.moveTo(bx - 6, by);
          ctx.lineTo(bx + 36, by);
        } else {
          for (let i = 0; i < 5; i++) {
            ctx.moveTo(bx, by + 10);
            ctx.lineTo(bx - 12 + i * 6, by);
          }
        }
        ctx.stroke();
        break;
      case 'ember':
        // Seams of fire in the rock.
        ctx.strokeStyle = rgba('#ff8a2a', 0.35 + 0.25 * Math.sin(state.ringT * 2 + x));
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 14, by + 10 + n * 8);
        ctx.lineTo(bx + 20, by + 28);
        ctx.lineTo(bx + 34, by + 34);
        ctx.stroke();
        break;
      case 'frost': case 'depths': case 'glowcap': {
        const ice = biome.id === 'frost' ? '#d8f3ff' : biome.id === 'glowcap' ? '#7ff0cf' : '#d2a8ff';
        for (const [dx, h, w] of [[0, 26, 7], [11, 16, 5], [-9, 14, 5]]) {
          poly(ctx, [[bx + dx - w, by + 26], [bx + dx, by + 26 - h], [bx + dx + w, by + 26]]);
          ctx.fillStyle = rgba(ice, 0.5);
          ctx.fill();
        }
        break;
      }
      case 'sugarloaf':
        // Layers of sponge and great chocolate buttons.
        circle(ctx, bx, by, 9 + n * 7);
        ctx.fillStyle = 'rgba(94, 50, 30, 0.75)';
        ctx.fill();
        circle(ctx, bx - 3, by - 3, 3);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fill();
        break;
      default:
        // A boulder.
        ctx.beginPath();
        ctx.ellipse(bx, by, 17 + n * 9, 11 + n * 5, n, 0, Math.PI * 2);
        ctx.fillStyle = rgba(g.speck, 0.28);
        ctx.fill();
    }
  }
}

export function drawLiquid(ctx, state, view) {
  const { liquid } = BIOME_BY_ID[state.biomeId];
  const y = state.liquidY;
  if (view.bottom < y - 30) return;
  const x0 = view.left - 40;
  const x1 = view.right + 40;
  const wave = (x, k) => y + k * 14 + Math.sin(x * 0.028 + view.t * (1.6 + k * 0.4) + k * 2) * (liquid.type === 'cloud' ? 9 : 5);
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    ctx.moveTo(x0, wave(x0, k));
    for (let x = x0; x <= x1; x += 16) ctx.lineTo(x, wave(x, k));
    ctx.lineTo(x1, Math.max(WORLD_H + 500, view.bottom));
    ctx.lineTo(x0, Math.max(WORLD_H + 500, view.bottom));
    ctx.closePath();
    const thick = liquid.type === 'chocolate';
    ctx.fillStyle = rgba(liquid.color, liquid.type === 'cloud' ? 0.8 : thick ? 0.96 : k ? 0.85 : 0.62);
    ctx.fill();
    ctx.strokeStyle = rgba(liquid.foam, 0.8);
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 16) ctx.lineTo(x, wave(x, k));
    ctx.stroke();
  }
  if (liquid.type !== 'cloud') {
    // Light glinting off the surface, or off the gloss of the chocolate.
    ctx.strokeStyle = rgba(liquid.foam, liquid.type === 'sea' ? 0.75 : 0.45);
    ctx.lineWidth = liquid.type === 'chocolate' ? 5 : 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = Math.floor(x0 / 70) * 70; x < x1; x += 70) {
      const drift = x + ((view.t * 14 + noise(x, 6) * 70) % 70);
      const deep = 22 + noise(x, 7) * 46;
      const long = (6 + noise(x, 8) * 18) * (0.5 + 0.5 * Math.sin(view.t * 2 + x));
      ctx.moveTo(drift - long, y + deep);
      ctx.lineTo(drift + long, y + deep);
    }
    ctx.stroke();
  }
  if (liquid.type === 'lava') {
    const heat = ctx.createLinearGradient(0, y - 90, 0, y);
    heat.addColorStop(0, rgba(liquid.color, 0));
    heat.addColorStop(1, rgba(liquid.color, 0.32));
    ctx.fillStyle = heat;
    ctx.fillRect(x0, y - 90, x1 - x0, 90);
  }
  if (liquid.type === 'lava' || liquid.type === 'swamp') {
    ctx.fillStyle = rgba(liquid.foam, 0.75);
    for (let x = Math.floor(x0 / 90) * 90; x < x1; x += 90) {
      const p = (view.t * 0.5 + noise(x, 4)) % 1;
      circle(ctx, x + noise(x, 5) * 60, y + 30 - p * 26, 3 + 5 * p);
      ctx.fill();
    }
  }
}

export function drawObstacles(ctx, state, view) {
  const biome = BIOME_BY_ID[state.biomeId];
  for (const o of state.obstacles) {
    const hurt = 1 - o.hp / o.max;
    if (o.type === 'rock') {
      poly(ctx, [
        [o.x - o.rx, o.y - 4], [o.x - o.rx * 0.6, o.y + o.ry * 0.9], [o.x - o.rx * 0.1, o.y + o.ry * 1.5],
        [o.x + o.rx * 0.45, o.y + o.ry * 0.8], [o.x + o.rx, o.y - 2], [o.x + o.rx * 0.5, o.y - o.ry * 0.7], [o.x - o.rx * 0.55, o.y - o.ry * 0.75],
      ]);
      inked(ctx, biome.ground.soil, 3);
      // Shaded underside and dangling roots, so it reads as a torn-up lump of land.
      poly(ctx, [[o.x - o.rx * 0.1, o.y + o.ry * 1.5], [o.x + o.rx * 0.45, o.y + o.ry * 0.8], [o.x + o.rx, o.y - 2], [o.x + o.rx * 0.15, o.y + o.ry * 0.15]]);
      ctx.fillStyle = 'rgba(30,18,30,0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,34,0.85)';
      ctx.lineWidth = 2.2;
      for (const [dx, len] of [[-0.45, 17], [-0.05, 24], [0.38, 13]]) {
        const rx = o.x + o.rx * dx;
        const ry = o.y + o.ry * (dx < 0 ? 1 : 0.85);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + 6 + Math.sin(view.t + dx * 9) * 3, ry + len * 0.5, rx, ry + len);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(o.x, o.y - o.ry * 0.45, o.rx * 0.96, o.ry * 0.5, 0, 0, Math.PI * 2);
      inked(ctx, biome.ground.top, 2.6);
      ctx.fillStyle = biome.ground.soil;
      for (const [dx, dy, r] of [[-0.5, -0.5, 4], [0.1, -0.62, 3], [0.55, -0.4, 4.5]]) {
        circle(ctx, o.x + o.rx * dx, o.y + o.ry * dy, r);
        ctx.fill();
      }
    } else if (o.type === 'mushroom') {
      const squash = o.squash || 0;
      rr(ctx, o.x - 13, o.y, 26, 50, 8);
      inked(ctx, '#f0dfd0', 2.6);
      ctx.beginPath();
      ctx.ellipse(o.x, o.y + 6, o.rx * (1 + squash), (o.ry + 16) * (1 - squash), 0, Math.PI, 0);
      ctx.closePath();
      inked(ctx, '#e0567a', 3);
      ctx.fillStyle = '#fff';
      for (const [dx, dy, r] of [[-30, -10, 7], [2, -22, 8], [32, -8, 6]]) {
        circle(ctx, o.x + dx, o.y + dy, r);
        ctx.fill();
      }
    } else {
      const glow = ctx.createRadialGradient(o.x, o.y, 6, o.x, o.y, o.ry * 1.7);
      glow.addColorStop(0, 'rgba(190,140,255,0.45)');
      glow.addColorStop(1, 'rgba(190,140,255,0)');
      ctx.fillStyle = glow;
      circle(ctx, o.x, o.y, o.ry * 1.7);
      ctx.fill();
      poly(ctx, [[o.x, o.y - o.ry], [o.x + o.rx, o.y - o.ry * 0.35], [o.x + o.rx * 0.8, o.y + o.ry * 0.6], [o.x, o.y + o.ry], [o.x - o.rx * 0.8, o.y + o.ry * 0.6], [o.x - o.rx, o.y - o.ry * 0.35]]);
      inked(ctx, '#b78cff', 3);
      poly(ctx, [[o.x, o.y - o.ry], [o.x - o.rx, o.y - o.ry * 0.35], [o.x - o.rx * 0.25, o.y + o.ry * 0.2], [o.x, o.y + o.ry]]);
      inked(ctx, 'rgba(255,255,255,0.3)', 0);
    }
    if (hurt > 0.3) {
      ctx.strokeStyle = 'rgba(30,18,30,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x - 12, o.y - o.ry * 0.5);
      ctx.lineTo(o.x + 3, o.y);
      ctx.lineTo(o.x - 5, o.y + o.ry * 0.6);
      ctx.moveTo(o.x + 3, o.y);
      ctx.lineTo(o.x + 17, o.y + 6);
      ctx.stroke();
    }
  }
}

export function drawFields(ctx, state, view) {
  const clock = ringClock(state);
  for (const f of state.fields) {
    const def = FIELDS[f.type];
    const { x, y } = ringAt(state, f, clock);
    const radius = fieldRadius(f.type);
    ctx.save();
    // A ring that has been used fades while the rest of the volley is in the air, and
    // one in its last round flickers to say that it is leaving.
    if (f.spent) ctx.globalAlpha = 0.35;
    else if (f.side === undefined && f.until - state.round <= 1) ctx.globalAlpha = 0.6 + 0.2 * Math.sin(view.t * 5);
    const glow = ctx.createRadialGradient(x, y, 8, x, y, radius * 1.7);
    glow.addColorStop(0, rgba(def.color, def.good ? 0.4 : 0.55));
    glow.addColorStop(1, rgba(def.color, 0));
    ctx.fillStyle = glow;
    circle(ctx, x, y, radius * 1.7);
    ctx.fill();
    if (def.good) {
      circle(ctx, x, y, radius);
      ctx.lineWidth = 8;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = def.color;
      ctx.stroke();
      ctx.setLineDash([9, 12]);
      ctx.lineDashOffset = -view.t * 26;
      circle(ctx, x, y, radius - 8);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = rgba(def.color, 0.8);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + view.t * 0.5;
        circle(ctx, x + Math.cos(a) * radius * 0.62, y + Math.sin(a) * radius * 0.5, radius * 0.46);
        ctx.fill();
      }
      circle(ctx, x, y, radius * 0.62);
      ctx.fill();
    }
    label(ctx, def.label, x, y + 1, !def.good || def.label.length > 4 ? 14 : 19);
    if (def.all) {
      // A second rim and a tag: this one blesses every shot of the throw.
      circle(ctx, x, y, radius + 9);
      ctx.setLineDash([3, 9]);
      ctx.lineDashOffset = view.t * 20;
      ctx.lineWidth = 3;
      ctx.strokeStyle = def.color;
      ctx.stroke();
      ctx.setLineDash([]);
      pill(ctx, 'ALL', x, y + radius + 5, '#ffffff', 11);
    }
    ctx.restore();
  }
}

function label(ctx, text, x, y, size) {
  ctx.font = `900 ${size}px "Trebuchet MS", system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
}

/** Sigils glowing on the ground. Drawn under the keeps, so wheels can stand on them. */
export function drawSigils(ctx, state, view) {
  for (const s of state.pickups) {
    const def = FIELDS[s.type];
    const y = heightAt(state.h, s.x);
    const taken = standsOn(state.sides[s.side].castle, s.x);
    const pulse = 0.5 + 0.5 * Math.sin(view.t * 4 + s.id);
    const beam = ctx.createLinearGradient(0, y - 120, 0, y);
    beam.addColorStop(0, rgba(def.color, 0));
    beam.addColorStop(1, rgba(def.color, taken ? 0.25 : 0.4 + 0.2 * pulse));
    ctx.fillStyle = beam;
    ctx.fillRect(s.x - 30, y - 120, 60, 120);
    ctx.beginPath();
    ctx.ellipse(s.x, y + 2, 40, 11, 0, 0, Math.PI * 2);
    inked(ctx, rgba(def.color, 0.85), 3);
    ctx.beginPath();
    ctx.ellipse(s.x, y + 2, 26 + pulse * 4, 6 + pulse, 0, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

/** The token and owner's name above each sigil still to be reached. */
export function drawSigilTokens(ctx, state, view) {
  for (const s of state.pickups) {
    if (standsOn(state.sides[s.side].castle, s.x)) continue;
    const def = FIELDS[s.type];
    const by = heightAt(state.h, s.x) - 62 + Math.sin(view.t * 2.6 + s.id) * 6;
    // A round token for a gift, a spiked one for a curse.
    if (def.good) circle(ctx, s.x, by, 23);
    else star(ctx, s.x, by, 30, 9, 0.74);
    inked(ctx, def.good ? def.color : '#5b3a86', 3);
    label(ctx, def.label, s.x, by + 1, def.label.length > 4 ? 12 : 16);
    // Whose it is: nobody else can use it.
    label(ctx, state.sides[s.side].name, s.x, by - 36, 13);
    poly(ctx, [[s.x - 9, by + 30], [s.x + 9, by + 30], [s.x, by + 42]]);
    inked(ctx, '#ffffff', 2);
  }
}

export function drawBalloons(ctx, state, view) {
  for (const b of state.balloons) {
    const y = b.y + Math.sin(view.t * 1.6 + b.id) * 6;
    if (b.kind === 'drake') {
      const dir = Math.sign(b.dx) || 1;
      const flap = Math.sin(view.t * 8) * 16;
      ctx.save();
      ctx.translate(b.x, y);
      ctx.scale(dir, 1);
      poly(ctx, [[-10, -6], [-34, -36 - flap], [-8, -22], [4, -34 - flap], [14, -8]]);
      inked(ctx, '#c9772b', 2.6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 15, 0, 0, Math.PI * 2);
      inked(ctx, '#f2a93b', 3);
      circle(ctx, 34, -10, 12);
      inked(ctx, '#f2a93b', 3);
      poly(ctx, [[34, -20], [40, -32], [42, -19]]);
      inked(ctx, '#fff1c4', 2);
      circle(ctx, 38, -12, 2.4);
      inked(ctx, INK, 0);
      poly(ctx, [[-30, 0], [-56, -8], [-48, 4], [-60, 10], [-28, 8]]);
      inked(ctx, '#f2a93b', 2.6);
      circle(ctx, -4, 22, 13);
      inked(ctx, '#8a5a34', 2.6);
      star(ctx, -4, 22, 7);
      inked(ctx, '#ffe066', 1);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#5b3b22';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x - 12, y + 6);
      ctx.lineTo(b.x - 9, y + 30);
      ctx.moveTo(b.x + 12, y + 6);
      ctx.lineTo(b.x + 9, y + 30);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(b.x, y - 8, 22, 26, 0, 0, Math.PI * 2);
      inked(ctx, '#ef6a5b', 2.6);
      ctx.beginPath();
      ctx.ellipse(b.x, y - 8, 8, 26, 0, 0, Math.PI * 2);
      inked(ctx, '#ffe066', 1.6);
      rr(ctx, b.x - 12, y + 28, 24, 17, 3);
      inked(ctx, '#9b6a3e', 2.4);
      rr(ctx, b.x - 3, y + 30, 6, 7, 1.5);
      inked(ctx, '#ffd23f', 1);
    }
  }
}

/** An unbroken beam: a wide glow, a hot core, and a blaze where it bites. */
function drawBeam(ctx, p, t) {
  if (!p.end) return;
  // Snaps on, shivers while it holds, and pinches out at the end.
  const swell = clamp(Math.min(p.age / 0.07, (p.life - p.age) / 0.14), 0, 1);
  const flicker = 1 + 0.13 * Math.sin(t * 73 + p.id) + 0.07 * Math.sin(t * 131);
  const width = p.size * swell * flicker * (p.fury ? 1.45 : 1);
  if (width <= 0.02) return;
  const points = p.legs.slice(0, p.end.leg + 1).concat(p.end);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [w, color] of [[30, 'rgba(255,40,40,0.16)'], [17, 'rgba(255,70,45,0.45)'], [9.5, p.fury ? '#ffab24' : '#ff4a36'], [3.6, '#fff5dc']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w * width;
    ctx.beginPath();
    points.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
  }
  if (p.end.on !== 'air') {
    const glow = 30 * width;
    const g = ctx.createRadialGradient(p.end.x, p.end.y, 0, p.end.x, p.end.y, glow);
    g.addColorStop(0, 'rgba(255,255,235,0.95)');
    g.addColorStop(0.35, 'rgba(255,170,60,0.75)');
    g.addColorStop(1, 'rgba(255,60,30,0)');
    ctx.fillStyle = g;
    circle(ctx, p.end.x, p.end.y, glow);
    ctx.fill();
    ctx.translate(p.end.x, p.end.y);
    ctx.rotate(t * 9);
    star(ctx, 0, 0, 17 * width, 6, 0.28);
    ctx.fillStyle = 'rgba(255,245,210,0.85)';
    ctx.fill();
  }
  ctx.restore();
}

const glow = (ctx, r, inner, outer) => {
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  circle(ctx, 0, 0, r);
  ctx.fill();
};

function anchorShape(ctx) {
  for (const [width, color] of [[7, INK], [3.4, '#c3ccd8']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 11);
    ctx.moveTo(-6, -4);
    ctx.lineTo(6, -4);
    ctx.moveTo(-10, 3);
    ctx.quadraticCurveTo(-7, 12, 0, 11.5);
    ctx.quadraticCurveTo(7, 12, 10, 3);
    ctx.stroke();
  }
  circle(ctx, 0, -12, 3.6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
}

function acornShape(ctx) {
  ctx.beginPath();
  ctx.ellipse(0, 2.5, 8, 9.5, 0, 0, Math.PI * 2);
  inked(ctx, '#d9a04a', 2.2);
  ctx.beginPath();
  ctx.ellipse(0, -3.4, 9.6, 6, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  inked(ctx, '#7a4a28', 2.2);
  ctx.fillStyle = INK;
  ctx.fillRect(-1.2, -13, 2.4, 5);
}

/** Toadstools in every room the spores have reached. */
function mushrooms(ctx, castle, z, t) {
  for (const i of z.rooms) {
    const cell = castle.cells[i];
    if (!cell || cell.void) continue;
    const r = cellRect(castle, cell);
    for (const [n, dx, high] of [[0, 9, 15], [1, 20, 9], [2, 47, 12]]) {
      const foot = toWorld(castle, r.x0 + dx, r.y1 - 2);
      const h = high * (1 + Math.sin(t * 2.6 + i + n * 2) * 0.07);
      rr(ctx, foot.x - 2.2, foot.y - h * 0.65, 4.4, h * 0.65, 2);
      inked(ctx, '#f4e6cc', 1.4);
      ctx.beginPath();
      ctx.ellipse(foot.x, foot.y - h * 0.6, high * 0.5, high * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      inked(ctx, '#9556c9', 1.6);
      circle(ctx, foot.x - high * 0.18, foot.y - h * 0.78, 1.3);
      inked(ctx, '#f8ecff', 0);
    }
  }
}

/** A thundercloud that has stayed behind, muttering to itself. */
function thundercloud(ctx, z, t) {
  const bob = Math.sin(t * 1.7 + z.id) * 4;
  if (Math.sin(t * 7 + z.id * 3) > 0.93) {
    glow(ctx, 46, 'rgba(255,246,168,0.8)', 'rgba(255,246,168,0)');
    ctx.beginPath();
    ctx.moveTo(4, 10);
    ctx.lineTo(-6, 27 + bob);
    ctx.lineTo(3, 25 + bob);
    ctx.lineTo(-4, 44 + bob);
    ctx.strokeStyle = '#fff6a8';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  for (const [x, y, r] of [[-26, 3, 15], [-9, -6, 20], [13, -4, 18], [29, 5, 13], [2, 7, 17]]) {
    circle(ctx, x, y + bob, r + 2);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  for (const [x, y, r] of [[-26, 3, 15], [-9, -6, 20], [13, -4, 18], [29, 5, 13], [2, 7, 17]]) {
    circle(ctx, x, y + bob, r);
    ctx.fillStyle = y < 0 ? '#7b6ca6' : '#5c5087';
    ctx.fill();
  }
}

/** Acid, acorns, mushrooms and thunderclouds left on the field until their time comes. */
export function drawHazards(ctx, state, t) {
  for (const z of state.hazards || []) {
    if (z.type === 'fungus') {
      mushrooms(ctx, state.sides[z.host].castle, z, t);
      continue;
    }
    const at = hazardAt(state, z);
    ctx.save();
    ctx.translate(at.x, at.y);
    if (z.type === 'drip') {
      // A puddle of acid on the wall, with drops working their way down from it.
      glow(ctx, 20, 'rgba(170,245,60,0.55)', 'rgba(170,245,60,0)');
      ctx.beginPath();
      ctx.ellipse(0, -2, 11, 6, 0, 0, Math.PI * 2);
      inked(ctx, '#9be33a', 2);
      for (let i = 0; i < 3; i++) {
        const fall = (t * 0.9 + i * 0.37 + z.id * 0.2) % 1;
        ctx.globalAlpha = 1 - fall * 0.7;
        ctx.beginPath();
        ctx.ellipse(-7 + i * 7, 3 + fall * 20, 2.4, 3.6, 0, 0, Math.PI * 2);
        inked(ctx, '#b6f55a', 1.2);
      }
    } else if (z.type === 'acorn') {
      const beat = Math.sin(t * 9 + z.id) > 0.1;
      if (beat) glow(ctx, 22, 'rgba(255,70,40,0.7)', 'rgba(255,70,40,0)');
      ctx.rotate(Math.sin(t * 9 + z.id) * 0.14);
      acornShape(ctx);
      circle(ctx, 0, 3, 2.6);
      inked(ctx, beat ? '#ff4a36' : '#7a1f14', 1.2);
    } else {
      thundercloud(ctx, z, t);
    }
    ctx.restore();
  }
}

export function drawProjectile(ctx, p, t, state) {
  if (drawAct(ctx, p, t, state)) return;
  if (p.kind === 'beam') {
    drawBeam(ctx, p, t);
    return;
  }
  if (p.burrow) {
    // Only a heaving mound shows where the worm has got to.
    ctx.save();
    ctx.translate(p.x, p.y - 17);
    ctx.beginPath();
    ctx.ellipse(0, 3, 17 + Math.sin(t * 30) * 2, 11, 0, Math.PI, Math.PI * 2);
    inked(ctx, '#a87a4a', 2.4);
    ctx.restore();
    return;
  }
  const a = Math.atan2(p.vy, p.vx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.size, p.size);
  if (p.fury) {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    g.addColorStop(0, 'rgba(255,230,120,0.85)');
    g.addColorStop(1, 'rgba(255,170,40,0)');
    ctx.fillStyle = g;
    circle(ctx, 0, 0, 22);
    ctx.fill();
  }
  switch (p.kind) {
    case 'siegebolt':
      // A heavy iron-headed bolt, bigger than any archer's arrow.
      ctx.rotate(a);
      for (const [width, color] of [[7.5, INK], [4, '#c99a62']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-17, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
      }
      poly(ctx, [[7, -8], [21, 0], [7, 8]]);
      inked(ctx, '#cfd7e6', 2.2);
      for (const flip of [-1, 1]) {
        poly(ctx, [[-13, 0], [-20, flip * 8], [-25, flip * 7], [-19, 0]]);
        inked(ctx, '#e2574c', 1.8);
      }
      break;
    case 'frostball': {
      // A tumbling lump of ice, all points.
      ctx.rotate(p.x / 11);
      const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 20);
      halo.addColorStop(0, 'rgba(210,244,255,0.75)');
      halo.addColorStop(1, 'rgba(170,220,255,0)');
      ctx.fillStyle = halo;
      circle(ctx, 0, 0, 20);
      ctx.fill();
      star(ctx, 0, 0, 13, 7, 0.62);
      inked(ctx, '#bfe8ff', 2.4);
      circle(ctx, -2.5, -2.5, 3.6);
      inked(ctx, '#ffffff', 0);
      break;
    }
    case 'interceptor':
      ctx.rotate(a);
      poly(ctx, [[-9, -3.5], [4, -3.5], [11, 0], [4, 3.5], [-9, 3.5], [-6, 0]]);
      inked(ctx, '#eceff6', 2);
      poly(ctx, [[4, -3.5], [11, 0], [4, 3.5]]);
      inked(ctx, '#d9473b', 1.4);
      flame(ctx, -10, 3, 8, t, p.id);
      break;
    case 'bombard':
      circle(ctx, 0, 0, 11);
      inked(ctx, '#3b3f4c', 2.8);
      circle(ctx, -4, -4, 3);
      inked(ctx, 'rgba(255,255,255,0.5)', 0);
      ctx.strokeStyle = '#e9dcc0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(4, -9);
      ctx.quadraticCurveTo(9, -17, 13, -13);
      ctx.stroke();
      star(ctx, 14, -13, 4.5 + Math.sin(t * 25) * 1.2, 5);
      inked(ctx, '#ffd23f', 1);
      break;
    case 'pixie': {
      const hue = ['#ff9bd2', '#ffe066', '#9fe8ff'][p.id % 3];
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 13);
      g.addColorStop(0, rgba(hue, 0.95));
      g.addColorStop(1, rgba(hue, 0));
      ctx.fillStyle = g;
      circle(ctx, 0, 0, 13);
      ctx.fill();
      ctx.rotate(t * 7 + p.id);
      star(ctx, 0, 0, 7, 4, 0.36);
      inked(ctx, '#ffffff', 1.4, hue);
      break;
    }
    case 'quill':
      ctx.rotate(a);
      for (const [width, color] of [[4.6, INK], [2.2, '#6a4a36']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
      }
      poly(ctx, [[5, -2.6], [15, 0], [5, 2.6]]);
      inked(ctx, '#fff1d6', 1.4);
      break;
    case 'mortar': {
      // A dollop of wet cement, drawn out along its way and shedding drops.
      ctx.rotate(a);
      const slop = Math.sin(t * 17 + p.id) * 1.6;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.bezierCurveTo(10, -11 - slop, -4, -9 + slop, -9, -5);
      ctx.quadraticCurveTo(-21, -1 + slop, -9, 3);
      ctx.bezierCurveTo(-5, 10 + slop, 10, 10 - slop, 11, 0);
      inked(ctx, '#b9b3a6', 2.4);
      ctx.fillStyle = '#8f897c';
      circle(ctx, 2, 2.6, 2.4);
      ctx.fill();
      circle(ctx, -3, -3, 1.8);
      ctx.fill();
      for (const [x, y, r] of [[-17, 4 + slop, 2.6], [-24, -2 - slop, 1.8]]) {
        circle(ctx, x, y, r);
        inked(ctx, '#b9b3a6', 1.4);
      }
      break;
    }
    case 'bomb':
      circle(ctx, 0, 0, 10);
      inked(ctx, '#3c3f4c', 2.4);
      ctx.strokeStyle = '#d9b26a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3, -9);
      ctx.quadraticCurveTo(8, -17, 13, -13);
      ctx.stroke();
      star(ctx, 13, -13, 4 + Math.sin(t * 40) * 1.5, 6);
      inked(ctx, '#ffd23f', 0);
      break;
    case 'drill':
      ctx.rotate(a);
      rr(ctx, -12, -7, 14, 14, 3);
      inked(ctx, '#d9772b', 2);
      poly(ctx, [[2, -9], [18, 0], [2, 9]]);
      inked(ctx, '#c3ccd8', 2);
      ctx.strokeStyle = '#5f6876';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const x = 4 + ((i * 5 + t * 40) % 13);
        ctx.beginPath();
        ctx.moveTo(x, -6 + x * 0.3);
        ctx.lineTo(x + 3, 6 - x * 0.3);
        ctx.stroke();
      }
      break;
    case 'acid':
      ctx.rotate(t * 9);
      circle(ctx, 0, 2, 8);
      inked(ctx, '#9be33a', 2.4);
      rr(ctx, -3, -12, 6, 8, 2);
      inked(ctx, '#cfe8ee', 1.8);
      break;
    case 'bloom': {
      // A sprig of rose thorn, point first, with its leaf still on it.
      ctx.rotate(a);
      roseLeaf(ctx, -9, -1, Math.PI + 0.6 + Math.sin(t * 14 + p.id) * 0.3, 0.9);
      prickle(ctx, -4, -1, -1, 1, 1.15);
      prickle(ctx, 4, 1, 1, 1, 1.15);
      roseStem(ctx, [[-12, -1], [-5, -2], [3, 0], [10, 1]]);
      poly(ctx, [[9, -1.6], [20, 3], [9, 2.8]]);
      inked(ctx, '#b0493c', 1.1, '#3a1612');
      break;
    }
    case 'ember':
    case 'fire':
      ctx.rotate(a + Math.PI / 2);
      flame(ctx, 0, 8, -26, t, p.id);
      circle(ctx, 0, 0, 8);
      inked(ctx, '#ffd23f', 2, '#c2410c');
      break;
    case 'frost':
      ctx.rotate(a);
      poly(ctx, [[-13, 0], [-2, -7], [16, 0], [-2, 7]]);
      inked(ctx, '#c8f1ff', 2, '#2f6f9e');
      break;
    case 'gust':
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 5 + i * 5, t * 14 + i * 2, t * 14 + i * 2 + 3.6);
        ctx.stroke();
      }
      break;
    case 'egg':
      ctx.rotate(t * 6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 12, 0, 0, Math.PI * 2);
      inked(ctx, '#7fe3c4', 2.4);
      for (const [x, y] of [[-3, -5], [4, 1], [-2, 6]]) {
        circle(ctx, x, y, 2);
        inked(ctx, '#2c8f78', 0);
      }
      break;
    case 'storm':
      circle(ctx, 0, 0, 10);
      inked(ctx, '#8d7bff', 2.4);
      ctx.strokeStyle = '#fff6a8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const q = t * 11 + i * 1.57;
        ctx.beginPath();
        ctx.moveTo(Math.cos(q) * 6, Math.sin(q) * 6);
        ctx.lineTo(Math.cos(q + 0.4) * 13, Math.sin(q + 0.4) * 13);
        ctx.lineTo(Math.cos(q + 0.1) * 17, Math.sin(q + 0.1) * 17);
        ctx.stroke();
      }
      break;
    case 'roller':
      // Turned by the ground it has covered, so it really does roll.
      ctx.rotate(p.x / (9 * p.size));
      circle(ctx, 0, 0, 9);
      inked(ctx, '#f4fbff', 2.2, '#4d7ba6');
      for (const [x, y, r] of [[-3, -3, 2.2], [4, 2, 1.7], [-2, 5, 1.2]]) {
        circle(ctx, x, y, r);
        inked(ctx, '#bfe2f7', 0);
      }
      break;
    case 'hive':
      ctx.rotate(t * 5);
      for (const [y, w] of [[7, 6.5], [2.5, 9.5], [-2.5, 8.5], [-6.5, 5]]) {
        ctx.beginPath();
        ctx.ellipse(0, y, w, 3.2, 0, 0, Math.PI * 2);
        inked(ctx, '#f2b32e', 1.6);
      }
      circle(ctx, 0, 1, 2.4);
      inked(ctx, '#5a3a1a', 0);
      break;
    case 'bee': {
      ctx.rotate(a);
      const flutter = 3 + Math.abs(Math.sin(t * 42 + p.id)) * 4;
      ctx.beginPath();
      ctx.ellipse(-1, -7, 4.6, flutter, -0.4, 0, Math.PI * 2);
      inked(ctx, 'rgba(232,248,255,0.9)', 1.2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 6.6, 0, 0, Math.PI * 2);
      inked(ctx, '#ffd23f', 2.4);
      ctx.fillStyle = INK;
      ctx.fillRect(-3.5, -5.6, 3, 11.2);
      ctx.fillRect(2.4, -5.2, 2.6, 10.4);
      break;
    }
    case 'pinball':
    case 'ricochet':
    case 'star': {
      const big = p.kind === 'star' ? 10 : 12;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, big * 2);
      g.addColorStop(0, 'rgba(255,240,170,0.9)');
      g.addColorStop(1, 'rgba(190,150,255,0)');
      ctx.fillStyle = g;
      circle(ctx, 0, 0, big * 2);
      ctx.fill();
      // Crouched to pounce, it flattens and quivers; the rest of the time it spins.
      if (p.pounce === 2) ctx.scale(1.3 + Math.sin(t * 40) * 0.08, 0.7);
      else ctx.rotate(t * 8 + p.id);
      star(ctx, 0, 0, big, 5, 0.48);
      inked(ctx, '#ffe36e', 2, '#8a5a12');
      if (p.pounce === 2) {
        for (const x of [-6, 6]) {
          poly(ctx, [[x - 3.4, -6], [x, -15], [x + 3.4, -6]]);
          inked(ctx, '#ffe36e', 1.8, '#8a5a12');
        }
      }
      break;
    }
    case 'drake': {
      // A hatchling on the wing, about as long as a hero is tall.
      if (p.vx < 0) ctx.scale(-1, 1);
      const flap = Math.sin(t * 18) * 9;
      for (const [x, lift, color] of [[-1, 0.7, '#3f9f86'], [3, 1, '#57c3a4']]) {
        poly(ctx, [[x - 4, -3], [x - 13, -17 - flap * lift], [x - 3, -12 - flap * lift * 0.6], [x + 6, -3]]);
        inked(ctx, color, 1.8);
      }
      poly(ctx, [[-8, 1], [-23, -2 + flap * 0.25], [-19, 5], [-7, 6]]);
      inked(ctx, '#57c3a4', 1.8);
      ctx.beginPath();
      ctx.ellipse(-1, 2, 11, 7.5, 0, 0, Math.PI * 2);
      inked(ctx, '#7fe3c4', 2.2);
      circle(ctx, 11, -4, 7);
      inked(ctx, '#7fe3c4', 2.2);
      poly(ctx, [[15, -3], [23, -1], [16, 2]]);
      inked(ctx, '#a8f0d9', 1.6);
      poly(ctx, [[8, -10], [6, -17], [13, -10]]);
      inked(ctx, '#fff0b0', 1.4);
      circle(ctx, 12.5, -5.5, 1.8);
      inked(ctx, INK, 0);
      break;
    }
    case 'cracker':
      ctx.rotate(t * 14 + p.id);
      rr(ctx, -6, -3.6, 12, 7.2, 2);
      inked(ctx, ['#e4525c', '#4a8ff0', '#8a5cf0'][p.id % 3], 1.8);
      star(ctx, 9, 0, 4.5 + Math.sin(t * 44 + p.id) * 1.6, 5);
      inked(ctx, '#ffe36e', 0);
      break;
    case 'ashbird':
    case 'phoenix': {
      ctx.rotate(a);
      if (p.vx < 0) ctx.scale(1, -1);
      const beat = Math.sin(t * 20) * 6;
      ctx.save();
      ctx.rotate(-Math.PI / 2);
      flame(ctx, 0, 4, -34, t, p.id);
      ctx.restore();
      for (const flip of [-1, 1]) {
        poly(ctx, [[2, flip * 2], [-9, flip * (15 + beat)], [-12, flip * 4]]);
        inked(ctx, '#ff7a2f', 1.8);
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
      inked(ctx, '#ffb13d', 2, '#a3360b');
      poly(ctx, [[9, -3], [17, 0], [9, 3]]);
      inked(ctx, '#ffd23f', 1.6);
      circle(ctx, 6, -2.4, 1.6);
      inked(ctx, INK, 0);
      break;
    }
    case 'arrow':
      ctx.rotate(a);
      for (const [width, color] of [[6, INK], [2.8, '#d6a970']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-15, 0);
        ctx.lineTo(9, 0);
        ctx.stroke();
      }
      for (const flip of [-1, 1]) {
        poly(ctx, [[-10, 0], [-17, flip * 6.5], [-22, flip * 6], [-16, 0]]);
        inked(ctx, '#2bb0a6', 1.8);
      }
      poly(ctx, [[7, -6], [19, 0], [7, 6]]);
      inked(ctx, '#d7dfea', 2.2);
      break;
    case 'boomerang':
      ctx.rotate(t * 17);
      for (const [width, color] of [[9.5, INK], [6, '#e8603c']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-11, 8);
        ctx.quadraticCurveTo(-2, -12, 1, -10);
        ctx.quadraticCurveTo(5, -10, 12, 7);
        ctx.stroke();
      }
      break;
    case 'hopper':
      ctx.rotate(t * 9);
      poly(ctx, [[-7, -7], [7, -7], [0, 13]]);
      inked(ctx, '#ff8a2f', 2.4);
      for (const x of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.ellipse(x, -12, 2.4, 6, x / 9, 0, Math.PI * 2);
        inked(ctx, '#4fae54', 1.4);
      }
      star(ctx, 0, -18, 4 + Math.sin(t * 40) * 1.5, 6);
      inked(ctx, '#ffe36e', 0);
      break;
    case 'rocket':
      ctx.rotate(a);
      // A long flame while the fuse burns, a splutter once it is out.
      ctx.save();
      ctx.rotate(-Math.PI / 2);
      flame(ctx, 0, -9, p.age < p.fuel ? 30 : 11, t, p.id);
      ctx.restore();
      rr(ctx, -10, -5.5, 19, 11, 2.4);
      inked(ctx, '#e4525c', 2.2);
      ctx.fillStyle = '#ffe36e';
      ctx.fillRect(-3, -5.2, 5, 10.4);
      poly(ctx, [[8, -7], [18, 0], [8, 7]]);
      inked(ctx, '#4a8ff0', 2);
      break;
    case 'puffer':
      ctx.rotate(Math.sin(t * 3 + p.id) * 0.3);
      for (let i = 0; i < 10; i++) {
        const q = (i / 10) * Math.PI * 2;
        poly(ctx, [[Math.cos(q - 0.2) * 9, Math.sin(q - 0.2) * 9], [Math.cos(q) * 15, Math.sin(q) * 15], [Math.cos(q + 0.2) * 9, Math.sin(q + 0.2) * 9]]);
        inked(ctx, '#f0b93a', 1.4);
      }
      circle(ctx, 0, 0, 10.5);
      inked(ctx, '#ffd65a', 2.4);
      circle(ctx, 3.4, -2.4, 1.8);
      inked(ctx, INK, 0);
      circle(ctx, -3.4, -2.4, 1.8);
      inked(ctx, INK, 0);
      break;
    case 'spike':
      ctx.rotate(a);
      poly(ctx, [[-9, -3.4], [10, 0], [-9, 3.4]]);
      inked(ctx, '#f0b93a', 1.8);
      break;
    case 'acorn':
      ctx.rotate(t * 7);
      acornShape(ctx);
      break;
    case 'reel':
      // The chain runs up and away from it as it comes.
      for (let i = 1; i <= 6; i++) {
        ctx.beginPath();
        ctx.ellipse(0, -14 - i * 9, i % 2 ? 2.6 : 4.4, 5.4, 0, 0, Math.PI * 2);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.4;
        ctx.stroke();
        ctx.strokeStyle = '#c3ccd8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    // falls through
    case 'anchor':
      ctx.rotate(a - Math.PI / 2);
      anchorShape(ctx);
      break;
    case 'bats': {
      const beat = Math.sin(t * 24 + p.id * 2) * 5;
      if (p.vx < 0) ctx.scale(-1, 1);
      for (const s of [-1, 1]) {
        poly(ctx, [[s * 3, -1], [s * 14, -8 + beat], [s * 11, -1 + beat * 0.5], [s * 8, 3], [s * 3, 3]]);
        inked(ctx, '#5b4690', 1.8);
      }
      circle(ctx, 0, 0, 5.6);
      inked(ctx, '#7c66b0', 2);
      for (const x of [-2, 2.4]) {
        circle(ctx, x, -1, 1.3);
        inked(ctx, '#ff6a8a', 0);
      }
      break;
    }
    case 'worm':
      ctx.rotate(a);
      for (const [x, r] of [[-13, 5], [-7, 6.5], [1, 8]]) {
        circle(ctx, x, Math.sin(t * 20 + x) * 1.6, r);
        inked(ctx, '#eba9a2', 2.2);
      }
      circle(ctx, 4, -2.6, 2);
      inked(ctx, INK, 0);
      break;
    case 'phantom': {
      // Here, then nearly gone, then there: it fades out around each of its skips.
      const beat = (p.age / 0.24) % 1;
      ctx.globalAlpha *= 0.2 + 0.8 * Math.min(1, Math.min(beat, 1 - beat) * 4);
      ctx.rotate(a);
      glow(ctx, 22, 'rgba(160,255,220,0.65)', 'rgba(160,255,220,0)');
      const w = Math.sin(t * 14) * 3;
      ctx.beginPath();
      ctx.arc(2, 0, 9, -Math.PI / 2, Math.PI / 2);
      ctx.quadraticCurveTo(-6, 9, -17, 5 + w);
      ctx.quadraticCurveTo(-10, 0, -17, -5 + w);
      ctx.quadraticCurveTo(-6, -9, 2, -9);
      inked(ctx, '#e4f8ff', 2);
      for (const y of [-3, 3]) {
        circle(ctx, 4.6, y, 1.6);
        inked(ctx, INK, 0);
      }
      break;
    }
    case 'chain': {
      // A young eel, wriggling head first, crackling as it goes.
      glow(ctx, 22, 'rgba(255,246,168,0.6)', 'rgba(80,200,230,0)');
      ctx.rotate(a);
      const spine = Array.from({ length: 7 }, (_, i) => [10 - i * 5, Math.sin(t * 24 - i * 1.1) * (1 + i * 0.8)]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [width, color] of [[10, INK], [6.4, '#3fb7b0']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        spine.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
      circle(ctx, 10, spine[0][1], 6);
      inked(ctx, '#7fe0d2', 2);
      circle(ctx, 12, spine[0][1] - 2, 1.6);
      inked(ctx, INK, 0);
      ctx.strokeStyle = '#fff6a8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const [x, y] = spine[1 + i * 2];
        const side = i % 2 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(x, y + side * 5);
        ctx.lineTo(x - 3, y + side * (9 + Math.sin(t * 31 + i) * 2));
        ctx.lineTo(x + 2, y + side * (10 + Math.cos(t * 27 + i) * 2));
        ctx.lineTo(x - 1, y + side * 15);
        ctx.stroke();
      }
      break;
    }
    case 'soap':
    case 'bubble': {
      const wobble = 1 + Math.sin(t * 11) * 0.07;
      ctx.scale(wobble, 2 - wobble);
      circle(ctx, 0, 0, 13);
      inked(ctx, 'rgba(180,230,255,0.45)', 2, 'rgba(255,255,255,0.95)');
      // A little turtle shell rides inside it.
      ctx.beginPath();
      ctx.ellipse(0, 3, 7.4, 5.6, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      inked(ctx, '#5a9e4b', 1.6);
      ctx.beginPath();
      ctx.moveTo(-3.6, 3);
      ctx.lineTo(-1.8, -2);
      ctx.moveTo(3.6, 3);
      ctx.lineTo(1.8, -2);
      ctx.strokeStyle = '#2f5e28';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      circle(ctx, -4.4, -4.4, 3);
      inked(ctx, '#ffffff', 0);
      break;
    }
    case 'saw':
      // Spins on the ground it covers, and faster still while it cuts.
      ctx.rotate(p.climb ? t * 26 : p.rolling ? p.x / 8 : t * 15);
      star(ctx, 0, 0, 13, 11, 0.72);
      inked(ctx, '#d9e0ea', 2.2);
      circle(ctx, 0, 0, 4.4);
      inked(ctx, '#e0643c', 1.8);
      break;
    case 'spore':
      ctx.rotate(Math.sin(t * 6) * 0.3);
      rr(ctx, -4, -1, 8, 11, 3);
      inked(ctx, '#f4e6cc', 1.8);
      ctx.beginPath();
      ctx.ellipse(0, -1, 11, 9, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      inked(ctx, '#9556c9', 2.2);
      for (const [x, y] of [[-4, -5], [3, -6.4]]) {
        circle(ctx, x, y, 1.8);
        inked(ctx, '#f8ecff', 0);
      }
      break;
    case 'comet':
      glow(ctx, 24, 'rgba(255,230,160,0.9)', 'rgba(255,140,60,0)');
      // Riding level over the top, it spreads an owl's wings.
      if (p.stoop === 2) {
        for (const side of [-1, 1]) {
          poly(ctx, [[side * 5, -2], [side * 17, -11], [side * 27, -7], [side * 22, -3], [side * 25, 1], [side * 17, 1], [side * 19, 6], [side * 7, 5]]);
          inked(ctx, '#c9b99a', 1.8);
        }
      }
      ctx.rotate(t * 10);
      star(ctx, 0, 0, 11, 4, 0.3);
      inked(ctx, '#fff6d0', 1.6, '#b3541e');
      break;
    case 'vortex': {
      // A jelly of the void: a dark bell that squeezes with each pulse, trailing its arms.
      const squeeze = Math.abs(Math.sin((p.age || t) * 6.5));
      glow(ctx, 26, 'rgba(190,150,255,0.9)', 'rgba(120,70,220,0)');
      ctx.strokeStyle = '#d9c4ff';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 3.6, 3);
        ctx.quadraticCurveTo(i * 6 + Math.sin(t * 9 + i) * 4, 12 + squeeze * 3, i * 4, 20 + squeeze * 5);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, 3, 13 - squeeze * 3, 11 + squeeze * 3, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      inked(ctx, '#2a1650', 2.4, '#d9c4ff');
      for (const x of [-4, 4]) {
        circle(ctx, x, -2, 1.9);
        inked(ctx, '#f2e9ff', 0);
      }
      break;
    }
    case 'meteor':
      ctx.rotate(a + Math.PI / 2);
      flame(ctx, 0, 10, -46, t, p.id);
      poly(ctx, [[-12, -4], [-3, -13], [10, -8], [13, 5], [2, 13], [-10, 8]]);
      inked(ctx, '#7a4a3c', 2.6);
      break;
    default:
      circle(ctx, 0, 0, 9);
      inked(ctx, '#3b3f4c', 2.6);
      circle(ctx, -3, -3, 2.6);
      inked(ctx, 'rgba(255,255,255,0.55)', 0);
  }
  ctx.restore();
}

export const TRAIL_COLORS = {
  ball: 'rgba(220,220,230,0.55)', pixie: 'rgba(255,180,230,0.75)', arrow: 'rgba(255,230,195,0.6)', quill: 'rgba(240,222,196,0.55)',
  mortar: 'rgba(200,180,140,0.55)', bomb: 'rgba(90,90,100,0.5)', drill: 'rgba(230,160,80,0.5)',
  acid: 'rgba(150,230,60,0.65)', bloom: 'rgba(130,230,130,0.7)', fire: 'rgba(255,140,40,0.75)',
  frost: 'rgba(180,235,255,0.75)', gust: 'rgba(255,255,255,0.55)', egg: 'rgba(130,230,200,0.6)',
  storm: 'rgba(170,150,255,0.75)', meteor: 'rgba(255,120,40,0.7)',
  roller: 'rgba(255,255,255,0.85)', hive: 'rgba(255,205,80,0.6)', pinball: 'rgba(255,232,150,0.85)',
  ricochet: 'rgba(210,170,255,0.9)', drake: 'rgba(130,230,200,0.5)', ember: 'rgba(255,140,40,0.75)',
  cracker: 'rgba(255,230,120,0.7)', ashbird: 'rgba(255,170,40,0.9)',
  star: 'rgba(255,220,140,0.8)', phoenix: 'rgba(255,120,30,0.8)',
  wreck: 'rgba(200,200,215,0.5)', bottle: 'rgba(140,235,215,0.6)', jar: 'rgba(230,140,110,0.55)',
  cannonball: 'rgba(160,250,230,0.75)', lantern: 'rgba(255,220,110,0.8)', keg: 'rgba(150,130,110,0.5)', bore: 'rgba(230,160,80,0.55)',
  boomerang: 'rgba(255,170,120,0.6)', hopper: 'rgba(255,150,60,0.6)', rocket: 'rgba(255,190,90,0.8)',
  puffer: 'rgba(160,220,255,0.55)', spike: 'rgba(255,220,120,0.5)', acorn: 'rgba(200,150,90,0.55)',
  anchor: 'rgba(190,205,225,0.55)', bats: 'rgba(150,100,200,0.55)', worm: 'rgba(200,150,120,0.5)',
  phantom: 'rgba(160,255,220,0.55)', chain: 'rgba(255,246,168,0.8)', bubble: 'rgba(200,240,255,0.6)',
  saw: 'rgba(220,230,240,0.5)', spore: 'rgba(180,230,110,0.65)', comet: 'rgba(255,220,150,0.85)',
  vortex: 'rgba(170,110,255,0.8)',
  siegebolt: 'rgba(255,233,176,0.8)', bombard: 'rgba(90,85,100,0.6)',
  frostball: 'rgba(215,244,255,0.9)', interceptor: 'rgba(255,150,130,0.7)',
};

export { shade };
