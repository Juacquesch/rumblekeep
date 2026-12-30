import { h } from '../dom.js';
import { app, show, register, walletBar, rankBadge, badges, toast } from '../app.js';
import { play } from '../../audio/sound.js';
import { howToPlay } from './help.js';
import { leaveRoom } from './online.js';

const go = (name, params) => () => {
  play('click');
  show(name, params);
};

register('menu', (root) => {
  // However we got here, no room stays open behind the menu.
  leaveRoom();
  const counts = badges();
  const tile = (label, sub, screen, count) => h(
    'button', { class: 'tile', onclick: go(screen) },
    h('b', null, label), h('small', null, sub),
    count ? h('i', { class: 'dot' }, String(count)) : null,
  );
  root.append(
    h('div', { class: 'topline' }, rankBadge(), walletBar()),
    h('div', { class: 'title-block' },
      h('div', { class: 'logo' }, 'Rumblekeep'),
      h('div', { class: 'tagline' }, 'Castles on wheels')),
    h('div', { class: 'menu-cols' },
      h('div', { class: 'play-buttons' },
        h('button', { class: 'btn huge', onclick: go('warroom') }, 'Battle'),
        h('button', { class: 'btn big blue', onclick: go('online') }, 'Play a friend online'),
        h('button', { class: 'btn big green', onclick: go('warroom', { local: true }) }, 'Two players, one Mac')),
      h('div', { class: 'tiles' },
        tile('Castle', 'Walls, wheels, gear', 'workshop'),
        tile('Heroes', 'Train your crew', 'barracks'),
        tile('Chests', 'Open your loot', 'chests', counts.chests),
        tile('Quests', 'Daily and weekly', 'quests', counts.quests),
        tile('Season pass', 'A step for every win', 'season', counts.season),
        tile('Profile', 'Records and style', 'profile'),
        tile('Settings', counts.settings ? 'Update ready!' : 'Sound and updates', 'settings', counts.settings),
        h('button', { class: 'tile', onclick: () => { play('click'); howToPlay(); } }, h('b', null, 'How to play'), h('small', null, 'Aim, drive, win')))),
  );
  if (app.update?.available) {
    root.append(h('button', { class: 'update-pill', onclick: go('settings') }, `Version ${app.update.latest} is ready to install`));
  }
  if (!app.profile.welcomed) {
    app.profile.welcomed = true;
    toast('Welcome! A wooden and a silver chest are waiting for you.', 'good');
  }
});
