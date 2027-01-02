// Castle perks. `gear` perks are rarer contraptions paid with diamonds; the others cost wood.
export const PERKS = [
  { id: 'powder', side: 'offense', name: 'Powder Cellar', desc: 'All damage +5% per level.' },
  { id: 'watchtower', side: 'offense', name: 'Watchtower', desc: 'Aim line +12% longer per level.' },
  { id: 'drums', side: 'offense', name: 'War Drums', desc: 'Royal Fury fills 20% faster per level.' },
  { id: 'ballista', side: 'offense', gear: true, name: 'Siege Ballista', desc: 'Loads every third turn and looses a bolt with your throw, along your aim. Stronger each level.' },
  { id: 'pitch', side: 'offense', name: 'Pitch Cauldron', desc: 'After your shot, the room you hurt most may catch fire: 15% chance per level.' },
  { id: 'mortar', side: 'offense', gear: true, name: 'Siege Mortar', desc: 'Loads every fourth turn and sends a bursting shell with your throw, along your aim. Stronger each level.' },
  { id: 'vane', side: 'offense', name: 'Weathercock', desc: 'The wind pushes your shots 15% less per level.' },
  { id: 'sapper', side: 'offense', gear: true, name: 'Sapper Mole', desc: 'Every third turn it sets off with your throw, and digs the ground out from under the enemy.' },
  { id: 'stormrod', side: 'offense', gear: true, name: 'Storm Rod', desc: 'Every fourth turn your throw calls lightning onto the tallest part of their keep, past wards and gargoyles.' },
  { id: 'frostcannon', side: 'offense', gear: true, name: 'Frost Cannon', desc: 'Every fourth turn your throw also sends ice sliding along the ground to their base. It cracks the ground floor, batters their utilities and freezes wheels and weapons for two turns.' },
  { id: 'bulwark', side: 'defense', name: 'Bulwark Base', desc: 'Ground floor +10% health per level.' },
  { id: 'buckets', side: 'defense', name: 'Bucket Brigade', desc: 'Burn and acid 18% weaker per level.' },
  { id: 'crew', side: 'defense', name: 'Repair Crew', desc: 'Each of your turns, patches the most damaged room (+7 health per level).' },
  { id: 'anchor', side: 'defense', name: 'Anchor Chains', desc: 'Shoves move your keep 15% less per level.' },
  { id: 'wool', side: 'defense', name: 'Wool Bales', desc: 'Your heroes take 7% less harm per level.' },
  { id: 'shields', side: 'defense', name: 'Shield Wall', desc: 'Enemy blows do 5% less to your rooms per level.' },
  { id: 'groundworks', side: 'defense', name: 'Earth Cart', desc: 'Each of your turns, shovels earth back into the holes under your keep.' },
  { id: 'smoke', side: 'defense', name: 'Smoke Pots', desc: 'Thick smoke: the enemy aim line is 12% shorter per level, and the computer aims worse.' },
  { id: 'horseshoe', side: 'defense', gear: true, name: 'Lucky Horseshoe', desc: 'Once a battle, a hero who would be knocked out stays standing.' },
  { id: 'ward', side: 'defense', gear: true, max: 3, name: 'Ward Stone', desc: 'Raises a great shield in front of your keep for one enemy turn, then recharges. Beams, ghosts and whatever comes from behind or underneath get past.' },
  { id: 'gargoyle', side: 'defense', gear: true, name: 'Gargoyle Sentry', desc: 'Each incoming shot has a 6% chance per level of being swatted away.' },
  { id: 'airdefence', side: 'defense', gear: true, name: 'Air Defence', desc: 'Every third turn it arms against their next throw and shoots down what comes at your keep: one at level 1, two from level 3, three at level 5. Beams and anything along or under the ground get past.' },
];

export const PERK_BY_ID = Object.fromEntries(PERKS.map((p) => [p.id, p]));
export const MAX_PERK_LEVEL = 5;
export const maxPerkLevel = (id) => PERK_BY_ID[id]?.max || MAX_PERK_LEVEL;
/** How many shots an Air Defence of this level brings down each time it arms. */
export const flakCharges = (level) => (level ? Math.ceil(level / 2) : 0);
/** How many of its owner's turns a keep stays iced. */
export const ICE_TURNS = 2;

export const STAFF = [
  { id: 'builder', name: 'Master Builder', desc: 'Castle and fortification upgrades cost 5% less per level.' },
  { id: 'sergeant', name: 'Drill Sergeant', desc: 'Hero training costs 6% fewer coins per level.' },
  { id: 'wheelwright', name: 'Wheelwright', desc: 'Wheels cost 6% less per level.' },
  { id: 'quartermaster', name: 'Quartermaster', desc: 'Perks and gear cost 5% less per level.' },
];
export const STAFF_DISCOUNT = { builder: 0.05, sergeant: 0.06, wheelwright: 0.06, quartermaster: 0.05 };
export const MAX_STAFF_LEVEL = 5;
