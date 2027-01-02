// Buying upgrades and booking the results of a battle.
import {
  roomCost, wallCost, foundationCost, perkCost, wheelUpgradeCost, staffCost, heroCost, discounted,
  winReward, RESULT_SHARE, xpToNext, MAX_PLAYER_LEVEL, rankFor, rankReward, CURRENCIES,
} from './economy.js';
import { HERO_BY_ID, MAX_HERO_LEVEL } from './data/heroes.js';
import { WHEELS, WHEEL_BY_ID, MAX_WHEEL_LEVEL } from './data/wheels.js';
import { PERKS, PERK_BY_ID, STAFF, STAFF_DISCOUNT, MAX_STAFF_LEVEL, maxPerkLevel } from './data/perks.js';
import { DIFFICULTY_BY_ID, cleanDifficulty } from './data/difficulties.js';
import {
  MAX_CASTLE_LEVEL, fitBeams, fitPerks, fitCrew as seatCrew,
} from './castle.js';
import {
  MIN_ROOMS, BEAM_ROOMS, roomAt, baseOf, canBuild, canDemolish, crewLimit, beamLimit, buildSpots,
} from './shape.js';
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
  room: (p, ground) => discounted(roomCost(p.castle.rooms.length - MIN_ROOMS + 1, ground), staffDiscount(p, 'builder')),
  wall: (p, c, r) => discounted(wallCost(roomAt(p.castle.rooms, c, r).w), staffDiscount(p, 'builder')),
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

/** A crew as the keep can actually carry it: recruited heroes, one to a room. */
export const fitCrew = (p, crew) => seatCrew(crew.filter((m) => p.heroes[m?.type]?.unlocked), p.castle.rooms)
  .map((m) => ({ type: m.type, col: m.col, row: m.row }));

/** Puts unlocked heroes into any empty crew places. */
export function fillCrew(p) {
  const have = new Set(p.castle.crew.map((m) => m.type));
  const waiting = Object.keys(p.heroes).filter((id) => !have.has(id)).map((type) => ({ type }));
  p.castle.crew = fitCrew(p, [...p.castle.crew, ...waiting]);
}

/** Puts crew, foundations and perks back where they can be after the keep has changed. */
function refit(p) {
  const { castle } = p;
  castle.crew = fitCrew(p, castle.crew);
  castle.beams = fitBeams(castle.beams, castle.rooms, castle.foundations);
  p.equipped = fitPerks(p.equipped, p.perks);
}

/** Adds a room where one may go. It starts as plain timber, and the keep gains a level. */
export function buildRoom(p, c, r) {
  if (!canBuild(p.castle.rooms, c, r)) return fail('A room cannot go there.');
  if (!spend(p, priceOf.room(p, r === 0))) return fail('Not enough resources.');
  const before = crewLimit(p.castle.rooms.length);
  p.castle.rooms = [...p.castle.rooms, { c, r, w: 1 }];
  p.castle.level = Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1);
  if (crewLimit(p.castle.rooms.length) > before) fillCrew(p);
  refit(p);
  bought(p);
  return ok();
}

/** Why a room has to stay, or null if it can come down. */
export function demolishBlock(rooms, c, r) {
  if (!roomAt(rooms, c, r)) return 'There is no room there.';
  if (canDemolish(rooms, c, r)) return null;
  if (rooms.length <= MIN_ROOMS) return `A keep needs at least ${MIN_ROOMS} rooms.`;
  if (roomAt(rooms, c, r + 1)) return 'Another room stands on it.';
  const { from, to } = baseOf(rooms);
  if (r === 0 && c > from && c < to) return 'The ground floor has to stay in one piece.';
  return 'The rest of the keep needs it where it is.';
}

/** Tearing a room down gives back half: of the room itself and of the work on its walls. */
export function refundOf(p, c, r) {
  const off = staffDiscount(p, 'builder');
  const back = discounted(roomCost(p.castle.rooms.length - MIN_ROOMS, r === 0), off);
  for (let level = 1; level < roomAt(p.castle.rooms, c, r).w; level++) {
    for (const [k, v] of Object.entries(discounted(wallCost(level), off))) back[k] = (back[k] || 0) + v;
  }
  for (const k of Object.keys(back)) back[k] = Math.floor(back[k] / 2);
  return back;
}

export function demolishRoom(p, c, r) {
  const block = demolishBlock(p.castle.rooms, c, r);
  if (block) return fail(block);
  const refund = refundOf(p, c, r);
  p.castle.rooms = p.castle.rooms.filter((x) => x.c !== c || x.r !== r);
  p.castle.level = Math.max(1, p.castle.level - 1);
  // Money handed back was never spent, and was not won either.
  for (const [k, v] of Object.entries(refund)) {
    p.wallet[k] += v;
    p.stats.spent[k] = Math.max(0, p.stats.spent[k] - v);
  }
  refit(p);
  return ok({ refund });
}

/** Fortifies one room. */
export function upgradeWall(p, c, r) {
  const room = roomAt(p.castle.rooms, c, r);
  if (!room) return fail('There is no room there yet.');
  if (room.w >= MAX_WALL) return fail('That wall cannot get any tougher.');
  if (!spend(p, priceOf.wall(p, c, r))) return fail('Not enough resources.');
  room.w++;
  bought(p);
  return ok();
}

/** Places a foundation can go: under any room above the ground floor. */
export const foundationSpots = (rooms) => rooms.filter((x) => x.r > 0).map((x) => ({ col: x.c, row: x.r }));

export function buyFoundation(p) {
  const { castle } = p;
  if (castle.foundations >= MAX_FOUNDATIONS) return fail(`A keep takes ${MAX_FOUNDATIONS} foundations at most.`);
  if (castle.foundations >= beamLimit(castle.rooms.length)) return fail(`Build up to ${BEAM_ROOMS[castle.foundations]} rooms first.`);
  // Low down and at the front first, where it holds up the most. It can be moved at will.
  const free = foundationSpots(castle.rooms)
    .filter((s) => !castle.beams.some((b) => b.col === s.col && b.row === s.row))
    .sort((a, b) => a.row - b.row || b.col - a.col);
  if (!free.length) return fail('There is no upper room to put one under.');
  if (!spend(p, priceOf.foundation(p))) return fail('Not enough resources.');
  castle.foundations++;
  castle.beams = [...castle.beams, free[0]];
  bought(p);
  return ok();
}

/** Lays a foundation at a spot, or takes up the one there. With all in use, the oldest moves. */
export function layFoundation(beams, spot, owned, rooms) {
  const same = (b) => b.col === spot.col && b.row === spot.row;
  if (!foundationSpots(rooms).some(same)) return fail('A foundation goes under an upper room.');
  const at = beams.findIndex(same);
  if (at >= 0) {
    beams.splice(at, 1);
    return ok();
  }
  if (!owned) return fail('Buy a foundation first.');
  const usable = Math.min(owned, beamLimit(rooms.length));
  if (!usable) return fail(`Foundations can be used from ${BEAM_ROOMS[0]} rooms.`);
  while (beams.length >= usable) beams.shift();
  beams.push({ col: spot.col, row: spot.row });
  return ok();
}

export const placeFoundation = (p, col, row) => layFoundation(p.castle.beams, { col, row }, p.castle.foundations, p.castle.rooms);

/**
 * How many things in the castle workshop can be paid for right now, tab by tab. Each wall
 * to fortify counts, each wheel set, perk and worker to buy or improve, and one for a new
 * room (however many places it could go).
 */
export function workshopOffers(p) {
  const { rooms, foundations, beams } = p.castle;
  const pays = (price) => canAfford(p, price);
  const perks = (side) => PERKS.filter((x) => x.side === side
    && (p.perks[x.id] || 0) < maxPerkLevel(x.id) && pays(priceOf.perk(p, x.id))).length;
  const newRoom = buildSpots(rooms).some((s) => pays(priceOf.room(p, s.r === 0)));
  const freeGap = foundationSpots(rooms).some((s) => !beams.some((b) => b.col === s.col && b.row === s.row));
  return {
    keep: rooms.filter((x) => x.w < MAX_WALL && pays(priceOf.wall(p, x.c, x.r))).length + (newRoom ? 1 : 0),
    foundations: foundations < Math.min(MAX_FOUNDATIONS, beamLimit(rooms.length)) && freeGap && pays(priceOf.foundation(p)) ? 1 : 0,
    wheels: WHEELS.filter((w) => {
      const level = p.wheels.owned[w.id];
      if (!level) return pays(priceOf.wheelBuy(p, w.id));
      return level < MAX_WHEEL_LEVEL && pays(priceOf.wheelUp(p, w.id));
    }).length,
    offense: perks('offense'),
    defense: perks('defense'),
    staff: STAFF.filter((s) => p.staff[s.id] < MAX_STAFF_LEVEL && pays(priceOf.staff(p, s.id))).length,
  };
}

export function upgradePerk(p, id) {
  const perk = PERK_BY_ID[id];
  if (!perk) return fail('Unknown perk.');
  if ((p.perks[id] || 0) >= maxPerkLevel(id)) return fail('Already at the highest level.');
  if (!spend(p, priceOf.perk(p, id))) return fail('Not enough resources.');
  const fresh = !p.perks[id];
  p.perks[id] = (p.perks[id] || 0) + 1;
  // Something new goes straight into its spot if that is empty.
  if (fresh && !p.equipped.some((x) => PERK_BY_ID[x].side === perk.side)) p.equipped.push(id);
  refit(p);
  bought(p);
  return ok();
}

/** Takes a perk out of its spot, or puts it there in place of whatever stands in it. */
export function toggleEquipped(equipped, id, owned) {
  const perk = PERK_BY_ID[id];
  if (!perk || !owned[id]) return fail('Build it first.');
  const at = equipped.indexOf(id);
  if (at >= 0) equipped.splice(at, 1);
  else {
    const taken = equipped.findIndex((x) => PERK_BY_ID[x].side === perk.side);
    if (taken >= 0) equipped.splice(taken, 1);
    equipped.push(id);
  }
  return ok();
}

export function togglePerk(p, id) {
  const result = toggleEquipped(p.equipped, id, p.perks);
  refit(p);
  return result;
}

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
 *            tally, flawless, opponent, biome, difficulty (against the computer) }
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

  // A sharper computer is worth more, in everything a battle pays.
  const pay = mode === 'ai' ? DIFFICULTY_BY_ID[cleanDifficulty(info.difficulty)].pay : 1;
  const share = RESULT_SHARE[result] * (info.forfeit ? 0.5 : 1) * pay;
  const unit = winReward(p.level);
  const rewards = {};
  for (const k of ['coins', 'wood', 'stone']) rewards[k] = Math.round(unit[k] * share);
  if (chance(rng, (result === 'win' ? 0.45 : 0.22) * pay)) {
    rewards.diamonds = result === 'win' ? Math.max(1, Math.round((1 + Math.floor(p.level / 8) + int(rng, 0, 1)) * pay)) : 1;
  }
  const loot = {};
  for (const k of CURRENCIES) if (tally.loot[k]) loot[k] = tally.loot[k];
  const chest = info.forfeit ? null : rollChestDrop(rng, result, pay);
  const cards = info.forfeit ? {} : rollCards(rng, Math.max(1, Math.round((result === 'win' ? 4 : 2) * pay)), null, tally.heroShots);
  summary.rewards = rewards;
  summary.loot = Object.keys(loot).length ? loot : null;
  summary.chest = chest;
  summary.cards = cards;
  summary.unlocked = grant(p, mergeBundles(rewards, loot, { cards, chests: chest ? { [chest]: 1 } : {} }));

  if (result === 'win') {
    const before = rankFor(p.rankPoints).index;
    summary.rankGain = Math.round((30 + Math.min(5, Math.max(0, s.streak - 1)) * 3) * pay);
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
  summary.xp = Math.round((info.forfeit ? 0.5 : 1) * (base + Math.min(40, tally.dmgDealt / 20)) * (0.5 + pay / 2));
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
