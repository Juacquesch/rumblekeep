// Creator mode: set both keeps exactly as wanted, then fight them.
import { h, heroPortrait, icon, clear } from '../dom.js';
import { app, show, register, rerender, modal, toast } from '../app.js';
import { openBench, saveBenchData } from './data.js';
import { keepStage, roomName } from '../screens/workshop.js';
import { worldArt } from '../keep.js';
import { gearIcon } from '../gearicon.js';
import * as bench from '../../core/bench.js';
import {
  roomAt, baseOf, buildSpots, canDemolish, crewLimit, beamLimit, BEAM_ROOMS, MAX_ROOMS,
} from '../../core/shape.js';
import { HEROES, HERO_BY_ID, RARITIES, MAX_HERO_LEVEL } from '../../core/data/heroes.js';
import { PERKS, MAX_PERK_LEVEL } from '../../core/data/perks.js';
import { WHEELS, MAX_WHEEL_LEVEL } from '../../core/data/wheels.js';
import { BIOMES, BIOME_BY_ID } from '../../core/data/biomes.js';
import { MAX_WALL, wallName, wallHealth } from '../../core/walls.js';
import { mountable } from '../../core/castle.js';
import { loadoutOf } from '../../core/profile.js';
import { wallImage } from '../../render/castleart.js';
import { play } from '../../audio/sound.js';

let which = 'mine'; // whose keep is on the stage
let tab = 'room';
let chosen = null; // { c, r }

const spec = () => app.bench[which];
const other = () => (which === 'mine' ? 'foe' : 'mine');
const NAMES = { mine: 'My test keep', foe: 'Opponent' };

/** Saves, clicks and redraws after a change to the bench. */
function changed(sound = 'click') {
  saveBenchData();
  play(sound);
  rerender();
}

function deny(message) {
  play('deny');
  toast(message, 'bad');
}

const stepper = (label, value, lo, hi, set, text = String(value)) => h('div', { class: 'stepper' },
  h('button', { class: 'step', title: `Lower ${label}`, 'aria-label': `Lower ${label}`, disabled: value <= lo, onclick: () => set(value - 1) }, '−'),
  h('b', null, text),
  h('button', { class: 'step', title: `Raise ${label}`, 'aria-label': `Raise ${label}`, disabled: value >= hi, onclick: () => set(value + 1) }, '+'));

const toggle = (label, on, set, title) => h('button', {
  class: `chip toggle${on ? ' on' : ''}`, 'aria-pressed': String(on), title, onclick: () => set(!on),
}, label);

const choice = (options, value, set) => h('div', { class: 'seg' }, options.map(([id, label]) => h('button', {
  class: value === id ? 'on' : '', 'aria-pressed': String(value === id), onclick: () => set(id),
}, label)));

function selection() {
  const { rooms } = spec();
  if (chosen) {
    if (roomAt(rooms, chosen.c, chosen.r)) return { ...chosen, built: true };
    if (buildSpots(rooms).some((s) => s.c === chosen.c && s.r === chosen.r)) return { ...chosen, built: false };
  }
  const first = spec().crew[0];
  return { c: first.col, r: first.row, built: true };
}

// ---- The keep on the stage ----

function stage() {
  const { rooms } = spec();
  const at = selection();
  const on = (c, r) => (at.c === c && at.r === r ? ' on' : '');
  const spots = buildSpots(rooms);
  const size = {
    width: Math.round(Math.max(440, Math.min(820, innerWidth - 470))),
    height: Math.round(Math.max(300, Math.min(580, innerHeight - 290))),
  };
  const pick = (c, r) => {
    chosen = { c, r };
    tab = 'room';
    play('click');
    rerender();
  };
  return keepStage(rooms, bench.toLoadout(spec()), (place) => [
    ...rooms.map((room) => {
      // Who stands in the room shows on it, level and all.
      const member = bench.memberAt(spec(), room.c, room.r);
      const who = member ? `${HERO_BY_ID[member.type].name}, level ${member.level} · ` : '';
      return h('button', {
        class: `build-room${on(room.c, room.r)}`,
        style: place(room.c, room.r),
        title: `${who}${wallName(room.w)} · ${roomName(rooms, room.c, room.r)}`,
        'aria-label': `${who}${wallName(room.w)} room, ${roomName(rooms, room.c, room.r)}`,
        onclick: () => pick(room.c, room.r),
      }, member ? [heroPortrait(member.type, 40), h('i', null, String(member.level))] : null);
    }),
    ...spots.map((s) => h('button', {
      class: `build-spot${on(s.c, s.r)}`,
      style: place(s.c, s.r),
      title: s.r ? 'Build a room here' : 'Widen the base here',
      'aria-label': `Build at ${roomName(rooms, s.c, s.r)}`,
      // Nothing costs anything here, so a + builds at once.
      onclick: () => {
        bench.buildRoom(spec(), s.c, s.r);
        chosen = { c: s.c, r: s.r };
        tab = 'room';
        changed('place');
      },
    }, h('span', null, '+'))),
  ], spots.some((spot) => !rooms.some((room) => room.r >= spot.r)) ? 1 : 0, size);
}

// ---- The panel beside it ----

function heroPicker(c, r) {
  const aboard = new Set(spec().crew.map((m) => m.type));
  let box = null;
  const cards = HEROES.map((def) => h('button', {
    class: `mini${aboard.has(def.id) ? ' aboard' : ''}`,
    style: `border-color:${RARITIES[def.rarity].color}`,
    title: def.desc,
    onclick: () => {
      box.close();
      if (bench.placeHero(spec(), def.id, c, r)) changed('place');
      else deny(`A keep of this size holds ${crewLimit(spec().rooms.length)} heroes. Take one out first, or click the room of the one to replace.`);
    },
  }, heroPortrait(def.id, 54), h('b', null, def.name), h('small', null, `${def.title} · ${def.role}`), aboard.has(def.id) ? h('i', null, icon('check', 22)) : null));
  box = modal({ title: 'Who stands here?', wide: true, body: h('div', { class: 'pick-heroes' }, cards), actions: [{ label: 'Cancel', kind: 'plain' }] });
}

function heroBox(member) {
  const def = HERO_BY_ID[member.type];
  return h('div', { class: 'bench-hero' },
    heroPortrait(member.type, 54),
    h('div', { class: 'grow' }, h('b', null, def.name), h('small', null, `${def.title} · ${def.role}`)),
    stepper(`${def.name}'s level`, member.level, 1, MAX_HERO_LEVEL, (v) => {
      bench.setHeroLevel(spec(), member.type, v);
      changed();
    }, `Lv ${member.level}`));
}

function roomPanel() {
  const s = spec();
  const at = selection();
  const { c, r } = at;
  if (!at.built) {
    return [
      h('h3', null, 'Free place', h('em', null, roomName(s.rooms, c, r))),
      h('button', {
        class: 'btn green',
        onclick: () => {
          bench.buildRoom(s, c, r);
          changed('place');
        },
      }, 'Build a room here'),
    ];
  }
  const room = roomAt(s.rooms, c, r);
  const member = bench.memberAt(s, c, r);
  const beamed = s.beams.some((b) => b.col === c && b.row === r);
  const beams = beamLimit(s.rooms.length);
  const health = Math.round(wallHealth(room.w, bench.castleLevelFor(s.rooms)) * (r === 0 && s.perks.bulwark ? 1 + 0.1 * s.perks.bulwark : 1));
  return [
    h('h3', null, wallName(room.w), h('em', null, `${roomName(s.rooms, c, r)} · ${health} health`)),
    h('div', { class: 'materials' }, Array.from({ length: MAX_WALL }, (_, i) => h('button', {
      class: i + 1 === room.w ? 'on' : '',
      style: `background-image:url(${wallImage(i + 1)})`,
      title: wallName(i + 1),
      'aria-label': wallName(i + 1),
      onclick: () => {
        bench.setWall(s, c, r, i + 1);
        changed('place');
      },
    }))),
    h('button', {
      class: 'btn small plain',
      onclick: () => {
        bench.setAllWalls(s, room.w);
        changed('upgrade');
      },
    }, `All rooms in ${wallName(room.w)}`),
    h('h4', null, 'Hero in this room'),
    member ? heroBox(member) : h('p', { class: 'hint' }, 'Nobody stands here.'),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn small', onclick: () => { play('click'); heroPicker(c, r); } }, member ? 'Change hero' : 'Put a hero here'),
      member && s.crew.length > 1 ? h('button', {
        class: 'btn small plain',
        onclick: () => {
          bench.removeHero(s, member.type);
          changed();
        },
      }, 'Take out') : null),
    r > 0 ? h('h4', null, 'Under this room') : null,
    r > 0 ? (beams
      ? toggle(`Foundation (${s.beams.length} of ${beams} in use)`, beamed, () => {
        bench.toggleBeam(s, c, r);
        changed('place');
      })
      : h('p', { class: 'hint' }, `Foundations come with ${BEAM_ROOMS[0]} rooms.`)) : null,
    h('div', { class: 'tear' },
      canDemolish(s.rooms, c, r)
        ? h('button', {
          class: 'btn small red',
          onclick: () => {
            bench.tearDown(s, c, r);
            chosen = null;
            changed('place');
          },
        }, 'Tear down')
        : h('small', null, 'This room cannot be torn down: others rest on it, or the keep would be too small.')),
  ];
}

function heroesPanel() {
  const s = spec();
  return [
    h('h3', null, 'Heroes', h('em', null, `${s.crew.length} of ${crewLimit(s.rooms.length)} places`)),
    h('p', { class: 'hint' }, 'Set everyone to one level:'),
    h('div', { class: 'row wrap' }, [1, 5, 10, MAX_HERO_LEVEL].map((level) => h('button', {
      class: 'btn small plain',
      onclick: () => {
        bench.setAllHeroLevels(s, level);
        changed('upgrade');
      },
    }, `Level ${level}`))),
    s.crew.map(heroBox),
    s.crew.length < crewLimit(s.rooms.length) ? h('p', { class: 'hint' }, 'Click an empty room on the keep to add a hero.') : null,
  ];
}

function gearPanel() {
  const s = spec();
  const { slots, used } = bench.perkUse(s);
  const { from, width } = baseOf(s.rooms);
  const row = (perk) => {
    const level = s.perks[perk.id] || 0;
    return h('div', { class: `bench-perk${level ? ' on' : ''}`, title: perk.desc },
      h('div', { class: 'line' },
        gearIcon(perk.id, 36),
        h('b', { class: 'grow' }, perk.name),
        stepper(`${perk.name}`, level, 0, MAX_PERK_LEVEL, (v) => {
          if (bench.setPerk(s, perk.id, v)) changed();
          else deny(`No free ${perk.side} place. Turn another one off, or build more rooms.`);
        }, level ? `Lv ${level}` : 'Off')),
      level && mountable(perk.id) ? h('div', { class: 'under-col' },
        h('small', null, 'Under ground room'),
        Array.from({ length: width }, (_, i) => h('button', {
          class: s.mounts[perk.id] === from + i ? 'on' : '',
          onclick: () => {
            bench.mountPerk(s, perk.id, from + i);
            changed('place');
          },
        }, String(i + 1)))) : null);
  };
  return ['offense', 'defense'].map((side) => [
    h('h3', null, side === 'offense' ? 'Offense' : 'Defense', h('em', null, `${used[side]} of ${slots[side]} places`)),
    PERKS.filter((p) => p.side === side).map(row),
  ]);
}

function wheelsPanel() {
  const s = spec();
  return [
    h('h3', null, 'Wheels'),
    WHEELS.map((w) => {
      const on = s.wheels.id === w.id;
      return h('div', { class: `bench-perk${on ? ' on' : ''}`, title: w.desc },
        h('div', { class: 'line' },
          h('button', {
            class: 'name grow',
            'aria-pressed': String(on),
            onclick: () => {
              bench.setWheels(s, w.id, s.wheels.level);
              changed('place');
            },
          }, icon('wheel', 26), w.name),
          on ? stepper('wheel level', s.wheels.level, 1, MAX_WHEEL_LEVEL, (v) => {
            bench.setWheels(s, w.id, v);
            changed();
          }, `Lv ${s.wheels.level}`) : null));
    }),
  ];
}

function battlePanel() {
  const { setup } = app.bench;
  const set = (key) => (value) => {
    setup[key] = value;
    changed();
  };
  const windMax = BIOME_BY_ID[setup.world]?.windMax || 160;
  const wind = setup.wind === null ? 0 : Math.round(setup.wind / 10);
  return [
    h('h3', null, 'The opponent'),
    choice([['still', 'Stands still'], ['computer', 'Computer plays'], ['you', 'I aim it']], setup.foe, set('foe')),
    h('h3', null, 'World'),
    h('div', { class: 'worlds' }, [null, ...BIOMES].map((biome) => {
      const id = biome?.id || 'random';
      return h('button', {
        class: `world-pick${setup.world === id ? ' on' : ''}`,
        title: biome ? biome.blurb : 'A different world each time you start from here',
        onclick: () => set('world')(id),
      }, worldArt(biome), h('span', null, biome ? biome.name.split(' ')[0] : 'Surprise'));
    })),
    h('h3', null, 'Wind'),
    choice([['random', 'Changes, as in a match'], ['fixed', 'Stays put']], setup.wind === null ? 'random' : 'fixed', (v) => set('wind')(v === 'random' ? null : 0)),
    setup.wind === null ? null : h('div', { class: 'wind-set' },
      stepper('the wind', wind, -Math.round(windMax / 10), Math.round(windMax / 10), (v) => set('wind')(v * 10),
        wind === 0 ? 'Calm' : wind < 0 ? `◀ ${-wind}` : `${wind} ▶`)),
    h('h3', null, 'Options'),
    h('div', { class: 'row wrap' },
      toggle('Buff circles', setup.rings, set('rings'), 'The rings in the air and the circles on the ground'),
      toggle('World events', setup.events, set('events'), 'Omens, sudden death and balloons, at their usual rounds'),
      toggle('Fury always ready', setup.fury, set('fury'), 'Royal Fury is full at the start of every turn'),
      toggle('Health numbers', setup.numbers, set('numbers'), 'Health on every room, hero and perk')),
    h('p', { class: 'hint' }, 'No round limit here. Real matches still end after 28 rounds.'),
  ];
}

const TABS = [['room', 'Room', roomPanel], ['heroes', 'Heroes', heroesPanel], ['gear', 'Gear', gearPanel], ['wheels', 'Wheels', wheelsPanel], ['battle', 'Battle', battlePanel]];

// ---- Saved setups ----

function saveSetup() {
  const input = h('input', { type: 'text', maxlength: '30', placeholder: 'Name this keep', value: '' });
  const store = () => {
    if (!bench.keepSetup(app.bench, input.value, spec())) return deny(input.value.trim() ? 'The list is full. Delete one first.' : 'Give it a name.');
    box.close();
    changed('upgrade');
    return toast(`Saved "${input.value.trim()}".`, 'good');
  };
  const box = modal({
    title: `Save ${NAMES[which].toLowerCase()}`,
    body: [h('p', null, 'A name already in the list is replaced.'), input],
    actions: [{ label: 'Cancel', kind: 'plain' }, { label: 'Save', kind: 'green', keep: true, run: store }],
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') store(); });
  input.focus();
}

function loadSetup() {
  const list = h('div', { class: 'setups' });
  let box = null;
  const fill = () => {
    clear(list);
    if (!app.bench.saved.length) list.append(h('p', { class: 'hint' }, 'Nothing saved yet. Use Save to keep the keep on the stage.'));
    app.bench.saved.forEach((entry) => list.append(h('div', { class: 'setup' },
      h('div', { class: 'grow' }, h('b', null, entry.name), h('small', null, `${entry.spec.rooms.length} rooms · ${entry.spec.crew.length} heroes`)),
      h('button', {
        class: 'btn small green',
        onclick: () => {
          app.bench[which] = bench.specFrom(entry.spec, which === 'mine' ? 'You' : 'Opponent');
          chosen = null;
          box.close();
          changed('place');
        },
      }, `Load as ${NAMES[which].toLowerCase()}`),
      h('button', {
        class: 'btn small plain',
        onclick: (e) => {
          const button = e.currentTarget;
          if (!button.dataset.armed) {
            button.dataset.armed = 'yes';
            button.classList.replace('plain', 'red');
            button.textContent = 'Click again to delete';
            return;
          }
          app.bench.saved = app.bench.saved.filter((s) => s !== entry);
          saveBenchData();
          play('click');
          fill();
        },
      }, 'Delete'))));
  };
  fill();
  box = modal({ title: 'Saved keeps', body: list, actions: [{ label: 'Close', kind: 'plain' }] });
}

function copy(source, message) {
  const banner = spec().banner;
  app.bench[which] = bench.specFrom({ ...source, banner, paint: which === 'mine' ? source.paint : 'classic' }, which === 'mine' ? 'You' : 'Opponent');
  chosen = null;
  changed('place');
  toast(message, 'good');
}

/** Back to the real game, leaving the bench as it is. */
export function leaveCreator() {
  app.inCreator = false;
  show('menu');
}

export async function enterCreator() {
  await openBench();
  app.inCreator = true;
  show('creator');
}

register('creator', (root) => {
  app.inCreator = true;
  const s = spec();
  const panel = TABS.find(([id]) => id === tab)[2];
  root.append(
    h('header', null,
      h('button', { class: 'btn plain', onclick: () => { play('back'); leaveCreator(); } }, icon('back', 20), 'Back to my game'),
      h('h1', null, 'Creator'),
      choice([['mine', NAMES.mine], ['foe', NAMES.foe]], which, (v) => {
        which = v;
        chosen = null;
        play('click');
        rerender();
      }),
      h('button', {
        class: 'btn gold big',
        onclick: () => {
          play('march');
          show('battle', { mode: 'creator', seed: (Math.random() * 1e9) >>> 0 });
        },
      }, icon('swords', 24), 'Test battle')),
    h('div', { class: 'columns' },
      h('section', { class: 'panel grow stage bench-stage' },
        h('h2', null, `${NAMES[which]} · ${s.rooms.length} of ${MAX_ROOMS} rooms · castle level ${bench.castleLevelFor(s.rooms)}`),
        stage(),
        h('div', { class: 'row wrap centred' },
          h('button', { class: 'btn small plain', onclick: () => copy(loadoutOf(app.profile), 'Copied from your real keep.') }, 'Copy my real keep'),
          h('button', { class: 'btn small plain', onclick: () => copy(app.bench[other()], `Copied from ${NAMES[other()].toLowerCase()}.`) }, `Copy ${NAMES[other()].toLowerCase()}`),
          h('button', { class: 'btn small plain', onclick: () => { play('click'); saveSetup(); } }, 'Save…'),
          h('button', { class: 'btn small plain', onclick: () => { play('click'); loadSetup(); } }, 'Load…'))),
      h('section', { class: 'panel bench-side' },
        h('div', { class: 'seg wide' }, TABS.map(([id, label]) => h('button', {
          class: tab === id ? 'on' : '',
          'aria-pressed': String(tab === id),
          onclick: () => {
            tab = id;
            play('click');
            rerender();
          },
        }, label))),
        h('div', { class: 'scroll' }, panel()))),
  );
});
