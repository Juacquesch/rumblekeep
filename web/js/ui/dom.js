// Tiny DOM helpers. Text always goes in as text nodes, never as HTML.
import { drawHero } from '../render/heroart.js';
import { CHEST_TYPES } from '../core/chests.js';
import { HERO_BY_ID, RARITIES } from '../core/data/heroes.js';
import { CURRENCY_NAMES, CURRENCIES } from '../core/economy.js';
import { BANNER_BY_ID, PAINT_BY_ID } from '../core/data/cosmetics.js';
import { icon } from './icons.js';

export { icon };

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

export const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)));

/** A price with red figures for whatever the player cannot cover. */
export function priceTag(cost, wallet, cards) {
  const parts = CURRENCIES.filter((k) => cost[k]).map((k) => h(
    'span',
    { class: `amt${wallet && wallet[k] < cost[k] ? ' short' : ''}`, title: CURRENCY_NAMES[k] },
    icon(k, 19), fmt(cost[k]),
  ));
  if (cost.cards) {
    parts.unshift(h('span', { class: `amt${cards < cost.cards ? ' short' : ''}`, title: 'Hero cards' }, icon('card', 19), `${cost.cards}`));
  }
  return h('span', { class: 'price' }, parts);
}

export function chestCanvas(type, size = 72, open = 0) {
  const c = h('canvas', { width: size * 2, height: size * 2, style: `width:${size}px;height:${size}px` });
  const ctx = c.getContext('2d');
  ctx.scale(size / 50, size / 50);
  const color = CHEST_TYPES[type].color;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1a1233';
  ctx.lineJoin = 'round';
  const box = (x, y, w, h2, r, fill, shine = true) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h2, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (shine) {
      const g = ctx.createLinearGradient(0, y, 0, y + h2);
      g.addColorStop(0, 'rgba(255,255,255,0.32)');
      g.addColorStop(0.45, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.stroke();
  };
  if (open) {
    const g = ctx.createRadialGradient(50, 45, 4, 50, 45, 50);
    g.addColorStop(0, 'rgba(255,244,170,1)');
    g.addColorStop(1, 'rgba(255,244,170,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 100, 90);
  }
  // A soft shadow so the chest sits on something.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(50, 87, 38, 6, 0, 0, 7);
  ctx.fill();
  box(16, 46, 68, 38, 6, color);
  ctx.save();
  if (open) {
    ctx.translate(16, 46);
    ctx.rotate(-0.55);
    ctx.translate(-16, -46);
  }
  ctx.beginPath();
  ctx.moveTo(16, 47);
  ctx.quadraticCurveTo(18, 20, 50, 20);
  ctx.quadraticCurveTo(82, 20, 84, 47);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fill();
  ctx.stroke();
  box(28, 22, 8, 25, 2, '#6d6a8c');
  box(64, 22, 8, 25, 2, '#6d6a8c');
  ctx.restore();
  box(28, 46, 8, 38, 2, '#6d6a8c');
  box(64, 46, 8, 38, 2, '#6d6a8c');
  box(14, 44, 72, 7, 3, '#8a87ab');
  box(42, 42, 16, 19, 4, '#ffd23f');
  ctx.beginPath();
  ctx.arc(50, 50, 2.8, 0, 7);
  ctx.fillStyle = '#1a1233';
  ctx.fill();
  ctx.fillRect(48.8, 50, 2.4, 6);
  return c;
}

export function heroPortrait(type, size = 76, locked = false) {
  const c = h('canvas', { width: size * 2, height: size * 2, class: 'portrait', style: `width:${size}px;height:${size}px` });
  const ctx = c.getContext('2d');
  ctx.scale(size / 32, size / 32);
  const def = HERO_BY_ID[type];
  const color = RARITIES[def.rarity].color;
  const g = ctx.createRadialGradient(32, 22, 4, 32, 34, 44);
  g.addColorStop(0, locked ? '#77729c' : '#fff3d2');
  g.addColorStop(0.55, locked ? '#4a4670' : color);
  g.addColorStop(1, '#2a2460');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(31, 59, 19, 4.5, 0, 0, 7);
  ctx.fill();
  if (locked) ctx.filter = 'brightness(0.22)';
  drawHero(ctx, type, 31, 59, { scale: 1.25 });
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
  if (reward.hero) {
    const def = HERO_BY_ID[reward.hero];
    out.unshift(h('span', { class: 'chip rare champion', style: `border-color:${RARITIES[def.rarity].color}` }, heroPortrait(def.id, 30), `${def.name} joins you`));
  }
  out.push(...cardsChips(reward.cards));
  if (reward.paint) out.push(h('span', { class: 'chip rare' }, `Castle paint: ${PAINT_BY_ID[reward.paint].name}`));
  if (reward.banner) out.push(h('span', { class: 'chip rare' }, `Banner: ${BANNER_BY_ID[reward.banner].name}`));
  if (reward.title) out.push(h('span', { class: 'chip rare' }, `Title: ${reward.title}`));
  return out;
}

/** Counts a number up in place, for rewards. */
export function countUp(el, to, ms = 700, delay = 0) {
  el.textContent = '0';
  const begin = performance.now() + delay;
  const step = (now) => {
    const k = Math.max(0, Math.min(1, (now - begin) / ms));
    el.textContent = fmt(Math.round(to * (1 - (1 - k) ** 3)));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // If frames are not being drawn, still end on the right figure.
  setTimeout(() => { el.textContent = fmt(to); }, delay + ms + 80);
  return el;
}

/** Big reward tiles, one per thing, popping in one after another. */
export function prizes(reward, { start = 0, gap = 0.1 } = {}) {
  if (!reward) return [];
  const list = [];
  const tile = (art, value, name, rare) => {
    const delay = start + list.length * gap;
    const figure = typeof value === 'number' ? countUp(h('b', null), value, 700, delay * 1000) : h('b', null, value);
    list.push(h('div', { class: `prize${rare ? ' rare' : ''}`, style: `animation-delay:${delay}s` }, art, figure, h('small', null, name)));
  };
  if (reward.hero) tile(heroPortrait(reward.hero, 44), 'New', `${HERO_BY_ID[reward.hero].name} joins you`, true);
  for (const k of CURRENCIES) if (reward[k]) tile(icon(k, 40), reward[k], CURRENCY_NAMES[k], k === 'diamonds');
  for (const [type, n] of Object.entries(reward.chests || {})) tile(chestCanvas(type, 52), `×${n}`, CHEST_TYPES[type].name, true);
  // Rarest first, so the good news is on top of a big haul.
  const worth = (id) => RARITIES[HERO_BY_ID[id].rarity].unlockCards;
  for (const [id, n] of Object.entries(reward.cards || {}).sort((a, b) => worth(b[0]) - worth(a[0]))) tile(heroPortrait(id, 44), `×${n}`, `${HERO_BY_ID[id].name} cards`, HERO_BY_ID[id].rarity !== 'common');
  if (reward.paint) tile(icon('castle', 40), 'New', `${PAINT_BY_ID[reward.paint].name} paint`, true);
  if (reward.banner) tile(icon('banner', 40), 'New', `${BANNER_BY_ID[reward.banner].name} banner`, true);
  if (reward.title) tile(icon('star', 40), 'New', `“${reward.title}” title`, true);
  return list;
}

export const bar = (fraction, label, cls = '') => h(
  'div', { class: `bar ${cls}` },
  h('div', { class: 'fill', style: `width:${Math.max(0, Math.min(1, fraction)) * 100}%` }),
  h('span', null, label || ''),
);
