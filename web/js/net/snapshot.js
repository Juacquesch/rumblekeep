// Packing the battle for a friend's screen, and refusing anything malformed.
import { TERRAIN_COLS } from '../core/terrain.js';
import { HERO_BY_ID } from '../core/data/heroes.js';
import { BIOME_BY_ID } from '../core/data/biomes.js';
import { FIELDS } from '../core/data/fields.js';
import { MAX_WALL, WHOLE } from '../core/walls.js';
import { PERK_BY_ID } from '../core/data/perks.js';
import { MIN_BASE, MAX_BASE, MAX_FLOORS, MAX_CREW } from '../core/shape.js';
import { MODE_BY_ID } from '../core/data/modes.js';

export function packState(state) {
  // Both screens made the same ground from the same seed, so that stays at home.
  const { openingEvents, base, ...rest } = state;
  return structuredClone(rest);
}

/** True only if every number is finite and every name is plain text. */
function sane(value, depth = 0) {
  if (depth > 8) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= 40 && !/[<>]/.test(value);
  if (Array.isArray(value)) return value.length <= 1000 && value.every((v) => sane(v, depth + 1));
  if (typeof value === 'object') return Object.values(value).every((v) => v === undefined || sane(v, depth + 1));
  return false;
}

export function validState(s) {
  try {
    return sane(s)
      && !!BIOME_BY_ID[s.biomeId]
      && Object.hasOwn(MODE_BY_ID, s.mode)
      && Array.isArray(s.h) && s.h.length === TERRAIN_COLS
      && Array.isArray(s.sides) && s.sides.length === 2
      && s.sides.every((side) => side.castle.cells.length === side.castle.cols * side.castle.rows
        && side.castle.cols === side.castle.base + 2
        && side.castle.base >= MIN_BASE && side.castle.base <= MAX_BASE
        && side.castle.rows >= 1 && side.castle.rows <= MAX_FLOORS
        && side.castle.cells.every((c) => c.wall >= 1 && c.wall <= MAX_WALL && c.broken >= 0 && c.broken <= WHOLE)
        && side.castle.mounts.length <= 8
        && side.castle.mounts.every((m) => !!PERK_BY_ID[m.id] && m.col >= 1 && m.col <= side.castle.base && m.hp >= 0 && m.max >= m.hp)
        && Array.isArray(side.loaded) && side.loaded.every((id) => !!PERK_BY_ID[id])
        && side.crew.length <= MAX_CREW
        && side.crew.every((h) => !!HERO_BY_ID[h.type] && h.cell >= 0 && h.cell < side.castle.cells.length))
      && s.fields.every((f) => !!FIELDS[f.type] && f.beat > 0 && (f.side === undefined || f.side === 0 || f.side === 1))
      && s.pickups.length <= 8 && s.pickups.every((p) => !!FIELDS[p.type] && (p.side === 0 || p.side === 1))
      && s.hazards.length <= 8 && s.hazards.every((z) => ['acorn', 'drip', 'cloud', 'fungus'].includes(z.type)
        && (z.side === 0 || z.side === 1) && (z.host === undefined || z.host === 0 || z.host === 1)
        && z.ticks > 0 && z.ticks <= 8 && z.radius > 0 && z.radius <= 300)
      && typeof s.ringT === 'number'
      && s.projectiles.length <= 40
      && (s.phase === 'aim' || s.phase === 'resolve' || s.phase === 'over');
  } catch {
    return false;
  }
}

export function applyState(target, incoming) {
  if (!validState(incoming)) return false;
  Object.assign(target, incoming);
  return true;
}
