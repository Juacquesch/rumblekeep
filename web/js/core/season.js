// A free season pass: every win is one step, thirty steps, a new theme every five weeks.
import { winReward } from './economy.js';
import { SEASON_THEMES } from './data/cosmetics.js';
import { HEROES } from './data/heroes.js';
import { grant, mergeBundles } from './wallet.js';

export const SEASON_TIERS = 30;
const SEASON_DAYS = 35;
// Who joins you for winning every step: one legendary takes each season in turn.
const CHAMPIONS = ['stargazer', 'drakekeeper', 'stormcaller', 'phoenix', 'voidjelly'];
const SPARE_CARDS = 16;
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

/**
 * The hero waiting at the end of a season's pass: that season's legendary, or if you
 * have them already, the next legendary or epic you are missing. Null if you have them all.
 */
export function seasonHero(index, heroes) {
  const legends = CHAMPIONS.map((_, i) => CHAMPIONS[(index + i) % CHAMPIONS.length]);
  const epics = HEROES.filter((h) => h.rarity === 'epic').map((h) => h.id);
  return [...legends, ...epics].find((id) => !heroes[id]?.unlocked) || null;
}

/** `champion` is who the last step brings; without one it pays cards instead. */
export function seasonReward(index, tier, level, champion = null) {
  const { theme } = seasonInfo(index);
  const unit = winReward(level);
  const hero = HEROES[(index * 7 + tier) % HEROES.length].id;
  const special = {
    5: { banner: theme.banner },
    10: { chests: { golden: 1 } },
    15: { paint: theme.paint },
    20: { chests: { golden: 1 }, diamonds: 15 },
    25: { title: theme.title, diamonds: 20 },
    30: {
      chests: { royal: 2 }, diamonds: 40,
      ...(champion ? { hero: champion } : { cards: { [CHAMPIONS[index % CHAMPIONS.length]]: SPARE_CARDS } }),
    },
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

/** What the last step holds for this player: once collected, what they got. */
export function finalHero(profile) {
  const s = profile.season;
  return s.claimed.includes(SEASON_TIERS) ? s.champion || null : seasonHero(s.index, profile.heroes);
}

export const tierReward = (profile, tier) => seasonReward(profile.season.index, tier, profile.level, finalHero(profile));

/** Rolls over to the current season, handing out anything earned but not collected. */
export function ensureSeason(profile, now) {
  const index = seasonIndex(now);
  const current = profile.season;
  if (current && current.index >= index) return { rolledOver: false, granted: null };
  let granted = null;
  if (current) {
    const bundles = [];
    const champion = seasonHero(current.index, profile.heroes);
    for (let tier = 1; tier <= Math.min(current.wins, SEASON_TIERS); tier++) {
      if (!current.claimed.includes(tier)) bundles.push(seasonReward(current.index, tier, profile.level, champion));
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
  if (tier === SEASON_TIERS) s.champion = seasonHero(s.index, profile.heroes);
  s.claimed.push(tier);
  const reward = tierReward(profile, tier);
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
