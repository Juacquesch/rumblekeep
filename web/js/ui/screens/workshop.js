// Upgrades: the keep itself, offense and defense, wheels and the workers.
import { h, icon, priceTag, bar } from '../dom.js';
import { app, register, header, rerender, buy } from '../app.js';
import {
  perkSlots, mountable, MAX_CASTLE_LEVEL, sanitizeLoadout, buildCastle, buildCrew,
} from '../../core/castle.js';
import {
  roomAt, baseOf, buildSpots, canBuild, crewLimit, nextCrewAt, beamLimit, BEAM_ROOMS, MAX_ROOMS, MAX_FLOORS,
} from '../../core/shape.js';
import { gearIcon } from '../gearicon.js';
import { PERKS, PERK_BY_ID, STAFF, MAX_PERK_LEVEL, MAX_STAFF_LEVEL } from '../../core/data/perks.js';
import { WHEELS, wheelStats, MAX_WHEEL_LEVEL } from '../../core/data/wheels.js';
import {
  priceOf, staffDiscount, buildRoom, demolishRoom, demolishBlock, refundOf, upgradeWall, upgradePerk, togglePerk, setMount,
  buyFoundation, placeFoundation, foundationSpots,
  buyWheels, upgradeWheels, equipWheels, trainStaff,
} from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { drawCastle, drawRunningGear, wallImage } from '../../render/castleart.js';
import { MAX_WALL, wallName, wallHealth } from '../../core/walls.js';
import { CELL_W, CELL_H, BASE_H, MAX_FOUNDATIONS } from '../../core/config.js';
import { foundationCost } from '../../core/economy.js';
import { canAfford } from '../../core/wallet.js';
import { play } from '../../audio/sound.js';

let tab = 'keep';
let chosen = null; // { c, r } of the room or free place being worked on

/** Redraws a canvas while it is on screen. */
function animate(canvas, paint) {
  paint(performance.now() / 1000);
  const timer = setInterval(() => {
    if (!canvas.isConnected) clearInterval(timer);
    else paint(performance.now() / 1000);
  }, 66);
  return canvas;
}

/** How large the keep is drawn: its grid, plus the floor above where a + may sit. */
const previewScale = (cols, floors, width, height) => Math.min(2, (width - 20) / (cols * CELL_W + 16), (height - 40) / (floors * CELL_H + BASE_H + 46));

export function castlePreview(loadout, width = 400, height = 360, floors = 0) {
  const canvas = h('canvas', { width: width * 2, height: height * 2, style: `width:${width}px;height:${height}px`, class: 'preview' });
  const ctx = canvas.getContext('2d');
  return animate(canvas, (t) => {
    const castle = buildCastle(sanitizeLoadout(loadout), 0, 0);
    const crew = buildCrew(sanitizeLoadout(loadout), castle, 0);
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const k = previewScale(castle.cols, Math.max(floors, castle.rows), width, height);
    ctx.translate(width / 2, height - 30);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 6, castle.cols * 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    drawCastle(ctx, { castle, crew }, { t, cutaway: false, dome: false }); // the ward's bubble would be cropped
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

export const stageSize = () => ({
  width: Math.round(Math.max(440, Math.min(760, innerWidth - 540))),
  height: Math.round(Math.max(330, Math.min(580, innerHeight * 0.6))),
});

/**
 * The keep with a layer of buttons over it. `buttons` get `place(c, r)`, the
 * style that lays them over a room, in the same terms the preview draws it.
 */
export function keepStage(rooms, loadout, buttons, spare = 0, { width, height } = stageSize()) {
  const { from, width: base } = baseOf(rooms);
  const cols = base + 2;
  const floors = Math.min(MAX_FLOORS, 1 + Math.max(...rooms.map((room) => room.r)) + spare);
  const k = previewScale(cols, floors, width, height);
  const place = (c, r, top = BASE_H + (r + 1) * CELL_H, tall = CELL_H) => {
    const left = width / 2 + k * (c - from + 1 - cols / 2) * CELL_W;
    return `left:${(left / width) * 100}%;top:${((height - 30 - k * top) / height) * 100}%;width:${((k * CELL_W) / width) * 100}%;height:${((k * tall) / height) * 100}%`;
  };
  return h('div', { class: 'build-stage', style: `width:${width}px;aspect-ratio:${width}/${height}` },
    castlePreview(loadout, width, height, floors), buttons(place));
}

export function roomName(rooms, c, r) {
  const { from, to } = baseOf(rooms);
  const where = c < from ? 'beside the back' : c > to ? 'beside the front' : `column ${c - from + 1}`;
  return `${where}, floor ${r + 1}`;
}

/** What is picked on the keep: a room or a free place. The weakest room until something is. */
function selection(p) {
  const rooms = p.castle.rooms;
  if (chosen) {
    if (roomAt(rooms, chosen.c, chosen.r)) return { ...chosen, built: true };
    if (canBuild(rooms, chosen.c, chosen.r)) return { ...chosen, built: false };
  }
  const weakest = rooms.reduce((a, b) => (b.w < a.w ? b : a));
  return { c: weakest.c, r: weakest.r, built: true };
}

function pick(c, r) {
  chosen = { c, r };
  play('click');
  rerender();
}

/** A wall to fortify, a way to tear the room down, and for the base, what hangs under it. */
function roomCard(p, { c, r }) {
  const rooms = p.castle.rooms;
  const level = roomAt(rooms, c, r).w;
  const maxed = level >= MAX_WALL;
  const bonus = r === 0 && p.equipped.includes('bulwark') ? 1 + 0.1 * p.perks.bulwark : 1;
  const health = (wall) => Math.round(wallHealth(wall, p.castle.level) * bonus);
  const swatch = (wall) => `background-image:url(${wallImage(wall)})`;
  const block = demolishBlock(rooms, c, r);
  const refund = block ? null : refundOf(p, c, r);
  const hung = p.equipped.filter((id) => mountable(id));
  return h('div', { class: 'wall-card' },
    h('h3', null, wallName(level), h('em', null, roomName(rooms, c, r))),
    h('div', { class: 'wall-work' },
      h('i', { class: 'swatch', style: swatch(level) }),
      h('div', { class: 'grow' },
        maxed ? h('p', null, 'As strong as walls get.') : h('p', null, `Next: ${wallName(level + 1)}`),
        delta([['Room health', health(level), maxed ? undefined : health(level + 1)]]),
        maxed
          ? h('span', { class: 'maxed' }, icon('check', 24), 'Max')
          : upgradeButton('Fortify', priceOf.wall(p, c, r), (q) => upgradeWall(q, c, r), `${wallName(level + 1)} walls raised.`))),
    h('div', { class: 'ladder', title: 'Every material, weakest to strongest' },
      Array.from({ length: MAX_WALL }, (_, i) => h('i', { class: i + 1 === level ? 'on' : '', style: swatch(i + 1), title: wallName(i + 1) }))),
    r === 0 && hung.length ? h('div', { class: 'hung' },
      h('b', null, 'Hanging under this room'),
      h('div', { class: 'summary' }, hung.map((id) => {
        const here = p.castle.mounts[id] === c;
        return h('button', {
          class: `chip toggle${here ? ' on' : ''}`,
          'aria-pressed': String(here),
          title: here ? 'It wears down with this room' : 'Move it under this room',
          onclick: () => {
            if (!here) buy((q) => setMount(q, id, c), `${PERK_BY_ID[id].name} moved.`);
          },
        }, gearIcon(id, 24), PERK_BY_ID[id].name);
      }))) : null,
    h('div', { class: 'tear' },
      block
        ? h('small', null, `Cannot be torn down. ${block}`)
        : h('button', {
          class: 'btn small plain',
          // Asks once more on the button itself, so that anything which redraws the screen disarms it.
          onclick: (e) => {
            const button = e.currentTarget;
            if (!button.dataset.armed) {
              button.dataset.armed = 'yes';
              button.classList.replace('plain', 'red');
              button.firstChild.textContent = 'Click again to tear down';
              play('click');
              return;
            }
            chosen = null;
            buy((q) => demolishRoom(q, c, r), 'Room torn down. Half its worth is back.');
          },
        }, h('span', null, 'Tear down'), priceTag(refund)),
      block ? null : h('small', null, 'You get this back, and the castle loses a level.')));
}

/** A free place: what building there costs and brings. */
function spotCard(p, { c, r }) {
  const n = p.castle.rooms.length;
  const ground = r === 0;
  const slots = perkSlots(p.castle.level);
  const next = perkSlots(Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1));
  const { from, to } = baseOf(p.castle.rooms);
  const hanging = c < from || c > to;
  return h('div', { class: 'wall-card' },
    h('h3', null, ground ? 'Widen the base' : hanging ? 'Room on the side' : 'New room', h('em', null, 'plain timber walls')),
    h('p', null, ground
      ? 'A ground floor room costs double. A wider base lets the middle of the keep rise higher.'
      : hanging
        ? 'It hangs from the room beside it, and falls with it unless a foundation holds it.'
        : 'It stands on the room below.'),
    delta([
      ['Rooms', n, n + 1],
      ['Level', p.castle.level, Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1)],
      ['Heroes', crewLimit(n), crewLimit(n + 1)],
      ['Perk slots', slots.offense + slots.defense, next.offense + next.defense],
      ['Foundations', beamLimit(n), beamLimit(n + 1)],
    ]),
    upgradeButton('Build', priceOf.room(p, ground), (q) => {
      const result = buildRoom(q, c, r);
      if (result.ok) chosen = { c, r };
      return result;
    }, ground ? 'The base is wider!' : 'A new room!'));
}

function keepTab(p) {
  const rooms = p.castle.rooms;
  const n = rooms.length;
  const at = selection(p);
  const on = (c, r) => (at.c === c && at.r === r ? ' on' : '');
  const spots = buildSpots(rooms);
  const slots = perkSlots(p.castle.level);
  const hero = nextCrewAt(n);
  return h('div', { class: 'columns' },
    h('section', { class: 'panel grow stage' },
      keepStage(p.castle.rooms, loadoutOf(p), (place) => [
        ...rooms.map((room) => h('button', {
          class: `build-room${on(room.c, room.r)}`,
          style: place(room.c, room.r),
          title: `${wallName(room.w)} · ${roomName(rooms, room.c, room.r)}`,
          'aria-label': `${wallName(room.w)} room, ${roomName(rooms, room.c, room.r)}`,
          onclick: () => pick(room.c, room.r),
        })),
        ...spots.map((s) => h('button', {
          class: `build-spot${on(s.c, s.r)}`,
          style: place(s.c, s.r),
          title: s.r ? 'Build a room here' : 'Widen the base here',
          'aria-label': `Build at ${roomName(rooms, s.c, s.r)}`,
          onclick: () => pick(s.c, s.r),
        }, h('span', null, '+'))),
      ], spots.some((spot) => !rooms.some((room) => room.r >= spot.r)) ? 1 : 0),
      h('p', { class: 'hint' }, 'Click a room to work on it, or a + to build there.')),
    h('section', { class: 'panel', style: 'width:430px;flex:none;max-width:46%' },
      h('div', { class: 'upgrade-card' },
        emblem('castle', `Level ${p.castle.level}`),
        h('div', { class: 'grow' },
          h('h3', null, 'Castle'),
          bar(n / MAX_ROOMS, `${n} of ${MAX_ROOMS} rooms`),
          delta([['Heroes', crewLimit(n)], ['Perk slots', slots.offense + slots.defense], ['Foundations', `${beamLimit(n)} of ${MAX_FOUNDATIONS}`]]),
          h('p', null, hero ? `Another hero joins at ${hero} rooms.` : 'The keep holds all the heroes it can.'))),
      at.built ? roomCard(p, at) : spotCard(p, at)));
}

/** The keep with a button in every gap a foundation can go. */
function foundationStage(p) {
  return keepStage(p.castle.rooms, loadoutOf(p), (place) => foundationSpots(p.castle.rooms).map(({ col, row }) => {
    const laid = p.castle.beams.some((b) => b.col === col && b.row === row);
    const name = `${roomName(p.castle.rooms, col, row)}, underneath`;
    return h('button', {
      class: `beam-spot${laid ? ' on' : ''}`,
      // The gap under this room.
      style: place(col, row, BASE_H + row * CELL_H + 11, 22),
      title: laid ? `Take up the foundation in ${name}` : `Lay a foundation in ${name}`,
      'aria-label': laid ? `Foundation in ${name}. Take it up` : `Lay a foundation in ${name}`,
      onclick: () => buy((q) => placeFoundation(q, col, row)),
    }, laid ? '' : '+');
  }));
}

function foundationTab(p) {
  const owned = p.castle.foundations;
  const laid = p.castle.beams.length;
  const unlocked = beamLimit(p.castle.rooms.length);
  return h('div', { class: 'columns' },
    h('section', { class: 'panel grow stage' },
      foundationStage(p),
      h('div', { class: 'stat-chips' },
        h('span', { class: 'chip' }, icon('castle', 20), `${laid} of ${owned} laid`),
        h('span', { class: 'chip' }, 'Click a gap to lay or lift one'))),
    h('section', { class: 'panel', style: 'width:430px;flex:none;max-width:46%' },
      h('div', { class: 'upgrade-card' },
        emblem('shield', `${owned} / ${MAX_FOUNDATIONS}`),
        h('div', { class: 'grow' },
          h('h3', null, 'Foundations'),
          h('p', null, 'A room falls when the ones under it are gone and no solid room beside it can hold it. A foundation holds up its room, and everything above, whatever happens below.'),
          owned >= MAX_FOUNDATIONS
            ? h('span', { class: 'maxed' }, icon('check', 24), 'All three owned')
            : owned >= unlocked
              ? h('p', null, h('b', null, `The next one unlocks at ${BEAM_ROOMS[owned]} rooms.`))
              : upgradeButton('Buy', priceOf.foundation(p), buyFoundation, 'Foundation laid. Click another gap to move it.'))),
      h('div', { class: 'tiers' }, Array.from({ length: MAX_FOUNDATIONS }, (_, i) => h(
        'div', { class: `tier${i < owned ? ' got' : ''}` },
        h('b', null, `${['First', 'Second', 'Third'][i]} foundation`),
        i < owned
          ? h('span', null, icon('check', 18), 'Owned')
          : h('span', null, i >= unlocked ? `${BEAM_ROOMS[i]} rooms · ` : null, icon('coins', 18), foundationCost(i + 1).coins.toLocaleString('en-GB')))))));
}

/** Which ground floor room an equipped perk hangs under, counted from the back. */
function mountPicker(p, id) {
  const { from, width } = baseOf(p.castle.rooms);
  return h('div', { class: 'mounts' }, h('span', null, 'Under ground room'), Array.from({ length: width }, (_, i) => h('button', {
    class: p.castle.mounts[id] === from + i ? 'on' : '',
    'aria-label': `Hang under ground room ${i + 1}`,
    'aria-pressed': String(p.castle.mounts[id] === from + i),
    onclick: () => buy((q) => setMount(q, id, from + i)),
  }, String(i + 1))));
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
          h('div', { class: 'emblem' }, gearIcon(perk.id, 56)),
          h('div', { class: 'grow' },
            h('b', null, perk.name, perk.gear ? h('em', { class: 'tag' }, 'GEAR') : null),
            h('small', null, perk.desc),
            h('div', { class: 'pips' }, Array.from({ length: MAX_PERK_LEVEL }, (_, i) => h('i', { class: i < level ? 'full' : '' }))),
            on && mountable(perk.id) ? mountPicker(p, perk.id) : null),
          h('div', { class: 'col' },
            level < MAX_PERK_LEVEL ? upgradeButton(level ? 'Upgrade' : 'Build', priceOf.perk(p, perk.id), (q) => upgradePerk(q, perk.id), `${perk.name} improved.`) : h('span', { class: 'maxed' }, icon('check', 22), 'Max'),
            level ? h('button', { class: `btn small ${on ? 'plain' : ''}`, onclick: () => buy((q) => togglePerk(q, perk.id)) }, on ? 'Remove' : 'Equip') : null));
      }));
  };
  return h('div', { class: 'stacked' },
    h('p', { class: 'hint wide' }, 'Perks hang under your ground floor. Hits on that room wear them down too, and a perk that breaks stays off for the rest of the battle.'),
    h('div', { class: 'columns scroll' }, column('offense', 'Offense'), column('defense', 'Defense')));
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
  return h('div', { class: 'staff scroll' }, STAFF.map((s) => {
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
  const tabs = [['keep', 'Keep', 'castle'], ['foundations', 'Foundations', 'shield'], ['perks', 'Offense & defense', 'swords'], ['wheels', 'Wheels', 'wheel'], ['staff', 'Workers', 'hammer']];
  const views = { keep: keepTab, foundations: foundationTab, perks: perkTab, wheels: wheelTab, staff: staffTab };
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
