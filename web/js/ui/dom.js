// Tiny DOM helpers. Text always goes in as text nodes, never as HTML.
import { drawHero } from '../render/heroart.js';
import { CHEST_TYPES } from '../core/chests.js';
import { HERO_BY_ID, RARITIES } from '../core/data/heroes.js';
import { CURRENCY_NAMES, CURRENCIES } from '../core/economy.js';
import { BANNER_BY_ID, PAINT_BY_ID } from '../core/data/cosmetics.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') el.style.cssText = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const clear = (el) => el.replaceChildren();

// Fixed artwork only; nothing from a save or a friend ever goes through here.
const ICONS = {
  coins: '<circle cx="12" cy="12" r="10" fill="#ffd23f" stroke="#241a2e" stroke-width="2"/><circle cx="12" cy="12" r="6" fill="none" stroke="#b7791f" stroke-width="1.6"/><path d="M14.5 9.8a3.4 3.4 0 1 0 .3 4.2h-2.6" fill="none" stroke="#8a5a12" stroke-width="1.8" stroke-linecap="round"/>',
  wood: '<g transform="rotate(-25 12 12)"><rect x="3" y="7" width="16" height="10" rx="3" fill="#a9713f" stroke="#241a2e" stroke-width="2"/><ellipse cx="18.5" cy="12" rx="3.2" ry="5" fill="#e3b97f" stroke="#241a2e" stroke-width="2"/><ellipse cx="18.5" cy="12" rx="1.2" ry="2" fill="none" stroke="#8a5a34" stroke-width="1.2"/></g>',
  stone: '<path d="M4 17 6 9l6-5 7 4 2 8-5 4H8z" fill="#9aa5b5" stroke="#241a2e" stroke-width="2" stroke-linejoin="round"/><path d="m8 10 4-2 4 3-2 4" fill="none" stroke="#dfe6f2" stroke-width="1.6"/>',
  diamonds: '<path d="M7 4h10l5 6-10 11L2 10z" fill="#5ee3ff" stroke="#241a2e" stroke-width="2" stroke-linejoin="round"/><path d="M2 10h20M9 4l-2 6 5 11 5-11-2-6" fill="none" stroke="#1b7fa8" stroke-width="1.3"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2.5" fill="#fff4d6" stroke="#241a2e" stroke-width="2"/><circle cx="12" cy="10" r="3.4" fill="#c26bff"/><path d="M7.500 18c.6-3 2.2-4.400 4.5-4.400s3.900 1.400 4.500 4.400z" fill="#c26bff"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="#ffd23f" stroke="#241a2e" stroke-width="2"/><path d="M7 6H3c0 4 2 5 4.500 5M17 6h4c0 4-2 5-4.500 5" fill="none" stroke="#241a2e" stroke-width="2"/><path d="M10 14h4v4h3v3H7v-3h3z" fill="#e9a826" stroke="#241a2e" stroke-width="2"/>',
  wheel: '<circle cx="12" cy="12" r="9" fill="#a9713f" stroke="#241a2e" stroke-width="2"/><path d="M12 3v18M3 12h18M5.600 5.600l12.8 12.8M18.4 5.600 5.600 18.4" stroke="#5b3b22" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="#ffd23f" stroke="#241a2e" stroke-width="1.5"/>',
};

export function icon(name, size = 20) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('width', size);
  el.setAttribute('height', size);
  el.setAttribute('class', 'icon');
  el.innerHTML = ICONS[name] || '';
  return el;
}

export const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)));

/** A price with red figures for whatever the player cannot cover. */
export function priceTag(cost, wallet, cards) {
  const parts = CURRENCIES.filter((k) => cost[k]).map((k) => h(
    'span',
    { class: `amt${wallet && wallet[k] < cost[k] ? ' short' : ''}`, title: CURRENCY_NAMES[k] },
    icon(k, 18), fmt(cost[k]),
  ));
  if (cost.cards) {
    parts.unshift(h('span', { class: `amt${cards < cost.cards ? ' short' : ''}`, title: 'Hero cards' }, icon('card', 18), `${cost.cards}`));
  }
  return h('span', { class: 'price' }, parts);
}

export function chestCanvas(type, size = 72, open = 0) {
  const c = h('canvas', { width: size * 2, height: size * 2, style: `width:${size}px;height:${size}px` });
  const ctx = c.getContext('2d');
  ctx.scale(size / 50, size / 50);
  const color = CHEST_TYPES[type].color;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#241a2e';
  ctx.lineJoin = 'round';
  const box = (x, y, w, h2, r, fill) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h2, r);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  if (open) {
    const g = ctx.createRadialGradient(50, 45, 4, 50, 45, 48);
    g.addColorStop(0, 'rgba(255,240,150,0.95)');
    g.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 100, 80);
  }
  box(16, 46, 68, 38, 6, color);
  ctx.save();
  if (open) {
    ctx.translate(16, 46);
    ctx.rotate(-0.55);
    ctx.translate(-16, -46);
  }
  ctx.beginPath();
  ctx.moveTo(16, 47);
  ctx.quadraticCurveTo(18, 22, 50, 22);
  ctx.quadraticCurveTo(82, 22, 84, 47);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fill();
  ctx.stroke();
  box(28, 24, 8, 23, 2, '#6d5a4a');
  box(64, 24, 8, 23, 2, '#6d5a4a');
  ctx.restore();
  box(28, 46, 8, 38, 2, '#6d5a4a');
  box(64, 46, 8, 38, 2, '#6d5a4a');
  box(43, 43, 14, 17, 3, '#ffd23f');
  ctx.beginPath();
  ctx.arc(50, 50, 2.6, 0, 7);
  ctx.fillStyle = '#241a2e';
  ctx.fill();
  return c;
}

export function heroPortrait(type, size = 76, locked = false) {
  const c = h('canvas', { width: size * 2, height: size * 2, class: 'portrait', style: `width:${size}px;height:${size}px` });
  const ctx = c.getContext('2d');
  ctx.scale(size / 32, size / 32);
  const def = HERO_BY_ID[type];
  const color = RARITIES[def.rarity].color;
  const g = ctx.createRadialGradient(32, 24, 4, 32, 32, 40);
  g.addColorStop(0, '#fff6dd');
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  if (locked) ctx.filter = 'brightness(0.25)';
  drawHero(ctx, type, 29, 59, { scale: 1 });
  return c;
}

export function cardsChips(cards) {
  return Object.entries(cards || {}).map(([id, n]) => h(
    'span', { class: 'chip', style: `border-color:${RARITIES[HERO_BY_ID[id].rarity].color}` },
    heroPortrait(id, 30), `${n}× ${HERO_BY_ID[id].name}`,
  ));
}

export function rewardChips(reward) {
  if (!reward) return [];
  const out = CURRENCIES.filter((k) => reward[k]).map((k) => h('span', { class: 'chip', title: CURRENCY_NAMES[k] }, icon(k, 20), fmt(reward[k])));
  for (const [type, n] of Object.entries(reward.chests || {})) {
    out.push(h('span', { class: 'chip' }, chestCanvas(type, 28), `${n > 1 ? `${n}× ` : ''}${CHEST_TYPES[type].name}`));
  }
  out.push(...cardsChips(reward.cards));
  if (reward.paint) out.push(h('span', { class: 'chip rare' }, `Castle paint: ${PAINT_BY_ID[reward.paint].name}`));
  if (reward.banner) out.push(h('span', { class: 'chip rare' }, `Banner: ${BANNER_BY_ID[reward.banner].name}`));
  if (reward.title) out.push(h('span', { class: 'chip rare' }, `Title: ${reward.title}`));
  return out;
}

export const bar = (fraction, label, cls = '') => h(
  'div', { class: `bar ${cls}` },
  h('div', { class: 'fill', style: `width:${Math.max(0, Math.min(1, fraction)) * 100}%` }),
  h('span', null, label || ''),
);
