// Upgrades: the keep itself, offense and defense, wheels and the workers.
import { h, icon, priceTag, bar } from '../dom.js';
import { app, register, header, rerender, buy } from '../app.js';
import {
  castleSize, perkSlots, builtSlots, GRID_COLS, MAX_CASTLE_LEVEL, sanitizeLoadout, buildCastle, buildCrew,
} from '../../core/castle.js';
import { PERKS, STAFF, MAX_PERK_LEVEL, MAX_STAFF_LEVEL } from '../../core/data/perks.js';
import { WHEELS, wheelStats, MAX_WHEEL_LEVEL } from '../../core/data/wheels.js';
import {
  priceOf, staffDiscount, upgradeCastle, upgradeWall, upgradePerk, togglePerk,
  buyWheels, upgradeWheels, equipWheels, trainStaff,
} from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { drawCastle, drawRunningGear, wallImage } from '../../render/castleart.js';
import { MAX_WALL, wallName, wallHealth } from '../../core/walls.js';
import { CELL_W, CELL_H, BASE_H } from '../../core/config.js';
import { canAfford } from '../../core/wallet.js';
import { play } from '../../audio/sound.js';

let tab = 'keep';
let chosenRoom = null; // grid slot picked for fortifying

/** Redraws a canvas while it is on screen. */
function animate(canvas, paint) {
  paint(performance.now() / 1000);
  const timer = setInterval(() => {
    if (!canvas.isConnected) clearInterval(timer);
    else paint(performance.now() / 1000);
  }, 66);
  return canvas;
}

/** `marked` picks out one room: its place in the loadout's wall list. */
export function castlePreview(loadout, width = 400, height = 360, marked = -1) {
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
    if (marked >= 0) {
      const col = marked % castle.cols;
      const row = Math.floor(marked / castle.cols);
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3 + Math.sin(t * 5);
      ctx.strokeRect(-(castle.cols * CELL_W) / 2 + col * CELL_W + 2, -(BASE_H + (row + 1) * CELL_H) + 2, CELL_W - 4, CELL_H - 4);
    }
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

/** The keep's rooms as a grid, to pick which wall the masons work on next. */
function wallCard(p, slots, picked) {
  const { cols, rows } = castleSize(p.castle.level);
  const level = p.castle.walls[picked];
  const maxed = level >= MAX_WALL;
  const bonus = picked < GRID_COLS ? 1 + 0.1 * (p.equipped.includes('bulwark') ? p.perks.bulwark : 0) : 1;
  const health = (wall) => Math.round(wallHealth(wall, p.castle.level) * bonus);
  const swatch = (wall) => `background-image:url(${wallImage(wall)})`;
  const room = (slot) => h('button', {
    class: `wall-room${slot === picked ? ' on' : ''}`,
    style: swatch(p.castle.walls[slot]),
    title: `${wallName(p.castle.walls[slot])} · ${p.castle.walls[slot]} of ${MAX_WALL}`,
    'aria-label': `Room ${slot + 1}: ${wallName(p.castle.walls[slot])}`,
    onclick: () => {
      chosenRoom = slot;
      play('click');
      rerender();
    },
  }, h('b', null, String(p.castle.walls[slot])));
  return h('div', { class: 'wall-card' },
    h('h3', null, 'Walls', h('em', null, 'one room at a time')),
    h('div', { class: 'wall-work' },
      // Top floor first, back of the keep on the left.
      h('div', { class: 'wall-grid', style: `grid-template-columns:repeat(${cols}, auto)` },
        Array.from({ length: rows }, (_, i) => rows - 1 - i).flatMap((row) => slots.slice(row * cols, (row + 1) * cols).map(room))),
      h('div', { class: 'grow' },
        h('b', null, wallName(level)),
        maxed ? h('p', null, 'As strong as walls get.') : h('p', null, `Next: ${wallName(level + 1)}`),
        delta([['Room health', health(level), maxed ? undefined : health(level + 1)]]),
        maxed
          ? h('span', { class: 'maxed' }, icon('check', 24), 'Max')
          : upgradeButton('Fortify', priceOf.wall(p, picked), (q) => upgradeWall(q, picked), `${wallName(level + 1)} walls raised.`))),
    h('div', { class: 'ladder', title: 'Every material, weakest to strongest' },
      Array.from({ length: MAX_WALL }, (_, i) => h('i', { class: i + 1 === level ? 'on' : '', style: swatch(i + 1), title: wallName(i + 1) }))));
}

function keepTab(p) {
  const size = castleSize(p.castle.level);
  const maxCastle = p.castle.level >= MAX_CASTLE_LEVEL;
  const next = castleSize(Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1));
  const slots = perkSlots(p.castle.level);
  const nextSlots = perkSlots(Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1));
  const built = builtSlots(p.castle.level);
  // Until a room is picked, offer the weakest one.
  const picked = built.includes(chosenRoom) ? chosenRoom : built.reduce((a, b) => (p.castle.walls[b] < p.castle.walls[a] ? b : a));
  return h('div', { class: 'columns' },
    h('section', { class: 'panel grow stage' },
      castlePreview(loadoutOf(p), 460, Math.round(Math.max(330, Math.min(540, innerHeight * 0.6))), built.indexOf(picked)),
      h('div', { class: 'stat-chips' },
        h('span', { class: 'chip' }, icon('castle', 20), `${size.cols}×${size.rows} rooms`),
        h('span', { class: 'chip' }, icon('helm', 20), `${size.crew} heroes`))),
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
      wallCard(p, built, picked)));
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
