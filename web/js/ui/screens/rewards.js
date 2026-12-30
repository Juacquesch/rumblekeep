// Chests, quests and the season pass.
import { h, chestCanvas, rewardChips, bar, clear } from '../dom.js';
import { app, register, header, rerender, save, modal, toast } from '../app.js';
import { CHEST_TYPES, CHEST_ORDER, openChest } from '../../core/chests.js';
import { bonusReward, claimQuest, claimBonus, nextReset, progressQuests } from '../../core/quests.js';
import { claimTier, seasonInfo, seasonReward, claimableTiers, SEASON_TIERS } from '../../core/season.js';
import { HERO_BY_ID } from '../../core/data/heroes.js';
import { play } from '../../audio/sound.js';

export function showChestOpening(type, onDone) {
  const result = openChest(app.profile, type, app.rng);
  if (!result) return;
  progressQuests(app.profile, { chests: 1 });
  save();
  const stage = h('div', { class: 'chest-stage shaking' }, chestCanvas(type, 180));
  const loot = h('div', { class: 'chips loot' });
  play('click');
  modal({
    title: CHEST_TYPES[type].name,
    body: h('div', null, stage, loot),
    locked: true,
    actions: [{ label: 'Collect', run: onDone }],
  });
  setTimeout(() => {
    play('chest');
    stage.classList.remove('shaking');
    clear(stage);
    stage.append(chestCanvas(type, 180, 1));
    const chips = rewardChips(result.contents);
    chips.forEach((chip, i) => {
      chip.classList.add('pop');
      chip.style.animationDelay = `${i * 0.09}s`;
    });
    loot.append(...chips);
    for (const id of result.unlocked) toast(`${HERO_BY_ID[id].name} the ${HERO_BY_ID[id].title} joins your crew!`, 'good');
  }, 650);
}

register('chests', (root) => {
  const p = app.profile;
  root.append(
    header('Chests'),
    h('div', { class: 'cards center scroll' }, CHEST_ORDER.map((type) => {
      const def = CHEST_TYPES[type];
      const n = p.chests[type];
      return h('div', { class: `panel card center${n ? ' on' : ''}` },
        chestCanvas(type, 130),
        h('h3', null, def.name),
        h('p', null, `${def.cards} hero cards, ${def.diamondOdds === 1 ? `${def.diamonds[0]}–${def.diamonds[1]} diamonds` : 'maybe a diamond'} and building supplies.`),
        h('b', { class: 'count' }, `×${n}`),
        h('button', { class: 'btn', disabled: !n, onclick: () => showChestOpening(type, rerender) }, 'Open now'));
    })),
    h('p', { class: 'hint wide center' }, 'No timers, ever. Chests drop after battles, and come from quests, level ups and the season pass.'),
  );
});

function until(date) {
  const mins = Math.max(0, Math.round((date - new Date()) / 60000));
  const d = Math.floor(mins / 1440);
  const hrs = Math.floor((mins % 1440) / 60);
  return d ? `${d}d ${hrs}h` : `${hrs}h ${mins % 60}m`;
}

function collect(action) {
  const res = action();
  if (!res) return;
  play('coin');
  for (const id of res.unlocked) toast(`${HERO_BY_ID[id].name} the ${HERO_BY_ID[id].title} joins your crew!`, 'good');
  save();
  rerender();
}

register('quests', (root) => {
  const p = app.profile;
  const column = (scope, title) => {
    const set = p.quests[scope];
    const done = set.list.filter((q) => q.claimed).length;
    return h('section', { class: 'panel grow' },
      h('h2', null, title, h('em', null, ` new in ${until(nextReset(new Date(), scope))}`)),
      set.list.map((q, i) => {
        const ready = q.progress >= q.target && !q.claimed;
        return h('div', { class: `item${ready ? ' on' : ''}${q.claimed ? ' done' : ''}` },
          h('div', { class: 'grow' },
            h('b', null, q.text),
            bar(q.progress / q.target, `${q.progress} / ${q.target}`, ready ? 'ready' : ''),
            h('div', { class: 'chips' }, rewardChips(q.reward))),
          q.claimed ? h('span', { class: 'maxed' }, '✓') : h('button', { class: 'btn small', disabled: !ready, onclick: () => collect(() => claimQuest(p, scope, i)) }, 'Claim'));
      }),
      h('div', { class: `item bonus${done === 3 && !set.bonusClaimed ? ' on' : ''}${set.bonusClaimed ? ' done' : ''}` },
        h('div', { class: 'grow' },
          h('b', null, `All three bonus (${done}/3)`),
          h('div', { class: 'chips' }, rewardChips(bonusReward(scope, p.level)))),
        set.bonusClaimed ? h('span', { class: 'maxed' }, '✓') : h('button', { class: 'btn small', disabled: done < 3, onclick: () => collect(() => claimBonus(p, scope)) }, 'Claim')));
  };
  root.append(header('Quests'), h('div', { class: 'columns scroll' }, column('daily', 'Today'), column('weekly', 'This week')));
});

register('season', (root) => {
  const p = app.profile;
  const info = seasonInfo(p.season.index);
  const waiting = claimableTiers(p);
  const days = Math.max(0, Math.ceil((info.ends - new Date()) / 86400000));
  const track = h('div', { class: 'track scroll-x' }, Array.from({ length: SEASON_TIERS }, (_, i) => {
    const tier = i + 1;
    const reached = tier <= p.season.wins;
    const claimed = p.season.claimed.includes(tier);
    return h('div', { class: `panel tier${reached ? ' reached' : ''}${tier % 5 === 0 ? ' big' : ''}` },
      h('h3', null, `Win ${tier}`),
      h('div', { class: 'chips column' }, rewardChips(seasonReward(p.season.index, tier, p.level))),
      claimed ? h('span', { class: 'maxed' }, '✓ Collected')
        : h('button', { class: 'btn small', disabled: !reached, onclick: () => collect(() => claimTier(p, tier)) }, reached ? 'Collect' : 'Locked'));
  }));
  root.append(
    header('Season pass'),
    h('section', { class: 'panel season-head' },
      h('h2', null, `Season ${info.number}: ${info.theme.name}`),
      h('p', null, `Every victory moves you one step along. ${days} days left. Free for everyone.`),
      bar(p.season.wins / SEASON_TIERS, `${p.season.wins} / ${SEASON_TIERS} wins`),
      waiting.length > 1 ? h('button', {
        class: 'btn',
        onclick: () => {
          for (const t of waiting) claimTier(p, t);
          play('chest');
          save();
          rerender();
        },
      }, `Collect all ${waiting.length}`) : null),
    track,
  );
  requestAnimationFrame(() => {
    const first = track.children[Math.max(0, (waiting[0] || p.season.wins + 1) - 2)];
    if (first && !track.scrollLeft) track.scrollLeft = first.offsetLeft - 40;
  });
});
