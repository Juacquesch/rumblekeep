// Three daily and three weekly quests, sized to the player's level when they are dealt.
import { winReward } from './economy.js';
import { HEROES, HERO_BY_ID } from './data/heroes.js';
import { makeRng, int, pick, hashString } from './rng.js';
import { grant } from './wallet.js';

const TYPES = {
  wins: { easy: 1, medium: 2, hard: 4, text: (n) => `Win ${n} ${n === 1 ? 'battle' : 'battles'}` },
  matches: { easy: 2, medium: 4, hard: 6, text: (n) => `Finish ${n} battles` },
  damage: { easy: 500, medium: 1200, hard: 2400, scale: 0.08, text: (n) => `Deal ${n} damage` },
  rooms: { easy: 3, medium: 8, hard: 14, scale: 0.02, text: (n) => `Smash ${n} castle rooms` },
  kills: { easy: 2, medium: 4, hard: 9, text: (n) => `Defeat ${n} enemy heroes` },
  hero: { easy: 4, medium: 9, hard: 16, text: (n, hero) => `Fire ${n} shots with ${HERO_BY_ID[hero].name}` },
  fields: { easy: 2, medium: 5, hard: 10, text: (n) => `Send shots through ${n} rings` },
  drive: { easy: 20, medium: 50, hard: 100, text: (n) => `Drive your keep ${n} paces` },
  chests: { easy: 1, medium: 2, hard: 3, text: (n) => `Open ${n} ${n === 1 ? 'chest' : 'chests'}` },
  furies: { easy: 1, medium: 2, hard: 4, text: (n) => `Unleash Royal Fury ${n} ${n === 1 ? 'time' : 'times'}` },
  loot: { easy: 1, medium: 1, hard: 2, text: (n) => `Pop ${n} treasure ${n === 1 ? 'balloon' : 'balloons'}` },
  upgrades: { easy: 1, medium: 2, hard: 3, text: (n) => `Buy ${n} ${n === 1 ? 'upgrade' : 'upgrades'}` },
  flawless: { medium: 1, hard: 2, text: (n) => `Win ${n} ${n === 1 ? 'battle' : 'battles'} without losing a hero` },
  hits: { easy: 5, medium: 12, hard: 22, text: (n) => `Land ${n} damaging shots` },
};

const WEEKLY = [
  { tier: 'hard', factor: 1.6 },
  { tier: 'hard', factor: 2.4 },
  { tier: 'epic', factor: 3.2 },
];

export const dayKey = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export function weekKey(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return dayKey(monday);
}

export function nextReset(date, scope) {
  const at = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  if (scope === 'weekly') at.setDate(at.getDate() + ((7 - ((at.getDay() + 6) % 7)) % 7));
  return at;
}

const times = (bundle, f) => Math.round(bundle * f);

function rewardFor(rng, tier, level, hero) {
  const unit = winReward(level);
  const bonus = Math.floor(level / 5);
  const options = {
    easy: [
      { coins: times(unit.coins, 1.2) },
      { wood: times(unit.wood, 1.4) },
      { stone: times(unit.stone, 1.4) },
    ],
    medium: [
      { coins: times(unit.coins, 1.2), cards: { [hero]: 3 } },
      { wood: times(unit.wood, 1.2), stone: times(unit.stone, 1.2) },
      { diamonds: 4 + bonus, coins: times(unit.coins, 0.8) },
    ],
    hard: [
      { chests: { silver: 1 }, coins: times(unit.coins, 1) },
      { diamonds: 7 + bonus, coins: times(unit.coins, 1.6) },
      { cards: { [hero]: 8 }, wood: times(unit.wood, 1.5), stone: times(unit.stone, 1.5) },
    ],
    week1: [{ chests: { silver: 1 }, coins: times(unit.coins, 3.5), diamonds: 8 + bonus }],
    week2: [{ chests: { golden: 1 }, wood: times(unit.wood, 4), stone: times(unit.stone, 4) }],
    week3: [{ chests: { golden: 1 }, diamonds: 18 + bonus, cards: { [hero]: 14 } }],
  };
  return pick(rng, options[tier]);
}

function deal(profile, scope, key) {
  const rng = makeRng(hashString(`${profile.id}:${scope}:${key}`));
  const unlocked = HEROES.filter((h) => profile.heroes[h.id] && profile.heroes[h.id].unlocked).map((h) => h.id);
  const bag = Object.keys(TYPES);
  const specs = scope === 'daily'
    ? [{ tier: 'easy', factor: 1 }, { tier: 'medium', factor: 1 }, { tier: 'hard', factor: 1 }]
    : WEEKLY;
  return specs.map((spec, i) => {
    const base = spec.tier === 'epic' ? 'hard' : spec.tier;
    const options = bag.filter((t) => TYPES[t][base]);
    const type = options[int(rng, 0, options.length - 1)];
    bag.splice(bag.indexOf(type), 1);
    const def = TYPES[type];
    const hero = pick(rng, unlocked);
    let target = def[base] * spec.factor * (1 + (def.scale || 0) * (profile.level - 1));
    target = def[base] >= 100 ? Math.round(target / 50) * 50 : Math.max(1, Math.round(target));
    return {
      type,
      hero: type === 'hero' ? hero : null,
      tier: scope === 'daily' ? spec.tier : `week${i + 1}`,
      target,
      progress: 0,
      claimed: false,
      text: def.text(target, hero),
      reward: rewardFor(rng, scope === 'daily' ? spec.tier : `week${i + 1}`, profile.level, hero),
    };
  });
}

/** Deals fresh quests when the day or week has changed. */
export function ensureQuests(profile, now) {
  let changed = false;
  const keys = { daily: dayKey(now), weekly: weekKey(now) };
  for (const scope of ['daily', 'weekly']) {
    const have = profile.quests && profile.quests[scope];
    if (have && have.key === keys[scope] && Array.isArray(have.list)) continue;
    profile.quests = profile.quests || {};
    profile.quests[scope] = { key: keys[scope], list: deal(profile, scope, keys[scope]), bonusClaimed: false };
    changed = true;
  }
  return changed;
}

/** `counters` uses the quest type names; `heroShots` feeds the per-hero quests. */
export function progressQuests(profile, counters) {
  const done = [];
  for (const scope of ['daily', 'weekly']) {
    const set = profile.quests && profile.quests[scope];
    if (!set) continue;
    for (const q of set.list) {
      const gain = q.type === 'hero' ? (counters.heroShots || {})[q.hero] : counters[q.type];
      if (!(gain > 0) || q.progress >= q.target) continue;
      q.progress = Math.min(q.target, q.progress + gain);
      if (q.progress >= q.target) done.push(q);
    }
  }
  return done;
}

export const bonusReward = (scope, level) => (scope === 'daily'
  ? { chests: { silver: 1 }, diamonds: 3 + Math.floor(level / 6) }
  : { chests: { royal: 1 }, diamonds: 10 + Math.floor(level / 3) });

export function claimQuest(profile, scope, index) {
  const q = profile.quests?.[scope]?.list?.[index];
  if (!q || q.claimed || q.progress < q.target) return null;
  q.claimed = true;
  profile.stats.questsDone++;
  const unlocked = grant(profile, q.reward);
  return { reward: q.reward, unlocked };
}

export function claimBonus(profile, scope) {
  const set = profile.quests?.[scope];
  if (!set || set.bonusClaimed || !set.list.every((q) => q.claimed)) return null;
  set.bonusClaimed = true;
  const reward = bonusReward(scope, profile.level);
  const unlocked = grant(profile, reward);
  return { reward, unlocked };
}

export function claimableCount(profile) {
  let n = 0;
  for (const scope of ['daily', 'weekly']) {
    const set = profile.quests?.[scope];
    if (!set) continue;
    n += set.list.filter((q) => !q.claimed && q.progress >= q.target).length;
    if (!set.bonusClaimed && set.list.every((q) => q.claimed)) n++;
  }
  return n;
}
