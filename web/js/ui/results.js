// The end of a battle: the verdict, what you take home and how far it moved you.
import { h, prizes, bar, chestCanvas, icon } from './dom.js';
import { app, show } from './app.js';
import { CHEST_TYPES } from '../core/chests.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { xpToNext, rankFor, CURRENCIES } from '../core/economy.js';
import { castleHealth } from '../core/castle.js';
import { whyText, percent } from './verdictwords.js';
import { MODE_BY_ID } from '../core/data/modes.js';
import { DIFFICULTY_BY_ID } from '../core/data/difficulties.js';
import { claimableCount } from '../core/quests.js';
import { showChestOpening } from './screens/rewards.js';
import { leaveRoom } from './screens/online.js';
import { play } from '../audio/sound.js';

const versus = (state, winner) => h('div', { class: 'versus' }, state.sides.map((s, i) => h(
  'div', { class: i === winner ? 'won' : '' },
  h('b', null, s.name),
  h('span', null, `Castle ${Math.ceil(castleHealth(s.castle) * 100)}%`),
  h('span', null, `${s.crew.filter((m) => m.alive).length}/${s.crew.length} heroes standing`),
  h('span', null, `${Math.round(s.tally.dmgDealt)} damage dealt`),
  h('span', null, state.mode === 'crowns'
    ? `${state.result.standing.held[i]} of 3 crowns`
    : `${percent(state.result.standing.destroyed[i])} destroyed`),
)));

function confetti() {
  const colors = ['#ffd23f', '#ff6b55', '#5fd455', '#4aa8ff', '#b877ff', '#fff4da'];
  return h('div', { class: 'confetti' }, Array.from({ length: 80 }, (_, i) => h('i', {
    style: `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-duration:${2.2 + Math.random() * 2.4}s;animation-delay:${Math.random() * 1.4}s;`,
  })));
}

/** Lays a full-screen verdict over the battlefield. */
function sheet(cls, ...children) {
  const el = h('div', { class: `spoils ${cls}`, role: 'dialog' }, children);
  document.body.append(el);
  return el;
}

const button = (label, kind, run, art) => h('button', {
  class: `btn big ${kind}`,
  onclick: () => { play('click'); run(); },
}, art ? icon(art, 24) : null, label);

export function showLocalResults(state, ev, params) {
  const el = sheet('',
    h('div', { class: 'rays' }),
    confetti(),
    h('div', { class: 'verdict' }, ev.winner === null ? 'DRAW' : `${state.sides[ev.winner].name} WINS`),
    h('div', { class: 'why' }, `${MODE_BY_ID[state.mode].name} · ${whyText(state, ev)}`),
    versus(state, ev.winner),
    h('div', { class: 'row' },
      button('Menu', 'plain', () => { el.remove(); show('menu'); }),
      button('Rematch', 'gold', () => { el.remove(); show('battle', { mode: 'local', biomeId: params.biomeId }); }, 'swords')));
}

/** One line per thing the battle moved along. */
function progress(art, label, note, fraction, text, cls) {
  return h('div', null,
    h('div', { class: 'row' }, h('span', { class: 'rank' }, icon(art, 18), label), h('span', null, note)),
    bar(fraction, text, cls));
}

export function showResults(state, ev, outcome, params) {
  const p = app.profile;
  const { summary, info } = outcome;
  const won = info.result === 'win';
  const title = won ? 'VICTORY!' : info.result === 'draw' ? 'DRAW' : 'DEFEAT';
  const rank = rankFor(p.rankPoints);

  // Battle pay and popped treasure arrive as one pile.
  const haul = { ...summary.rewards, cards: { ...(summary.rewards.cards || {}) } };
  for (const k of CURRENCIES) if (summary.loot?.[k]) haul[k] = (haul[k] || 0) + summary.loot[k];
  for (const [id, n] of Object.entries(summary.cards)) haul.cards[id] = (haul.cards[id] || 0) + n;
  const tiles = prizes(haul, { start: 0.35 });
  if (summary.chest) {
    tiles.push(h('div', { class: 'prize rare', style: `animation-delay:${0.35 + tiles.length * 0.1}s` },
      chestCanvas(summary.chest, 56), h('b', null, 'Found!'), h('small', null, CHEST_TYPES[summary.chest].name)));
  }

  const waiting = claimableCount(p);
  const news = [
    ...summary.unlocked.map((id) => ['helm', `${HERO_BY_ID[id].name} the ${HERO_BY_ID[id].title} joins your crew!`]),
    ...summary.levelUps.map((u) => ['star', `Level ${u.level} reached`]),
    ...summary.rankUps.map(() => ['trophy', `Promoted to ${rank.name}!`]),
    ...summary.questsDone.map((q) => ['scroll', `Quest complete: ${q.text}`]),
    ...(summary.seasonStep ? [['banner', `Season pass: step ${p.season.wins} reached`]] : []),
    ...(waiting ? [['check', `${waiting} quest reward${waiting > 1 ? 's' : ''} waiting to be claimed`]] : []),
  ];

  let el = null;
  const leave = () => {
    if (info.mode === 'online') leaveRoom();
    el.remove();
    show('menu');
  };
  const openChest = summary.chest ? button('Open chest', 'green glow', () => {
    if (!(p.chests[summary.chest] > 0)) return;
    showChestOpening(summary.chest, () => {});
    openChest.remove();
  }, 'chest') : null;
  const again = info.mode === 'ai'
    ? button('Battle again', 'gold', () => { el.remove(); show('battle', { mode: 'ai', biomeId: params.biomeId }); }, 'swords')
    : button('Back to lobby', 'gold', () => { el.remove(); show('online', { resume: true }); });

  el = sheet(won ? '' : 'loss',
    won ? h('div', { class: 'rays' }) : null,
    won ? confetti() : null,
    h('div', { class: 'verdict' }, title),
    h('div', { class: 'why' }, [
      MODE_BY_ID[state.mode].name,
      info.mode === 'ai' ? `against a ${DIFFICULTY_BY_ID[info.difficulty].name}` : null,
      whyText(state, ev),
    ].filter(Boolean).join(' · ')),
    versus(state, ev.winner),
    tiles.length
      // Past one row, split them evenly rather than leaving one on its own.
      ? h('div', { class: 'takings', style: tiles.length > 8 ? `max-width:${Math.ceil(tiles.length / 2) * 118}px` : '' }, tiles)
      : h('p', { class: 'hint' }, 'The battle ended too early for a payout.'),
    h('div', { class: 'progress' },
      progress('star', `Level ${p.level}`, `+${summary.xp} XP`, p.xp / xpToNext(p.level), `${p.xp} / ${xpToNext(p.level)} XP`, 'xp'),
      progress('trophy', rank.name, `+${summary.rankGain || 0} trophies`, rank.progress, rank.next ? `${p.rankPoints} / ${rank.next.at}` : `${p.rankPoints}`, 'trophies')),
    news.length ? h('div', { class: 'news' }, news.map(([art, text]) => h('div', { class: 'joy' }, icon(art, 18), text))) : null,
    h('div', { class: 'row' }, button('Menu', 'plain', leave), openChest, again));
  tiles.slice(0, 12).forEach((_, i) => setTimeout(() => el.isConnected && play('reveal'), 900 + i * 100));
}
