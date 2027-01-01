// Choosing how sharp the computer is, with what a win against it pays.
import { h, icon, rewardChips } from './dom.js';
import { DIFFICULTIES, DIFFICULTY_BY_ID, cleanDifficulty } from '../core/data/difficulties.js';
import { winReward } from '../core/economy.js';
import { play } from '../audio/sound.js';

const scaled = (bundle, pay) => Object.fromEntries(Object.entries(bundle).map(([k, n]) => [k, Math.round(n * pay)]));

/** `pick` is called with the chosen difficulty; the picker redraws itself. */
export function difficultyPicker(current, level, pick) {
  const stars = h('span', { class: 'stars' });
  const blurb = h('p', { class: 'mode-line' });
  const pays = h('b', { style: 'font-size:12.5px' });
  const chips = h('div', { class: 'chips' });
  const buttons = DIFFICULTIES.map((d) => h('button', {
    type: 'button',
    onclick: () => {
      play('click');
      show(d.id);
      pick(d.id);
    },
  }, d.name));
  function show(id) {
    const chosen = DIFFICULTY_BY_ID[id];
    buttons.forEach((button, i) => {
      const on = DIFFICULTIES[i].id === id;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    stars.replaceChildren(...DIFFICULTIES.map((d, i) => h('span', { class: i <= DIFFICULTIES.indexOf(chosen) ? '' : 'off' }, icon('star', 19))));
    blurb.textContent = chosen.blurb;
    pays.textContent = chosen.pay === 1 ? 'Win and take home' : `Win and take home (×${chosen.pay})`;
    chips.replaceChildren(...rewardChips(scaled(winReward(level), chosen.pay)));
  }
  show(cleanDifficulty(current));
  return h('div', { class: 'rival' },
    h('div', { class: 'seg wide four' }, buttons),
    h('div', { class: 'row' }, h('b', null, 'Strength'), stars),
    blurb, pays, chips);
}
