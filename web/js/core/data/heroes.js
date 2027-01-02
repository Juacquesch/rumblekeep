// The heroes, a troupe of fantasy creatures. `shot` describes what one fires:
//   count    projectiles per shot      spread   degrees between them
//   speed    launch speed at full power        gravity  arc multiplier (higher = more arch)
//   wind     how strongly wind pushes it       preview  seconds of flight shown while aiming
//   dmg      damage to castle rooms            charDmg  damage to heroes
//   radius   blast radius                      crater   terrain dug on impact
//   bursts   how much more it does after landing (bees, spikes, meteors, bounces, crackers...)
//   lands    how many full hits a good shot counts for (the computer's rough reckoning)
//
// Every hero's shot has a signature, in how it flies or in what it does afterwards:
//   stream   seconds between shots that follow one path  loop   radius of the loops it flies
//   plunge   drops straight down from the top of its arc
//   skips    times it glances off the ground            crush  share that carries on into the room below
//   bullseye extra share of damage on a dead hit        drip   floors the acid eats down afterwards
//   wildfire its fires climb a room                     reborn the share of a second strike
export const RARITIES = {
  common: { name: 'Common', color: '#b9c2cc', unlockCards: 0, dropWeight: 10 },
  rare: { name: 'Rare', color: '#4ea8ff', unlockCards: 5, dropWeight: 5 },
  epic: { name: 'Epic', color: '#c26bff', unlockCards: 9, dropWeight: 2 },
  legendary: { name: 'Legendary', color: '#ffb52e', unlockCards: 14, dropWeight: 0.7 },
};

export const HEROES = [
  {
    id: 'cannoneer', name: 'Brom', title: 'Ogre Cannoneer', rarity: 'common', starter: true, role: 'Siege',
    desc: 'One heavy iron ball on a high arc. It crashes into a room and keeps going, through the floor into the one below.',
    shot: { kind: 'ball', count: 1, spread: 0, speed: 1520, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 43, charDmg: 34, radius: 58, crater: 38, crush: 0.7 },
  },
  {
    id: 'bowyer', name: 'Wren', title: 'Pixie', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'A spray of five motes of pixie dust. They drift on the wind and slip through gaps to whoever hides behind.',
    shot: { kind: 'pixie', count: 5, spread: 2.4, speed: 1650, gravity: 0.75, wind: 1.4, preview: 0.36, dmg: 18, charDmg: 22, radius: 18, crater: 9 },
  },
  {
    id: 'fox', name: 'Sorrel', title: 'Fox Archer', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'One quick arrow that flies nearly flat and barely minds the wind. Light on walls, but a dead hit on a hero is a bullseye.',
    shot: { kind: 'arrow', count: 1, spread: 0, speed: 1750, gravity: 0.45, wind: 0.35, preview: 0.3, dmg: 71, charDmg: 76, radius: 48, crater: 5, bullseye: 0.8 },
  },
  {
    id: 'mason', name: 'Mortimer', title: 'Gnome Mason', rarity: 'epic', role: 'Support',
    desc: 'Lobs mortar. Drop it on your own keep to repair rooms, or just ahead of your wheels to throw up a rampart.',
    shot: { kind: 'mortar', count: 1, spread: 0, speed: 1480, gravity: 1.1, wind: 0.6, preview: 0.32, dmg: 62, charDmg: 46, radius: 52, crater: 30, repair: 81, mound: 80 },
  },
  {
    id: 'sharpshooter', name: 'Sela', title: 'Caped Marksman', rarity: 'rare', role: 'Marksman',
    desc: 'One unbroken beam from the eyes, dead straight. It burns through the first room and on into the one behind, and whoever stands in its way stops it. Out-level a wall and it cuts clean through.',
    shot: { kind: 'beam', count: 1, spread: 0, speed: 2500, gravity: 0, wind: 0, preview: 0.2, dmg: 60, charDmg: 52, radius: 24, crater: 13 },
  },
  {
    id: 'bombardier', name: 'Pippa', title: 'Goblin Bombardier', rarity: 'rare', role: 'Siege',
    desc: 'A bouncing powder keg with a huge blast and a huge crater. Ricochet it over walls and hills.',
    shot: { kind: 'bomb', count: 1, spread: 0, speed: 1580, gravity: 1.25, wind: 0.55, preview: 0.26, dmg: 35, charDmg: 37, radius: 80, crater: 56, bounces: 1 },
  },
  {
    id: 'tinker', name: 'Tock', title: 'Mole Tinker', rarity: 'rare', role: 'Trickster',
    desc: 'A drilling charge. Aim at the ground under enemy wheels and watch their castle drop.',
    shot: { kind: 'drill', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 83, charDmg: 49, radius: 42, crater: 0, pitWidth: 80, pitDepth: 130 },
  },
  {
    id: 'alchemist', name: 'Hemlock', title: 'Toad Alchemist', rarity: 'rare', role: 'Trickster',
    desc: 'One big flask of acid. Corroded rooms take 60% more damage, and on your next turns it eats down through the floors below.',
    shot: { kind: 'acid', count: 1, spread: 0, speed: 1500, gravity: 1.05, wind: 0.8, preview: 0.32, dmg: 42, charDmg: 42, radius: 52, crater: 10, corrode: 3, drip: 2, lands: 2 },
  },
  {
    id: 'druid', name: 'Ivy', title: 'Sapling Druid', rarity: 'rare', role: 'Support',
    desc: 'Seed of renewal. Near your own castle it heals every hero; on the enemy it snares their wheels.',
    shot: { kind: 'bloom', count: 1, spread: 0, speed: 1500, gravity: 0.9, wind: 0.9, preview: 0.36, dmg: 43, charDmg: 39, radius: 60, crater: 0, heal: 52, root: 2 },
  },
  {
    id: 'penguin', name: 'Pim', title: 'Snowball Penguin', rarity: 'rare', role: 'Siege',
    desc: 'A snowball that lands and keeps rolling, growing as it goes. It hits keeps right at the foot, where the whole tower stands.',
    shot: { kind: 'roller', count: 1, spread: 0, speed: 1350, gravity: 1.2, wind: 0.2, preview: 0.3, dmg: 46, charDmg: 27, radius: 46, crater: 9 },
  },
  {
    id: 'beekeeper', name: 'Bodil', title: 'Bear Beekeeper', rarity: 'rare', role: 'Marksman',
    desc: 'A hive that bursts into six bees. They buzz after enemy heroes and squeeze through any gap in the walls.',
    shot: { kind: 'hive', count: 1, spread: 0, speed: 1520, gravity: 1.0, wind: 0.7, preview: 0.32, dmg: 11, charDmg: 12, radius: 40, crater: 8, bursts: 6 },
  },
  {
    id: 'pyromancer', name: 'Ignatius', title: 'Imp Pyromancer', rarity: 'epic', role: 'Siege',
    desc: 'Three gleeful fireballs. What they set alight burns, and the fire climbs on to the room above.',
    shot: { kind: 'fire', count: 3, spread: 4.5, speed: 1600, gravity: 0.75, wind: 1.0, preview: 0.34, dmg: 16, charDmg: 15, radius: 40, crater: 10, burn: 1, wildfire: 1 },
  },
  {
    id: 'frostweaver', name: 'Yrsa', title: 'Yeti Frostweaver', rarity: 'epic', role: 'Trickster',
    desc: 'Three ice lances, fast and flat, that skip off the ground like stones. They freeze enemy wheels and stun the heroes they reach.',
    shot: { kind: 'frost', count: 3, spread: 2.6, speed: 1800, gravity: 0.4, wind: 0.3, preview: 0.3, dmg: 17, charDmg: 15, radius: 36, crater: 4, freeze: 1, skips: 1 },
  },
  {
    id: 'gale', name: 'Zephyr', title: 'Gale Djinn', rarity: 'epic', role: 'Support',
    desc: 'A whirlwind that loops the loop on its way over. It does little damage but shoves the whole enemy castle.',
    shot: { kind: 'gust', count: 1, spread: 0, speed: 1600, gravity: 0.7, wind: 1.5, preview: 0.42, dmg: 29, charDmg: 26, radius: 120, crater: 0, shove: 140, loop: 66 },
  },
  {
    id: 'starcaller', name: 'Mirela', title: 'Star Cat', rarity: 'epic', role: 'Siege',
    desc: 'A star that crashes in and then ricochets from room to room, the way a cat bats a toy about.',
    shot: { kind: 'pinball', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 27, charDmg: 21, radius: 30, crater: 8, bursts: 5, lands: 4 },
  },
  {
    id: 'drakekeeper', name: 'Kaz', title: 'Drake Whelp', rarity: 'legendary', role: 'Siege',
    desc: 'An egg that cracks at the top of its arc. The hatchling flies on ahead and rains fire along the enemy roof.',
    shot: { kind: 'egg', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.7, preview: 0.34, dmg: 12, charDmg: 10, radius: 34, crater: 10, burn: 1, bursts: 3 },
  },
  {
    id: 'stormcaller', name: 'Thora', title: 'Storm Unicorn', rarity: 'legendary', role: 'Siege',
    desc: 'A storm orb that calls lightning straight down through the top three floors.',
    shot: { kind: 'storm', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 45, charDmg: 35, radius: 32, crater: 14 },
  },
  {
    id: 'phoenix', name: 'Ember', title: 'Little Phoenix', rarity: 'legendary', role: 'Siege',
    desc: 'A firebird that flies clean through two rooms before it bursts. Then it rises again, loops the loop and strikes the same spot once more.',
    shot: { kind: 'phoenix', count: 1, spread: 0, speed: 1650, gravity: 0.45, wind: 0.4, preview: 0.32, dmg: 35, charDmg: 24, radius: 44, crater: 8, pierce: 2, burn: 1, reborn: 0.6, lands: 2 },
  },
];

const hero = (id, name, title, rarity, role, desc, shot, extra) => ({ id, name, title, rarity, role, desc, shot: { count: 1, spread: 0, ...shot }, ...extra });

HEROES.push(
  hero('joey', 'Joss', 'Boomerang Joey', 'common', 'Marksman',
    'A boomerang that swings back the way it came. Throw it past a keep and it returns to hit the back rooms.',
    { kind: 'boomerang', speed: 1500, gravity: 0.55, wind: 0.5, preview: 0.3, dmg: 75, charDmg: 66, radius: 42, crater: 16, returns: 640 }, { starter: true }),
  hero('bunny', 'Clover', 'Bomb Bunny', 'common', 'Siege',
    'A carrot bomb that goes off, hops on, and goes off again. Three bangs if it stays out of the walls.',
    { kind: 'hopper', speed: 1380, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 41, charDmg: 35, radius: 50, crater: 18, hops: 2, lands: 2 }, { starter: true }),
  hero('raccoon', 'Bandit', 'Firework Raccoon', 'common', 'Siege',
    'A firework that flies dead straight until the fuse burns out, drops hard, and throws off crackers that hop about and pop.',
    { kind: 'rocket', speed: 1000, gravity: 1.5, wind: 0.3, preview: 0.36, dmg: 35, charDmg: 27, radius: 56, crater: 30, fuel: 0.5, bursts: 6, lands: 2.5 }, { starter: true }),
  hero('puffer', 'Bloop', 'Pufferfish', 'rare', 'Trickster',
    'Drifts slowly on the wind, then bursts, flinging spikes all round into gaps and at anyone showing.',
    { kind: 'puffer', speed: 1100, gravity: 0.45, wind: 1.8, preview: 0.36, dmg: 34, charDmg: 26, radius: 46, crater: 10, bursts: 8, lands: 2.5 }),
  hero('squirrel', 'Nutmeg', 'Acorn Squirrel', 'rare', 'Siege',
    'Sticks a ticking acorn to whatever it hits. It goes off, very hard, when your next turn begins.',
    { kind: 'acorn', speed: 1450, gravity: 1.05, wind: 0.6, preview: 0.32, dmg: 55, charDmg: 40, radius: 72, crater: 30 }),
  hero('crab', 'Pinch', 'Anchor Crab', 'rare', 'Support',
    'Soars up, stops dead at the top of its arc and drops straight through the roof. Then it hauls the keep towards you.',
    { kind: 'anchor', speed: 1500, gravity: 1.1, wind: 0.4, preview: 0.32, dmg: 63, charDmg: 45, radius: 40, crater: 14, haul: 130, plunge: 1, pierce: 1 }),
  hero('bat', 'Vesper', 'Vampire Bat', 'rare', 'Marksman',
    'Three bats that swerve at anyone they can see, and bring half the harm home as healing.',
    { kind: 'bats', count: 3, spread: 4, speed: 1550, gravity: 0.8, wind: 0.9, preview: 0.34, dmg: 18, charDmg: 23, radius: 26, crater: 6, drain: 0.5 }),
  hero('worm', 'Dusty', 'Sandworm', 'rare', 'Trickster',
    'Lands, burrows on underground and comes up beneath the next keep, right at its foundations.',
    { kind: 'worm', speed: 1350, gravity: 1.1, wind: 0.4, preview: 0.3, dmg: 75, charDmg: 49, radius: 58, crater: 14, tunnel: 480 }),
  hero('porcupine', 'Quill', 'Porcupine', 'rare', 'Marksman',
    'Eight quills flicked one after another down the very same path: the first break in, the rest slip through the gap.',
    { kind: 'quill', count: 8, stream: 0.065, speed: 1650, gravity: 0.75, wind: 1.0, preview: 0.36, dmg: 10, charDmg: 12, radius: 18, crater: 9 }),
  hero('ghost', 'Wisp', 'Little Ghost', 'epic', 'Marksman',
    'Drifts straight through walls until it finds someone hiding. Little harm to stone, plenty to heroes.',
    { kind: 'phantom', speed: 1450, gravity: 0.35, wind: 0.6, preview: 0.34, dmg: 48, charDmg: 94, radius: 30, crater: 0 }),
  hero('eel', 'Zizi', 'Spark Eel', 'epic', 'Marksman',
    'Strikes, then arcs on to three more rooms or heroes close by.',
    { kind: 'chain', speed: 1600, gravity: 0.8, wind: 0.5, preview: 0.34, dmg: 33, charDmg: 29, radius: 34, crater: 8, bursts: 3, lands: 3 }),
  hero('turtle', 'Shelby', 'Shield Turtle', 'epic', 'Support',
    'Land a bubble on your own keep and it soaks up harm for three turns. On the enemy it simply bursts.',
    { kind: 'bubble', speed: 1450, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 46, charDmg: 34, radius: 56, crater: 16, shield: 65 }),
  hero('beaver', 'Timber', 'Buzzsaw Beaver', 'epic', 'Siege',
    'A saw blade that rolls along the ground, grips the wall and climbs it, cutting each room on the way up.',
    { kind: 'saw', speed: 1400, gravity: 1.1, wind: 0.3, preview: 0.3, dmg: 55, charDmg: 40, radius: 30, crater: 4, lands: 2.5 }),
  hero('myconid', 'Morel', 'Mushroom Witch', 'epic', 'Trickster',
    'Leaves a cloud of spores that keeps gnawing at whoever stays in it. Drive out, or suffer.',
    { kind: 'spore', speed: 1400, gravity: 0.95, wind: 0.8, preview: 0.32, dmg: 17, charDmg: 18, radius: 80, crater: 0, linger: 3, lands: 2.5 }),
  hero('stargazer', 'Oona', 'Comet Owl', 'legendary', 'Siege',
    'A little flare marks the place, then meteors pour down on everything either side of it.',
    { kind: 'comet', speed: 1500, gravity: 1.0, wind: 0.5, preview: 0.32, dmg: 11, charDmg: 9, radius: 48, crater: 22, bursts: 6, burn: 1, lands: 3 }),
  hero('voidjelly', 'Nox', 'Void Jelly', 'legendary', 'Siege',
    'Opens a hole in the sky that grinds at everything near it, then collapses and drags the keep in.',
    { kind: 'vortex', speed: 1350, gravity: 0.7, wind: 0.4, preview: 0.34, dmg: 5, charDmg: 4, radius: 70, crater: 0, bursts: 4, lands: 6 }),
);

// What a hero is for. The hero list can be sorted by it, and it leads their tags.
export const KINDS = {
  walls: { name: 'Wall breakers', tag: 'Walls', color: '#ff9d3c' },
  hunter: { name: 'Hero hunters', tag: 'Heroes', color: '#ff6b7d' },
  healer: { name: 'Heal & protect', tag: 'Heal', color: '#5fd455' },
  control: { name: 'Control', tag: 'Control', color: '#b58cff' },
};

// Each hero's kind, then what sets their shot apart.
const TAGS = {
  cannoneer: ['walls', 'Crushes down', 'Iron ball'],
  joey: ['walls', 'Returns'],
  bunny: ['walls', 'Hops'],
  raccoon: ['walls', 'Rocket', 'Crackers'],
  bombardier: ['walls', 'Bounces', 'Big crater'],
  tinker: ['walls', 'Digs'],
  penguin: ['walls', 'Rolls'],
  squirrel: ['walls', 'Delayed'],
  worm: ['walls', 'Burrows'],
  pyromancer: ['walls', 'Wildfire', '3 shots'],
  starcaller: ['walls', 'Pinball'],
  beaver: ['walls', 'Climbs'],
  drakekeeper: ['walls', 'Strafes', 'Burns'],
  stormcaller: ['walls', 'Lightning'],
  phoenix: ['walls', 'Reborn', 'Pierces'],
  stargazer: ['walls', 'From above', 'Burns'],
  voidjelly: ['walls', 'Pulls keeps'],
  bowyer: ['hunter', '5 shots', 'Wind rider'],
  porcupine: ['hunter', 'Stream', '8 shots'],
  fox: ['hunter', 'Bullseye', 'Flat shot'],
  sharpshooter: ['hunter', 'Beam'],
  beekeeper: ['hunter', 'Swarm'],
  puffer: ['hunter', 'Splits'],
  bat: ['hunter', 'Heals self'],
  ghost: ['hunter', 'Through walls'],
  eel: ['hunter', 'Chains'],
  mason: ['healer', 'Repairs', 'Ramparts'],
  druid: ['healer', 'Heals', 'Roots'],
  turtle: ['healer', 'Shields'],
  alchemist: ['control', 'Acid', 'Drips down'],
  frostweaver: ['control', 'Freezes', 'Skips'],
  gale: ['control', 'Loops', 'Pushes keeps'],
  crab: ['control', 'Plunges', 'Pulls keeps'],
  myconid: ['control', 'Spore cloud'],
};
for (const def of HEROES) [def.kind, ...def.tags] = TAGS[def.id];

// What one good shot does at level 3, to walls and to heroes, with everything it sets going:
// fire, acid, bounces and the rest. Measured by `node tests/balance.mjs`; run it after
// changing any shot and copy its last line here.
const RATING = {
  cannoneer: [147, 36], bowyer: [130, 23], fox: [129, 58], joey: [132, 43], bunny: [81, 19],
  raccoon: [137, 13], sharpshooter: [274, 46], bombardier: [118, 21], tinker: [149, 37], alchemist: [155, 36],
  druid: [114, 20], penguin: [95, 13], beekeeper: [74, 8], puffer: [123, 15], squirrel: [171, 30],
  crab: [160, 23], bat: [81, 12], worm: [115, 37], mason: [131, 32], pyromancer: [179, 8],
  frostweaver: [85, 11], gale: [127, 17], starcaller: [154, 43], ghost: [88, 86], eel: [82, 37],
  turtle: [114, 18], beaver: [143, 48], myconid: [130, 51], drakekeeper: [96, 1], stormcaller: [140, 65],
  phoenix: [193, 17], stargazer: [100, 3], voidjelly: [146, 16], porcupine: [142, 38],
};
export const RATING_LEVEL = 3;
for (const def of HEROES) def.rating = RATING[def.id];

// Shown from common to legendary, whatever order they were added in.
const ORDER = Object.keys(RARITIES);
HEROES.sort((a, b) => ORDER.indexOf(a.rarity) - ORDER.indexOf(b.rarity));

export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const MAX_HERO_LEVEL = 15;
// Cards needed to go from level n to n+1 (index n-1).
export const CARDS_PER_LEVEL = [2, 4, 8, 12, 18, 24, 32, 42, 55, 70, 90, 115, 145, 180];

export const heroPower = (level) => 1 + 0.09 * (level - 1);
export const heroToughness = (level) => 1 + 0.07 * (level - 1);
