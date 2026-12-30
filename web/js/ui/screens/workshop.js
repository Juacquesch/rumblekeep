// Upgrades: the keep itself, offense and defense, wheels and the workers.
import { h, icon, priceTag, bar } from '../dom.js';
import { app, register, header, rerender, buy } from '../app.js';
import {
  castleSize, perkSlots, cellHealth, FORT_TIERS, fortTier, MAX_CASTLE_LEVEL, MAX_FORT_LEVEL,
  sanitizeLoadout, buildCastle, buildCrew,
} from '../../core/castle.js';
import { PERKS, STAFF, MAX_PERK_LEVEL, MAX_STAFF_LEVEL } from '../../core/data/perks.js';
import { WHEELS, wheelStats, MAX_WHEEL_LEVEL } from '../../core/data/wheels.js';
import {
  priceOf, staffDiscount, upgradeCastle, upgradeFort, upgradePerk, togglePerk,
  buyWheels, upgradeWheels, equipWheels, trainStaff,
} from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { drawCastle, drawRunningGear } from '../../render/castleart.js';
import { canAfford } from '../../core/wallet.js';
import { play } from '../../audio/sound.js';

let tab = 'keep';

/** Redraws a canvas while it is on screen. */
function animate(canvas, paint) {
  paint(performance.now() / 1000);
  const timer = setInterval(() => {
    if (!canvas.isConnected) clearInterval(timer);
    else paint(performance.now() / 1000);
  }, 66);
  return canvas;
}

export function castlePreview(loadout, width = 400, height = 360) {
  const canvas = h('canvas', { width: width * 2, height: height * 2, style: `width:${width}px;height:${height}px`, class: 'preview' });
  const ctx = canvas.getContext('2d');
  return animate(canvas, (t) => {
    const castle = buildCastle(sanitizeLoadout(loadout), 0, 0);
    const crew = buildCrew(sanitizeLoadout(loadout), castle, 0);
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const k = Math.min(2, (width - 90) / (castle.cols * 60 + 60), (height - 40) / (castle.rows * 54 + 130));
    ctx.translate(width / 2, height - 30);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 6, castle.cols * 42, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    drawCastle(ctx, { castle, crew }, { t, cutaway: false });
  });
}

function upgradeButton(label, price, action, message) {
  return h('button', {
    class: `btn buy${canAfford(app.profile, price) ? '' : ' poor'}`,
    onclick: () => buy(action, message),
  }, h('span', null, label), priceTag(price, app.profile.wallet));
}

const emblem = (art, tag) => h('div', { class: 'emblem' }, icon(art, 40), tag ? h('span', { class: 'count-tag' }, tag) : null);

/** "Now → next" chips, showing only what changes. */
const delta = (rows) => h('div', { class: 'delta' }, rows.map(([name, now, next]) => h(
  'span', null, `${name} ${now}`, next !== undefined && next !== now ? h('em', null, ` → ${next}`) : null,
)));

function keepTab(p) {
  const size = castleSize(p.castle.level);
  const maxCastle = p.castle.level >= MAX_CASTLE_LEVEL;
  const maxFort = p.castle.fort >= MAX_FORT_LEVEL;
  const next = castleSize(Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1));
  const slots = perkSlots(p.castle.level);
  const nextSlots = perkSlots(Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1));
  const hp = cellHealth(p.castle.fort, p.castle.level);
  return h('div', { class: 'columns' },
    h('section', { class: 'panel grow stage' },
      castlePreview(loadoutOf(p), 460, Math.round(Math.max(330, Math.min(540, innerHeight * 0.6)))),
      h('div', { class: 'stat-chips' },
        h('span', { class: 'chip' }, icon('castle', 20), `${size.cols}×${size.rows} rooms`),
        h('span', { class: 'chip' }, icon('helm', 20), `${size.crew} heroes`),
        h('span', { class: 'chip' }, icon('heart', 20), `${hp} per room`))),
    h('section', { class: 'panel', style: 'width:520px;flex:none;max-width:52%' },
      h('div', { class: 'upgrade-card' },
        emblem('castle', `Level ${p.castle.level}`),
        h('div', { class: 'grow' },
          h('h3', null, 'Castle'),
          h('p', null, 'More rooms, more heroes, more perk slots.'),
          bar(p.castle.level / MAX_CASTLE_LEVEL, `${p.castle.level} / ${MAX_CASTLE_LEVEL}`),
          delta([
            ['Rooms', size.cols * size.rows, maxCastle ? undefined : next.cols * next.rows],
            ['Heroes', size.crew, maxCastle ? undefined : next.crew],
            ['Perk slots', slots.offense + slots.defense, maxCastle ? undefined : nextSlots.offense + nextSlots.defense],
          ])),
        maxCastle ? h('span', { class: 'maxed' }, icon('check', 24), 'Max') : upgradeButton('Enlarge', priceOf.castle(p), upgradeCastle, 'Your castle has grown!')),
      h('div', { class: 'upgrade-card' },
        emblem('shield', `Level ${p.castle.fort}`),
        h('div', { class: 'grow' },
          h('h3', null, `Walls · ${FORT_TIERS[fortTier(p.castle.fort)]}`),
          h('p', null, 'Tougher rooms. A new material every four levels.'),
          bar(p.castle.fort / MAX_FORT_LEVEL, `${p.castle.fort} / ${MAX_FORT_LEVEL}`),
          delta([['Room health', hp, maxFort ? undefined : cellHealth(p.castle.fort + 1, p.castle.level)]])),
        maxFort ? h('span', { class: 'maxed' }, icon('check', 24), 'Max') : upgradeButton('Fortify', priceOf.fort(p), upgradeFort, 'The masons are done. Walls reinforced!'))));
}

function perkTab(p) {
  const slots = perkSlots(p.castle.level);
  const column = (side, title) => {
    const used = p.equipped.filter((id) => PERKS.find((x) => x.id === id).side === side).length;
    return h('section', { class: 'panel grow' },
      h('h2', null, icon(side === 'offense' ? 'swords' : 'shield', 24), title, h('em', null, `${used} of ${slots[side]} slots used`)),
      PERKS.filter((x) => x.side === side).map((perk) => {
        const level = p.perks[perk.id] || 0;
        const on = p.equipped.includes(perk.id);
        return h('div', { class: `item${on ? ' on' : ''}` },
          emblem(perk.id),
          h('div', { class: 'grow' },
            h('b', null, perk.name, perk.gear ? h('em', { class: 'tag' }, 'GEAR') : null),
            h('small', null, perk.desc),
            h('div', { class: 'pips' }, Array.from({ length: MAX_PERK_LEVEL }, (_, i) => h('i', { class: i < level ? 'full' : '' })))),
          h('div', { class: 'col' },
            level < MAX_PERK_LEVEL ? upgradeButton(level ? 'Upgrade' : 'Build', priceOf.perk(p, perk.id), (q) => upgradePerk(q, perk.id), `${perk.name} improved.`) : h('span', { class: 'maxed' }, icon('check', 22), 'Max'),
            level ? h('button', { class: `btn small ${on ? 'plain' : ''}`, onclick: () => buy((q) => togglePerk(q, perk.id)) }, on ? 'Remove' : 'Equip') : null));
      }));
  };
  return h('div', { class: 'columns scroll' }, column('offense', 'Offense'), column('defense', 'Defense'));
}

const stat = (name, value, max) => h('div', { class: 'stat' }, h('span', null, name), bar(value / max, ''));

function gearArt(id) {
  const canvas = h('canvas', { width: 440, height: 250, style: 'width:220px;height:125px', class: 'wheel-art' });
  const ctx = canvas.getContext('2d');
  return animate(canvas, (t) => {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 220, 125);
    // Balloons need the headroom; everything else can be drawn larger.
    const k = id === 'balloons' ? 1 : 1.4;
    ctx.translate(110, id === 'balloons' ? 116 : 92);
    ctx.scale(k, k);
    drawRunningGear(ctx, id, t * 26, t);
  });
}

function wheelTab(p) {
  return h('div', { class: 'cards center scroll' }, WHEELS.map((w) => {
    const owned = p.wheels.owned[w.id];
    const stats = wheelStats(w.id, owned || 1);
    const on = p.wheels.equipped === w.id;
    return h('div', { class: `panel card${on ? ' on' : ''}` },
      h('h3', null, w.name, owned ? h('em', null, `level ${owned}`) : null),
      gearArt(w.id),
      h('p', null, w.desc),
      stat('Distance', stats.drive, 340),
      stat('Climbing', Math.min(stats.grip, 1.9), 1.9),
      stat('Steadiness', stats.stability + 0.5, 1.45),
      h('div', { class: 'row centred' },
        !owned ? upgradeButton('Buy', priceOf.wheelBuy(p, w.id), (q) => buyWheels(q, w.id), `${w.name} fitted!`) : null,
        owned && owned < MAX_WHEEL_LEVEL ? upgradeButton('Upgrade', priceOf.wheelUp(p, w.id), (q) => upgradeWheels(q, w.id), `${w.name} improved.`) : null,
        owned && !on ? h('button', { class: 'btn small', onclick: () => buy((q) => equipWheels(q, w.id)) }, 'Equip') : null,
        on ? h('span', { class: 'maxed' }, icon('check', 22), 'In use') : null));
  }));
}

const STAFF_ICONS = { builder: 'hammer', sergeant: 'swords', wheelwright: 'wheel', quartermaster: 'scroll' };

function staffTab(p) {
  return h('div', { class: 'cards center scroll' }, STAFF.map((s) => {
    const level = p.staff[s.id];
    return h('div', { class: 'panel card center' },
      emblem(STAFF_ICONS[s.id], `Level ${level}`),
      h('h3', { style: 'margin-top:8px' }, s.name),
      h('p', null, s.desc),
      h('span', { class: 'chip' }, icon('coins', 18), `${Math.round(staffDiscount(p, s.id) * 100)}% off now`),
      h('div', { class: 'pips' }, Array.from({ length: MAX_STAFF_LEVEL }, (_, i) => h('i', { class: i < level ? 'full' : '' }))),
      level < MAX_STAFF_LEVEL ? upgradeButton(level ? 'Train' : 'Hire', priceOf.staff(p, s.id), (q) => trainStaff(q, s.id), `${s.name} trained.`) : h('span', { class: 'maxed' }, icon('check', 22), 'Fully trained'));
  }));
}

register('workshop', (root) => {
  const p = app.profile;
  const tabs = [['keep', 'Keep', 'castle'], ['perks', 'Offense & defense', 'swords'], ['wheels', 'Wheels', 'wheel'], ['staff', 'Workers', 'hammer']];
  const views = { keep: keepTab, perks: perkTab, wheels: wheelTab, staff: staffTab };
  root.append(
    header('Castle workshop'),
    h('nav', { class: 'seg' }, tabs.map(([id, label, art]) => h('button', {
      class: `tab${tab === id ? ' on' : ''}`,
      onclick: () => {
        tab = id;
        play('tab');
        rerender();
      },
    }, icon(art, 22), label))),
    views[tab](p),
  );
});
