// All prices and payouts in one place, so balance can be tweaked here.
import { CARDS_PER_LEVEL } from './data/heroes.js';

export const CURRENCIES = ['coins', 'wood', 'stone', 'diamonds'];
export const CURRENCY_NAMES = { coins: 'Guilders', wood: 'Wood', stone: 'Stone', diamonds: 'Diamonds' };

const round5 = (n) => Math.round(n / 5) * 5;

/** What a win pays at a player level. Grows steadily; prices below grow faster. */
export const winReward = (level) => ({
  coins: 120 + 30 * (level - 1),
  wood: 90 + 22 * (level - 1),
  stone: 70 + 18 * (level - 1),
});

export const RESULT_SHARE = { win: 1, draw: 0.7, loss: 0.5 };

/** The `nth` room beyond the four a keep starts with. One on the ground floor, which widens the base, costs double. */
export const roomCost = (nth, ground) => ({
  wood: round5((ground ? 2 : 1) * 110 * nth ** 1.15),
  coins: round5((ground ? 2 : 1) * 85 * nth ** 1.15),
});
/** Raising one room's wall from `level` to the next. */
export const wallCost = (level) => ({ stone: round5(55 * level ** 1.5), coins: round5(40 * level ** 1.45) });

/** The first foundation is a bargain; the third is a small fortune. */
const FOUNDATION_COINS = [100, 5000, 30000];
export const foundationCost = (nth) => ({ coins: FOUNDATION_COINS[nth - 1] });

export const perkCost = (perk, target) => (perk.gear
  ? { diamonds: 6 * target, coins: round5(220 * target ** 1.5) }
  : { wood: round5(170 * target ** 1.7), coins: round5(100 * target ** 1.7) });

export const wheelUpgradeCost = (level) => ({ diamonds: 3 * level + 2, coins: round5(160 * level ** 1.4) });

const STAFF_DIAMONDS = [6, 12, 20, 30, 45];
const STAFF_COINS = [300, 700, 1400, 2400, 4000];
export const staffCost = (target) => ({ diamonds: STAFF_DIAMONDS[target - 1], coins: STAFF_COINS[target - 1] });

export const heroCost = (level) => ({ cards: CARDS_PER_LEVEL[level - 1], coins: round5(60 * level ** 1.6) });

export const xpToNext = (level) => 120 + 60 * (level - 1) + 4 * (level - 1) ** 2;
export const MAX_PLAYER_LEVEL = 99;

export function discounted(cost, fraction) {
  const out = { ...cost };
  for (const k of CURRENCIES) if (out[k]) out[k] = Math.max(1, Math.round(out[k] * (1 - fraction)));
  return out;
}

export const RANKS = [
  { at: 0, name: 'Squire III' }, { at: 90, name: 'Squire II' }, { at: 180, name: 'Squire I' },
  { at: 300, name: 'Knight III' }, { at: 450, name: 'Knight II' }, { at: 620, name: 'Knight I' },
  { at: 820, name: 'Baron' }, { at: 1060, name: 'Viscount' }, { at: 1350, name: 'Count' },
  { at: 1700, name: 'Marquess' }, { at: 2150, name: 'Duke' }, { at: 2700, name: 'Prince' },
  { at: 3400, name: 'Monarch' }, { at: 4300, name: 'Emperor' }, { at: 5500, name: 'Legend of the Realm' },
];

export function rankFor(points) {
  let index = 0;
  while (index + 1 < RANKS.length && points >= RANKS[index + 1].at) index++;
  const current = RANKS[index];
  const nextRank = RANKS[index + 1] || null;
  const progress = nextRank ? (points - current.at) / (nextRank.at - current.at) : 1;
  return { index, name: current.name, next: nextRank, progress };
}

export function rankReward(index) {
  if (index >= 10) return { chests: { royal: 1 }, diamonds: 25 };
  if (index >= 6) return { chests: { golden: 1 }, diamonds: 10 };
  return { chests: { silver: 1 }, diamonds: 5 };
}
