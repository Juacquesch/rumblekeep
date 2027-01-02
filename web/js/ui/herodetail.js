// Everything about one hero: what they do, how strong they are and how they train.
import { h, heroPortrait, priceTag, bar, icon } from './dom.js';
import { buy } from './app.js';
import { HERO_BY_ID, RARITIES, MAX_HERO_LEVEL, CARDS_PER_LEVEL, heroPower, heroToughness, RATING_LEVEL } from '../core/data/heroes.js';
import { CHAR_HP, DT } from '../core/config.js';
import { flightOf, fly, touchGround, rollStep } from '../core/flight.js';
import { TERRAIN_COLS } from '../core/terrain.js';
import { priceOf, trainHero } from '../core/progression.js';
import { heroTags } from './herolist.js';
import { openRange } from './practice.js';

/** How the shot flies at three quarters power, with the part you get to see drawn solid. */
function flight(shot) {
  const c = h('canvas', { width: 600, height: 184, class: 'arc-view', title: 'Flight path. The solid part is your aim line.' });
  const ctx = c.getContext('2d');
  // Flown by the same rules as in battle, over flat ground, so that a boomerang comes back,
  // a keg bounces and a snowball rolls on.
  const flat = { gravityMult: 1, wind: 0, h: new Array(TERRAIN_COLS).fill(0) };
  const p = flightOf(shot, 0, 0, -Math.PI / 4, shot.speed * 0.75);
  const points = [];
  while (p.age < (shot.gravity ? 4 : 0.5)) {
    if (p.rolling) {
      p.age += DT;
      if (!rollStep(flat.h, p)) break;
    } else {
      fly(flat, p);
      if (p.lit && p.fuse <= 0) break;
      if (p.y > 0 && p.vy > 0) {
        if (!touchGround(flat, p) || p.burrow) break;
        if (p.rolling) p.reach = 420;
      }
    }
    points.push({ x: p.x, y: p.y, t: p.age });
    // Some get no further than the top of their arc before doing something else.
    if ((shot.kind === 'egg' || shot.kind === 'lantern') && p.vy >= 0) break;
  }
  const top = points[points.length - 1];
  const later = (i, x, y) => points.push({ x, y, t: top.t + i / 60 });
  // The hatchling flies level, the lantern sweeps to and fro, the worm tunnels on.
  if (shot.kind === 'egg') for (let i = 1; i <= 60; i++) later(i, top.x + i * 11, top.y - Math.min(40, i * 3));
  if (shot.kind === 'lantern') for (let i = 1; i <= 90; i++) later(i, top.x + Math.sin(i / 11) * 120, top.y);
  if (shot.kind === 'worm') for (let i = 1; i <= 40; i++) later(i, top.x + i * 9, 6);
  const xs = points.map((q) => q.x);
  const left = Math.min(0, ...xs);
  const wide = Math.max(1, ...xs) - left;
  const tall = Math.max(1, -Math.min(...points.map((q) => q.y)));
  const scale = Math.min(540 / wide, 140 / tall);
  const at = (q) => [30 + (q.x - left) * scale, 164 + q.y * scale];
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(14, 168, 572, 4);
  // A looping path needs its dots closer together to be followed.
  const dots = shot.loop ? 74 : 34;
  for (let i = 1; i <= dots; i++) {
    const q = points[Math.round((points.length - 1) * (i / dots))];
    const [x, y] = at(q);
    const seen = q.t <= shot.preview;
    ctx.beginPath();
    ctx.arc(x, y, (seen ? 7 : 4) * (dots > 34 ? 0.72 : 1), 0, Math.PI * 2);
    ctx.fillStyle = seen ? '#ffe063' : 'rgba(255,255,255,0.35)';
    ctx.fill();
  }
  // Where a lantern is told to, it burns straight down.
  if (shot.kind === 'lantern') {
    const [x, y] = at(points[points.length - 1]);
    ctx.fillStyle = 'rgba(255,212,90,0.75)';
    ctx.fillRect(x - 5, y, 10, Math.max(0, 168 - y));
  }
  ctx.beginPath();
  ctx.arc(...at({ x: 0, y: 0 }), 11, 0, Math.PI * 2);
  ctx.fillStyle = '#4aa8ff';
  ctx.fill();
  return c;
}

function statline(name, now, next, max, text) {
  const up = next !== undefined && next > now;
  return h('div', { class: 'statline' },
    h('span', null, name),
    h('div', { class: 'meter' },
      up ? h('i', { class: 'next', style: `width:${Math.min(100, (next / max) * 100)}%` }) : null,
      h('i', { style: `width:${Math.min(100, (now / max) * 100)}%` })),
    h('b', null, text ?? String(now), up ? h('em', null, `+${next - now}`) : null));
}

/**
 * Bringing this hero along or leaving them.
 * keep: { crew, limit, add(id), remove(id), swap(id, out) }
 */
function keepRow(id, { crew, limit, add, remove, swap }) {
  if (crew.some((m) => m.type === id)) {
    const alone = crew.length < 2;
    return h('button', { class: 'btn plain', disabled: alone, title: alone ? 'A keep needs one hero' : null, onclick: () => remove(id) }, 'Take out of the keep');
  }
  if (crew.length < limit) return h('button', { class: 'btn gold', onclick: () => add(id) }, 'Add to the keep');
  return h('div', { class: 'swap-box' },
    h('small', null, `Your keep is full. Bring ${HERO_BY_ID[id].name} instead of:`),
    h('div', { class: 'swaps' }, crew.map((m) => h('button', {
      class: 'swap',
      title: `${HERO_BY_ID[m.type].name} stays at home`,
      onclick: () => swap(id, m.type),
    }, heroPortrait(m.type, 36), h('span', null, HERO_BY_ID[m.type].name)))));
}

/** The inside of the detail panel. train: whether levels can be bought from here. */
export function heroDetail(p, id, { keep, train = true } = {}) {
  const def = HERO_BY_ID[id];
  const hero = p.heroes[id];
  const rarity = RARITIES[def.rarity];
  const cards = p.cards[id] || 0;
  const level = hero.level;
  const s = def.shot;
  const more = train && level < MAX_HERO_LEVEL ? level + 1 : level;
  const hp = (l) => Math.round(CHAR_HP * heroToughness(l));
  // What a good shot does, fire and acid and bounces included.
  const [walls, hurt] = def.rating.map((at) => (l) => Math.round(at * (heroPower(l) / heroPower(RATING_LEVEL))));
  const price = train && hero.unlocked && level < MAX_HERO_LEVEL ? priceOf.hero(p, id) : null;
  const ready = price && cards >= price.cards && p.wallet.coins >= price.coins;
  return [
    h('div', { class: 'pedestal', style: `--halo:${rarity.color}` }, heroPortrait(id, 116, !hero.unlocked)),
    h('h2', null, `${def.name} the ${def.title}`),
    h('div', { class: 'row centred' },
      h('span', { class: 'chip', style: `border-color:${rarity.color};padding-left:11px` }, h('span', { class: 'rarity', style: `color:${rarity.color}` }, rarity.name)),
      hero.unlocked ? h('span', { class: 'chip', style: 'padding-left:11px' }, `Level ${level}`) : null),
    h('div', { class: 'tags big' }, heroTags(def)),
    hero.unlocked && keep ? keepRow(id, keep) : null,
    h('p', { class: 'hint center', style: 'margin:0' }, def.desc),
    h('p', { class: 'pick' }, h('b', null, `Why ${def.name}?`), def.pick),
    statline('Health', hp(level), hp(more), 260),
    statline('Wall damage', walls(level), walls(more), 380),
    statline('Hero damage', hurt(level), hurt(more), 160),
    s.repair ? statline('Repair', Math.round(s.repair * heroPower(level)), Math.round(s.repair * heroPower(more)), 160) : null,
    s.heal ? statline('Healing', Math.round(s.heal * heroPower(level)), Math.round(s.heal * heroPower(more)), 160) : null,
    s.shield ? statline('Shield', Math.round(s.shield * heroPower(level)), Math.round(s.shield * heroPower(more)), 160) : null,
    statline('Aim line', Math.round(s.preview * 100), undefined, 70, s.preview > 0.45 ? 'Long' : s.preview > 0.3 ? 'Medium' : 'Short'),
    flight(s),
    // Even a creature you have not recruited yet can be tried out first.
    h('button', { class: 'btn', onclick: () => openRange(id) }, icon('swords', 22), 'Test character'),
    !hero.unlocked ? [
      bar(cards / rarity.unlockCards, `${cards} / ${rarity.unlockCards} cards to recruit`),
      h('p', { class: 'hint center' }, 'Cards come from chests, battles, quests and the season pass.'),
    ] : price ? [
      bar(cards / price.cards, `${cards} / ${price.cards} cards`, cards >= price.cards ? 'ready' : ''),
      h('button', {
        class: `btn buy${ready ? ' glow' : ' poor'}`,
        onclick: () => buy((q) => trainHero(q, id), `${def.name} is now level ${level + 1}!`),
      }, h('span', null, `Train to level ${level + 1}`), priceTag(price, p.wallet, cards)),
    ] : level >= MAX_HERO_LEVEL ? h('p', { class: 'maxed', style: 'justify-content:center' }, icon('star', 24), 'A true master') : null,
  ];
}

/** Whether a hero's next level is paid for and waiting. */
export function trainable(p, def) {
  const hero = p.heroes[def.id];
  if (!hero.unlocked || hero.level >= MAX_HERO_LEVEL) return false;
  return (p.cards[def.id] || 0) >= CARDS_PER_LEVEL[hero.level - 1] && p.wallet.coins >= priceOf.hero(p, def.id).coins;
}
