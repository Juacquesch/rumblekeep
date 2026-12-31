// Arranging a keep: heroes into rooms, foundations under them, and a world to fight in.
import { h, icon } from './dom.js';
import { app, rerender, save, toast } from './app.js';
import { crewLimit } from '../core/shape.js';
import { wallName, wallHealth } from '../core/walls.js';
import { keepStage, roomName } from './keepstage.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { heroList } from './herolist.js';
import { trainable } from './herodetail.js';
import { BIOMES } from '../core/data/biomes.js';
import { play } from '../audio/sound.js';

let laying = false; // whether a click on a room lays a foundation
let world = 'random';

export const chosenWorld = () => (world === 'random' ? undefined : world);

export function letGo() {
  laying = false;
}

/**
 * How large the opened keep is drawn: whatever the list and the panel on the right
 * leave over. chrome: the height of everything above and below it.
 */
export function editorSize({ right = 340, chrome = 300 } = {}) {
  const tight = innerWidth <= 1150;
  const wide = innerWidth >= 1400;
  const list = tight ? 280 : wide ? 356 : 320; // as the style sheet has it
  const taken = 110 + list + (wide ? right : Math.min(right, tight ? 290 : 308));
  return {
    width: Math.round(Math.max(340, Math.min(1000, innerWidth - taken))),
    height: Math.round(Math.max(250, Math.min(660, innerHeight - chrome))),
  };
}

/** What a room does with a hero dragged onto it. */
const dropTarget = (p, drop) => ({
  ondragover: (e) => {
    e.preventDefault();
    e.currentTarget.classList.add('over');
  },
  ondragleave: (e) => e.currentTarget.classList.remove('over'),
  ondrop: (e) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('text/plain');
    if (HERO_BY_ID[type] && p.heroes[type].unlocked) drop(type);
  },
});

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
 * The parts of a screen that arrange one player's keep: the opened keep itself, the
 * list of heroes, and what the detail panel needs to bring one along or leave them.
 * side: { crew, setCrew(list), beams, layBeam(col, row), loadout(), chosen, choose(id),
 *         recruitedOnly }
 */
export function keepEditor(side, size = editorSize()) {
  const p = app.profile;
  const built = p.castle.rooms;
  const limit = crewLimit(built.length);
  const { chosen, crew } = side;
  if (!p.castle.foundations) laying = false;
  const done = () => {
    save();
    rerender();
  };
  const choose = (id) => {
    laying = false;
    side.choose(id);
    rerender();
  };
  const deny = (text) => {
    play('deny');
    toast(text, 'bad');
  };

  /** Puts a hero in a room, and keeps them in view. */
  const place = (type, col, row) => {
    const next = moved(crew, limit, type, col, row);
    if (!next) {
      deny('Your keep is full. Take someone out, or drag onto the hero to swap them.');
      return;
    }
    side.setCrew(next);
    side.choose(type);
    play('place');
    done();
  };
  // Whoever is added without a room in mind takes a free one, the ground floor first.
  const freeRoom = () => [...built].sort((a, b) => a.r - b.r || b.c - a.c)
    .find((room) => !crew.some((m) => m.col === room.c && m.row === room.r));
  const tools = {
    crew,
    limit,
    add(id) {
      const room = freeRoom();
      if (crew.length >= limit || !room) deny('Your keep is full.');
      else place(id, room.c, room.r);
    },
    remove(id) {
      if (crew.length < 2) {
        deny('A keep needs at least one hero.');
        return;
      }
      side.setCrew(crew.filter((m) => m.type !== id));
      side.choose(id);
      play('click');
      done();
    },
    swap(id, out) {
      const there = crew.find((m) => m.type === out);
      place(id, there.col, there.row);
    },
  };
  const toggle = (id) => {
    if (crew.some((m) => m.type === id)) tools.remove(id);
    else if (crew.length < limit) tools.add(id);
    else {
      // Shows who could make way.
      choose(id);
      toast('Your keep is full. Pick who makes way.');
    }
  };

  const click = (col, row, member) => {
    if (laying) {
      const result = side.layBeam(col, row);
      play(result.ok ? 'place' : 'deny');
      if (!result.ok) toast(result.error, 'bad');
      done();
    } else if (member) {
      play('click');
      choose(member.type);
    } else if (chosen && p.heroes[chosen].unlocked) place(chosen, col, row);
    else deny('Pick a hero from the list first.');
  };
  const rows = 1 + Math.max(...built.map((room) => room.r));
  const keep = h('div', { class: `keep-open${laying ? ' laying' : ''}` },
    keepStage(built, side.loadout(), (at) => built.map((room) => {
      const { c: col, r: row } = room;
      const member = crew.find((m) => m.col === col && m.row === row);
      const who = member ? `${HERO_BY_ID[member.type].name} · ` : '';
      return h('button', {
        class: `seat${member ? ' filled' : ''}${member && member.type === chosen ? ' held' : ''}`,
        style: at(col, row),
        title: `${who}${wallName(room.w)} room · ${wallHealth(room.w, p.castle.level)} health`,
        'aria-label': `${who}${wallName(room.w)} room, ${roomName(built, col, row)}`,
        draggable: member && !laying ? 'true' : null,
        onclick: () => click(col, row, member),
        ondragstart: (e) => e.dataTransfer.setData('text/plain', member.type),
        ...dropTarget(p, (type) => place(type, col, row)),
      }, member
        ? [h('span', null, HERO_BY_ID[member.type].name), h('i', null, String(p.heroes[member.type].level))]
        : h('b', null, '+'));
    }), { size, cutaway: true, fill: true }),
    h('div', { class: 'facing' }, h('span', null, 'Back'), h('span', null, 'Faces the enemy ▶')));

  let tip = 'Drag heroes onto rooms. Click one to see them.';
  if (chosen && p.heroes[chosen].unlocked) {
    const { name } = HERO_BY_ID[chosen];
    if (crew.some((m) => m.type === chosen)) tip = `Click an empty room to move ${name}, or drag heroes onto rooms.`;
    else if (crew.length < limit) tip = `Click an empty room to put ${name} there, or drag heroes onto rooms.`;
    else tip = `Your keep is full. Drag ${name} onto a hero to swap them.`;
  }
  if (laying) tip = 'Click an upper room to lay a foundation under it, or to lift one.';
  const actions = p.castle.foundations && rows > 1 ? h('div', { class: 'row centred' }, h('button', {
    class: `btn small${laying ? ' gold' : ' plain'}`,
    onclick: () => {
      laying = !laying;
      play('click');
      rerender();
    },
  }, icon('shield', 18), laying ? 'Done with foundations' : `Foundations ${side.beams.length}/${p.castle.foundations}`)) : null;

  const list = heroList({
    heroes: p.heroes,
    cards: p.cards,
    crew,
    chosen,
    choose,
    toggle,
    recruitedOnly: side.recruitedOnly,
    ready: side.recruitedOnly ? null : (def) => trainable(p, def),
  });

  return { keep, tip: h('p', { class: 'hint' }, tip), actions, list, tools, limit };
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
