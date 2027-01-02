// The badges under a commander's banner: one for each specialty fitted under the keep,
// showing what is to hand, how many turns until it is again and how battered it is.
import { h, clear } from './dom.js';
import { gearIcon } from './gearicon.js';
import { utilityStatus } from '../core/gear.js';
import { PERK_BY_ID } from '../core/data/perks.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What the badge says when pointed at. */
function describe({ id, level, broken, every, wait, count, of, frozen }) {
  const { name, desc } = PERK_BY_ID[id];
  if (broken) return `${name}: knocked out`;
  if (frozen) return `${name}: frozen by the ice`;
  if (id === 'ward') return wait ? `${name}: shield up in ${plural(wait, 'turn')}` : `${name}: the shield is up`;
  if (id === 'airdefence') return wait ? `${name}: arms in ${plural(wait, 'turn')}` : `${name}: armed, ${count} of ${of} to shoot down`;
  if (every) return wait ? `${name}: ready in ${plural(wait, 'turn')}` : `${name}: ready, goes off with the next throw`;
  if (of) return `${name}: ${count} of ${of} left`;
  return `${name}, level ${level}: ${desc}`;
}

/** Ice on the base, and for how much longer. */
function iceBadge({ count, of }) {
  const title = `Iced: wheels, weapons and guards are frozen for ${plural(count, 'turn')}`;
  return h('div', { class: 'util ice', title, 'aria-label': title },
    h('span', { class: 'flake' }, '❄'),
    h('span', { class: 'segs' }, Array.from({ length: of }, (_, k) => h('i', { class: k < count ? 'on' : '' }))));
}

function badge(status) {
  if (status.id === 'ice') return iceBadge(status);
  const { id, level, broken, every, wait, count, of, ready, health, frozen } = status;
  const spent = !broken && of && !every && !count;
  const label = broken ? '' : of ? `${count}/${of}` : `Lv${level}`;
  return h('div', {
    class: `util${broken ? ' broken' : spent ? ' spent' : ''}${ready && of ? ' ready' : ''}${frozen ? ' frozen' : ''}`,
    title: describe(status),
    'aria-label': describe(status),
  },
  gearIcon(id, 34),
  label ? h('b', null, label) : null,
  health < 1 && !broken ? h('span', { class: 'wear' }, h('i', { style: `width:${Math.ceil(health * 100)}%` })) : null,
  every && !broken ? h('span', { class: 'segs' }, Array.from({ length: every }, (_, k) => h('i', { class: k < every - wait ? 'on' : '' }))) : null);
}

export function utilityBadges() {
  const el = h('div', { class: 'utils' });
  let shown = '';
  return {
    el,
    update(state, side) {
      const all = utilityStatus(state, side);
      const key = JSON.stringify(all);
      if (key === shown) return;
      shown = key;
      clear(el);
      el.append(...all.map(badge));
    },
  };
}
