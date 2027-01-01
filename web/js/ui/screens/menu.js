// The lobby: your keep in the middle, where to go on the left, the fight on the right.
import { h, chestCanvas, icon, bar } from '../dom.js';
import { logo } from '../icons.js';
import { app, show, register, walletBar, rankBadge, badges, toast, rerender } from '../app.js';
import { play } from '../../audio/sound.js';
import { howToPlay } from './help.js';
import { leaveRoom } from './online.js';
import { showChestOpening } from './rewards.js';
import { enterCreator } from '../creator/builder.js';
import { CHEST_TYPES, CHEST_ORDER } from '../../core/chests.js';
import { seasonInfo, SEASON_TIERS, claimableTiers } from '../../core/season.js';

const go = (name, params) => () => {
  play('click');
  show(name, params);
};

const dot = (count) => (count ? h('i', { class: 'dot' }, String(count)) : null);

register('menu', (root) => {
  // However we got here, no room stays open behind the menu, and the test bench is left.
  leaveRoom();
  app.inCreator = false;
  const p = app.profile;
  const counts = badges();
  const season = seasonInfo(p.season.index);
  const waiting = claimableTiers(p).length;

  const rail = (art, label, screen, count) => h(
    'button', { class: 'rail-btn', onclick: go(screen) },
    icon(art, 40), h('span', null, label), dot(count),
  );

  root.append(
    h('div', { class: 'lobby-top' },
      rankBadge(),
      h('div', { class: 'top-right' },
        walletBar(),
        h('button', { class: 'round-btn', title: 'Settings and updates', 'aria-label': 'Settings', onclick: go('settings') }, icon('gear', 27), dot(counts.settings)),
        h('button', { class: 'round-btn', title: 'How to play', 'aria-label': 'How to play', onclick: () => { play('click'); howToPlay(); } }, icon('help', 27)))),
    h('div', { class: 'lobby-logo' }, logo()),
    h('nav', { class: 'rail' },
      rail('castle', 'Castle', 'workshop', counts.castle),
      rail('helm', 'Heroes', 'barracks', counts.heroes),
      rail('scroll', 'Quests', 'quests', counts.quests),
      rail('banner', 'Season', 'season', counts.season),
      app.creator ? h('button', { class: 'rail-btn', onclick: () => { play('click'); enterCreator(); } }, icon('hammer', 40), h('span', null, 'Creator')) : null),
    h('div', { class: 'lobby-bottom' },
      h('div', { class: 'shelf' }, CHEST_ORDER.map((type) => {
        const n = p.chests[type];
        const name = CHEST_TYPES[type].name.replace(' Chest', '');
        return h('button', {
          class: `slot${n ? ' full' : ''}`,
          title: n ? `Open a ${CHEST_TYPES[type].name}` : `No ${CHEST_TYPES[type].name} yet`,
          onclick: () => {
            play('click');
            if (n) showChestOpening(type, rerender);
            else show('chests');
          },
        }, chestCanvas(type, 46), h('span', null, n ? `${name} ×${n}` : name), null);
      })),
      h('button', { class: 'season-card', onclick: go('season') },
        h('b', null, icon('banner', 20), season.theme.name),
        bar(p.season.wins / SEASON_TIERS, `${p.season.wins} / ${SEASON_TIERS}`),
        h('small', null, waiting ? `${waiting} reward${waiting > 1 ? 's' : ''} to collect` : 'Win to move along the pass'))),
    h('div', { class: 'play-stack' },
      h('div', { class: 'mode-row' },
        h('button', { class: 'btn', onclick: go('online') }, icon('globe', 30), 'Online PvP'),
        h('button', { class: 'btn plain', onclick: go('local') }, icon('duo', 30), 'Local PvP')),
      h('button', { class: `btn huge gold battle-btn${p.stats.matches ? '' : ' glow'}`, onclick: go('warroom') },
        h('span', { class: 'big-word' }, icon('swords', 46), 'BATTLE'),
        h('small', null, 'against the computer'))),
  );
  if (app.update?.available) {
    root.append(h('button', { class: 'btn small green update-pill', onclick: go('settings') }, icon('download', 20), `Version ${app.update.latest} is ready to install`));
  }
  if (!p.welcomed) {
    p.welcomed = true;
    toast('Welcome! A wooden and a silver chest are waiting for you.', 'good');
  }
});
