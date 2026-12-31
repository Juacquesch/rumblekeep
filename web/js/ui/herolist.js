// The heroes as a list: all together, by rarity or by what they are for, each with tags.
import { h, heroPortrait, icon } from './dom.js';
import { HEROES, HERO_BY_ID, RARITIES, KINDS } from '../core/data/heroes.js';
import { play } from '../audio/sound.js';

const GROUPS = {
  rarity: { label: 'Rarity', keys: RARITIES, chip: (key) => RARITIES[key].name, of: (def) => def.rarity },
  type: { label: 'Type', keys: KINDS, chip: (key) => KINDS[key].tag, of: (def) => def.kind },
};

// How the list is sorted, kept while moving between screens.
let by = 'all';
let only = null; // one rarity or kind, or all of them

export function heroTags(def) {
  const kind = KINDS[def.kind];
  return [h('i', { class: 'tag kind', style: `--tag:${kind.color}` }, kind.tag), ...def.tags.map((t) => h('i', { class: 'tag' }, t))];
}

/**
 * heroes: { id: { level, unlocked } }. crew: who is in the keep, listed first.
 * chosen/choose(id): the hero being looked at. toggle(id): into the keep or out of it,
 * where the screen allows that. recruitedOnly: leave out whoever cannot be brought.
 * ready(def): whether their next level can be trained now.
 */
export function heroList({ heroes, cards = {}, crew = [], chosen, choose, toggle, recruitedOnly = false, ready }) {
  const box = h('div', { class: 'hero-list-box' });
  const aboard = new Set(crew.map((m) => m.type));

  const row = (def) => {
    const { unlocked, level } = heroes[def.id];
    const rarity = RARITIES[def.rarity];
    const inKeep = aboard.has(def.id);
    const pick = () => {
      play('click');
      choose(def.id);
    };
    return h('div', {
      class: `hero-row${chosen === def.id ? ' on' : ''}${unlocked ? '' : ' locked'}${inKeep ? ' aboard' : ''}`,
      style: `--tone:${rarity.color}`,
      role: 'button',
      tabindex: '0',
      title: `${def.name} the ${def.title} · ${rarity.name}`,
      draggable: unlocked && toggle ? 'true' : null,
      ondragstart: (e) => e.dataTransfer.setData('text/plain', def.id),
      onclick: pick,
      onkeydown: (e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        pick();
      },
    },
    h('div', { class: 'hero-face' },
      heroPortrait(def.id, 46, !unlocked),
      !unlocked ? icon('lock', 17) : level ? h('b', null, String(level)) : null,
      unlocked && ready?.(def) ? h('i', { class: 'up', title: 'Ready to train' }, '▲') : null),
    h('div', { class: 'hero-who' },
      h('span', { class: 'hero-name' }, def.name, h('small', null, def.title)),
      h('span', { class: 'tags' }, heroTags(def))),
    !unlocked ? h('span', { class: 'need', title: 'Cards to recruit' }, icon('card', 15), `${cards[def.id] || 0}/${rarity.unlockCards}`) : null,
    unlocked && toggle ? h('button', {
      class: `add${inKeep ? ' in' : ''}`,
      title: inKeep ? `Take ${def.name} out of the keep` : `Add ${def.name} to the keep`,
      'aria-label': inKeep ? `Take ${def.name} out of the keep` : `Add ${def.name} to the keep`,
      onclick: (e) => {
        e.stopPropagation();
        toggle(def.id);
      },
    }, inKeep ? icon('check', 19) : '+') : null);
  };

  const section = (title, defs) => (defs.length ? [h('h4', null, title, h('em', null, String(defs.length))), defs.map(row)] : null);

  const sections = () => {
    const shown = HEROES.filter((def) => !recruitedOnly || heroes[def.id].unlocked);
    if (by === 'all') {
      return [
        section('In your keep', crew.map((m) => HERO_BY_ID[m.type])),
        section(recruitedOnly ? 'At home' : 'Also recruited', shown.filter((def) => heroes[def.id].unlocked && !aboard.has(def.id))),
        section('Not recruited yet', shown.filter((def) => !heroes[def.id].unlocked)),
      ];
    }
    const group = GROUPS[by];
    const recruitedFirst = (a, b) => heroes[b.id].unlocked - heroes[a.id].unlocked;
    return Object.keys(group.keys).filter((key) => !only || key === only)
      .map((key) => section(group.keys[key].name, shown.filter((def) => group.of(def) === key).sort(recruitedFirst)));
  };

  const paint = () => {
    const sortBy = (id) => () => {
      by = id;
      only = null;
      play('click');
      paint();
    };
    const narrowTo = (key) => () => {
      only = key;
      play('click');
      paint();
    };
    const tabs = [['all', 'All'], ...Object.entries(GROUPS).map(([id, group]) => [id, group.label])];
    const chips = by === 'all' ? null : h('div', { class: 'filter-chips' },
      [null, ...Object.keys(GROUPS[by].keys)].map((key) => h('button', {
        class: only === key ? 'on' : '',
        style: key ? `--tag:${GROUPS[by].keys[key].color}` : null,
        onclick: narrowTo(key),
      }, key ? GROUPS[by].chip(key) : 'Every')));
    box.replaceChildren(...[
      h('div', { class: 'seg wide' }, tabs.map(([id, label]) => h('button', { class: by === id ? 'on' : '', onclick: sortBy(id) }, label))),
      chips,
      h('div', { class: 'hero-list scroll' }, sections()),
    ].filter(Boolean));
  };
  paint();
  return box;
}
