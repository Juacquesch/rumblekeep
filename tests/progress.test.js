import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, repairProfile, loadoutOf } from '../web/js/core/profile.js';
import { MAX_WALL, wallHealth } from '../web/js/core/walls.js';
import * as progression from '../web/js/core/progression.js';
import { buyFoundation, placeFoundation, foundationSpots } from '../web/js/core/progression.js';
import { block, buildSpots, isLegal, roomAt, MAX_ROOMS } from '../web/js/core/shape.js';
import { roomCost, perkCost } from '../web/js/core/economy.js';
import { ensureGuest, guestLoadout } from '../web/js/core/guest.js';
import { ensureQuests, claimQuest, claimBonus, dayKey, weekKey, progressQuests } from '../web/js/core/quests.js';
import { ensureSeason, claimTier, seasonIndex, seasonHero, seasonReward, finalHero, SEASON_TIERS } from '../web/js/core/season.js';
import { openChest, rollCards, chestContents, CHEST_ORDER, CHEST_TYPES } from '../web/js/core/chests.js';
import { newTally } from '../web/js/core/damage.js';
import { makeRng } from '../web/js/core/rng.js';
import { rankFor, RANKS, winReward, xpToNext } from '../web/js/core/economy.js';
import { addCards } from '../web/js/core/wallet.js';
import { HEROES, HERO_BY_ID } from '../web/js/core/data/heroes.js';
import { WHEELS } from '../web/js/core/data/wheels.js';
import { PERKS, PERK_BY_ID, STAFF } from '../web/js/core/data/perks.js';

const now = new Date(2026, 11, 30, 20, 0);
const fresh = () => {
  const p = defaultProfile(now);
  ensureQuests(p, now);
  ensureSeason(p, now);
  return p;
};
const rich = () => {
  const p = fresh();
  p.wallet = { coins: 1e7, wood: 1e7, stone: 1e7, diamonds: 1e6 };
  return p;
};
const match = (result, extra = {}) => ({
  mode: 'ai', result, rounds: 14, tally: { ...newTally(), shots: 7, hits: 4, dmgDealt: 420, heroShots: { bowyer: 5, cannoneer: 2 } }, opponent: 'Test', biome: 'vale', ...extra,
});

test('a broken save is repaired rather than crashing', () => {
  const p = repairProfile({
    level: 'ten', wallet: { coins: -5, wood: 1.6 }, castle: { level: 400, crew: 'none', rooms: 'rubble' },
    heroes: { bowyer: { level: 99 } }, wheels: { owned: { rocket: 3 }, equipped: 'rocket' },
    equipped: ['ward', 'ward', 'nope'], perks: { ward: 77 }, history: 'x', season: { wins: 'x' }, quests: 4,
  }, now);
  assert.equal(p.level, 1);
  assert.equal(p.wallet.coins, 300);
  assert.equal(p.wallet.wood, 2);
  assert.equal(p.castle.level, 45);
  assert.deepEqual(p.castle.rooms, block(2, 2));
  assert.equal(p.heroes.bowyer.level, 15);
  assert.equal(p.wheels.equipped, 'oak');
  assert.deepEqual(p.equipped, ['ward']);
  assert.ok(p.castle.crew.length >= 1);
  assert.equal(p.season, null);
  assert.equal(p.quests, null);
  assert.ok(repairProfile(null, now).heroes.cannoneer.unlocked);
  assert.ok(repairProfile('junk', now).wallet.coins >= 0);
});

test('a save survives a round trip unchanged', () => {
  const p = rich();
  assert.ok(progression.buildRoom(p, 2, 0).ok);
  progression.upgradePerk(p, 'powder');
  addCards(p, 'pyromancer', 9);
  p.stats.heroShots.bowyer = 4;
  // Wheels bought and fitted must still be there next time.
  for (const w of WHEELS.slice(1)) p.wheels.owned[w.id] = 3;
  p.wheels.equipped = 'spiked';
  const again = repairProfile(JSON.parse(JSON.stringify(p)), now);
  assert.deepEqual(again, p);
});

test('nothing can be bought without the money, and nothing goes negative', () => {
  const p = fresh();
  p.wallet = { coins: 0, wood: 0, stone: 0, diamonds: 0 };
  assert.equal(progression.buildRoom(p, 2, 0).ok, false);
  assert.equal(progression.upgradeWall(p, 0, 0).ok, false);
  assert.equal(progression.upgradePerk(p, 'powder').ok, false);
  assert.equal(progression.buyWheels(p, 'iron').ok, false);
  assert.equal(progression.trainStaff(p, 'builder').ok, false);
  assert.equal(progression.trainHero(p, 'bowyer').ok, false);
  assert.deepEqual(p.wallet, { coins: 0, wood: 0, stone: 0, diamonds: 0 });
});

test('every upgrade track can be taken all the way to the top', () => {
  const p = rich();
  for (const h of HEROES) addCards(p, h.id, 2000);
  let guard = 0;
  for (let spots = buildSpots(p.castle.rooms); spots.length && guard++ < 50; spots = buildSpots(p.castle.rooms)) {
    assert.ok(progression.buildRoom(p, spots[0].c, spots[0].r).ok);
  }
  for (const room of p.castle.rooms) while (progression.upgradeWall(p, room.c, room.r).ok && guard++ < 500);
  assert.equal(p.castle.rooms.length, MAX_ROOMS);
  assert.equal(p.castle.level, 35, 'one level for every room built');
  assert.ok(p.castle.rooms.every((x) => x.w === MAX_WALL));
  assert.equal(loadoutOf(p).rooms.length, MAX_ROOMS);
  assert.equal(p.castle.crew.length, 10, 'new places are filled');
  for (const perk of PERKS) while (progression.upgradePerk(p, perk.id).ok);
  for (const w of WHEELS) {
    progression.buyWheels(p, w.id);
    while (progression.upgradeWheels(p, w.id).ok);
    assert.equal(p.wheels.owned[w.id], 10);
  }
  for (const s of STAFF) while (progression.trainStaff(p, s.id).ok);
  for (const h of HEROES) {
    while (progression.trainHero(p, h.id).ok);
    assert.equal(p.heroes[h.id].level, 15, h.id);
  }
  assert.equal(p.equipped.length, 2, 'one for attack, one for defence');
  assert.ok(p.stats.spent.coins > 0);
  const l = loadoutOf(p);
  assert.equal(l.crew.length, 10);
  assert.equal(Object.keys(l.perks).length, 2);
});

test('staff make things cheaper', () => {
  const p = rich();
  const before = progression.priceOf.room(p, false).wood;
  progression.trainStaff(p, 'builder');
  assert.ok(progression.priceOf.room(p, false).wood < before);
});

test('a loss pays half of a win', () => {
  const win = fresh();
  const loss = fresh();
  const a = progression.recordMatch(win, match('win'), makeRng(1), now);
  const b = progression.recordMatch(loss, match('loss'), makeRng(1), now);
  assert.equal(a.rewards.coins, winReward(1).coins);
  assert.equal(b.rewards.coins, Math.round(winReward(1).coins / 2));
  assert.equal(win.stats.streak, 1);
  assert.equal(win.season.wins, 1);
  assert.equal(loss.season.wins, 0);
  assert.ok(win.rankPoints > 0);
  assert.equal(loss.rankPoints, 0);
});

test('streaks, ranks and levels build up over many wins', () => {
  const p = fresh();
  const rng = makeRng(3);
  let ranks = 0;
  for (let i = 0; i < 40; i++) ranks += progression.recordMatch(p, match('win'), rng, now).rankUps.length;
  assert.equal(p.stats.bestStreak, 40);
  assert.ok(ranks >= 5);
  assert.equal(rankFor(p.rankPoints).index, ranks);
  assert.ok(p.level > 5);
  assert.ok(p.xp < xpToNext(p.level));
  progression.recordMatch(p, match('loss'), rng, now);
  assert.equal(p.stats.streak, 0);
  assert.equal(p.stats.bestStreak, 40);
  assert.equal(p.season.wins, SEASON_TIERS);
  assert.equal(p.history.length, 30);
  assert.equal(rankFor(1e9).name, RANKS.at(-1).name);
});

test('quitting straight away pays nothing', () => {
  const p = fresh();
  const s = progression.recordMatch(p, match('loss', { forfeit: true, rounds: 2 }), makeRng(1), now);
  assert.deepEqual(s.rewards, {});
  assert.equal(p.stats.losses, 1);
  const winner = fresh();
  const w = progression.recordMatch(winner, match('win', { walkover: true, rounds: 2 }), makeRng(1), now);
  assert.deepEqual(w.rewards, {}, 'nor does being handed an early win');
  assert.equal(winner.rankPoints, 0);
});

test('heroes you shoot with drop more of their cards', () => {
  const rng = makeRng(11);
  const plain = rollCards(rng, 4000, null);
  const used = rollCards(rng, 4000, null, { bowyer: 8 });
  assert.ok(used.bowyer > plain.bowyer * 2.5, `${used.bowyer} vs ${plain.bowyer}`);
});

test('chests open instantly, once each', () => {
  const p = fresh();
  const rng = makeRng(2);
  assert.ok(openChest(p, 'silver', rng));
  assert.equal(openChest(p, 'silver', rng), null);
  assert.equal(openChest(p, 'crate', rng), null);
  assert.equal(p.stats.chestsOpened, 1);
  let previous = 0;
  for (const type of CHEST_ORDER) {
    const c = chestContents(makeRng(1), type, 10);
    assert.ok(c.coins > previous, 'better chests hold more');
    previous = c.coins;
  }
});

test('enough cards unlock a hero', () => {
  const p = fresh();
  assert.equal(addCards(p, 'sharpshooter', 4), false);
  assert.equal(addCards(p, 'sharpshooter', 2), true);
  assert.equal(p.cards.sharpshooter, 1);
  assert.ok(p.heroes.sharpshooter.unlocked);
});

test('quests are dealt per day and week, progress, and pay once', () => {
  const p = fresh();
  assert.equal(p.quests.daily.list.length, 3);
  assert.equal(p.quests.weekly.list.length, 3);
  assert.equal(new Set(p.quests.daily.list.map((q) => q.type)).size, 3);
  assert.equal(claimQuest(p, 'daily', 0), null, 'not finished yet');
  const huge = { wins: 999, matches: 999, damage: 1e6, rooms: 999, kills: 999, fields: 999, drive: 9999, chests: 99, furies: 99, loot: 99, upgrades: 99, flawless: 99, hits: 999, heroShots: Object.fromEntries(HEROES.map((h) => [h.id, 999])) };
  progressQuests(p, huge);
  assert.equal(claimBonus(p, 'daily'), null);
  for (let i = 0; i < 3; i++) assert.ok(claimQuest(p, 'daily', i));
  assert.equal(claimQuest(p, 'daily', 0), null);
  assert.ok(claimBonus(p, 'daily'));
  assert.equal(claimBonus(p, 'daily'), null);

  const tomorrow = new Date(2026, 11, 31, 1);
  const weekly = p.quests.weekly;
  assert.equal(ensureQuests(p, tomorrow), true);
  assert.equal(p.quests.daily.key, dayKey(tomorrow));
  assert.equal(p.quests.weekly, weekly, 'same week keeps weekly quests');
  ensureQuests(p, new Date(2027, 0, 4));
  assert.notEqual(p.quests.weekly, weekly);
  assert.equal(weekKey(new Date(2027, 0, 3)), '2026-12-28');
});

test('quest targets grow with level', () => {
  const low = fresh();
  const high = fresh();
  low.id = high.id = 'same-deal'; // identical quests are dealt, only the level differs
  high.level = 30;
  const total = (p) => {
    let n = 0;
    for (let d = 1; d <= 40; d++) {
      p.quests = null;
      ensureQuests(p, new Date(2027, 1, d));
      for (const q of p.quests.daily.list) if (q.type === 'damage') n = Math.max(n, q.target);
    }
    return n;
  };
  assert.ok(total(high) > total(low) * 2);
});

test('the season pass pays each step once and hands out leftovers on rollover', () => {
  const p = fresh();
  p.season.wins = 6;
  assert.ok(claimTier(p, 1));
  assert.equal(claimTier(p, 1), null);
  assert.equal(claimTier(p, 7), null);
  const banner = p.cosmetics.owned.banner.length;
  const later = new Date(2027, 2, 1);
  assert.ok(seasonIndex(later) > seasonIndex(now));
  const res = ensureSeason(p, later);
  assert.ok(res.rolledOver && res.granted);
  assert.ok(p.cosmetics.owned.banner.length > banner, 'tier 5 banner was delivered');
  assert.equal(p.season.wins, 0);
  assert.equal(ensureSeason(p, now).rolledOver, false, 'a clock set back does not reset the season');
});

test('every hero can turn up in battle drops and in chests', () => {
  const rng = makeRng(5);
  const seen = (weights) => new Set(Object.keys(rollCards(rng, 20000, weights)));
  assert.equal(seen(null).size, HEROES.length, 'battle drops');
  for (const [type, chest] of Object.entries(CHEST_TYPES)) {
    const possible = HEROES.filter((h) => chest.rarity[h.rarity] > 0).length;
    assert.equal(seen(chest.rarity).size, possible, type);
  }
});

test('the last step of the season pass brings a hero you do not have', () => {
  const p = fresh();
  p.season.wins = SEASON_TIERS;
  const first = seasonHero(p.season.index, p.heroes);
  assert.equal(HERO_BY_ID[first].rarity, 'legendary');
  const { unlocked } = claimTier(p, SEASON_TIERS);
  assert.ok(unlocked.includes(first) && p.heroes[first].unlocked);
  assert.equal(finalHero(p), first, 'the track still shows who came');

  // Already recruited: the next one missing, and in the end cards instead.
  const second = seasonHero(p.season.index, p.heroes);
  assert.ok(second && second !== first);
  for (const h of HEROES) p.heroes[h.id].unlocked = true;
  assert.equal(seasonHero(p.season.index, p.heroes), null);
  assert.ok(seasonReward(p.season.index, SEASON_TIERS, p.level, null).cards);
});

test('a hero earned but not collected arrives when the season rolls over', () => {
  const p = fresh();
  p.season.wins = SEASON_TIERS;
  const champion = seasonHero(p.season.index, p.heroes);
  const res = ensureSeason(p, new Date(2027, 2, 1));
  assert.equal(res.granted.hero, champion);
  assert.ok(p.heroes[champion].unlocked);
});

/** A save as versions before 1.7 wrote it: a castle level and one wall per place in a 4×4 grid. */
function oldSave(level, extra = {}) {
  const old = JSON.parse(JSON.stringify(defaultProfile()));
  delete old.castle.rooms;
  Object.assign(old.castle, { level, walls: Array(16).fill(1), ...extra });
  return old;
}

test('old saves keep the strength of their walls, room by room', () => {
  const p = repairProfile(oldSave(1, { walls: undefined, fort: 9 }));
  assert.equal(p.castle.rooms.length, 4);
  assert.ok(p.castle.rooms.every((x) => x.w === 5));
  assert.equal(wallHealth(5, 1), Math.round(100 * (1 + 0.08 * 8)), 'the same health as fortification 9 gave');
  assert.equal(p.castle.fort, undefined);
});

test('an old rectangle keeps its rooms, and the tall 4x4 hangs two of them off its sides', () => {
  const walls = Array.from({ length: 16 }, (_, i) => 1 + (i % 9));
  const three = repairProfile(oldSave(4, { walls, beams: [5], foundations: 1 }));
  assert.equal(three.castle.rooms.length, 6);
  assert.equal(roomAt(three.castle.rooms, 2, 1).w, walls[6]);
  assert.deepEqual(three.castle.beams, [{ col: 1, row: 1 }]);
  assert.equal(three.castle.level, 4, 'the level is not lost');

  const big = repairProfile(oldSave(18, { walls, crew: [{ type: 'cannoneer', col: 3, row: 3 }, { type: 'bowyer', col: 1, row: 3 }] }));
  assert.ok(isLegal(big.castle.rooms));
  assert.equal(big.castle.rooms.length, 16, 'not one room fewer');
  assert.equal(roomAt(big.castle.rooms, -1, 1).w, walls[12]);
  assert.equal(roomAt(big.castle.rooms, 4, 1).w, walls[15]);
  assert.deepEqual(big.castle.crew.map((m) => [m.col, m.row]), [[4, 1], [1, 3]], 'whoever was in a moved room moves with it');
  assert.deepEqual(repairProfile(structuredClone(big)).castle, big.castle);
});

test('walls are fortified one room at a time, and new rooms start as timber', () => {
  const p = rich();
  assert.ok(progression.upgradeWall(p, 0, 0).ok);
  assert.ok(progression.upgradeWall(p, 0, 0).ok);
  assert.deepEqual([roomAt(p.castle.rooms, 0, 0).w, roomAt(p.castle.rooms, 1, 0).w], [3, 1]);
  assert.equal(progression.upgradeWall(p, 2, 0).ok, false, 'there is no third column yet');
  assert.ok(progression.buildRoom(p, 2, 0).ok);
  assert.equal(roomAt(p.castle.rooms, 2, 0).w, 1);
});

test('rooms get dearer, the ground floor twice over, and each brings a level and in time a hero', () => {
  const p = rich();
  p.heroes.pyromancer.unlocked = true;
  assert.deepEqual(progression.priceOf.room(p, false), roomCost(1, false));
  assert.deepEqual(progression.priceOf.room(p, true), { wood: roomCost(1, false).wood * 2, coins: roomCost(1, false).coins * 2 });
  assert.ok(roomCost(2, false).wood > roomCost(1, false).wood);
  for (const [c, r] of [[2, 0], [2, 1], [0, 2], [1, 2]]) assert.ok(progression.buildRoom(p, c, r).ok);
  assert.equal(p.castle.rooms.length, 8);
  assert.equal(p.castle.level, 5);
  assert.equal(p.castle.crew.length, 3);
  assert.ok(progression.buildRoom(p, 2, 2).ok);
  assert.equal(p.castle.crew.length, 4, 'the ninth room brings a fourth hero');
  assert.ok(!progression.buildRoom(p, 0, 3).ok, 'an end column stops at three');
});

test('tearing a room down gives back half, costs a level and never leaves a broken keep', () => {
  const p = rich();
  assert.equal(progression.demolishRoom(p, 0, 1).ok, false, 'four rooms at the very least');
  progression.buildRoom(p, 2, 0);
  progression.buildRoom(p, 2, 1);
  progression.upgradeWall(p, 2, 1);
  assert.equal(progression.demolishRoom(p, 1, 0).error, 'Another room stands on it.');
  const before = structuredClone(p.wallet);
  const { refund, ok } = progression.demolishRoom(p, 2, 1);
  assert.ok(ok);
  assert.equal(refund.wood, Math.floor(roomCost(2, false).wood / 2));
  assert.ok(refund.stone > 0, 'half of the work on its walls too');
  assert.equal(p.wallet.wood, before.wood + refund.wood);
  assert.equal(p.castle.level, 2);
  assert.equal(p.castle.rooms.length, 5);
  assert.ok(p.castle.crew.every((m) => roomAt(p.castle.rooms, m.col, m.row)), 'everyone still has a room');
});

test('foundations cost more each time, unlock with rooms and travel into battle', () => {
  const p = rich();
  assert.equal(progression.buyFoundation(p).ok, false, 'not with four rooms');
  for (const [c, r] of [[2, 0], [2, 1]]) progression.buildRoom(p, c, r);
  p.wallet.coins = 35100;
  assert.ok(buyFoundation(p).ok);
  assert.equal(p.wallet.coins, 35000);
  assert.match(buyFoundation(p).error, /12 rooms/);
  p.castle.rooms = block(4, 3);
  for (const price of [5000, 30000]) {
    const before = p.wallet.coins;
    if (price === 30000) p.castle.rooms = [...block(6, 3)];
    assert.ok(buyFoundation(p).ok);
    assert.equal(before - p.wallet.coins, price);
  }
  assert.ok(!buyFoundation(p).ok);
  assert.equal(p.castle.beams.length, 3);
  assert.equal(loadoutOf(p).beams.length, 3);
  // With all three in use, laying one somewhere new moves the oldest.
  const laid = (s) => p.castle.beams.some((b) => b.col === s.col && b.row === s.row);
  const spare = foundationSpots(p.castle.rooms).find((s) => !laid(s));
  const oldest = p.castle.beams[0];
  assert.ok(placeFoundation(p, spare.col, spare.row).ok);
  assert.ok(laid(spare) && !laid(oldest));
  assert.ok(!placeFoundation(p, 0, 0).ok, 'the ground floor needs none');
  assert.deepEqual(repairProfile(structuredClone(p)).castle.beams, p.castle.beams);
});

test('building something new fills an empty spot, and equipping swaps it', () => {
  const p = rich();
  progression.upgradePerk(p, 'powder');
  progression.upgradePerk(p, 'drums');
  progression.upgradePerk(p, 'wool');
  assert.deepEqual(p.equipped, ['powder', 'wool'], 'the drums wait their turn');
  assert.ok(progression.togglePerk(p, 'drums').ok);
  assert.deepEqual(p.equipped, ['wool', 'drums']);
  assert.ok(progression.togglePerk(p, 'drums').ok);
  assert.deepEqual(p.equipped, ['wool']);
  assert.equal(progression.togglePerk(p, 'ward').ok, false, 'not built yet');
});

test('a save with more gear than there are spots keeps it all and equips one a side', () => {
  const p = rich();
  p.perks = { powder: 2, watchtower: 3, wool: 1, ward: 4 };
  p.equipped = ['watchtower', 'powder', 'ward', 'wool'];
  p.castle.mounts = { powder: 0 };
  const fixed = repairProfile(structuredClone(p));
  assert.deepEqual(fixed.equipped, ['watchtower', 'ward']);
  // The Ward Stone stops at three levels now: the fourth is paid back, once.
  assert.deepEqual(fixed.perks, { ...p.perks, ward: 3 }, 'nothing else bought is lost');
  const paid = perkCost(PERK_BY_ID.ward, 4);
  assert.equal(fixed.wallet.diamonds, p.wallet.diamonds + paid.diamonds);
  assert.equal(fixed.wallet.coins, p.wallet.coins + paid.coins);
  assert.deepEqual(repairProfile(structuredClone(fixed)).wallet, fixed.wallet);
  assert.equal(fixed.castle.mounts, undefined);
});

test('the Local PvP friend has your upgrades but their own name and crew', () => {
  const p = defaultProfile(now);
  p.castle.level = 8;
  p.castle.rooms = block(3, 3);
  p.castle.rooms[0].w = 5;
  p.heroes.bowyer.level = 4;
  const before = structuredClone(p.castle);
  const guest = ensureGuest(p);
  guest.name = 'Robin';
  guest.crew = [{ type: 'bowyer', col: 2, row: 2 }, { type: 'stormcaller', col: 0, row: 0 }];
  const theirs = guestLoadout(p);
  const mine = loadoutOf(p);
  assert.equal(theirs.name, 'Robin');
  assert.deepEqual(theirs.rooms, mine.rooms);
  assert.equal(theirs.castleLevel, mine.castleLevel);
  assert.deepEqual(theirs.crew, [{ type: 'bowyer', col: 2, row: 2, level: 4 }], 'only recruited heroes, at your level');
  assert.notEqual(theirs.paint, mine.paint);
  assert.deepEqual(p.castle, before, 'your own keep is left alone');
  // It survives a save, and an empty name falls back.
  const again = repairProfile(structuredClone(p));
  assert.equal(guestLoadout(again).name, 'Robin');
  again.guest.name = '  ';
  assert.equal(guestLoadout(again).name, 'Player 2');
});

test('the Castle button counts what can be paid for in the workshop', () => {
  const broke = fresh();
  broke.wallet = { coins: 0, wood: 0, stone: 0, diamonds: 0 };
  assert.deepEqual(progression.workshopOffers(broke), { keep: 0, foundations: 0, wheels: 0, offense: 0, defense: 0, staff: 0 });

  const p = rich();
  const offers = progression.workshopOffers(p);
  assert.equal(offers.keep, p.castle.rooms.length + 1, 'every wall, and one more room');
  assert.equal(offers.offense + offers.defense, PERKS.length);
  assert.equal(offers.staff, STAFF.length);
  assert.equal(offers.wheels, WHEELS.length);
  assert.equal(offers.foundations, 0, 'not before the keep is big enough for one');
  while (p.castle.rooms.length < 6) {
    const spot = buildSpots(p.castle.rooms)[0];
    assert.ok(progression.buildRoom(p, spot.c, spot.r).ok);
  }
  assert.equal(progression.workshopOffers(p).foundations, 1);
  // What it counts can really be bought.
  assert.ok(progression.buyFoundation(p).ok);
  for (const x of PERKS) assert.ok(progression.upgradePerk(p, x.id).ok, x.id);
  for (const s of STAFF) assert.ok(progression.trainStaff(p, s.id).ok, s.id);
});
