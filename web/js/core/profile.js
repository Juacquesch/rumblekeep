// The saved game: its default shape, and repair of anything missing or broken.
import { HEROES, HERO_BY_ID, MAX_HERO_LEVEL } from './data/heroes.js';
import { WHEEL_BY_ID, MAX_WHEEL_LEVEL } from './data/wheels.js';
import { PERKS, STAFF, MAX_PERK_LEVEL, MAX_STAFF_LEVEL, maxPerkLevel } from './data/perks.js';
import { CHEST_ORDER } from './chests.js';
import { CURRENCIES, MAX_PLAYER_LEVEL, perkCost } from './economy.js';
import { MAX_CASTLE_LEVEL, sanitizeLoadout, fitBeams, fitPerks, fitCrew } from './castle.js';
import { DEFAULT_MODE, cleanMode } from './data/modes.js';
import { DEFAULT_DIFFICULTY, cleanDifficulty } from './data/difficulties.js';
import { block, legalise } from './shape.js';
import { MAX_FOUNDATIONS } from './config.js';
import { clampWall } from './walls.js';

export const SAVE_VERSION = 3;

const zeroWallet = () => ({ coins: 0, wood: 0, stone: 0, diamonds: 0 });

export function defaultStats() {
  return {
    matches: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0, winsAI: 0, winsOnline: 0,
    playSeconds: 0, earned: zeroWallet(), spent: zeroWallet(),
    shots: 0, hits: 0, damageDealt: 0, damageTaken: 0, roomsSmashed: 0, heroesDefeated: 0,
    heroesLost: 0, chestsOpened: 0, cardsCollected: 0, questsDone: 0, distance: 0,
    lootPopped: 0, furies: 0, ringsUsed: 0, biggestHit: 0, upgrades: 0, flawless: 0,
    heroShots: {},
  };
}

export function defaultProfile(now = new Date()) {
  const heroes = {};
  for (const h of HEROES) heroes[h.id] = { level: 1, unlocked: !!h.starter };
  return {
    version: SAVE_VERSION,
    id: `${now.getTime().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`,
    created: now.toISOString(),
    name: 'Castellan',
    level: 1,
    xp: 0,
    rankPoints: 0,
    wallet: { coins: 300, wood: 260, stone: 180, diamonds: 10 },
    chests: { wooden: 1, silver: 1, golden: 0, royal: 0 },
    cards: {},
    heroes,
    castle: {
      level: 1,
      rooms: block(2, 2), // { c, r, w }: column, floor and wall level of each room
      foundations: 0, // how many are owned
      beams: [], // the rooms they sit under
      crew: [
        { type: 'cannoneer', col: 1, row: 0 },
        { type: 'bowyer', col: 1, row: 1 },
        { type: 'fox', col: 0, row: 0 },
      ],
    },
    wheels: { owned: { oak: 1 }, equipped: 'oak' },
    perks: {},
    equipped: [],
    staff: { builder: 0, sergeant: 0, wheelwright: 0, quartermaster: 0 },
    quests: null,
    season: null,
    cosmetics: {
      owned: { paint: ['classic', 'azure', 'emerald'], banner: ['lion', 'star', 'rose'], title: ['Rookie'] },
      paint: 'classic',
      banner: 'lion',
      title: 'Rookie',
    },
    // The friend's side of a Local PvP match; filled in the first time they sit down.
    guest: { ready: false, name: '', crew: [], beams: [], wheels: '', equipped: [], paint: '', banner: '' },
    stats: defaultStats(),
    history: [],
    settings: { sfx: 0.7, music: 0.35, shake: true, hints: true, tutorialDone: false },
    siegeMode: DEFAULT_MODE, // how a battle that runs out of rounds is judged
    difficulty: DEFAULT_DIFFICULTY, // how sharp the computer is
    welcomed: false,
  };
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Copies saved values over the defaults, keeping only values of the right kind. */
function overlay(base, saved) {
  if (!isObject(saved)) return base;
  for (const [key, def] of Object.entries(base)) {
    const v = saved[key];
    if (v === undefined) continue;
    if (typeof def === 'number') {
      if (Number.isFinite(v) && v >= 0) base[key] = v;
    } else if (typeof def === 'string') {
      if (typeof v === 'string') base[key] = v;
    } else if (typeof def === 'boolean') {
      if (typeof v === 'boolean') base[key] = v;
    } else if (Array.isArray(def)) {
      if (Array.isArray(v)) base[key] = v;
    } else if (isObject(def)) {
      if (Object.keys(def).length) overlay(def, v);
      else if (isObject(v)) base[key] = v;
    } else if (def === null) {
      base[key] = v;
    }
  }
  return base;
}

const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));

/**
 * Before 1.7 a keep was a rectangle sized by its level, with one wall level per place
 * in a 4×4 grid. The rooms are kept as they were. The 4×4 stood taller at its ends
 * than the rules now allow, so those two rooms move out to hang off its sides.
 */
function fromGrid(p, old) {
  const level = p.castle.level;
  const cols = level >= 12 ? 4 : level >= 3 ? 3 : 2;
  const rows = level >= 16 ? 4 : level >= 5 ? 3 : 2;
  // Saves from before 1.2 had one level for every wall; give each room its equal.
  const fort = Array.isArray(old.walls) ? NaN : old.fort;
  const moved = (col, row) => (cols === 4 && row === 3 && (col === 0 || col === 3) ? { col: col ? 4 : -1, row: 1 } : { col, row });
  const rooms = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const w = Number.isFinite(fort) ? 1 + Math.round((fort - 1) / 2) : old.walls?.[row * 4 + col];
      const at = moved(col, row);
      rooms.push({ c: at.col, r: at.row, w });
    }
  }
  p.castle.rooms = rooms;
  const under = (slot) => (Number.isInteger(slot) ? moved(slot % 4, Math.floor(slot / 4)) : slot);
  const seat = (m) => (m && Number.isInteger(m.col) && Number.isInteger(m.row) ? { ...m, ...moved(m.col, m.row) } : m);
  p.castle.beams = p.castle.beams.map(under);
  p.castle.crew = p.castle.crew.map(seat);
  p.guest.beams = p.guest.beams.map(under);
  p.guest.crew = p.guest.crew.map(seat);
}

export function repairProfile(raw, now = new Date()) {
  const p = overlay(defaultProfile(now), raw);
  p.version = SAVE_VERSION;
  p.level = whole(p.level, 1, MAX_PLAYER_LEVEL);
  for (const k of CURRENCIES) p.wallet[k] = whole(p.wallet[k], 0, 1e9);
  for (const k of CHEST_ORDER) p.chests[k] = whole(p.chests[k], 0, 1e6);
  p.castle.level = whole(p.castle.level, 1, MAX_CASTLE_LEVEL);
  if (isObject(raw?.castle) && raw.castle.rooms === undefined) fromGrid(p, raw.castle);
  p.castle.rooms = legalise(p.castle.rooms).map((x) => ({ c: x.c, r: x.r, w: clampWall(x.w) }));
  p.castle.foundations = whole(p.castle.foundations, 0, MAX_FOUNDATIONS);
  p.castle.beams = fitBeams(p.castle.beams, p.castle.rooms, p.castle.foundations);
  for (const h of HEROES) {
    const hero = p.heroes[h.id];
    hero.level = whole(hero.level, 1, MAX_HERO_LEVEL);
    if (h.starter) hero.unlocked = true;
  }
  for (const id of Object.keys(p.cards)) {
    if (!HERO_BY_ID[id] || !Number.isFinite(p.cards[id])) delete p.cards[id];
  }
  // Read from the save itself: the copy over the defaults only knows the wheels a new keep has.
  const owned = {};
  for (const [id, lv] of Object.entries(raw?.wheels?.owned || {})) {
    if (WHEEL_BY_ID[id] && Number.isFinite(lv)) owned[id] = whole(lv, 1, MAX_WHEEL_LEVEL);
  }
  owned.oak = owned.oak || 1;
  p.wheels.owned = owned;
  if (!owned[p.wheels.equipped]) p.wheels.equipped = 'oak';
  const perks = {};
  for (const perk of PERKS) {
    const lv = p.perks[perk.id];
    if (!Number.isFinite(lv) || lv < 1) continue;
    const top = maxPerkLevel(perk.id);
    perks[perk.id] = whole(lv, 1, top);
    // Levels that are no longer there are paid back (a number no game ever gave is not).
    for (let l = top + 1; l <= lv && lv <= MAX_PERK_LEVEL; l++) {
      for (const [k, cost] of Object.entries(perkCost(perk, l))) p.wallet[k] += cost;
    }
  }
  p.perks = perks;
  p.equipped = fitPerks(p.equipped, perks);
  for (const s of STAFF) p.staff[s.id] = whole(p.staff[s.id], 0, MAX_STAFF_LEVEL);
  const recruited = p.castle.crew.filter((m) => p.heroes[m?.type]?.unlocked);
  p.castle.crew = fitCrew(recruited.length ? recruited : [{ type: 'cannoneer' }], p.castle.rooms)
    .map((m) => ({ type: m.type, col: m.col, row: m.row }));
  // Gear stands in two fixed spots now, so there is no column to remember for it.
  delete p.castle.mounts;
  delete p.guest?.mounts;
  p.siegeMode = cleanMode(p.siegeMode);
  p.difficulty = cleanDifficulty(p.difficulty);
  if (!Array.isArray(p.history)) p.history = [];
  p.history = p.history.filter(isObject).slice(0, 30);
  if (p.season && !(Number.isFinite(p.season.wins) && Array.isArray(p.season.claimed))) p.season = null;
  if (p.season?.champion && !HERO_BY_ID[p.season.champion]) delete p.season.champion;
  if (p.quests && !(p.quests.daily && p.quests.weekly)) p.quests = null;
  p.name = String(p.name).replace(/[<>\u0000-\u001f]/g, '').slice(0, 20) || 'Castellan';
  return p;
}

/** The player's keep as it goes into battle. */
export function loadoutOf(p) {
  const perks = {};
  for (const id of p.equipped) perks[id] = p.perks[id];
  return sanitizeLoadout({
    name: p.name,
    castleLevel: p.castle.level,
    rooms: p.castle.rooms,
    beams: p.castle.beams,
    wheels: { id: p.wheels.equipped, level: p.wheels.owned[p.wheels.equipped] },
    perks,
    crew: p.castle.crew.map((m) => ({ ...m, level: p.heroes[m.type].level })),
    paint: p.cosmetics.paint,
    banner: p.cosmetics.banner,
  });
}
