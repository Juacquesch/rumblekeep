// The app shell: the save file, screen switching, dialogs and the header bar.
import { h, clear, icon, fmt, bar, heroPortrait } from './dom.js';
import { loadSave, writeSave, report } from '../platform.js';
import { repairProfile, defaultProfile } from '../core/profile.js';
import { ensureQuests, claimableCount } from '../core/quests.js';
import { ensureSeason, claimableTiers } from '../core/season.js';
import { rankFor, xpToNext, CURRENCIES, CURRENCY_NAMES } from '../core/economy.js';
import { play, setVolumes, startMusic } from '../audio/sound.js';
import { HEROES, MAX_HERO_LEVEL } from '../core/data/heroes.js';
import { priceOf, workshopOffers } from '../core/progression.js';
import { makeRng } from '../core/rng.js';

export const app = {
  profile: null,
  root: null,
  screens: {},
  current: null,
  cleanup: null,
  update: null, // result of the last update check
  creator: false, // whether this Mac has creator mode switched on
  inCreator: false,
  bench: null, // creator mode's keeps, once opened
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
  const arriving = app.current !== name;
  app.current = name;
  app.params = params;
  app.root.className = `screen-${name}${arriving ? ' entering' : ''}`;
  if (arriving) {
    clearTimeout(app.enterTimer);
    app.enterTimer = setTimeout(() => app.root.classList.remove('entering'), 600);
  }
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
  // Said twice in a row, a message is shown once.
  for (const old of [...box.children]) if (old.textContent === text) old.remove();
  const el = h('div', { class: `toast ${kind}` }, kind === 'good' ? icon('check', 18) : null, text);
  box.append(el);
  setTimeout(() => el.classList.add('gone'), 2600);
  setTimeout(() => el.remove(), 3100);
}

export function closeModals() {
  for (const m of document.querySelectorAll('.modal-back, .spoils, .opening')) m.remove();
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

/** The currencies you hold. A figure that changed since you last saw it counts across and bumps. */
export function walletBar() {
  const seen = app.seenWallet;
  app.seenWallet = { ...app.profile.wallet };
  return h('div', { class: 'wallet' }, CURRENCIES.map((k) => {
    const now = app.profile.wallet[k];
    const figure = h('b', null, fmt(now));
    const box = h('div', { class: 'coin', title: CURRENCY_NAMES[k] }, icon(k, 30), figure);
    const before = seen?.[k];
    if (before !== undefined && before !== now) {
      box.classList.add('bump');
      const begin = performance.now();
      const step = (t) => {
        const x = Math.min(1, (t - begin) / 600);
        figure.textContent = fmt(Math.round(before + (now - before) * (1 - (1 - x) ** 3)));
        if (x < 1 && figure.isConnected) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(() => { figure.textContent = fmt(now); }, 700);
    }
    return box;
  }));
}

/** The hero you fire most stands for you. */
export function favouriteHero() {
  const p = app.profile;
  const best = Object.entries(p.stats.heroShots).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : 'cannoneer';
}

export function rankBadge() {
  const p = app.profile;
  const rank = rankFor(p.rankPoints);
  return h(
    'button', { class: 'badge-box', title: 'Open your profile', onclick: () => { play('click'); show('profile'); } },
    h('div', { class: 'avatar' }, heroPortrait(favouriteHero(), 52), h('div', { class: 'level' }, String(p.level))),
    h('div', { class: 'who' },
      h('b', null, p.name),
      h('span', { class: 'rank' }, icon('trophy', 15), `${rank.name} · ${p.rankPoints}`),
      bar(p.xp / xpToNext(p.level), `${p.xp} / ${xpToNext(p.level)} XP`, 'xp')),
  );
}

export function header(title, back = 'menu') {
  return h('header', null,
    h('button', {
      class: 'round-btn',
      title: 'Back',
      'aria-label': 'Back',
      onclick: () => { play('back'); if (typeof back === 'function') back(); else show(back); },
    }, icon('back', 24)),
    h('h1', null, title),
    walletBar());
}

export const badges = () => {
  const p = app.profile;
  const heroes = HEROES.filter((def) => {
    const hero = p.heroes[def.id];
    if (!hero.unlocked || hero.level >= MAX_HERO_LEVEL) return false;
    const price = priceOf.hero(p, def.id);
    return (p.cards[def.id] || 0) >= price.cards && p.wallet.coins >= price.coins;
  }).length;
  return {
    heroes,
    castle: Object.values(workshopOffers(p)).reduce((a, b) => a + b, 0),
    chests: Object.values(p.chests).reduce((a, b) => a + b, 0),
    quests: claimableCount(p),
    season: claimableTiers(p).length,
    settings: app.update?.available ? 1 : 0,
  };
};
