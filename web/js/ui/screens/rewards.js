// Chests, quests and the season pass.
import { h, chestCanvas, rewardChips, prizes, bar, clear, icon, heroPortrait } from '../dom.js';
import { app, register, header, rerender, save, toast } from '../app.js';
import { CHEST_TYPES, CHEST_ORDER, openChest } from '../../core/chests.js';
import { bonusReward, claimQuest, claimBonus, nextReset, progressQuests } from '../../core/quests.js';
import { claimTier, seasonInfo, tierReward, finalHero, claimableTiers, SEASON_TIERS } from '../../core/season.js';
import { HERO_BY_ID } from '../../core/data/heroes.js';
import { play } from '../../audio/sound.js';

const joined = (ids) => {
  for (const id of ids) toast(`${HERO_BY_ID[id].name} the ${HERO_BY_ID[id].title} joins your crew!`, 'good');
};

/** The chest rattles, bursts open and lays its contents out. */
export function showChestOpening(type, onDone) {
  const result = openChest(app.profile, type, app.rng);
  if (!result) return;
  progressQuests(app.profile, { chests: 1 });
  save();
  const stage = h('div', { class: 'chest-stage shaking' }, chestCanvas(type, 210));
  const loot = h('div', { class: 'chips loot' });
  const collect = h('button', {
    class: 'btn big green',
    style: 'visibility:hidden',
    onclick: () => {
      play('coin');
      box.remove();
      onDone?.();
    },
  }, 'Collect');
  const box = h('div', { class: 'opening' }, h('h2', null, CHEST_TYPES[type].name), stage, loot, collect);
  document.body.append(box);
  play('rattle');
  setTimeout(() => {
    if (!box.isConnected) return;
    play('chest');
    stage.classList.remove('shaking');
    clear(stage);
    stage.append(chestCanvas(type, 210, 1));
    box.prepend(h('div', { class: 'rays' }));
    // A big haul is revealed faster and laid out tighter, so it all stays in reach.
    const count = Object.keys(result.contents.cards).length;
    const gap = Math.min(0.16, 2 / (count + 4));
    const tiles = prizes(result.contents, { start: 0.15, gap });
    box.classList.toggle('full', tiles.length > 10);
    loot.append(...tiles);
    tiles.forEach((_, i) => setTimeout(() => box.isConnected && play('reveal'), 150 + i * gap * 1000));
    setTimeout(() => {
      collect.style.visibility = 'visible';
      collect.classList.add('pop', 'glow');
    }, 250 + tiles.length * gap * 1000);
    joined(result.unlocked);
  }, 900);
}

register('chests', (root) => {
  const p = app.profile;
  root.append(
    header('Chests'),
    h('div', { class: 'cards center scroll grow', style: 'align-content:center' }, CHEST_ORDER.map((type) => {
      const def = CHEST_TYPES[type];
      const n = p.chests[type];
      return h('div', { class: `panel card chest-card${n ? ' on' : ''}` },
        h('div', { class: 'chest-art', style: `--halo:${def.color}` }, chestCanvas(type, 146)),
        h('h3', null, def.name),
        h('div', { class: 'delta' },
          h('span', null, icon('card', 16), ` ${def.cards} cards`),
          h('span', null, icon('diamonds', 16), def.diamondOdds === 1 ? ` ${def.diamonds[0]}–${def.diamonds[1]}` : ' maybe')),
        h('b', { class: 'count' }, `×${n}`),
        h('button', { class: `btn ${n ? 'gold' : 'plain'}`, disabled: !n, onclick: () => showChestOpening(type, rerender) }, 'Open'));
    })),
    h('p', { class: 'hint wide' }, 'No timers, ever. Chests drop after battles, and come from quests, level ups and the season pass.'),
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
  joined(res.unlocked);
  save();
  rerender();
}

const QUEST_ICONS = {
  wins: 'trophy', matches: 'swords', damage: 'target', rooms: 'hammer', kills: 'helm', hero: 'card', fields: 'star',
  drive: 'wheel', chests: 'chest', furies: 'flame', loot: 'coins', upgrades: 'castle', flawless: 'shield', hits: 'target',
};

register('quests', (root) => {
  const p = app.profile;
  const column = (scope, title) => {
    const set = p.quests[scope];
    const done = set.list.filter((q) => q.claimed).length;
    const claimButton = (ready, action) => h('button', { class: `btn small ${ready ? 'green glow' : 'plain'}`, disabled: !ready, onclick: () => collect(action) }, 'Claim');
    return h('section', { class: 'panel grow' },
      h('h2', null, title, h('span', { class: 'timer' }, icon('clock', 16), `new in ${until(nextReset(new Date(), scope))}`)),
      set.list.map((q, i) => {
        const ready = q.progress >= q.target && !q.claimed;
        return h('div', { class: `item quest${ready ? ' on' : ''}${q.claimed ? ' done' : ''}` },
          h('div', { class: 'emblem' }, icon(QUEST_ICONS[q.type] || 'scroll', 30)),
          h('div', { class: 'grow' },
            h('b', null, q.text),
            bar(q.progress / q.target, `${q.progress} / ${q.target}`, ready ? 'ready' : ''),
            h('div', { class: 'chips' }, rewardChips(q.reward))),
          q.claimed ? icon('check', 30) : claimButton(ready, () => claimQuest(p, scope, i)));
      }),
      h('div', { class: `item quest${done === 3 && !set.bonusClaimed ? ' on' : ''}${set.bonusClaimed ? ' done' : ''}` },
        h('div', { class: 'emblem' }, icon('chest', 30)),
        h('div', { class: 'grow' },
          h('b', null, `All three bonus`),
          bar(done / 3, `${done} / 3`),
          h('div', { class: 'chips' }, rewardChips(bonusReward(scope, p.level)))),
        set.bonusClaimed ? icon('check', 30) : claimButton(done === 3, () => claimBonus(p, scope))));
  };
  root.append(header('Quests'), h('div', { class: 'columns scroll' }, column('daily', 'Today'), column('weekly', 'This week')));
});

register('season', (root) => {
  const p = app.profile;
  const info = seasonInfo(p.season.index);
  const waiting = claimableTiers(p);
  const days = Math.max(0, Math.ceil((info.ends - new Date()) / 86400000));
  const champion = HERO_BY_ID[finalHero(p)];
  const won = p.season.claimed.includes(SEASON_TIERS);
  const goal = !champion ? 'Every victory moves you one step along.'
    : won ? `${champion.name} the ${champion.title} has joined you.`
      : `Win ${SEASON_TIERS} and ${champion.name} the ${champion.title} joins you.`;
  const track = h('div', { class: 'track scroll-x' }, Array.from({ length: SEASON_TIERS }, (_, i) => {
    const tier = i + 1;
    const reached = tier <= p.season.wins;
    const claimed = p.season.claimed.includes(tier);
    const next = tier === p.season.wins + 1;
    return h('div', { class: `tier${reached ? ' reached' : ''}${next ? ' next' : ''}${tier % 5 === 0 ? ' big' : ''}${tier === SEASON_TIERS ? ' finale' : ''}` },
      h('div', { class: 'node' }, h('b', null, String(tier))),
      h('div', { class: 'reward' }, rewardChips(tierReward(p, tier))),
      claimed ? h('span', { class: 'maxed' }, icon('check', 22), 'Collected')
        : reached ? h('button', { class: 'btn small green glow', onclick: () => collect(() => claimTier(p, tier)) }, 'Collect')
          : h('span', { class: 'maxed', style: 'color:var(--muted)' }, icon('lock', 18), next ? 'Next win' : `Win ${tier}`));
  }));
  root.append(
    header('Season pass'),
    h('section', { class: 'panel season-head' },
      champion ? heroPortrait(champion.id, 76) : icon('banner', 62),
      h('div', { class: 'grow' },
        h('h2', null, `Season ${info.number}: ${info.theme.name}`),
        h('p', null, `${goal} ${days} days left. Free for everyone.`),
        bar(p.season.wins / SEASON_TIERS, `${p.season.wins} / ${SEASON_TIERS} wins`)),
      waiting.length > 1 ? h('button', {
        class: 'btn big green glow',
        onclick: () => {
          const got = [];
          for (const t of waiting) got.push(...(claimTier(p, t)?.unlocked || []));
          play('chest');
          joined(got);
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
