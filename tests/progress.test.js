import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, repairProfile, loadoutOf } from '../web/js/core/profile.js';
import { MAX_WALL, wallHealth } from '../web/js/core/walls.js';
import * as progression from '../web/js/core/progression.js';
import { buyFoundation, placeFoundation, foundationSpots } from '../web/js/core/progression.js';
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
import { PERKS, STAFF } from '../web/js/core/data/perks.js';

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
    level: 'ten', wallet: { coins: -5, wood: 1.6 }, castle: { level: 400, crew: 'none' },
    heroes: { bowyer: { level: 99 } }, wheels: { owned: { rocket: 3 }, equipped: 'rocket' },
    equipped: ['ward', 'ward', 'nope'], perks: { ward: 77 }, history: 'x', season: { wins: 'x' }, quests: 4,
  }, now);
  assert.equal(p.level, 1);
  assert.equal(p.wallet.coins, 300);
  assert.equal(p.wallet.wood, 2);
  assert.equal(p.castle.level, 20);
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
  progression.upgradeCastle(p);
  progression.upgradePerk(p, 'powder');
  addCards(p, 'pyromancer', 9);
  p.stats.heroShots.bowyer = 4;
  const again = repairProfile(JSON.parse(JSON.stringify(p)), now);
  assert.deepEqual(again, p);
});

test('nothing can be bought without the money, and nothing goes negative', () => {
  const p = fresh();
  p.wallet = { coins: 0, wood: 0, stone: 0, diamonds: 0 };
  assert.equal(progression.upgradeCastle(p).ok, false);
  assert.equal(progression.upgradeWall(p, 0).ok, false);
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
  while (progression.upgradeCastle(p).ok && guard++ < 50);
  for (let slot = 0; slot < 16; slot++) while (progression.upgradeWall(p, slot).ok && guard++ < 400);
  assert.equal(p.castle.level, 20);
  assert.ok(p.castle.walls.every((w) => w === MAX_WALL));
  assert.equal(loadoutOf(p).walls.length, 16);
  assert.equal(p.castle.crew.length, 6, 'new places are filled');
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
  assert.equal(p.equipped.length, 6);
  assert.ok(p.stats.spent.coins > 0);
  const l = loadoutOf(p);
  assert.equal(l.crew.length, 6);
  assert.equal(Object.keys(l.perks).length, 6);
});

test('staff make things cheaper', () => {
  const p = rich();
  const before = progression.priceOf.castle(p).wood;
  progression.trainStaff(p, 'builder');
  assert.ok(progression.priceOf.castle(p).wood < before);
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
  assert.equal(addCards(p, 'sharpshooter', 3), false);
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

test('old saves keep the strength of their walls, room by room', () => {
  const old = JSON.parse(JSON.stringify(defaultProfile()));
  delete old.castle.walls;
  old.castle.fort = 9;
  const p = repairProfile(old);
  assert.ok(p.castle.walls.every((w) => w === 5));
  assert.equal(wallHealth(5, 1), Math.round(100 * (1 + 0.08 * 8)), 'the same health as fortification 9 gave');
  assert.equal(p.castle.fort, undefined);
});

test('walls are fortified one room at a time, and new rooms are never the weak spot', () => {
  const p = rich();
  assert.ok(progression.upgradeWall(p, 0).ok);
  assert.ok(progression.upgradeWall(p, 0).ok);
  assert.deepEqual([p.castle.walls[0], p.castle.walls[1], p.castle.walls[4]], [3, 1, 1]);
  assert.equal(progression.upgradeWall(p, 2).ok, false, 'a 2x2 keep has no third column');
  for (const slot of [1, 4, 5]) progression.upgradeWall(p, slot);
  progression.upgradeCastle(p);
  progression.upgradeCastle(p);
  assert.equal(p.castle.walls[2], 2, 'the new column matches the weakest room');
});

test('foundations cost more each time, stop at three and travel into battle', () => {
  const p = defaultProfile();
  p.castle.level = 8;
  p.wallet.coins = 35100;
  for (const price of [100, 5000, 30000]) {
    const before = p.wallet.coins;
    assert.ok(buyFoundation(p).ok);
    assert.equal(before - p.wallet.coins, price);
  }
  assert.ok(!buyFoundation(p).ok);
  assert.equal(p.castle.beams.length, 3);
  assert.equal(loadoutOf(p).beams.length, 3);
  // With all three in use, laying one somewhere new moves the oldest.
  const spare = foundationSpots(8).find((slot) => !p.castle.beams.includes(slot));
  const oldest = p.castle.beams[0];
  assert.ok(placeFoundation(p, spare).ok);
  assert.ok(p.castle.beams.includes(spare) && !p.castle.beams.includes(oldest));
  assert.ok(!placeFoundation(p, 0).ok, 'the ground floor needs none');
  assert.deepEqual(repairProfile(structuredClone(p)).castle.beams, p.castle.beams);
});

test('the Local PvP friend has your upgrades but their own name and crew', () => {
  const p = defaultProfile(now);
  p.castle.level = 8;
  p.castle.walls[0] = 5;
  p.heroes.bowyer.level = 4;
  const before = structuredClone(p.castle);
  const guest = ensureGuest(p);
  guest.name = 'Robin';
  guest.crew = [{ type: 'bowyer', col: 2, row: 2 }, { type: 'stormcaller', col: 0, row: 0 }];
  const theirs = guestLoadout(p);
  const mine = loadoutOf(p);
  assert.equal(theirs.name, 'Robin');
  assert.deepEqual(theirs.walls, mine.walls);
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
