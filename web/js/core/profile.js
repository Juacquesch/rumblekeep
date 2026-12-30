// The saved game: its default shape, and repair of anything missing or broken.
import { HEROES, HERO_BY_ID, MAX_HERO_LEVEL } from './data/heroes.js';
import { WHEEL_BY_ID, MAX_WHEEL_LEVEL } from './data/wheels.js';
import { PERKS, STAFF, MAX_PERK_LEVEL, MAX_STAFF_LEVEL } from './data/perks.js';
import { CHEST_ORDER } from './chests.js';
import { CURRENCIES, MAX_PLAYER_LEVEL } from './economy.js';
import { MAX_CASTLE_LEVEL, GRID_SLOTS, GRID_COLS, builtSlots, sanitizeLoadout, fitBeams, fitPerks } from './castle.js';
import { MAX_FOUNDATIONS } from './config.js';
import { clampWall } from './walls.js';

export const SAVE_VERSION = 2;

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
      walls: Array(GRID_SLOTS).fill(1), // one level per room of the war room grid
      foundations: 0, // how many are owned
      beams: [], // and the grid slots they sit under
      crew: [
        { type: 'cannoneer', col: 1, row: 0 },
        { type: 'bowyer', col: 1, row: 1 },
        { type: 'mason', col: 0, row: 0 },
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

export function repairProfile(raw, now = new Date()) {
  const p = overlay(defaultProfile(now), raw);
  p.version = SAVE_VERSION;
  p.level = whole(p.level, 1, MAX_PLAYER_LEVEL);
  for (const k of CURRENCIES) p.wallet[k] = whole(p.wallet[k], 0, 1e9);
  for (const k of CHEST_ORDER) p.chests[k] = whole(p.chests[k], 0, 1e6);
  p.castle.level = whole(p.castle.level, 1, MAX_CASTLE_LEVEL);
  // Saves from before 1.2 had one level for every wall; give each room its equal.
  const fort = raw?.castle?.walls ? NaN : raw?.castle?.fort;
  p.castle.walls = Array.from({ length: GRID_SLOTS }, (_, i) => clampWall(Number.isFinite(fort) ? 1 + Math.round((fort - 1) / 2) : p.castle.walls[i]));
  p.castle.foundations = whole(p.castle.foundations, 0, MAX_FOUNDATIONS);
  p.castle.beams = fitBeams(p.castle.beams, p.castle.level, p.castle.foundations);
  for (const h of HEROES) {
    const hero = p.heroes[h.id];
    hero.level = whole(hero.level, 1, MAX_HERO_LEVEL);
    if (h.starter) hero.unlocked = true;
  }
  for (const id of Object.keys(p.cards)) {
    if (!HERO_BY_ID[id] || !Number.isFinite(p.cards[id])) delete p.cards[id];
  }
  const owned = {};
  for (const [id, lv] of Object.entries(p.wheels.owned || {})) {
    if (WHEEL_BY_ID[id] && Number.isFinite(lv)) owned[id] = whole(lv, 1, MAX_WHEEL_LEVEL);
  }
  owned.oak = owned.oak || 1;
  p.wheels.owned = owned;
  if (!owned[p.wheels.equipped]) p.wheels.equipped = 'oak';
  const perks = {};
  for (const perk of PERKS) {
    const lv = p.perks[perk.id];
    if (Number.isFinite(lv) && lv >= 1) perks[perk.id] = whole(lv, 1, MAX_PERK_LEVEL);
  }
  p.perks = perks;
  p.equipped = fitPerks(p.equipped, perks, p.castle.level);
  for (const s of STAFF) p.staff[s.id] = whole(p.staff[s.id], 0, MAX_STAFF_LEVEL);
  p.castle.crew = sanitizeLoadout({ castleLevel: p.castle.level, crew: p.castle.crew })
    .crew.filter((m) => p.heroes[m.type].unlocked)
    .map((m) => ({ type: m.type, col: m.col, row: m.row }));
  if (!p.castle.crew.length) p.castle.crew = [{ type: 'cannoneer', col: 0, row: 0 }];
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
    walls: builtSlots(p.castle.level).map((slot) => p.castle.walls[slot]),
    beams: p.castle.beams.map((slot) => ({ col: slot % GRID_COLS, row: Math.floor(slot / GRID_COLS) })),
    wheels: { id: p.wheels.equipped, level: p.wheels.owned[p.wheels.equipped] },
    perks,
    crew: p.castle.crew.map((m) => ({ ...m, level: p.heroes[m.type].level })),
    paint: p.cosmetics.paint,
    banner: p.cosmetics.banner,
  });
}
