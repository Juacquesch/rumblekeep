// The heroes, a troupe of fantasy creatures. `shot` describes what one fires:
//   count    projectiles per shot      spread   degrees between them
//   speed    launch speed at full power        gravity  arc multiplier (higher = more arch)
//   wind     how strongly wind pushes it       preview  seconds of flight shown while aiming
//   dmg      damage to castle rooms            charDmg  damage to heroes
//   radius   blast radius                      crater   terrain dug on impact
//   bursts   how many more pieces it breaks into on landing (bees, stars, spikes, meteors...)
//   lands    how many full hits a good shot counts for, where that is not count × bursts
export const RARITIES = {
  common: { name: 'Common', color: '#b9c2cc', unlockCards: 0, dropWeight: 10 },
  rare: { name: 'Rare', color: '#4ea8ff', unlockCards: 4, dropWeight: 5 },
  epic: { name: 'Epic', color: '#c26bff', unlockCards: 6, dropWeight: 2 },
  legendary: { name: 'Legendary', color: '#ffb52e', unlockCards: 8, dropWeight: 0.7 },
};

export const HEROES = [
  {
    id: 'cannoneer', name: 'Brom', title: 'Ogre Cannoneer', rarity: 'common', starter: true, role: 'Siege',
    desc: 'One heavy iron ball on a high arc. The most reliable way to open a wall.',
    shot: { kind: 'ball', count: 1, spread: 0, speed: 1520, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 49, charDmg: 38, radius: 60, crater: 38 },
  },
  {
    id: 'bowyer', name: 'Wren', title: 'Pixie', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'A spray of five motes of pixie dust. They drift on the wind and slip through gaps to whoever hides behind.',
    shot: { kind: 'pixie', count: 5, spread: 2.4, speed: 1650, gravity: 0.75, wind: 1.4, preview: 0.36, dmg: 22, charDmg: 27, radius: 18, crater: 9 },
  },
  {
    id: 'fox', name: 'Sorrel', title: 'Fox Archer', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'One quick arrow that flies nearly flat and barely minds the wind. Light on walls, sharp on anyone you can see.',
    shot: { kind: 'arrow', count: 1, spread: 0, speed: 1750, gravity: 0.45, wind: 0.35, preview: 0.3, dmg: 58, charDmg: 68, radius: 40, crater: 5 },
  },
  {
    id: 'mason', name: 'Mortimer', title: 'Gnome Mason', rarity: 'epic', role: 'Support',
    desc: 'Lobs mortar. Drop it on your own keep to repair rooms, or just ahead of your wheels to throw up a rampart.',
    shot: { kind: 'mortar', count: 1, spread: 0, speed: 1480, gravity: 1.1, wind: 0.6, preview: 0.32, dmg: 32, charDmg: 23, radius: 52, crater: 30, repair: 59, mound: 80 },
  },
  {
    id: 'sharpshooter', name: 'Sela', title: 'Caped Marksman', rarity: 'rare', role: 'Marksman',
    desc: 'One unbroken beam from the eyes, dead straight. It bores a room and scorches the ones above and below, and whoever stands in its way stops it. Out-level a wall and it cuts clean through.',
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
    shot: { kind: 'drill', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 70, charDmg: 41, radius: 42, crater: 0, pitWidth: 80, pitDepth: 130 },
  },
  {
    id: 'alchemist', name: 'Hemlock', title: 'Toad Alchemist', rarity: 'rare', role: 'Trickster',
    desc: 'Two flasks of bubbling acid. Corroded rooms take 60% more damage for three turns.',
    shot: { kind: 'acid', count: 2, spread: 5, speed: 1500, gravity: 1.05, wind: 0.8, preview: 0.32, dmg: 21, charDmg: 23, radius: 48, crater: 10, corrode: 3 },
  },
  {
    id: 'druid', name: 'Ivy', title: 'Sapling Druid', rarity: 'rare', role: 'Support',
    desc: 'Seed of renewal. Near your own castle it heals every hero; on the enemy it snares their wheels.',
    shot: { kind: 'bloom', count: 1, spread: 0, speed: 1500, gravity: 0.9, wind: 0.9, preview: 0.36, dmg: 33, charDmg: 30, radius: 60, crater: 0, heal: 40, root: 2 },
  },
  {
    id: 'penguin', name: 'Pim', title: 'Snowball Penguin', rarity: 'rare', role: 'Siege',
    desc: 'A snowball that lands and keeps rolling, growing as it goes. It hits keeps right at the foot, where the whole tower stands.',
    shot: { kind: 'roller', count: 1, spread: 0, speed: 1350, gravity: 1.2, wind: 0.2, preview: 0.3, dmg: 44, charDmg: 26, radius: 46, crater: 9 },
  },
  {
    id: 'beekeeper', name: 'Bodil', title: 'Bear Beekeeper', rarity: 'rare', role: 'Marksman',
    desc: 'A hive that bursts into six bees. They buzz after enemy heroes and squeeze through any gap in the walls.',
    shot: { kind: 'hive', count: 1, spread: 0, speed: 1520, gravity: 1.0, wind: 0.7, preview: 0.32, dmg: 15, charDmg: 17, radius: 40, crater: 8, bursts: 6 },
  },
  {
    id: 'pyromancer', name: 'Ignatius', title: 'Imp Pyromancer', rarity: 'epic', role: 'Siege',
    desc: 'Three gleeful fireballs that leave rooms and heroes burning for three turns.',
    shot: { kind: 'fire', count: 3, spread: 4.5, speed: 1600, gravity: 0.75, wind: 1.0, preview: 0.34, dmg: 20, charDmg: 19, radius: 44, crater: 10, burn: 3 },
  },
  {
    id: 'frostweaver', name: 'Yrsa', title: 'Yeti Frostweaver', rarity: 'epic', role: 'Trickster',
    desc: 'A fan of three icicles. Freezes enemy wheels and stuns the heroes it can reach for a turn.',
    shot: { kind: 'frost', count: 3, spread: 3.5, speed: 1720, gravity: 0.8, wind: 0.6, preview: 0.36, dmg: 24, charDmg: 21, radius: 36, crater: 4, freeze: 1 },
  },
  {
    id: 'gale', name: 'Zephyr', title: 'Gale Djinn', rarity: 'epic', role: 'Support',
    desc: 'A gust that does little damage but shoves the whole enemy castle. Push it into a crater.',
    shot: { kind: 'gust', count: 1, spread: 0, speed: 1600, gravity: 0.7, wind: 1.5, preview: 0.36, dmg: 19, charDmg: 19, radius: 120, crater: 0, shove: 140 },
  },
  {
    id: 'starcaller', name: 'Mirela', title: 'Star Cat', rarity: 'epic', role: 'Siege',
    desc: 'A wishing star marks the spot, and four more come raining down on it. Good against roofs and tall keeps.',
    shot: { kind: 'starfall', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 20, charDmg: 17, radius: 40, crater: 10, bursts: 4 },
  },
  {
    id: 'drakekeeper', name: 'Kaz', title: 'Drake Whelp', rarity: 'legendary', role: 'Siege',
    desc: 'A drake egg that cracks at the top of its arc into three burning hatchlings.',
    shot: { kind: 'egg', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.7, preview: 0.34, dmg: 17, charDmg: 19, radius: 44, crater: 22, burn: 2 },
  },
  {
    id: 'stormcaller', name: 'Thora', title: 'Storm Unicorn', rarity: 'legendary', role: 'Siege',
    desc: 'A storm orb that calls lightning straight down through the top three floors.',
    shot: { kind: 'storm', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 50, charDmg: 38, radius: 32, crater: 14 },
  },
  {
    id: 'phoenix', name: 'Ember', title: 'Little Phoenix', rarity: 'legendary', role: 'Siege',
    desc: 'A firebird that flies flat and fast, clean through two rooms before it bursts, leaving everything alight.',
    shot: { kind: 'phoenix', count: 1, spread: 0, speed: 1650, gravity: 0.45, wind: 0.4, preview: 0.32, dmg: 50, charDmg: 35, radius: 46, crater: 10, pierce: 2, burn: 2 },
  },
];

const hero = (id, name, title, rarity, role, desc, shot, extra) => ({ id, name, title, rarity, role, desc, shot: { count: 1, spread: 0, ...shot }, ...extra });

HEROES.push(
  hero('joey', 'Joss', 'Boomerang Joey', 'common', 'Marksman',
    'A boomerang that swings back the way it came. Throw it past a keep and it returns to hit the back rooms.',
    { kind: 'boomerang', speed: 1500, gravity: 0.55, wind: 0.5, preview: 0.3, dmg: 79, charDmg: 70, radius: 42, crater: 16, returns: 640 }, { starter: true }),
  hero('bunny', 'Clover', 'Bomb Bunny', 'common', 'Siege',
    'A carrot bomb that goes off, hops on, and goes off again. Three bangs if it stays out of the walls.',
    { kind: 'hopper', speed: 1380, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 43, charDmg: 37, radius: 50, crater: 18, hops: 2, lands: 2 }, { starter: true }),
  hero('raccoon', 'Bandit', 'Firework Raccoon', 'common', 'Siege',
    'A firework that flies dead straight until the fuse burns out, then drops hard with a big bang.',
    { kind: 'rocket', speed: 1000, gravity: 1.5, wind: 0.3, preview: 0.36, dmg: 55, charDmg: 41, radius: 60, crater: 34, fuel: 0.5 }, { starter: true }),
  hero('puffer', 'Bloop', 'Pufferfish', 'rare', 'Trickster',
    'Drifts slowly on the wind, then bursts, flinging spikes all round into gaps and at anyone showing.',
    { kind: 'puffer', speed: 1100, gravity: 0.45, wind: 1.8, preview: 0.36, dmg: 38, charDmg: 29, radius: 46, crater: 10, bursts: 8, lands: 2.5 }),
  hero('squirrel', 'Nutmeg', 'Acorn Squirrel', 'rare', 'Siege',
    'Sticks a ticking acorn to whatever it hits. It goes off, very hard, when your next turn begins.',
    { kind: 'acorn', speed: 1450, gravity: 1.05, wind: 0.6, preview: 0.32, dmg: 44, charDmg: 33, radius: 72, crater: 30 }),
  hero('crab', 'Pinch', 'Anchor Crab', 'rare', 'Support',
    'Hooks a keep and hauls it towards you. Drag it into a crater, the water or a bad spot.',
    { kind: 'anchor', speed: 1500, gravity: 1.1, wind: 0.4, preview: 0.32, dmg: 47, charDmg: 34, radius: 42, crater: 8, haul: 130 }),
  hero('bat', 'Vesper', 'Vampire Bat', 'rare', 'Marksman',
    'Three bats that swerve at anyone they can see, and bring half the harm home as healing.',
    { kind: 'bats', count: 3, spread: 4, speed: 1550, gravity: 0.8, wind: 0.9, preview: 0.34, dmg: 21, charDmg: 27, radius: 26, crater: 6, drain: 0.5 }),
  hero('worm', 'Dusty', 'Sandworm', 'rare', 'Trickster',
    'Lands, burrows on underground and comes up beneath the next keep, right at its foundations.',
    { kind: 'worm', speed: 1350, gravity: 1.1, wind: 0.4, preview: 0.3, dmg: 66, charDmg: 43, radius: 58, crater: 14, tunnel: 480 }),
  hero('ghost', 'Wisp', 'Little Ghost', 'epic', 'Marksman',
    'Drifts straight through walls until it finds someone hiding. Little harm to stone, plenty to heroes.',
    { kind: 'phantom', speed: 1450, gravity: 0.35, wind: 0.6, preview: 0.34, dmg: 45, charDmg: 90, radius: 30, crater: 0 }),
  hero('eel', 'Zizi', 'Spark Eel', 'epic', 'Marksman',
    'Strikes, then arcs on to three more rooms or heroes close by.',
    { kind: 'chain', speed: 1600, gravity: 0.8, wind: 0.5, preview: 0.34, dmg: 38, charDmg: 33, radius: 34, crater: 8, bursts: 3, lands: 3 }),
  hero('turtle', 'Shelby', 'Shield Turtle', 'epic', 'Support',
    'Land a bubble on your own keep and it soaks up harm for three turns. On the enemy it simply bursts.',
    { kind: 'bubble', speed: 1450, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 46, charDmg: 34, radius: 56, crater: 16, shield: 60 }),
  hero('beaver', 'Timber', 'Buzzsaw Beaver', 'epic', 'Siege',
    'A saw blade that rolls along the ground, grips the wall and climbs it, cutting each room on the way up.',
    { kind: 'saw', speed: 1400, gravity: 1.1, wind: 0.3, preview: 0.3, dmg: 54, charDmg: 40, radius: 30, crater: 4, lands: 2.5 }),
  hero('myconid', 'Morel', 'Mushroom Witch', 'epic', 'Trickster',
    'Leaves a cloud of spores that keeps gnawing at whoever stays in it. Drive out, or suffer.',
    { kind: 'spore', speed: 1400, gravity: 0.95, wind: 0.8, preview: 0.32, dmg: 19, charDmg: 21, radius: 80, crater: 0, linger: 3, lands: 2.5 }),
  hero('stargazer', 'Oona', 'Comet Owl', 'legendary', 'Siege',
    'A little flare marks the place, then meteors pour down on everything either side of it.',
    { kind: 'comet', speed: 1500, gravity: 1.0, wind: 0.5, preview: 0.32, dmg: 19, charDmg: 15, radius: 48, crater: 22, bursts: 6, burn: 1, lands: 3 }),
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
  cannoneer: ['walls', 'Iron ball'],
  joey: ['walls', 'Returns'],
  bunny: ['walls', 'Hops'],
  raccoon: ['walls', 'Rocket'],
  bombardier: ['walls', 'Bounces', 'Big crater'],
  tinker: ['walls', 'Digs'],
  penguin: ['walls', 'Rolls'],
  squirrel: ['walls', 'Delayed'],
  worm: ['walls', 'Burrows'],
  pyromancer: ['walls', 'Burns', '3 shots'],
  starcaller: ['walls', 'From above'],
  beaver: ['walls', 'Climbs'],
  drakekeeper: ['walls', 'Burns', 'Splits'],
  stormcaller: ['walls', 'Lightning'],
  phoenix: ['walls', 'Burns', 'Pierces'],
  stargazer: ['walls', 'From above', 'Burns'],
  voidjelly: ['walls', 'Pulls keeps'],
  bowyer: ['hunter', '5 shots', 'Wind rider'],
  fox: ['hunter', 'Flat shot'],
  sharpshooter: ['hunter', 'Beam'],
  beekeeper: ['hunter', 'Swarm'],
  puffer: ['hunter', 'Splits'],
  bat: ['hunter', 'Heals self'],
  ghost: ['hunter', 'Through walls'],
  eel: ['hunter', 'Chains'],
  mason: ['healer', 'Repairs', 'Ramparts'],
  druid: ['healer', 'Heals', 'Roots'],
  turtle: ['healer', 'Shields'],
  alchemist: ['control', 'Acid', '2 shots'],
  frostweaver: ['control', 'Freezes', 'Stuns'],
  gale: ['control', 'Pushes keeps'],
  crab: ['control', 'Pulls keeps'],
  myconid: ['control', 'Spore cloud'],
};
for (const def of HEROES) [def.kind, ...def.tags] = TAGS[def.id];

// Shown from common to legendary, whatever order they were added in.
const ORDER = Object.keys(RARITIES);
HEROES.sort((a, b) => ORDER.indexOf(a.rarity) - ORDER.indexOf(b.rarity));

export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const MAX_HERO_LEVEL = 15;
// Cards needed to go from level n to n+1 (index n-1).
export const CARDS_PER_LEVEL = [2, 4, 8, 12, 18, 24, 32, 42, 55, 70, 90, 115, 145, 180];

export const heroPower = (level) => 1 + 0.09 * (level - 1);
export const heroToughness = (level) => 1 + 0.07 * (level - 1);
