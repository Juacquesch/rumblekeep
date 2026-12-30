// A free season pass: every win is one step, thirty steps, a new theme every five weeks.
import { winReward } from './economy.js';
import { SEASON_THEMES } from './data/cosmetics.js';
import { HEROES } from './data/heroes.js';
import { grant, mergeBundles } from './wallet.js';

export const SEASON_TIERS = 30;
const SEASON_DAYS = 35;
const epoch = () => new Date(2026, 11, 28);

export function seasonIndex(now) {
  const start = epoch();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - start) / 86400000);
  return Math.max(0, Math.floor(days / SEASON_DAYS));
}

export function seasonInfo(index) {
  const ends = epoch();
  ends.setDate(ends.getDate() + (index + 1) * SEASON_DAYS);
  return { number: index + 1, theme: SEASON_THEMES[index % SEASON_THEMES.length], ends };
}

export function seasonReward(index, tier, level) {
  const { theme } = seasonInfo(index);
  const unit = winReward(level);
  const hero = HEROES[(index * 7 + tier) % HEROES.length].id;
  const special = {
    5: { banner: theme.banner },
    10: { chests: { golden: 1 } },
    15: { paint: theme.paint },
    20: { chests: { golden: 1 }, diamonds: 15 },
    25: { title: theme.title, diamonds: 20 },
    30: { chests: { royal: 2 }, diamonds: 40 },
  };
  if (special[tier]) return special[tier];
  switch (tier % 5) {
    case 1: return { coins: Math.round(unit.coins * 1.5) };
    case 2: return { wood: Math.round(unit.wood * 1.5), stone: Math.round(unit.stone * 1.5) };
    case 3: return { cards: { [hero]: 3 + Math.floor(tier / 6) } };
    case 4: return { chests: { [tier > 15 ? 'silver' : 'wooden']: 1 } };
    default: return { diamonds: 5 + Math.floor(tier / 5) };
  }
}

/** Rolls over to the current season, handing out anything earned but not collected. */
export function ensureSeason(profile, now) {
  const index = seasonIndex(now);
  const current = profile.season;
  if (current && current.index >= index) return { rolledOver: false, granted: null };
  let granted = null;
  if (current) {
    const bundles = [];
    for (let tier = 1; tier <= Math.min(current.wins, SEASON_TIERS); tier++) {
      if (!current.claimed.includes(tier)) bundles.push(seasonReward(current.index, tier, profile.level));
    }
    if (bundles.length) {
      granted = mergeBundles(...bundles);
      grant(profile, granted);
    }
  }
  profile.season = { index, wins: 0, claimed: [] };
  return { rolledOver: !!current, granted };
}

export function claimTier(profile, tier) {
  const s = profile.season;
  if (!s || !Number.isInteger(tier) || tier < 1 || tier > SEASON_TIERS) return null;
  if (tier > s.wins || s.claimed.includes(tier)) return null;
  s.claimed.push(tier);
  const reward = seasonReward(s.index, tier, profile.level);
  const unlocked = grant(profile, reward);
  return { reward, unlocked };
}

export const claimableTiers = (profile) => {
  const s = profile.season;
  if (!s) return [];
  const out = [];
  for (let t = 1; t <= Math.min(s.wins, SEASON_TIERS); t++) if (!s.claimed.includes(t)) out.push(t);
  return out;
};
