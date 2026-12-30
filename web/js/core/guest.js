// Local PvP: the friend across the table. Their keep carries a copy of your upgrades,
// but the name, crew, foundations, wheels, perks and colours are theirs to choose.
import { GRID_COLS, sanitizeLoadout, fitBeams, fitPerks } from './castle.js';
import { loadoutOf } from './profile.js';
import { fitCrew } from './progression.js';

export const GUEST_NAME = 'Player 2';

/**
 * The friend's setup, ready to use. It begins as a copy of yours under other colours,
 * and anything your own changes have made impossible since is put right.
 */
export function ensureGuest(p) {
  const g = p.guest;
  if (!g.ready) {
    Object.assign(g, {
      ready: true,
      name: '',
      crew: p.castle.crew.map((m) => ({ ...m })),
      beams: [...p.castle.beams],
      wheels: p.wheels.equipped,
      equipped: [...p.equipped],
      paint: p.cosmetics.paint === 'azure' ? 'classic' : 'azure',
      banner: p.cosmetics.banner === 'star' ? 'lion' : 'star',
    });
  }
  g.crew = fitCrew(p, g.crew);
  if (!g.crew.length) g.crew = p.castle.crew.map((m) => ({ ...m }));
  g.beams = fitBeams(g.beams, p.castle.level, p.castle.foundations);
  if (!p.wheels.owned[g.wheels]) g.wheels = p.wheels.equipped;
  g.equipped = fitPerks(g.equipped, p.perks, p.castle.level);
  return g;
}

export function guestLoadout(p) {
  const g = ensureGuest(p);
  return sanitizeLoadout({
    ...loadoutOf(p), // the same castle and walls
    name: g.name.trim() || GUEST_NAME,
    crew: g.crew.map((m) => ({ ...m, level: p.heroes[m.type].level })),
    beams: g.beams.map((slot) => ({ col: slot % GRID_COLS, row: Math.floor(slot / GRID_COLS) })),
    wheels: { id: g.wheels, level: p.wheels.owned[g.wheels] },
    perks: Object.fromEntries(g.equipped.map((id) => [id, p.perks[id]])),
    paint: g.paint,
    banner: g.banner,
  });
}
