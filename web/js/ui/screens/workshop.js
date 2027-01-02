// Upgrades: the keep itself, what stands in its hull, its wheels and the workers.
import { h, icon, priceTag, bar } from '../dom.js';
import { app, register, header, rerender, buy } from '../app.js';
import { sanitizeLoadout, buildCastle, MAX_CASTLE_LEVEL } from '../../core/castle.js';
import {
  roomAt, baseOf, canBuild, crewLimit, nextCrewAt, beamLimit, buildSpots, BEAM_ROOMS, MAX_ROOMS,
} from '../../core/shape.js';
import { gearIcon } from '../gearicon.js';
import { PERKS, PERK_BY_ID, STAFF, MAX_STAFF_LEVEL, maxPerkLevel } from '../../core/data/perks.js';
import { WHEELS, WHEEL_BY_ID, wheelStats, MAX_WHEEL_LEVEL } from '../../core/data/wheels.js';
import {
  priceOf, staffDiscount, buildRoom, demolishRoom, demolishBlock, refundOf, upgradeWall, upgradePerk, togglePerk,
  buyFoundation, placeFoundation, foundationSpots,
  buyWheels, upgradeWheels, equipWheels, trainStaff, workshopOffers,
} from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { wallImage } from '../../render/castleart.js';
import { MAX_WALL, wallName, wallHealth } from '../../core/walls.js';
import { CELL_H, BASE_H, MAX_FOUNDATIONS } from '../../core/config.js';
import { foundationCost } from '../../core/economy.js';
import { canAfford } from '../../core/wallet.js';
import { play } from '../../audio/sound.js';
import { keepStage, roomName } from '../keepstage.js';
import { tileRow, wheelArt, PERK_FACTS, SPOTS } from '../gearpick.js';

let tab = 'keep';
let chosen = null; // { c, r } of the room or free place being worked on
const viewed = { offense: null, defense: null, wheels: null }; // the tile being looked at, per row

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

/** A wall to fortify, and a way to tear the room down. */
function roomCard(p, { c, r }) {
  const rooms = p.castle.rooms;
  const level = roomAt(rooms, c, r).w;
  const maxed = level >= MAX_WALL;
  const bonus = r === 0 && p.equipped.includes('bulwark') ? 1 + 0.1 * p.perks.bulwark : 1;
  const health = (wall) => Math.round(wallHealth(wall, p.castle.level) * bonus);
  const swatch = (wall) => `background-image:url(${wallImage(wall)})`;
  const block = demolishBlock(rooms, c, r);
  const refund = block ? null : refundOf(p, c, r);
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
      ], { spare: spots.some((spot) => !rooms.some((room) => room.r >= spot.r)) ? 1 : 0 }),
      h('p', { class: 'hint' }, 'Click a room to work on it, or a + to build there.')),
    h('section', { class: 'panel', style: 'width:430px;flex:none;max-width:46%' },
      h('div', { class: 'upgrade-card' },
        emblem('castle', `Level ${p.castle.level}`),
        h('div', { class: 'grow' },
          h('h3', null, 'Castle'),
          bar(n / MAX_ROOMS, `${n} of ${MAX_ROOMS} rooms`),
          delta([['Heroes', crewLimit(n)], ['Foundations', `${beamLimit(n)} of ${MAX_FOUNDATIONS}`]]),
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

const stat = (name, value, max) => h('div', { class: 'stat' }, h('span', null, name), bar(value / max, ''));

/** The whole keep, with its two spots to click, above the row of what can be picked. */
function fitOut(p, side, card, tiles) {
  const loadout = loadoutOf(p);
  // As much of the panel as there is: the keep is shown whole, roofs and all.
  const size = {
    width: Math.round(Math.max(420, Math.min(760, innerWidth - 500))),
    height: Math.round(Math.max(260, Math.min(680, innerHeight - 372))),
  };
  return h('div', { class: 'fit' },
    h('div', { class: 'columns' },
      h('section', { class: 'panel grow stage fit-stage' },
        keepStage(p.castle.rooms, loadout, (place, port) => Object.keys(SPOTS).map((spot) => h('button', {
          class: `port-spot${side === spot ? ' on' : ''}`,
          style: port(spot),
          title: `${SPOTS[spot]} spot`,
          'aria-label': `${SPOTS[spot]} spot`,
          onclick: () => show(spot),
        })), { size }),
        h('p', { class: 'hint' }, side === 'wheels'
          ? 'Your keep rolls on the wheels you pick below.'
          : 'One spot for offense, one for defense. A hit on the room above wears down what stands in it.')),
      h('section', { class: 'panel fit-card scroll' }, card)),
    h('section', { class: 'panel fit-tiles' }, tiles));
}

function show(next) {
  tab = next;
  play('tab');
  rerender();
}

function perkView(p, side) {
  const items = PERKS.filter((x) => x.side === side);
  const inPlace = p.equipped.find((id) => PERK_BY_ID[id].side === side) || null;
  const id = viewed[side] || inPlace || items[0].id;
  const perk = PERK_BY_ID[id];
  const level = p.perks[id] || 0;
  const facts = PERK_FACTS[id];
  // What it could take before being knocked out, standing in its spot under the keep as built.
  const sturdy = buildCastle(sanitizeLoadout({ ...loadoutOf(p), perks: { [id]: level || 1 } }), 0, 0).mounts[0];
  const card = [
    h('h2', null, perk.name),
    h('div', { class: 'row centred' },
      h('span', { class: 'chip' }, level ? `Level ${level}` : 'Not built'),
      perk.gear ? h('span', { class: 'chip rare' }, 'Gear') : null,
      inPlace === id ? h('span', { class: 'chip here' }, 'In place') : null),
    h('div', { class: 'fit-art' }, gearIcon(id, 92)),
    h('p', { class: 'hint center' }, perk.desc),
    delta([
      [level ? 'Now:' : 'At level 1:', facts.effect(level || 1), level && level < maxPerkLevel(id) ? facts.effect(level + 1) : undefined],
      ['Works:', facts.when.toLowerCase()],
      ['Durability:', sturdy ? `${sturdy.max} health` : 'cannot be knocked out'],
    ]),
    level < maxPerkLevel(id)
      ? upgradeButton(level ? 'Level up' : 'Build', priceOf.perk(p, id), (q) => upgradePerk(q, id), level ? `${perk.name} improved.` : `${perk.name} built!`)
      : h('span', { class: 'maxed' }, icon('check', 22), 'Max'),
    level ? h('button', {
      class: `btn small ${inPlace === id ? 'plain' : 'green'}`,
      onclick: () => buy((q) => togglePerk(q, id)),
    }, inPlace === id ? 'Take it out' : 'Put it in') : null,
  ];
  const tiles = tileRow(items.map((x) => ({
    id: x.id,
    name: x.name,
    art: gearIcon(x.id, 58),
    level: p.perks[x.id] || 0,
    locked: !p.perks[x.id],
    used: inPlace === x.id,
  })), id, (next) => {
    viewed[side] = next;
    play('click');
    rerender();
  });
  return fitOut(p, side, card, tiles);
}

function wheelView(p) {
  const id = viewed.wheels || p.wheels.equipped;
  const w = WHEEL_BY_ID[id];
  const owned = p.wheels.owned[id];
  const stats = wheelStats(id, owned || 1);
  const on = p.wheels.equipped === id;
  const card = [
    h('h2', null, w.name),
    h('div', { class: 'row centred' },
      h('span', { class: 'chip' }, owned ? `Level ${owned}` : 'Not owned'),
      on ? h('span', { class: 'chip here' }, 'In use') : null),
    h('div', { class: 'fit-art' }, wheelArt(id, 150, 92)),
    h('p', { class: 'hint center' }, w.desc),
    stat('Distance', stats.drive, 340),
    stat('Climbing', Math.min(stats.grip, 1.9), 1.9),
    stat('Steadiness', stats.stability + 0.5, 1.45),
    !owned ? upgradeButton('Buy', priceOf.wheelBuy(p, id), (q) => buyWheels(q, id), `${w.name} fitted!`) : null,
    owned && owned < MAX_WHEEL_LEVEL ? upgradeButton('Level up', priceOf.wheelUp(p, id), (q) => upgradeWheels(q, id), `${w.name} improved.`) : null,
    owned === MAX_WHEEL_LEVEL ? h('span', { class: 'maxed' }, icon('check', 22), 'Max') : null,
    owned && !on ? h('button', { class: 'btn small green', onclick: () => buy((q) => equipWheels(q, id)) }, 'Put them on') : null,
  ];
  const tiles = tileRow(WHEELS.map((x) => ({
    id: x.id,
    name: x.name,
    art: wheelArt(x.id),
    level: p.wheels.owned[x.id] || 0,
    locked: !p.wheels.owned[x.id],
    used: p.wheels.equipped === x.id,
  })), id, (next) => {
    viewed.wheels = next;
    play('click');
    rerender();
  });
  return fitOut(p, 'wheels', card, tiles);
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
  const tabs = [['keep', 'Keep', 'castle'], ['foundations', 'Foundations', 'stone'], ['wheels', 'Wheels', 'wheel'], ['offense', 'Offense', 'swords'], ['defense', 'Defense', 'shield'], ['staff', 'Workers', 'hammer']];
  const views = {
    keep: keepTab, foundations: foundationTab, wheels: wheelView, offense: (q) => perkView(q, 'offense'), defense: (q) => perkView(q, 'defense'), staff: staffTab,
  };
  const offers = workshopOffers(p);
  root.append(
    header('Castle workshop'),
    h('nav', { class: 'seg' }, tabs.map(([id, label, art]) => h('button', {
      class: `tab${tab === id ? ' on' : ''}`,
      onclick: () => {
        tab = id;
        play('tab');
        rerender();
      },
    }, icon(art, 22), label, offers[id] ? h('i', { class: 'tally', title: `${offers[id]} you can pay for` }, String(offers[id])) : null))),
    views[tab](p),
  );
});
