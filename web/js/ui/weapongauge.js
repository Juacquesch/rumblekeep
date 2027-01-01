// The weapon under your keep, shown like the fuel gauge: how far along it is to loading,
// and a glow when it will go off with your next throw.
import { h } from './dom.js';
import { gearIcon } from './gearicon.js';
import { clamp } from '../core/config.js';
import { loadedGear, turnsToShot, GEAR_SHOTS, GEAR_WORKS } from '../core/gear.js';
import { PERK_BY_ID } from '../core/data/perks.js';

export function weaponGauge() {
  const face = h('div', { class: 'face' });
  const label = h('small', null);
  const el = h('div', { class: 'weapon-gauge', style: 'display:none' }, face, label);
  let shown = '';

  return {
    el,
    update(state, side) {
      const me = state.sides[side];
      const id = Object.keys(me.castle.perks).find((perk) => me.castle.perks[perk] && (GEAR_SHOTS[perk] || GEAR_WORKS[perk]));
      const ready = !!id && loadedGear(state, side).includes(id);
      const { every = 1 } = GEAR_SHOTS[id] || GEAR_WORKS[id] || {};
      // Just fired, it is a whole cycle away again.
      const wait = id ? turnsToShot(id, me.turns) || every : 0;
      const key = [side, id, ready, wait].join();
      if (key === shown) return;
      shown = key;
      el.style.display = id ? '' : 'none';
      if (!id) return;
      const { name } = PERK_BY_ID[id];
      el.classList.toggle('ready', ready);
      el.style.setProperty('--charge', ready ? 1 : clamp(1 - wait / every, 0, 1));
      face.replaceChildren(gearIcon(id, 32));
      label.textContent = ready ? 'READY' : `IN ${wait}`;
      el.title = !ready ? `${name} loads in ${wait} turn${wait > 1 ? 's' : ''}`
        : GEAR_SHOTS[id] ? `${name} fires with your throw, along the blue line` : `${name} goes off with your throw`;
    },
  };
}
