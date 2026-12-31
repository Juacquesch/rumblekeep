// Why a battle ended the way it did, in words. Shared by the finale and the results.
import { CROWNS, MODE_BY_ID } from '../core/data/modes.js';

export const percent = (share) => `${Math.round(share * 100)}%`;
const health = (share) => `${Math.ceil(share * 100)}%`;

export function whyText(state, ev) {
  const winner = ev.winner === null || ev.winner === undefined ? null : ev.winner;
  const loser = winner === null ? null : state.sides[1 - winner].name;
  switch (ev.reason) {
    case 'heroes': return loser === null ? 'Both sides fell at once.' : `Every one of ${loser}'s heroes is down.`;
    case 'castle': return loser === null ? 'Both sides fell at once.' : `${loser}'s castle is rubble.`;
    case 'forfeit': return 'A commander surrendered.';
    case 'rounds': break;
    default: return 'Both sides fell at once.';
  }
  if (winner === null) return 'The last round is over, with nothing between you.';
  const now = state.result.standing;
  const name = state.sides[winner].name;
  const other = 1 - winner;
  if (state.mode === 'crowns') return `${name} takes ${now.held[winner]} of the ${CROWNS.length} crowns.`;
  if (state.mode === 'conquest') {
    return now.crowns.destroyed === winner
      ? `${name} destroyed more: ${percent(now.destroyed[winner])} to ${percent(now.destroyed[other])}.`
      : `Destruction was level, and ${name}'s keep stood stronger.`;
  }
  return now.crowns.castle === winner
    ? `${name}'s castle stands healthier: ${health(now.castle[winner])} to ${health(now.castle[other])}.`
    : `The castles are level, and ${name}'s heroes are the stronger.`;
}

/** The lines of the final reckoning: what each side made of what this mode counts. */
export function reckoning(state) {
  const now = state.result.standing;
  const row = (label, values, winner, counts = true) => ({ label, values, winner: counts ? winner : null, counts });
  const castle = row('Castle standing', now.castle.map(health), now.crowns.castle);
  const crew = row('Heroes standing', state.sides.map((s, i) => `${now.alive[i]} of ${s.crew.length}`), now.crowns.crew);
  const destroyed = row('Destroyed', now.destroyed.map(percent), now.crowns.destroyed);
  const mode = MODE_BY_ID[state.mode];
  if (state.mode === 'crowns') return { mode, rows: [castle, crew, destroyed], crowns: true };
  if (state.mode === 'conquest') return { mode, rows: [destroyed, { ...castle, winner: null, counts: false }] };
  return { mode, rows: [castle, { ...crew, winner: null, counts: false }] };
}
