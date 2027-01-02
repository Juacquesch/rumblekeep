// Picking what goes on a keep: a row of tiles, each thing drawn as it looks, and the
// facts about it in a few words.
import { h, icon } from './dom.js';
import { GEAR_SHOTS, GEAR_WORKS, GEAR_ROLLS, GEAR_GUARDS } from '../core/gear.js';
import { flakCharges } from '../core/data/perks.js';
import { drawRunningGear } from '../render/castleart.js';

export const SPOTS = { offense: 'Offense', defense: 'Defense' };

/** When each perk does its work, and what it does at a level. */
export const PERK_FACTS = {
  powder: { when: 'Always on', effect: (l) => `+${5 * l}% damage` },
  watchtower: { when: 'Always on', effect: (l) => `+${12 * l}% aim line` },
  drums: { when: 'Always on', effect: (l) => `Fury fills ${20 * l}% faster` },
  ballista: { when: `With your throw, every ${GEAR_SHOTS.ballista.every} turns`, effect: (l) => `${GEAR_SHOTS.ballista.dmg(l)} damage a bolt` },
  pitch: { when: 'After your shot', effect: (l) => `${15 * l}% chance of fire` },
  mortar: { when: `With your throw, every ${GEAR_SHOTS.mortar.every} turns`, effect: (l) => `${GEAR_SHOTS.mortar.dmg(l)} damage a shell` },
  vane: { when: 'Always on', effect: (l) => `Wind moves shots ${15 * l}% less` },
  sapper: { when: `With your throw, every ${GEAR_WORKS.sapper.every} turns`, effect: (l) => `Digs ${GEAR_WORKS.sapper.depth(l)} deep under them` },
  stormrod: { when: `With your throw, every ${GEAR_WORKS.stormrod.every} turns`, effect: (l) => `${GEAR_WORKS.stormrod.dmg(l)} lightning damage` },
  frostcannon: { when: `With your throw, every ${GEAR_ROLLS.frostcannon.every} turns`, effect: (l) => `Ices their base, ${Math.round(100 * GEAR_ROLLS.frostcannon.utility(l))}% off utilities` },
  airdefence: { when: `Arms every ${GEAR_GUARDS.airdefence.every} turns`, effect: (l) => `Shoots down ${flakCharges(l)} shot${l > 2 ? 's' : ''}` },
  groundworks: { when: 'Each of your turns', effect: (l) => `Fills ${8 + 5 * l} deep of hole` },
  smoke: { when: 'Always on', effect: (l) => `Enemy aim line ${12 * l}% shorter` },
  horseshoe: { when: 'Once a battle', effect: (l) => `Saves a hero with ${5 + 7 * l} health` },
  bulwark: { when: 'Always on', effect: (l) => `Ground floor +${10 * l}% health` },
  buckets: { when: 'Always on', effect: (l) => `Burn and acid ${18 * l}% weaker` },
  crew: { when: 'Each of your turns', effect: (l) => `Patches ${7 * l} health` },
  anchor: { when: 'Always on', effect: (l) => `Shoved ${15 * l}% less` },
  wool: { when: 'Always on', effect: (l) => `Heroes take ${7 * l}% less` },
  shields: { when: 'Always on', effect: (l) => `Rooms take ${5 * l}% less` },
  ward: { when: 'For one enemy turn, then recharges', effect: (l) => `Shield up every ${['4th', '3rd', '2nd'][l - 1]} turn` },
  gargoyle: { when: 'Each shot at you', effect: (l) => `${6 * l}% chance to swat it` },
};

/** The front end of the hull on a set of wheels, large enough to tell them apart. */
export function wheelArt(id, width = 76, height = 56) {
  const canvas = h('canvas', { width: width * 2, height: height * 2, style: `width:${width}px;height:${height}px`, class: 'wheel-art', 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  // Balloons stand far taller than any wheel, and out to the side.
  const tall = id === 'balloons';
  const k = height / (tall ? 134 : 50);
  ctx.translate(width / 2 - (tall ? 80 : 55) * k, height - 3);
  ctx.scale(k, k);
  drawRunningGear(ctx, id, 0, 0);
  return canvas;
}

/**
 * items: [{ id, name, art, level, locked, used }]. `used` is the one in place (ticked),
 * `locked` one not yet owned; `chosen` is the one being looked at.
 */
export const tileRow = (items, chosen, pick, extra = '') => h('div', { class: `tiles ${extra}` }, items.map((item) => h('button', {
  class: `tile${item.id === chosen ? ' on' : ''}${item.locked ? ' locked' : ''}${item.used ? ' used' : ''}`,
  title: item.name,
  'aria-label': `${item.name}${item.level ? `, level ${item.level}` : ''}${item.used ? ', in place' : item.locked ? ', not owned' : ''}`,
  'aria-pressed': String(item.id === chosen),
  onclick: () => pick(item.id),
},
item.art,
h('span', null, item.name),
item.level ? h('i', { class: 'lvl' }, String(item.level)) : null,
item.used ? h('i', { class: 'tick' }, icon('check', 22)) : null,
item.locked ? h('i', { class: 'lock' }, icon('lock', 17)) : null)));
