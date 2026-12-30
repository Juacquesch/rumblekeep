// Before battle: place heroes in the castle grid and pick a world.
import { h, heroPortrait } from '../dom.js';
import { app, show, register, header, rerender, save } from '../app.js';
import { castleSize, cellHealth, FORT_TIERS, fortTier } from '../../core/castle.js';
import { HERO_BY_ID, HEROES, RARITIES } from '../../core/data/heroes.js';
import { WHEEL_BY_ID } from '../../core/data/wheels.js';
import { PERK_BY_ID } from '../../core/data/perks.js';
import { BIOMES } from '../../core/data/biomes.js';
import { setCrew } from '../../core/progression.js';
import { play } from '../../audio/sound.js';

let held = null; // hero type waiting to be placed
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
  play('click');
  save();
  return null;
}

register('warroom', (root, params) => {
  const p = app.profile;
  const size = castleSize(p.castle.level);
  const note = h('p', { class: 'hint' }, held
    ? `Now click a room for ${HERO_BY_ID[held].name}.`
    : 'Drag a hero onto a room, or click a hero and then a room. The right side faces the enemy.');

  const drop = (type, col, row) => {
    const error = place(type, col, row);
    held = null;
    rerender();
    if (error) app.root.querySelector('.hint').textContent = error;
  };

  const grid = h('div', { class: 'grid', style: `grid-template-columns:repeat(${size.cols}, 96px)` });
  for (let row = size.rows - 1; row >= 0; row--) {
    for (let col = 0; col < size.cols; col++) {
      const member = p.castle.crew.find((m) => m.col === col && m.row === row);
      const cell = h('button', {
        class: `room${member ? ' filled' : ''}${held && member?.type === held ? ' held' : ''}`,
        draggable: member ? 'true' : null,
        onclick: () => {
          if (held) drop(held, col, row);
          else if (member) {
            held = member.type;
            rerender();
          }
        },
        ondragstart: (e) => e.dataTransfer.setData('text/plain', member.type),
        ondragover: (e) => e.preventDefault(),
        ondrop: (e) => {
          e.preventDefault();
          const type = e.dataTransfer.getData('text/plain');
          if (HERO_BY_ID[type] && p.heroes[type].unlocked) drop(type, col, row);
        },
      }, member ? [heroPortrait(member.type, 66), h('span', null, `${HERO_BY_ID[member.type].name} ${p.heroes[member.type].level}`)] : h('span', { class: 'empty' }, 'empty'));
      grid.append(cell);
    }
  }

  const roster = h('div', { class: 'roster scroll' }, HEROES.filter((d) => p.heroes[d.id].unlocked).map((def) => {
    const inCrew = p.castle.crew.some((m) => m.type === def.id);
    return h('button', {
      class: `mini${held === def.id ? ' held' : ''}${inCrew ? ' used' : ''}`,
      style: `border-color:${RARITIES[def.rarity].color}`,
      draggable: 'true',
      title: def.desc,
      onclick: () => {
        held = held === def.id ? null : def.id;
        play('click');
        rerender();
      },
      ondragstart: (e) => e.dataTransfer.setData('text/plain', def.id),
    }, heroPortrait(def.id, 52), h('b', null, def.name), h('small', null, `${def.title} · ${def.role}`), inCrew ? h('i', null, 'aboard') : null);
  }));

  const selected = held && p.castle.crew.some((m) => m.type === held);
  const worlds = h('select', {
    onchange: (e) => { world = e.target.value; },
  }, h('option', { value: 'random' }, 'Surprise me'), BIOMES.map((b) => h('option', { value: b.id }, b.name)));
  worlds.value = world;

  const wheels = WHEEL_BY_ID[p.wheels.equipped];
  root.append(
    header(params.local ? 'Two players, one Mac' : 'War room'),
    h('div', { class: 'columns' },
      h('section', { class: 'panel' },
        h('h2', null, `Your keep · ${p.castle.crew.length}/${size.crew} heroes`),
        grid,
        note,
        selected ? h('button', {
          class: 'btn small plain',
          onclick: () => {
            if (p.castle.crew.length > 1) setCrew(p, p.castle.crew.filter((m) => m.type !== held));
            held = null;
            save();
            rerender();
          },
        }, `Leave ${HERO_BY_ID[held].name} at home`) : null),
      h('section', { class: 'panel narrow' }, h('h2', null, 'Heroes'), roster),
      h('section', { class: 'panel narrow' },
        h('h2', null, 'Battle plan'),
        h('dl', null,
          h('dt', null, 'Walls'), h('dd', null, `${FORT_TIERS[fortTier(p.castle.fort)]} · ${cellHealth(p.castle.fort, p.castle.level)} per room`),
          h('dt', null, 'Wheels'), h('dd', null, `${wheels.name} ${p.wheels.owned[wheels.id]}`),
          h('dt', null, 'Perks'), h('dd', null, p.equipped.length ? p.equipped.map((id) => `${PERK_BY_ID[id].name} ${p.perks[id]}`).join(', ') : 'None fitted yet'),
          h('dt', null, 'World'), h('dd', null, worlds)),
        h('button', { class: 'btn small plain', onclick: () => show('workshop') }, 'Change castle'),
        params.local ? h('p', { class: 'hint' }, 'Player 2 gets a keep matched to yours. Practice only: no rewards or records.') : null,
        h('button', {
          class: 'btn huge',
          onclick: () => {
            play('click');
            held = null;
            show('battle', { mode: params.local ? 'local' : 'ai', biomeId: chosenWorld() });
          },
        }, 'To battle!'))),
  );
});
