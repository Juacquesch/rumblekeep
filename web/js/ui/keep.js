// Setting up a keep before a fight: heroes into rooms, foundations under them, and a world.
import { h, heroPortrait, icon } from './dom.js';
import { app, rerender, save, toast } from './app.js';
import { roomAt, crewLimit, towerColumns } from '../core/shape.js';
import { wallName, wallHealth } from '../core/walls.js';
import { wallImage } from '../render/castleart.js';
import { HERO_BY_ID, HEROES, RARITIES } from '../core/data/heroes.js';
import { BIOMES } from '../core/data/biomes.js';
import { play } from '../audio/sound.js';

let held = null; // hero type waiting to be placed
let laying = false; // whether a click on a room lays a foundation
let world = 'random';

export const chosenWorld = () => (world === 'random' ? undefined : world);

export function letGo() {
  held = null;
  laying = false;
}

/** The crew after putting `type` in a room, swapping with whoever is there. Null if it cannot. */
function moved(crew, limit, type, col, row) {
  const next = crew.map((m) => ({ ...m }));
  const moving = next.find((m) => m.type === type);
  const there = next.find((m) => m.col === col && m.row === row);
  if (moving) {
    if (there && there !== moving) Object.assign(there, { col: moving.col, row: moving.row });
    Object.assign(moving, { col, row });
  } else if (there) {
    there.type = type;
  } else if (next.length < limit) {
    next.push({ type, col, row });
  } else {
    return null;
  }
  return next;
}

/**
 * The parts of the screen that arrange one player's keep.
 * side: { crew, setCrew(list), beams, layBeam(col, row) }
 */
export function keepEditor(side) {
  const p = app.profile;
  const built = p.castle.rooms;
  const limit = crewLimit(built.length);
  if (!p.castle.foundations) laying = false;
  const done = () => {
    save();
    rerender();
  };

  const drop = (type, col, row) => {
    const next = moved(side.crew, limit, type, col, row);
    held = null;
    if (next) {
      side.setCrew(next);
      play('place');
    } else {
      play('deny');
      toast('Your crew is full. Drop the hero onto someone to swap them out.', 'bad');
    }
    done();
  };

  const first = Math.min(...built.map((room) => room.c));
  const cols = 1 + Math.max(...built.map((room) => room.c)) - first;
  const rows = 1 + Math.max(...built.map((room) => room.r));
  const towers = towerColumns(built);

  const rooms = h('div', { class: `grid${laying ? ' laying' : ''}`, style: `grid-template-columns:repeat(${cols}, auto)` });
  for (let row = rows - 1; row >= 0; row--) {
    for (let col = first; col < first + cols; col++) {
      const room = roomAt(built, col, row);
      if (!room) {
        rooms.append(h('i', { class: 'cell void' }, h('i', { class: 'room' })));
        continue;
      }
      const member = side.crew.find((m) => m.col === col && m.row === row);
      const wall = room.w;
      const beamed = side.beams.some((b) => b.col === col && b.row === row);
      const top = roomAt(built, col, row + 1) ? '' : towers.has(col) ? ' tower' : ' top';
      rooms.append(h('div', { class: `cell${top}` }, h('button', {
        class: `room${member ? ' filled' : ''}${held && member?.type === held ? ' held' : ''}${beamed ? ' beamed' : ''}`,
        style: `--wall:url(${wallImage(wall)})`,
        title: `${member ? `${HERO_BY_ID[member.type].name} · ` : ''}${wallName(wall)} room · ${wallHealth(wall, p.castle.level)} health`,
        draggable: member && !laying ? 'true' : null,
        onclick: () => {
          if (laying) {
            const result = side.layBeam(col, row);
            play(result.ok ? 'place' : 'deny');
            if (!result.ok) toast(result.error, 'bad');
            done();
          } else if (held) drop(held, col, row);
          else if (member) {
            held = member.type;
            play('click');
            rerender();
          }
        },
        ondragstart: (e) => e.dataTransfer.setData('text/plain', member.type),
        ondragover: (e) => {
          e.preventDefault();
          e.currentTarget.classList.add('over');
        },
        ondragleave: (e) => e.currentTarget.classList.remove('over'),
        ondrop: (e) => {
          e.preventDefault();
          const type = e.dataTransfer.getData('text/plain');
          if (HERO_BY_ID[type] && p.heroes[type].unlocked) drop(type, col, row);
        },
      }, member
        ? [heroPortrait(member.type, 70), h('span', null, `${HERO_BY_ID[member.type].name} · ${p.heroes[member.type].level}`)]
        : h('span', { class: 'empty' }, '+'))));
    }
  }

  // Past six columns or four floors the rooms are too small to carry names.
  const keep = h('div', { class: `keep${cols > 6 || rows > 4 ? ' dense' : ''}`, style: `--cols:${cols};--rows:${rows}` },
    rooms,
    h('div', { class: 'axles' }, icon('wheel', 58), icon('wheel', 58)),
    h('div', { class: 'facing' }, h('span', null, 'Back'), h('span', null, 'Faces the enemy ▶')));

  let tip = 'Drag a hero onto a room, or click a hero and then a room.';
  if (held) tip = `Now click a room for ${HERO_BY_ID[held].name}.`;
  if (laying) tip = 'Click an upper room to lay a foundation under it, or to lift one.';
  const actions = h('div', { class: 'row centred' },
    p.castle.foundations && rows > 1 ? h('button', {
      class: `btn small${laying ? ' gold' : ' plain'}`,
      onclick: () => {
        laying = !laying;
        held = null;
        play('click');
        rerender();
      },
    }, icon('shield', 18), laying ? 'Done with foundations' : `Foundations ${side.beams.length}/${p.castle.foundations}`) : null,
    held && side.crew.some((m) => m.type === held) ? h('button', {
      class: 'btn small red',
      onclick: () => {
        if (side.crew.length > 1) side.setCrew(side.crew.filter((m) => m.type !== held));
        held = null;
        done();
      },
    }, `Leave ${HERO_BY_ID[held].name} at home`) : null);

  const roster = h('div', { class: 'roster scroll' }, HEROES.filter((d) => p.heroes[d.id].unlocked).map((def) => {
    const inCrew = side.crew.some((m) => m.type === def.id);
    return h('button', {
      class: `mini${held === def.id ? ' held' : ''}`,
      style: `border-color:${RARITIES[def.rarity].color}`,
      draggable: 'true',
      title: def.desc,
      onclick: () => {
        held = held === def.id ? null : def.id;
        laying = false;
        play('click');
        rerender();
      },
      ondragstart: (e) => e.dataTransfer.setData('text/plain', def.id),
    }, heroPortrait(def.id, 54), h('b', null, def.name), h('small', null, `${def.title} · ${def.role}`), inCrew ? h('i', null, icon('check', 22)) : null);
  }));

  return { keep, tip: h('p', { class: 'hint' }, tip), actions, roster, limit };
}

/** A thumbnail of a world: its sky, hills, ground and whatever fills the low places. */
export function worldArt(biome) {
  const c = h('canvas', { width: 180, height: 88 });
  const ctx = c.getContext('2d');
  if (!biome) {
    const g = ctx.createLinearGradient(0, 0, 180, 88);
    ['#5fb8f2', '#7b4a93', '#f0813a'].forEach((color, i) => g.addColorStop(i / 2, color));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 180, 88);
    ctx.fillStyle = '#fff';
    ctx.font = '900 56px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 90, 48);
    return c;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 88);
  biome.sky.forEach((color, i) => sky.addColorStop(i / (biome.sky.length - 1), color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 180, 88);
  const ridge = (color, points) => {
    ctx.beginPath();
    ctx.moveTo(0, 88);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(180, 88);
    ctx.fillStyle = color;
    ctx.fill();
  };
  ridge(biome.far, [[0, 52], [34, 26], [66, 48], [104, 20], [146, 50], [180, 34]]);
  ridge(biome.mid, [[0, 58], [46, 46], [92, 62], [134, 44], [180, 58]]);
  ridge(biome.ground.soil, [[0, 62], [58, 62], [78, 82], [104, 82], [122, 64], [180, 64]]);
  ctx.strokeStyle = biome.ground.top;
  ctx.lineWidth = 6;
  ctx.beginPath();
  [[0, 62], [58, 62], [78, 82], [104, 82], [122, 64], [180, 64]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.fillStyle = biome.liquid.color;
  ctx.fillRect(68, 79, 46, 9);
  return c;
}

export const worldPicker = () => h('div', { class: 'worlds' }, [null, ...BIOMES].map((biome) => {
  const id = biome?.id || 'random';
  return h('button', {
    class: `world-pick${world === id ? ' on' : ''}`,
    title: biome ? biome.blurb : 'A different world every time',
    onclick: () => {
      world = id;
      play('click');
      rerender();
    },
  }, worldArt(biome), h('span', null, biome ? biome.name.split(' ')[0] : 'Surprise'));
}));
