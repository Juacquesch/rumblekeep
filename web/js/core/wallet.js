// Moving things into and out of a player's profile.
import { CURRENCIES } from './economy.js';
import { HERO_BY_ID, RARITIES } from './data/heroes.js';

export function canAfford(profile, cost) {
  return CURRENCIES.every((k) => (profile.wallet[k] || 0) >= (cost[k] || 0));
}

export function spend(profile, cost) {
  if (!canAfford(profile, cost)) return false;
  for (const k of CURRENCIES) {
    if (!cost[k]) continue;
    profile.wallet[k] -= cost[k];
    profile.stats.spent[k] += cost[k];
  }
  return true;
}

/** Adds hero cards and unlocks the hero once enough have been collected. */
export function addCards(profile, heroId, count) {
  const def = HERO_BY_ID[heroId];
  if (!def || !(count > 0)) return false;
  profile.cards[heroId] = (profile.cards[heroId] || 0) + count;
  profile.stats.cardsCollected += count;
  const hero = profile.heroes[heroId] || { level: 1, unlocked: false };
  profile.heroes[heroId] = hero;
  const need = RARITIES[def.rarity].unlockCards;
  if (!hero.unlocked && profile.cards[heroId] >= need) {
    hero.unlocked = true;
    profile.cards[heroId] -= need;
    return true;
  }
  return false;
}

/** Brings a hero into the crew without cards. False if they were in it already. */
export function recruit(profile, heroId) {
  const hero = profile.heroes[heroId] || { level: 1, unlocked: false };
  if (!HERO_BY_ID[heroId] || hero.unlocked) return false;
  profile.heroes[heroId] = { ...hero, unlocked: true };
  return true;
}

/**
 * Applies a reward bundle: currencies, chests, heroes, hero cards and cosmetics.
 * Returns the heroes it unlocked.
 */
export function grant(profile, bundle) {
  const unlocked = [];
  for (const k of CURRENCIES) {
    const n = Math.max(0, Math.round(bundle[k] || 0));
    if (!n) continue;
    profile.wallet[k] += n;
    profile.stats.earned[k] += n;
  }
  for (const [type, n] of Object.entries(bundle.chests || {})) {
    if (type in profile.chests) profile.chests[type] += n;
  }
  // Heroes before cards, so that no cards go on recruiting someone who is being given.
  if (bundle.hero && recruit(profile, bundle.hero)) unlocked.push(bundle.hero);
  for (const [id, n] of Object.entries(bundle.cards || {})) {
    if (addCards(profile, id, n)) unlocked.push(id);
  }
  for (const key of ['paint', 'banner', 'title']) {
    if (bundle[key] && !profile.cosmetics.owned[key].includes(bundle[key])) {
      profile.cosmetics.owned[key].push(bundle[key]);
    }
  }
  return unlocked;
}

export function mergeBundles(...bundles) {
  const out = {};
  for (const b of bundles) {
    if (!b) continue;
    for (const k of CURRENCIES) if (b[k]) out[k] = (out[k] || 0) + b[k];
    for (const key of ['chests', 'cards']) {
      for (const [id, n] of Object.entries(b[key] || {})) {
        out[key] = out[key] || {};
        out[key][id] = (out[key][id] || 0) + n;
      }
    }
    for (const key of ['hero', 'paint', 'banner', 'title']) if (b[key]) out[key] = b[key];
  }
  return out;
}
