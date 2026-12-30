// Buying upgrades and booking the results of a battle.
import {
  castleCost, wallCost, foundationCost, perkCost, wheelUpgradeCost, staffCost, heroCost, discounted,
  winReward, RESULT_SHARE, xpToNext, MAX_PLAYER_LEVEL, rankFor, rankReward, CURRENCIES,
} from './economy.js';
import { HERO_BY_ID, MAX_HERO_LEVEL } from './data/heroes.js';
import { WHEEL_BY_ID, MAX_WHEEL_LEVEL } from './data/wheels.js';
import { PERK_BY_ID, STAFF, STAFF_DISCOUNT, MAX_PERK_LEVEL, MAX_STAFF_LEVEL } from './data/perks.js';
import {
  MAX_CASTLE_LEVEL, GRID_COLS, castleSize, builtSlots, perkSlots, sanitizeLoadout,
} from './castle.js';
import { MAX_FOUNDATIONS } from './config.js';
import { MAX_WALL } from './walls.js';
import { canAfford, spend, grant, mergeBundles } from './wallet.js';
import { rollChestDrop, rollCards } from './chests.js';
import { progressQuests, ensureQuests } from './quests.js';
import { ensureSeason, SEASON_TIERS } from './season.js';
import { chance, int } from './rng.js';

const fail = (error) => ({ ok: false, error });
const ok = (extra = {}) => ({ ok: true, ...extra });

export const staffDiscount = (p, id) => (p.staff[id] || 0) * STAFF_DISCOUNT[id];

export const priceOf = {
  castle: (p) => discounted(castleCost(p.castle.level), staffDiscount(p, 'builder')),
  wall: (p, slot) => discounted(wallCost(p.castle.walls[slot]), staffDiscount(p, 'builder')),
  foundation: (p) => discounted(foundationCost(p.castle.foundations + 1), staffDiscount(p, 'builder')),
  perk: (p, id) => discounted(perkCost(PERK_BY_ID[id], (p.perks[id] || 0) + 1), staffDiscount(p, 'quartermaster')),
  wheelBuy: (p, id) => discounted(WHEEL_BY_ID[id].cost || {}, staffDiscount(p, 'wheelwright')),
  wheelUp: (p, id) => discounted(wheelUpgradeCost(p.wheels.owned[id] || 1), staffDiscount(p, 'wheelwright')),
  staff: (p, id) => staffCost((p.staff[id] || 0) + 1),
  hero: (p, id) => {
    const cost = heroCost(p.heroes[id].level);
    return { cards: cost.cards, ...discounted({ coins: cost.coins }, staffDiscount(p, 'sergeant')) };
  },
};

function bought(p) {
  p.stats.upgrades++;
  progressQuests(p, { upgrades: 1 });
}

/** Puts unlocked heroes into any empty crew places. */
export function fillCrew(p) {
  const size = castleSize(p.castle.level);
  const have = new Set(p.castle.crew.map((m) => m.type));
  for (const [id, hero] of Object.entries(p.heroes)) {
    if (p.castle.crew.length >= size.crew) break;
    if (hero.unlocked && !have.has(id)) {
      // An out-of-range slot makes the sanitiser choose a free one.
      p.castle.crew.push({ type: id, col: 0, row: 0 });
    }
  }
  p.castle.crew = sanitizeLoadout({ castleLevel: p.castle.level, crew: p.castle.crew })
    .crew.map((m) => ({ type: m.type, col: m.col, row: m.row }));
}

export function upgradeCastle(p) {
  if (p.castle.level >= MAX_CASTLE_LEVEL) return fail('Your castle is already at its grandest.');
  if (!spend(p, priceOf.castle(p))) return fail('Not enough resources.');
  const before = castleSize(p.castle.level).crew;
  const old = builtSlots(p.castle.level);
  p.castle.level++;
  // New rooms are built as well as your weakest one, so enlarging never adds a soft spot.
  const weakest = Math.min(...old.map((slot) => p.castle.walls[slot]));
  for (const slot of builtSlots(p.castle.level)) {
    if (!old.includes(slot)) p.castle.walls[slot] = Math.max(p.castle.walls[slot], weakest);
  }
  if (castleSize(p.castle.level).crew > before) fillCrew(p);
  bought(p);
  return ok();
}

/** Fortifies one room. `slot` is a place in the war room grid. */
export function upgradeWall(p, slot) {
  if (!builtSlots(p.castle.level).includes(slot)) return fail('There is no room there yet.');
  if (p.castle.walls[slot] >= MAX_WALL) return fail('That wall cannot get any tougher.');
  if (!spend(p, priceOf.wall(p, slot))) return fail('Not enough resources.');
  p.castle.walls[slot]++;
  bought(p);
  return ok();
}

/** Places a foundation can go: under any room above the ground floor. */
export const foundationSpots = (level) => builtSlots(level).filter((slot) => slot >= GRID_COLS);

export function buyFoundation(p) {
  if (p.castle.foundations >= MAX_FOUNDATIONS) return fail(`A keep takes ${MAX_FOUNDATIONS} foundations at most.`);
  // Low down and at the front first, where it holds up the most. It can be moved at will.
  const free = foundationSpots(p.castle.level)
    .filter((slot) => !p.castle.beams.includes(slot))
    .sort((a, b) => Math.floor(a / GRID_COLS) - Math.floor(b / GRID_COLS) || b - a);
  if (!free.length) return fail('Enlarge your castle first: there is nowhere to put another.');
  if (!spend(p, priceOf.foundation(p))) return fail('Not enough resources.');
  p.castle.foundations++;
  p.castle.beams.push(free[0]);
  bought(p);
  return ok();
}

/** Lays a foundation at a spot, or takes up the one there. With all in use, the oldest moves. */
export function layFoundation(beams, slot, owned, level) {
  if (!foundationSpots(level).includes(slot)) return fail('A foundation goes under an upper room.');
  const at = beams.indexOf(slot);
  if (at >= 0) {
    beams.splice(at, 1);
    return ok();
  }
  if (!owned) return fail('Buy a foundation first.');
  if (beams.length >= owned) beams.shift();
  beams.push(slot);
  return ok();
}

export const placeFoundation = (p, slot) => layFoundation(p.castle.beams, slot, p.castle.foundations, p.castle.level);

export function upgradePerk(p, id) {
  const perk = PERK_BY_ID[id];
  if (!perk) return fail('Unknown perk.');
  if ((p.perks[id] || 0) >= MAX_PERK_LEVEL) return fail('Already at the highest level.');
  if (!spend(p, priceOf.perk(p, id))) return fail('Not enough resources.');
  const fresh = !p.perks[id];
  p.perks[id] = (p.perks[id] || 0) + 1;
  if (fresh) {
    const used = p.equipped.filter((x) => PERK_BY_ID[x].side === perk.side).length;
    if (used < perkSlots(p.castle.level)[perk.side]) p.equipped.push(id);
  }
  bought(p);
  return ok();
}

/** Takes a perk out of the list of those in use, or puts it in if a slot is free. */
export function toggleEquipped(equipped, id, owned, level) {
  const perk = PERK_BY_ID[id];
  if (!perk || !owned[id]) return fail('Build it first.');
  const at = equipped.indexOf(id);
  if (at >= 0) {
    equipped.splice(at, 1);
    return ok();
  }
  const used = equipped.filter((x) => PERK_BY_ID[x].side === perk.side).length;
  if (used >= perkSlots(level)[perk.side]) {
    return fail(`All ${perk.side} slots are full. Unequip one first.`);
  }
  equipped.push(id);
  return ok();
}

export const togglePerk = (p, id) => toggleEquipped(p.equipped, id, p.perks, p.castle.level);

export function buyWheels(p, id) {
  if (!WHEEL_BY_ID[id] || p.wheels.owned[id]) return fail('You already own those.');
  if (!spend(p, priceOf.wheelBuy(p, id))) return fail('Not enough resources.');
  p.wheels.owned[id] = 1;
  p.wheels.equipped = id;
  bought(p);
  return ok();
}

export function upgradeWheels(p, id) {
  const level = p.wheels.owned[id];
  if (!level) return fail('Buy them first.');
  if (level >= MAX_WHEEL_LEVEL) return fail('These wheels cannot be improved further.');
  if (!spend(p, priceOf.wheelUp(p, id))) return fail('Not enough resources.');
  p.wheels.owned[id] = level + 1;
  bought(p);
  return ok();
}

export function equipWheels(p, id) {
  if (!p.wheels.owned[id]) return fail('Buy them first.');
  p.wheels.equipped = id;
  return ok();
}

export function trainStaff(p, id) {
  if (!STAFF.some((s) => s.id === id)) return fail('Unknown worker.');
  if (p.staff[id] >= MAX_STAFF_LEVEL) return fail('Fully trained.');
  if (!spend(p, priceOf.staff(p, id))) return fail('Not enough resources.');
  p.staff[id]++;
  bought(p);
  return ok();
}

export function trainHero(p, id) {
  const hero = p.heroes[id];
  if (!hero || !hero.unlocked) return fail('Unlock this hero first.');
  if (hero.level >= MAX_HERO_LEVEL) return fail('Already a master.');
  const price = priceOf.hero(p, id);
  if ((p.cards[id] || 0) < price.cards) return fail(`Needs ${price.cards} ${HERO_BY_ID[id].name} cards.`);
  if (!canAfford(p, { coins: price.coins })) return fail('Not enough guilders.');
  spend(p, { coins: price.coins });
  p.cards[id] -= price.cards;
  hero.level++;
  bought(p);
  return ok();
}

/** Stores a crew arrangement made in the war room. */
/** A crew as the castle can actually carry it: recruited heroes, one to a room. */
export const fitCrew = (p, crew) => sanitizeLoadout({
  castleLevel: p.castle.level,
  crew: crew.filter((m) => p.heroes[m?.type]?.unlocked),
}).crew.map((m) => ({ type: m.type, col: m.col, row: m.row }));

export function setCrew(p, crew) {
  p.castle.crew = fitCrew(p, crew);
  return ok();
}

export function setCosmetic(p, kind, id) {
  if (!['paint', 'banner', 'title'].includes(kind)) return fail('Unknown item.');
  if (!p.cosmetics.owned[kind].includes(id)) return fail('Not unlocked yet.');
  p.cosmetics[kind] = id;
  return ok();
}

export function addXp(p, xp) {
  const gained = [];
  p.xp += xp;
  while (p.level < MAX_PLAYER_LEVEL && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level++;
    const reward = { diamonds: 3, chests: p.level % 5 === 0 ? { golden: 1 } : { wooden: 1 } };
    grant(p, reward);
    gained.push({ level: p.level, reward });
  }
  return gained;
}

const EARLY_QUIT_ROUND = 6;

/**
 * Books a finished battle: statistics, payout, cards, chest, rank, season and quests.
 * `info` = { mode: 'ai'|'online', result: 'win'|'loss'|'draw', forfeit, rounds,
 *            tally, flawless, opponent, biome }
 */
export function recordMatch(p, info, rng, now = new Date()) {
  ensureQuests(p, now);
  ensureSeason(p, now);
  const { result, tally, mode } = info;
  const s = p.stats;
  s.matches++;
  if (result === 'win') {
    s.wins++;
    s.streak++;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    if (mode === 'online') s.winsOnline++;
    else s.winsAI++;
    if (info.flawless) s.flawless++;
  } else if (result === 'loss') {
    s.losses++;
    s.streak = 0;
  } else {
    s.draws++;
    s.streak = 0;
  }
  s.shots += tally.shots;
  s.hits += tally.hits;
  s.damageDealt += Math.round(tally.dmgDealt);
  s.damageTaken += Math.round(tally.dmgTaken);
  s.roomsSmashed += tally.roomsSmashed;
  s.heroesDefeated += tally.heroesDefeated;
  s.heroesLost += tally.heroesLost;
  s.distance += Math.round(tally.distance / 10);
  s.lootPopped += tally.lootPopped;
  s.furies += tally.furies;
  s.ringsUsed += tally.fields;
  s.biggestHit = Math.max(s.biggestHit, tally.biggestHit);
  for (const [id, n] of Object.entries(tally.heroShots)) s.heroShots[id] = (s.heroShots[id] || 0) + n;

  p.history.unshift({
    at: now.toISOString(), mode, result, rounds: info.rounds, opponent: info.opponent, biome: info.biome,
  });
  p.history.length = Math.min(p.history.length, 30);

  const summary = {
    result, rewards: {}, loot: null, chest: null, cards: {}, unlocked: [], xp: 0,
    levelUps: [], rankUps: [], rankGain: 0, seasonStep: false, questsDone: [],
  };
  // An early surrender pays nobody, so two friends can't farm it by taking turns.
  if ((info.forfeit || info.walkover) && info.rounds < EARLY_QUIT_ROUND) return summary;

  const share = RESULT_SHARE[result] * (info.forfeit ? 0.5 : 1);
  const unit = winReward(p.level);
  const rewards = {};
  for (const k of ['coins', 'wood', 'stone']) rewards[k] = Math.round(unit[k] * share);
  if (chance(rng, result === 'win' ? 0.45 : 0.22)) {
    rewards.diamonds = result === 'win' ? 1 + Math.floor(p.level / 8) + int(rng, 0, 1) : 1;
  }
  const loot = {};
  for (const k of CURRENCIES) if (tally.loot[k]) loot[k] = tally.loot[k];
  const chest = info.forfeit ? null : rollChestDrop(rng, result);
  const cards = info.forfeit ? {} : rollCards(rng, result === 'win' ? 5 : 2, null, tally.heroShots);
  summary.rewards = rewards;
  summary.loot = Object.keys(loot).length ? loot : null;
  summary.chest = chest;
  summary.cards = cards;
  summary.unlocked = grant(p, mergeBundles(rewards, loot, { cards, chests: chest ? { [chest]: 1 } : {} }));

  if (result === 'win') {
    const before = rankFor(p.rankPoints).index;
    summary.rankGain = 30 + Math.min(5, Math.max(0, s.streak - 1)) * 3;
    p.rankPoints += summary.rankGain;
    const after = rankFor(p.rankPoints).index;
    for (let i = before + 1; i <= after; i++) {
      const reward = rankReward(i);
      grant(p, reward);
      summary.rankUps.push({ index: i, reward });
    }
    if (p.season.wins < SEASON_TIERS) {
      p.season.wins++;
      summary.seasonStep = true;
    }
  }

  const base = result === 'win' ? 100 : result === 'draw' ? 60 : 40;
  summary.xp = Math.round((info.forfeit ? 0.5 : 1) * (base + Math.min(40, tally.dmgDealt / 20)));
  summary.levelUps = addXp(p, summary.xp);

  summary.questsDone = progressQuests(p, {
    wins: result === 'win' ? 1 : 0,
    matches: 1,
    damage: Math.round(tally.dmgDealt),
    rooms: tally.roomsSmashed,
    kills: tally.heroesDefeated,
    heroShots: tally.heroShots,
    fields: tally.fields,
    drive: Math.round(tally.distance / 10),
    furies: tally.furies,
    loot: tally.lootPopped,
    flawless: result === 'win' && info.flawless ? 1 : 0,
    hits: tally.hits,
  });
  return summary;
}
