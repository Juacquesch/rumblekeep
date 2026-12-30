// What you take home after a battle.
import { h, rewardChips, chestCanvas, bar } from './dom.js';
import { app, modal, show } from './app.js';
import { CHEST_TYPES } from '../core/chests.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { xpToNext, rankFor } from '../core/economy.js';
import { castleHealth } from '../core/castle.js';
import { claimableCount } from '../core/quests.js';
import { showChestOpening } from './screens/rewards.js';
import { leaveRoom } from './screens/online.js';

const WHY = {
  heroes: 'Every hero on one side was knocked out.',
  castle: 'A castle was reduced to rubble.',
  rounds: 'Time ran out: the healthier castle takes it.',
  forfeit: 'A commander surrendered.',
  both: 'Both sides fell at once.',
};

const score = (state) => h('div', { class: 'scoreline' }, state.sides.map((s) => h(
  'div', null,
  h('b', null, s.name),
  h('span', null, `Castle ${Math.ceil(castleHealth(s.castle) * 100)}%`),
  h('span', null, `${s.crew.filter((m) => m.alive).length}/${s.crew.length} heroes`),
  h('span', null, `${Math.round(s.tally.dmgDealt)} damage`),
)));

export function showLocalResults(state, ev, params) {
  modal({
    title: ev.winner === null ? 'A draw!' : `${state.sides[ev.winner].name} wins!`,
    body: h('div', null, h('p', null, WHY[ev.reason]), score(state)),
    locked: true,
    actions: [
      { label: 'Menu', kind: 'plain', run: () => show('menu') },
      { label: 'Rematch', run: () => show('battle', { mode: 'local', biomeId: params.biomeId }) },
    ],
  });
}

export function showResults(state, ev, outcome, params) {
  const p = app.profile;
  const { summary, info } = outcome;
  const title = info.result === 'win' ? 'Victory!' : info.result === 'draw' ? 'A draw' : 'Defeat';
  const rank = rankFor(p.rankPoints);
  const section = (name, content) => h('div', { class: 'result-row' }, h('h3', null, name), content);
  const chips = (reward) => h('div', { class: 'chips' }, rewardChips(reward));
  const nothing = !Object.keys(summary.rewards).length;

  const body = h('div', { class: 'results scroll' },
    h('p', null, WHY[ev.reason]),
    score(state),
    nothing ? h('p', { class: 'hint' }, 'The battle ended too early for a payout.') : section('Spoils', chips(summary.rewards)),
    summary.loot ? section('Treasure popped in battle', chips(summary.loot)) : null,
    Object.keys(summary.cards).length ? section('Hero cards', chips({ cards: summary.cards })) : null,
    summary.unlocked.map((id) => h('p', { class: 'joy' }, `${HERO_BY_ID[id].name} the ${HERO_BY_ID[id].title} joins your crew!`)),
    summary.chest ? section('Chest found', h('div', { class: 'row' },
      chestCanvas(summary.chest, 64),
      h('b', null, CHEST_TYPES[summary.chest].name))) : null,
    section(`Level ${p.level}${summary.levelUps.length ? ' · Level up!' : ''}`, bar(p.xp / xpToNext(p.level), `+${summary.xp} XP`, 'xp')),
    summary.levelUps.map((u) => h('div', { class: 'joy' }, h('span', null, `Level ${u.level} reward `), chips(u.reward))),
    section(`${rank.name}${summary.rankGain ? ` · +${summary.rankGain} trophies` : ''}`, bar(rank.progress, rank.next ? `${p.rankPoints} / ${rank.next.at}` : `${p.rankPoints}`, 'rank')),
    summary.rankUps.map((u) => h('div', { class: 'joy' }, h('span', null, 'Promoted! '), chips(u.reward))),
    summary.seasonStep ? h('p', null, `Season pass: step ${p.season.wins} reached.`) : null,
    summary.questsDone.map((q) => h('p', { class: 'joy' }, `Quest complete: ${q.text}`)),
    claimableCount(p) ? h('p', { class: 'hint' }, `${claimableCount(p)} quest reward(s) waiting.`) : null,
  );

  const actions = [{ label: 'Menu', kind: 'plain', run: () => { if (info.mode === 'online') leaveRoom(); show('menu'); } }];
  if (summary.chest) {
    actions.push({
      label: 'Open chest',
      kind: 'gold',
      keep: true,
      run: () => {
        if (!(p.chests[summary.chest] > 0)) return;
        showChestOpening(summary.chest, () => {});
        summary.chest = null;
      },
    });
  }
  if (info.mode === 'ai') actions.push({ label: 'Battle again', run: () => show('battle', { mode: 'ai', biomeId: params.biomeId }) });
  else actions.push({ label: 'Back to lobby', run: () => show('online', { resume: true }) });
  modal({ title, body, actions, locked: true, wide: true });
}
