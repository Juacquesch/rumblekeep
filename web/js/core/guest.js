// Local PvP: the friend across the table. Their keep carries a copy of your upgrades,
// but the name, crew, foundations, wheels, perks and colours are theirs to choose.
import { sanitizeLoadout, fitBeams, fitPerks, fitMounts } from './castle.js';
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
      beams: p.castle.beams.map((b) => ({ ...b })),
      mounts: { ...p.castle.mounts },
      wheels: p.wheels.equipped,
      equipped: [...p.equipped],
      paint: p.cosmetics.paint === 'azure' ? 'classic' : 'azure',
      banner: p.cosmetics.banner === 'star' ? 'lion' : 'star',
    });
  }
  g.crew = fitCrew(p, g.crew);
  if (!g.crew.length) g.crew = p.castle.crew.map((m) => ({ ...m }));
  g.beams = fitBeams(g.beams, p.castle.rooms, p.castle.foundations);
  if (!p.wheels.owned[g.wheels]) g.wheels = p.wheels.equipped;
  g.equipped = fitPerks(g.equipped, p.perks, p.castle.level);
  g.mounts = fitMounts(g.mounts, g.equipped, p.castle.rooms);
  return g;
}

export function guestLoadout(p) {
  const g = ensureGuest(p);
  return sanitizeLoadout({
    castleLevel: p.castle.level, // the same keep, room for room
    rooms: p.castle.rooms,
    name: g.name.trim() || GUEST_NAME,
    crew: g.crew.map((m) => ({ ...m, level: p.heroes[m.type].level })),
    beams: g.beams,
    mounts: g.mounts,
    wheels: { id: g.wheels, level: p.wheels.owned[g.wheels] },
    perks: Object.fromEntries(g.equipped.map((id) => [id, p.perks[id]])),
    paint: g.paint,
    banner: g.banner,
  });
}
