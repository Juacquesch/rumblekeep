// The heroes: who you have, how their shot flies, and training them with cards.
import { h, heroPortrait, priceTag, bar, icon } from '../dom.js';
import { app, register, header, rerender, buy, save, toast } from '../app.js';
import {
  HEROES, HERO_BY_ID, RARITIES, MAX_HERO_LEVEL, CARDS_PER_LEVEL, heroPower, heroToughness,
} from '../../core/data/heroes.js';
import { CHAR_HP } from '../../core/config.js';
import { flightOf, fly } from '../../core/flight.js';
import { priceOf, trainHero, setCrew } from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { crewLimit } from '../../core/shape.js';
import { keepStage, roomName } from '../keepstage.js';
import { moved, dropTarget } from '../keep.js';
import { play } from '../../audio/sound.js';
import { openRange } from '../practice.js';

let chosen = 'cannoneer';

/** How the shot flies at three quarters power, with the part you get to see drawn solid. */
function flight(shot) {
  const c = h('canvas', { width: 600, height: 184, class: 'arc-view', title: 'Flight path. The solid part is your aim line.' });
  const ctx = c.getContext('2d');
  // Flown by the same rules as in battle, so a boomerang comes back and a rocket runs dry.
  const still = { gravityMult: 1, wind: 0 };
  const p = flightOf(shot, 0, 0, -Math.PI / 4, shot.speed * 0.75);
  const points = [];
  while (p.age < (shot.gravity ? 4 : 0.5) && !(p.y > 0 && p.vy > 0)) {
    fly(still, p);
    points.push({ x: p.x, y: p.y, t: p.age });
  }
  const xs = points.map((q) => q.x);
  const left = Math.min(0, ...xs);
  const wide = Math.max(1, ...xs) - left;
  const tall = Math.max(1, -Math.min(...points.map((q) => q.y)));
  const scale = Math.min(540 / wide, 140 / tall);
  const at = (q) => [30 + (q.x - left) * scale, 164 + q.y * scale];
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(14, 168, 572, 4);
  for (let i = 1; i <= 34; i++) {
    const q = points[Math.round((points.length - 1) * (i / 34))];
    const [x, y] = at(q);
    const seen = q.t <= shot.preview;
    ctx.beginPath();
    ctx.arc(x, y, seen ? 7 : 4, 0, Math.PI * 2);
    ctx.fillStyle = seen ? '#ffe063' : 'rgba(255,255,255,0.35)';
    ctx.fill();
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

function detail(p, id) {
  const def = HERO_BY_ID[id];
  const hero = p.heroes[id];
  const rarity = RARITIES[def.rarity];
  const cards = p.cards[id] || 0;
  const level = hero.level;
  const s = def.shot;
  const more = level < MAX_HERO_LEVEL ? level + 1 : level;
  // A good shot's worth of hits, for heroes whose one shot strikes more than once.
  const count = s.lands || (s.count || 1) * (s.bursts || 1);
  const hp = (l) => Math.round(CHAR_HP * heroToughness(l));
  const walls = (l) => Math.round(s.dmg * heroPower(l) * count);
  const hurt = (l) => Math.round(s.charDmg * heroPower(l) * count);
  const price = hero.unlocked && level < MAX_HERO_LEVEL ? priceOf.hero(p, id) : null;
  const ready = price && cards >= price.cards && p.wallet.coins >= price.coins;
  return h('section', { class: 'panel detail scroll' },
    h('div', { class: 'pedestal', style: `--halo:${rarity.color}` }, heroPortrait(id, 132, !hero.unlocked)),
    h('h2', null, `${def.name} the ${def.title}`),
    h('div', { class: 'row centred' },
      h('span', { class: 'chip', style: `border-color:${rarity.color};padding-left:11px` }, h('span', { class: 'rarity', style: `color:${rarity.color}` }, rarity.name)),
      h('span', { class: 'chip', style: 'padding-left:11px' }, def.role),
      h('span', { class: 'chip', style: 'padding-left:11px' }, s.count > 1 ? `${s.count} shots` : '1 shot'),
      hero.unlocked ? h('span', { class: 'chip', style: 'padding-left:11px' }, `Level ${level}`) : null),
    h('p', { class: 'hint center', style: 'margin:0' }, def.desc),
    statline('Health', hp(level), hp(more), 260),
    statline('Wall damage', walls(level), walls(more), 220),
    statline('Hero damage', hurt(level), hurt(more), 200),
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
    ] : h('p', { class: 'maxed', style: 'justify-content:center' }, icon('star', 24), 'A true master'));
}

/** Your keep with its walls opened, so that you can see who stands where. */
function keepStrip(p) {
  const rooms = p.castle.rooms;
  const size = {
    width: Math.round(Math.max(400, Math.min(760, innerWidth - 470))),
    height: Math.round(Math.max(230, Math.min(360, innerHeight * 0.37))),
  };
  const put = (type, room) => {
    const next = moved(p.castle.crew, crewLimit(rooms.length), type, room.c, room.r);
    if (!next) {
      play('deny');
      toast('Your crew is full. Drop the hero onto someone to swap them out.', 'bad');
      return;
    }
    setCrew(p, next);
    chosen = type;
    play('place');
    save();
    rerender();
  };
  return h('section', { class: 'panel keep-strip' },
    keepStage(rooms, loadoutOf(p), (place) => rooms.map((room) => {
      const member = p.castle.crew.find((m) => m.col === room.c && m.row === room.r);
      const name = member ? HERO_BY_ID[member.type].name : null;
      return h('button', {
        class: `seat${member ? ' filled' : ''}${member && member.type === chosen ? ' held' : ''}`,
        style: place(room.c, room.r),
        title: name || 'Drag a hero here',
        'aria-label': `${name || 'Empty room'}, ${roomName(rooms, room.c, room.r)}`,
        onclick: () => {
          if (!member) return;
          chosen = member.type;
          play('click');
          rerender();
        },
        ...dropTarget(p, (type) => put(type, room)),
      }, member ? h('span', null, name) : h('b', null, '+'));
    }), { size, cutaway: true }),
    h('p', { class: 'hint' }, 'Your keep. Drag a hero onto a room to bring them along.'));
}

register('barracks', (root) => {
  const p = app.profile;
  const recruited = HEROES.filter((def) => p.heroes[def.id].unlocked).length;
  root.append(
    header(`Heroes ${recruited}/${HEROES.length}`),
    h('div', { class: 'columns' },
      h('div', { class: 'hero-col' }, keepStrip(p), h('div', { class: 'hero-grid scroll grow' }, HEROES.map((def) => {
        const hero = p.heroes[def.id];
        const rarity = RARITIES[def.rarity];
        const cards = p.cards[def.id] || 0;
        const need = !hero.unlocked ? rarity.unlockCards : hero.level < MAX_HERO_LEVEL ? CARDS_PER_LEVEL[hero.level - 1] : 0;
        const ready = hero.unlocked && need && cards >= need && p.wallet.coins >= priceOf.hero(p, def.id).coins;
        return h('button', {
          class: `hero-card ${def.rarity}${chosen === def.id ? ' on' : ''}${hero.unlocked ? '' : ' locked'}`,
          style: `--tone:${rarity.color}`,
          draggable: hero.unlocked ? 'true' : null,
          ondragstart: (e) => e.dataTransfer.setData('text/plain', def.id),
          onclick: () => {
            chosen = def.id;
            play('click');
            rerender();
          },
        },
        heroPortrait(def.id, 104, !hero.unlocked),
        hero.unlocked ? h('span', { class: 'lvl' }, String(hero.level)) : h('span', { class: 'lvl' }, icon('lock', 17)),
        ready ? h('i', { class: 'up' }, 'UPGRADE') : null,
        h('em', { class: 'rank-tag' }, rarity.name),
        h('b', null, def.name),
        h('small', null, def.title),
        need ? bar(cards / need, `${cards}/${need}`, cards >= need ? 'ready' : '') : bar(1, 'MAX'));
      }))),
      detail(p, chosen)),
  );
});
