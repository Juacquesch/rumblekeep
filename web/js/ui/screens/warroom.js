// Before battle: place heroes in the keep, pick a world, see what is at stake.
import { h, heroPortrait, icon, rewardChips } from '../dom.js';
import { app, show, register, header, rerender, save, toast } from '../app.js';
import { castleSize, builtSlots, GRID_COLS } from '../../core/castle.js';
import { wallName, wallHealth } from '../../core/walls.js';
import { wallImage } from '../../render/castleart.js';
import { HERO_BY_ID, HEROES, RARITIES } from '../../core/data/heroes.js';
import { WHEEL_BY_ID } from '../../core/data/wheels.js';
import { PERK_BY_ID } from '../../core/data/perks.js';
import { BIOMES } from '../../core/data/biomes.js';
import { setCrew } from '../../core/progression.js';
import { winReward } from '../../core/economy.js';
import { aiSkill } from '../../core/ai.js';
import { play } from '../../audio/sound.js';

let held = null; // hero type waiting to be placed

/** "Stone to Iron walls", or one name when every room matches. */
function wallSummary(p) {
  const walls = builtSlots(p.castle.level).map((slot) => p.castle.walls[slot]);
  const low = Math.min(...walls);
  const high = Math.max(...walls);
  return low === high ? `${wallName(low)} walls` : `${wallName(low)} to ${wallName(high)}`;
}
let world = 'random';

export const chosenWorld = () => (world === 'random' ? undefined : world);

function place(type, col, row) {
  const p = app.profile;
  const size = castleSize(p.castle.level);
  const crew = p.castle.crew.map((m) => ({ ...m }));
  const moving = crew.find((m) => m.type === type);
  const there = crew.find((m) => m.col === col && m.row === row);
  if (moving) {
    if (there && there !== moving) {
      there.col = moving.col;
      there.row = moving.row;
    }
    moving.col = col;
    moving.row = row;
  } else if (there) {
    there.type = type;
  } else if (crew.length < size.crew) {
    crew.push({ type, col, row });
  } else {
    play('deny');
    return 'Your crew is full. Drop the hero onto someone to swap them out.';
  }
  setCrew(p, crew);
  play('place');
  save();
  return null;
}

/** A thumbnail of a world: its sky, hills, ground and whatever fills the low places. */
function worldArt(biome) {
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

register('warroom', (root, params) => {
  const p = app.profile;
  const size = castleSize(p.castle.level);

  const drop = (type, col, row) => {
    const error = place(type, col, row);
    held = null;
    rerender();
    if (error) toast(error, 'bad');
  };

  const grid = h('div', { class: 'grid', style: `grid-template-columns:repeat(${size.cols}, auto)` });
  for (let row = size.rows - 1; row >= 0; row--) {
    for (let col = 0; col < size.cols; col++) {
      const member = p.castle.crew.find((m) => m.col === col && m.row === row);
      const wall = p.castle.walls[row * GRID_COLS + col];
      grid.append(h('button', {
        class: `room${member ? ' filled' : ''}${held && member?.type === held ? ' held' : ''}`,
        style: `--wall:url(${wallImage(wall)})`,
        title: `${wallName(wall)} room · ${wallHealth(wall, p.castle.level)} health`,
        draggable: member ? 'true' : null,
        onclick: () => {
          if (held) drop(held, col, row);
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
        : h('span', { class: 'empty' }, '+')));
    }
  }

  const roster = h('div', { class: 'roster scroll' }, HEROES.filter((d) => p.heroes[d.id].unlocked).map((def) => {
    const inCrew = p.castle.crew.some((m) => m.type === def.id);
    return h('button', {
      class: `mini${held === def.id ? ' held' : ''}`,
      style: `border-color:${RARITIES[def.rarity].color}`,
      draggable: 'true',
      title: def.desc,
      onclick: () => {
        held = held === def.id ? null : def.id;
        play('click');
        rerender();
      },
      ondragstart: (e) => e.dataTransfer.setData('text/plain', def.id),
    }, heroPortrait(def.id, 54), h('b', null, def.name), h('small', null, `${def.title} · ${def.role}`), inCrew ? h('i', null, icon('check', 22)) : null);
  }));

  const selected = held && p.castle.crew.some((m) => m.type === held);
  const wheels = WHEEL_BY_ID[p.wheels.equipped];
  const skill = aiSkill(p.level, p.rankPoints);
  const stars = Math.max(1, Math.min(5, 1 + Math.floor(skill * 5)));

  const worlds = h('div', { class: 'worlds' }, [null, ...BIOMES].map((biome) => {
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

  root.append(
    header(params.local ? 'Local PvP' : 'War room'),
    h('div', { class: 'columns' },
      h('section', { class: 'panel grow keep-panel' },
        h('h2', null, `Your keep · ${p.castle.crew.length}/${size.crew} heroes`),
        h('div', { class: 'keep' },
          h('div', { class: 'battlements' }, Array.from({ length: size.cols * 4 }, () => h('i'))),
          grid,
          h('div', { class: 'axles' }, icon('wheel', 58), icon('wheel', 58)),
          h('div', { class: 'facing' }, h('span', null, 'Back'), h('span', null, 'Faces the enemy ▶'))),
        h('p', { class: 'hint' }, held ? `Now click a room for ${HERO_BY_ID[held].name}.` : 'Drag a hero onto a room, or click a hero and then a room.'),
        selected ? h('button', {
          class: 'btn small red',
          onclick: () => {
            if (p.castle.crew.length > 1) setCrew(p, p.castle.crew.filter((m) => m.type !== held));
            held = null;
            save();
            rerender();
          },
        }, `Leave ${HERO_BY_ID[held].name} at home`) : null),
      h('section', { class: 'panel narrow', style: 'display:flex;flex-direction:column;overflow:hidden' }, h('h2', null, 'Heroes'), roster),
      h('section', { class: 'panel narrow plan' },
        h('div', { class: 'scroll' },
          h('h2', null, params.local ? 'Practice match' : 'The rival'),
          params.local
            ? h('p', { class: 'hint' }, 'Player 2 gets a keep matched to yours. No rewards or records.')
            : h('div', { class: 'rival' },
              h('div', { class: 'row' }, h('b', null, 'Strength'), h('span', { class: 'stars' }, Array.from({ length: 5 }, (_, i) => h('span', { class: i < stars ? '' : 'off' }, icon('star', 19))))),
              h('b', { style: 'font-size:12.5px' }, 'Win and take home'),
              h('div', { class: 'chips' }, rewardChips(winReward(p.level)))),
          h('h2', { style: 'margin-top:14px' }, 'World'),
          worlds,
          h('h2', { style: 'margin-top:14px' }, 'Your keep'),
          h('div', { class: 'summary' },
            h('span', { class: 'chip' }, icon('shield', 18), wallSummary(p)),
            h('span', { class: 'chip' }, icon('wheel', 18), `${wheels.name} ${p.wheels.owned[wheels.id]}`),
            p.equipped.map((id) => h('span', { class: 'chip' }, icon(id, 18), `${PERK_BY_ID[id].name} ${p.perks[id]}`))),
          h('button', { class: 'btn small plain', style: 'margin-top:10px', onclick: () => show('workshop') }, 'Change keep')),
        h('button', {
          class: `btn huge gold fight${p.stats.matches ? '' : ' glow'}`,
          onclick: () => {
            play('march');
            held = null;
            show('battle', { mode: params.local ? 'local' : 'ai', biomeId: chosenWorld() });
          },
        }, icon('swords', 34), 'FIGHT'))),
  );
});
