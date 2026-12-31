// Choosing how a battle that goes the distance is judged.
import { h } from './dom.js';
import { MODES, MODE_BY_ID, cleanMode } from '../core/data/modes.js';
import { play } from '../audio/sound.js';

/** `pick` is called with the chosen mode; the picker redraws itself. */
export function modePicker(current, pick) {
  const line = h('p', { class: 'mode-line' });
  const buttons = MODES.map((mode) => h('button', {
    type: 'button',
    title: mode.desc,
    onclick: () => {
      play('click');
      show(mode.id);
      pick(mode.id);
    },
  }, mode.name));
  function show(id) {
    buttons.forEach((button, i) => {
      const on = MODES[i].id === id;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    line.textContent = MODE_BY_ID[id].short;
  }
  show(cleanMode(current));
  return h('div', { class: 'mode-picker' }, h('div', { class: 'seg wide' }, buttons), line);
}
