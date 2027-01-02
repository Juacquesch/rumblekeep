// Chests and hero card drops. Nothing has an opening timer.
import { winReward } from './economy.js';
import { HEROES, RARITIES } from './data/heroes.js';
import { next, range, int, chance, weighted } from './rng.js';
import { grant } from './wallet.js';

export const CHEST_TYPES = {
  wooden: { name: 'Wooden Chest', color: '#a9713f', coins: 0.5, material: 0.3, cards: 3, diamonds: [1, 1], diamondOdds: 0.15, rarity: { common: 80, rare: 18, epic: 2, legendary: 0 }, drop: 0.3 },
  silver: { name: 'Silver Chest', color: '#c7d3e0', coins: 1.1, material: 0.8, cards: 7, diamonds: [1, 3], diamondOdds: 0.8, rarity: { common: 60, rare: 30, epic: 9, legendary: 1 }, drop: 0.14 },
  golden: { name: 'Golden Chest', color: '#ffc43d', coins: 2.5, material: 2, cards: 20, diamonds: [5, 8], diamondOdds: 1, rarity: { common: 45, rare: 35, epic: 16, legendary: 4 }, drop: 0.06 },
  royal: { name: 'Royal Chest', color: '#b45cff', coins: 6, material: 5, cards: 56, diamonds: [18, 28], diamondOdds: 1, rarity: { common: 30, rare: 35, epic: 25, legendary: 10 }, drop: 0.02 },
};

export const CHEST_ORDER = ['wooden', 'silver', 'golden', 'royal'];

/** At most one chest per match; a loss halves every chance. */
export function rollChestDrop(rng, result, pay = 1) {
  const factor = (result === 'win' ? 1 : 0.5) * pay;
  let roll = next(rng);
  for (const type of [...CHEST_ORDER].reverse()) {
    const odds = CHEST_TYPES[type].drop * factor;
    if (roll < odds) return type;
    roll -= odds;
  }
  return null;
}

/**
 * Draws `count` cards. Heroes used a lot in the battle (`usage` = shots per hero)
 * are far more likely to drop their own cards.
 */
export function rollCards(rng, count, rarityWeights, usage = {}) {
  const cards = {};
  for (let i = 0; i < count; i++) {
    const hero = weighted(rng, HEROES, (h) => {
      const base = rarityWeights
        ? (rarityWeights[h.rarity] || 0) / HEROES.filter((o) => o.rarity === h.rarity).length
        : RARITIES[h.rarity].dropWeight;
      return base * (1 + 2.5 * Math.min(8, usage[h.id] || 0));
    });
    cards[hero.id] = (cards[hero.id] || 0) + 1;
  }
  return cards;
}

export function chestContents(rng, type, level) {
  const def = CHEST_TYPES[type];
  const unit = winReward(level);
  const vary = () => range(rng, 0.85, 1.15);
  return {
    coins: Math.round(unit.coins * def.coins * vary()),
    wood: Math.round(unit.wood * def.material * vary()),
    stone: Math.round(unit.stone * def.material * vary()),
    diamonds: chance(rng, def.diamondOdds) ? int(rng, def.diamonds[0], def.diamonds[1]) : 0,
    cards: rollCards(rng, def.cards, def.rarity),
  };
}

export function openChest(profile, type, rng) {
  if (!CHEST_TYPES[type] || !(profile.chests[type] > 0)) return null;
  profile.chests[type]--;
  const contents = chestContents(rng, type, profile.level);
  const unlocked = grant(profile, contents);
  profile.stats.chestsOpened++;
  return { type, contents, unlocked };
}
