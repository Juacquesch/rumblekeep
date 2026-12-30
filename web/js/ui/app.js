// The app shell: the save file, screen switching, dialogs and the header bar.
import { h, clear, icon, fmt, bar } from './dom.js';
import { loadSave, writeSave, report } from '../platform.js';
import { repairProfile, defaultProfile } from '../core/profile.js';
import { ensureQuests, claimableCount } from '../core/quests.js';
import { ensureSeason, claimableTiers } from '../core/season.js';
import { rankFor, xpToNext, CURRENCIES, CURRENCY_NAMES } from '../core/economy.js';
import { play, setVolumes, startMusic } from '../audio/sound.js';
import { makeRng } from '../core/rng.js';

export const app = {
  profile: null,
  root: null,
  screens: {},
  current: null,
  cleanup: null,
  update: null, // result of the last update check
  rng: makeRng((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0),
  saveTimer: null,
};

export async function loadProfile() {
  const text = await loadSave();
  let raw = null;
  if (text) {
    try {
      raw = JSON.parse(text);
    } catch (e) {
      report(`Save file unreadable: ${e}`);
    }
  }
  app.profile = raw ? repairProfile(raw) : defaultProfile();
  refreshCalendar();
  setVolumes(app.profile.settings.sfx, app.profile.settings.music);
  save();
}

/** Deals new quests and rolls the season when the date has moved on. */
export function refreshCalendar() {
  const now = new Date();
  const fresh = ensureQuests(app.profile, now);
  const { granted } = ensureSeason(app.profile, now);
  if (granted) toast('A new season has begun. Uncollected rewards were added to your stores.', 'good');
  return fresh || !!granted;
}

export function save() {
  clearTimeout(app.saveTimer);
  app.saveTimer = setTimeout(flushSave, 150);
}

export function flushSave() {
  clearTimeout(app.saveTimer);
  if (app.profile) writeSave(JSON.stringify(app.profile));
}

export function register(name, render) {
  app.screens[name] = render;
}

export function show(name, params) {
  app.cleanup?.();
  app.cleanup = null;
  closeModals();
  clear(app.root);
  app.current = name;
  app.params = params;
  app.root.className = `screen-${name}`;
  if (name !== 'battle') startMusic('menu');
  const cleanup = app.screens[name](app.root, params || {});
  if (typeof cleanup === 'function') app.cleanup = cleanup;
}

/** Redraws the current screen, keeping the scroll position. */
export function rerender() {
  const scroller = app.root.querySelector('.scroll');
  const top = scroller ? scroller.scrollTop : 0;
  const left = app.root.querySelector('.scroll-x')?.scrollLeft || 0;
  show(app.current, app.params);
  const again = app.root.querySelector('.scroll');
  if (again) again.scrollTop = top;
  const across = app.root.querySelector('.scroll-x');
  if (across) across.scrollLeft = left;
}

export function toast(text, kind = '') {
  let box = document.getElementById('toasts');
  if (!box) {
    box = h('div', { id: 'toasts' });
    document.body.append(box);
  }
  const el = h('div', { class: `toast ${kind}` }, text);
  box.append(el);
  setTimeout(() => el.classList.add('gone'), 2600);
  setTimeout(() => el.remove(), 3100);
}

export function closeModals() {
  for (const m of document.querySelectorAll('.modal-back')) m.remove();
}

export function modal({ title, body, actions = [{ label: 'Close' }], wide = false, locked = false }) {
  const back = h('div', { class: 'modal-back' });
  const close = () => back.remove();
  const box = h(
    'div', { class: `panel modal${wide ? ' wide' : ''}`, role: 'dialog' },
    title ? h('h2', null, title) : null,
    h('div', { class: 'modal-body' }, body),
    h('div', { class: 'row end' }, actions.map((a) => h('button', {
      class: `btn ${a.kind || ''}`,
      onclick: () => {
        play('click');
        if (a.keep !== true) close();
        a.run?.();
      },
    }, a.label))),
  );
  back.append(box);
  if (!locked) {
    back.addEventListener('pointerdown', (e) => {
      if (e.target === back) close();
    });
  }
  document.body.append(back);
  return { close, box };
}

export const confirmBox = (title, text, yes = 'Yes', kind = '') => new Promise((resolve) => {
  modal({
    title,
    body: h('p', null, text),
    locked: true,
    actions: [{ label: 'Cancel', kind: 'plain', run: () => resolve(false) }, { label: yes, kind, run: () => resolve(true) }],
  });
});

/** Runs a purchase from the rules, then saves, sounds off and redraws. */
export function buy(action, message) {
  const res = action(app.profile);
  if (!res.ok) {
    play('deny');
    toast(res.error, 'bad');
    return false;
  }
  play('upgrade');
  if (message) toast(message, 'good');
  save();
  rerender();
  return true;
}

export function walletBar() {
  return h('div', { class: 'wallet' }, CURRENCIES.map((k) => h(
    'div', { class: 'coin', title: CURRENCY_NAMES[k] }, icon(k, 22), h('b', null, fmt(app.profile.wallet[k])),
  )));
}

export function rankBadge() {
  const p = app.profile;
  const rank = rankFor(p.rankPoints);
  return h(
    'button', { class: 'badge-box', title: 'Open your profile', onclick: () => { play('click'); show('profile'); } },
    h('div', { class: 'level' }, String(p.level)),
    h('div', { class: 'who' },
      h('b', null, p.name),
      h('span', { class: 'rank' }, icon('trophy', 14), `${rank.name} · ${p.rankPoints}`),
      bar(p.xp / xpToNext(p.level), `${p.xp} / ${xpToNext(p.level)} XP`, 'xp')),
  );
}

export function header(title, back = 'menu') {
  return h('header', null,
    h('button', { class: 'btn small plain', onclick: () => { play('click'); if (typeof back === 'function') back(); else show(back); } }, '‹ Back'),
    h('h1', null, title),
    walletBar());
}

export const badges = () => {
  const p = app.profile;
  return {
    chests: Object.values(p.chests).reduce((a, b) => a + b, 0),
    quests: claimableCount(p),
    season: claimableTiers(p).length,
    settings: app.update?.available ? 1 : 0,
  };
};
