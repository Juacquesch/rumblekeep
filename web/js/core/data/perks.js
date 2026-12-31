// Castle perks. `gear` perks are rarer contraptions paid with diamonds; the others cost wood.
export const PERKS = [
  { id: 'powder', side: 'offense', name: 'Powder Cellar', desc: 'All damage +5% per level.' },
  { id: 'watchtower', side: 'offense', name: 'Watchtower', desc: 'Aim line +12% longer per level.' },
  { id: 'drums', side: 'offense', name: 'War Drums', desc: 'Royal Fury fills 20% faster per level.' },
  { id: 'ballista', side: 'offense', gear: true, name: 'Siege Ballista', desc: 'Every third turn it looses a bolt at the enemy on its own. Stronger each level.' },
  { id: 'pitch', side: 'offense', name: 'Pitch Cauldron', desc: 'After your shot, the room you hurt most may catch fire: 15% chance per level.' },
  { id: 'mortar', side: 'offense', gear: true, name: 'Siege Mortar', desc: 'Every fourth turn it lobs a bursting shell high over the enemy on its own. Stronger each level.' },
  { id: 'vane', side: 'offense', name: 'Weathercock', desc: 'The wind pushes your shots 15% less per level.' },
  { id: 'sapper', side: 'offense', gear: true, name: 'Sapper Mole', desc: 'Every third turn it tunnels across and digs the ground out from under the enemy, shaking their ground floor.' },
  { id: 'stormrod', side: 'offense', gear: true, name: 'Storm Rod', desc: 'Every fourth turn it calls lightning down on the tallest part of the enemy keep, past wards and gargoyles.' },
  { id: 'bulwark', side: 'defense', name: 'Bulwark Base', desc: 'Ground floor +10% health per level.' },
  { id: 'buckets', side: 'defense', name: 'Bucket Brigade', desc: 'Burn and acid 18% weaker per level.' },
  { id: 'crew', side: 'defense', name: 'Repair Crew', desc: 'Each of your turns, patches the most damaged room (+7 health per level).' },
  { id: 'anchor', side: 'defense', name: 'Anchor Chains', desc: 'Shoves move your keep 15% less per level.' },
  { id: 'wool', side: 'defense', name: 'Wool Bales', desc: 'Your heroes take 7% less harm per level.' },
  { id: 'shields', side: 'defense', name: 'Shield Wall', desc: 'Enemy blows do 5% less to your rooms per level.' },
  { id: 'groundworks', side: 'defense', name: 'Earth Cart', desc: 'Each of your turns, shovels earth back into the holes under your keep.' },
  { id: 'smoke', side: 'defense', name: 'Smoke Pots', desc: 'Thick smoke: the enemy aim line is 12% shorter per level, and the computer aims worse.' },
  { id: 'horseshoe', side: 'defense', gear: true, name: 'Lucky Horseshoe', desc: 'Once a battle, a hero who would be knocked out stays standing.' },
  { id: 'ward', side: 'defense', gear: true, name: 'Ward Stone', desc: 'A magic dome that swallows enemy shots: 1 shot at level 1, 2 at level 3, 3 at level 5.' },
  { id: 'gargoyle', side: 'defense', gear: true, name: 'Gargoyle Sentry', desc: 'Each incoming shot has a 6% chance per level of being swatted away.' },
];

export const PERK_BY_ID = Object.fromEntries(PERKS.map((p) => [p.id, p]));
export const MAX_PERK_LEVEL = 5;

export const STAFF = [
  { id: 'builder', name: 'Master Builder', desc: 'Castle and fortification upgrades cost 5% less per level.' },
  { id: 'sergeant', name: 'Drill Sergeant', desc: 'Hero training costs 6% fewer coins per level.' },
  { id: 'wheelwright', name: 'Wheelwright', desc: 'Wheels cost 6% less per level.' },
  { id: 'quartermaster', name: 'Quartermaster', desc: 'Perks and gear cost 5% less per level.' },
];
export const STAFF_DISCOUNT = { builder: 0.05, sergeant: 0.06, wheelwright: 0.06, quartermaster: 0.05 };
export const MAX_STAFF_LEVEL = 5;
