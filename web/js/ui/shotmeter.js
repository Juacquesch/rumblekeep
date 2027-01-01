// How hard and how steep, in a spot that never moves: under your own banner.
import { h } from './dom.js';
import { elevationOf, tension } from '../render/catapult.js';
import { MIN_POWER, sameShot } from './slingshot.js';
import { loadedGear, turnsToShot, GEAR_SHOTS, GEAR_WORKS } from '../core/gear.js';
import { PERK_BY_ID } from '../core/data/perks.js';

/** What the weapon under this keep is about to do, if it has one. */
function weaponLine(state, side) {
  const me = state.sides[side];
  const [ready] = loadedGear(state, side);
  if (ready) {
    return GEAR_SHOTS[ready]
      ? { text: `${PERK_BY_ID[ready].name} follows your aim (blue line)`, ready: true }
      : { text: `${PERK_BY_ID[ready].name} goes with this throw`, ready: true };
  }
  const id = Object.keys(me.castle.perks).find((perk) => GEAR_SHOTS[perk] || GEAR_WORKS[perk]);
  if (!id) return null;
  const wait = turnsToShot(id, me.turns);
  return wait ? { text: `${PERK_BY_ID[id].name} loads in ${wait} turn${wait > 1 ? 's' : ''}`, ready: false } : null;
}

export function shotMeter() {
  const power = h('b', null);
  const angle = h('b', null);
  const fill = h('i', null);
  const mark = h('u', null);
  const note = h('p', null);
  const weapon = h('p', { class: 'weapon' });
  const el = h('div', { class: 'shot-meter', style: 'display:none', 'aria-live': 'off' },
    h('div', { class: 'reading' },
      h('span', null, h('small', null, 'POWER'), power),
      h('span', null, h('small', null, 'ANGLE'), angle)),
    h('div', { class: 'power-bar' }, fill, mark),
    note, weapon);
  let shown = '';

  return {
    el,
    /** `view` is null when it is not your throw. */
    update(view) {
      el.style.display = view ? '' : 'none';
      if (!view) {
        shown = '';
        return;
      }
      const { state, side, aim, last } = view;
      const facing = state.sides[side].castle.facing;
      // Before a pull, it reads what you did last time.
      const read = aim || last;
      const weak = !!aim && aim.power < MIN_POWER;
      const matched = sameShot(aim, last);
      const gear = weaponLine(state, side);
      const text = weak ? 'Pull further to fire'
        : matched ? 'Same as last throw'
          : aim ? (last ? `Last: ${Math.round(last.power * 100)}% · ${elevationOf(last.angle, facing)}°` : 'Let go to fire')
            : last ? 'Your last throw' : 'Drag back to aim';
      const key = [side, read?.power.toFixed(2), read && elevationOf(read.angle, facing), !!aim, text, gear?.text].join();
      if (key === shown) return;
      shown = key;
      el.classList.toggle('right', side === 1);
      el.classList.toggle('resting', !aim);
      el.classList.toggle('matched', matched);
      power.textContent = read ? `${Math.round(read.power * 100)}%` : '–';
      power.style.color = aim ? tension(Math.max(MIN_POWER, aim.power)) : '';
      angle.textContent = read ? `${elevationOf(read.angle, facing)}°` : '–';
      fill.style.width = `${(read?.power || 0) * 100}%`;
      fill.style.background = read ? tension(Math.max(MIN_POWER, read.power)) : '';
      mark.style.display = last ? '' : 'none';
      if (last) mark.style.left = `${last.power * 100}%`;
      note.textContent = text;
      weapon.textContent = gear?.text || '';
      weapon.style.display = gear ? '' : 'none';
      weapon.classList.toggle('ready', !!gear?.ready);
    },
  };
}
