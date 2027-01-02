// The heroes, a troupe of fantasy creatures. `shot` describes what one fires:
//   count    projectiles per shot      spread   degrees between them
//   speed    launch speed at full power        gravity  arc multiplier (higher = more arch)
//   wind     how strongly wind pushes it       preview  seconds of flight shown while aiming
//   dmg      damage to castle rooms            charDmg  damage to heroes
//   radius   blast radius                      crater   terrain dug on impact
//   bursts   how much more it does after landing (bees, spikes, meteors, ants, crackers...)
//   lands    how many full hits a good shot counts for (the computer's rough reckoning)
//
// Every hero's shot has a signature, in how it flies or in what it does afterwards:
//   stream   seconds between shots that follow one path  loop   radius of the loops it flies
//   plunge   drops straight down from the top of its arc
//   skips    times it glances off the ground
//   bullseye extra share of damage on a dead hit        drip   floors the acid eats down afterwards
//   wildfire its fires climb a room                     reborn the share of a second strike
// What a shot turns into once it arrives is its second act: see core/acts.js.
export const RARITIES = {
  common: { name: 'Common', color: '#b9c2cc', unlockCards: 0, dropWeight: 10 },
  rare: { name: 'Rare', color: '#4ea8ff', unlockCards: 5, dropWeight: 5 },
  epic: { name: 'Epic', color: '#c26bff', unlockCards: 9, dropWeight: 2 },
  legendary: { name: 'Legendary', color: '#ffb52e', unlockCards: 14, dropWeight: 0.7 },
};

export const HEROES = [
  {
    id: 'cannoneer', name: 'Brom', title: 'Ogre Cannoneer', rarity: 'common', starter: true, role: 'Siege',
    desc: 'A wrecking ball of iron. It crashes into a room and goes on down, smashing through the two floors under it.',
    shot: { kind: 'ball', count: 1, spread: 0, speed: 1520, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 38, charDmg: 30, radius: 54, crater: 38 },
  },
  {
    id: 'bowyer', name: 'Wren', title: 'Pixie', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'Five motes of pixie dust that ride the wind and slip through gaps. What they touch is lit with faerie fire, and takes a third more harm on your next turn.',
    shot: { kind: 'pixie', count: 5, spread: 2.4, speed: 1650, gravity: 0.75, wind: 1.4, preview: 0.36, dmg: 18, charDmg: 22, radius: 18, crater: 9, lights: 1 },
  },
  {
    id: 'fox', name: 'Sorrel', title: 'Fox Archer', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'One quick arrow that flies nearly flat and hits harder the farther it has come. A dead hit on a hero is a bullseye.',
    shot: { kind: 'arrow', count: 1, spread: 0, speed: 1750, gravity: 0.45, wind: 0.35, preview: 0.3, dmg: 52, charDmg: 56, radius: 48, crater: 5, bullseye: 0.8 },
  },
  {
    id: 'mason', name: 'Mortimer', title: 'Gnome Mason', rarity: 'epic', role: 'Support',
    desc: 'A heavy dollop of wet cement. On your own keep it repairs, and the room it lands on sets a whole material stronger. Just ahead of your wheels it makes a rampart.',
    shot: { kind: 'mortar', count: 1, spread: 0, speed: 2900, gravity: 1.4, wind: 0.6, preview: 0.32, dmg: 72, charDmg: 54, radius: 52, crater: 30, repair: 95, mound: 80, drag: 0.9, harden: 2 },
  },
  {
    id: 'sharpshooter', name: 'Sela', title: 'Caped Marksman', rarity: 'rare', role: 'Marksman',
    desc: 'One unbroken beam from the eyes, dead straight. It burns through the first room and on into the one behind, and whoever stands in its way stops it. Out-level a wall and it cuts clean through.',
    shot: { kind: 'beam', count: 1, spread: 0, speed: 2500, gravity: 0, wind: 0, preview: 0.2, dmg: 60, charDmg: 52, radius: 24, crater: 13 },
  },
  {
    id: 'bombardier', name: 'Pippa', title: 'Goblin Bombardier', rarity: 'rare', role: 'Siege',
    desc: 'A powder keg with a lit fuse. It bounces off walls, roofs and hills, sizzles, and then goes up in one huge bang.',
    shot: { kind: 'keg', count: 1, spread: 0, speed: 1500, gravity: 1.25, wind: 0.55, preview: 0.3, dmg: 50, charDmg: 46, radius: 92, crater: 56 },
  },
  {
    id: 'tinker', name: 'Tock', title: 'Mole Tinker', rarity: 'rare', role: 'Trickster',
    desc: 'A drill that bores into a keep the way it was flying and blows up deep inside. In the ground it digs the footing from under their wheels.',
    shot: { kind: 'drill', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 42, charDmg: 30, radius: 46, crater: 0, pitWidth: 80, pitDepth: 130 },
  },
  {
    id: 'alchemist', name: 'Hemlock', title: 'Toad Alchemist', rarity: 'rare', role: 'Trickster',
    desc: 'A flask of acid that splashes into the rooms either side. Corroded rooms take 60% more damage, and it goes on eating downwards.',
    shot: { kind: 'acid', count: 1, spread: 0, speed: 1500, gravity: 1.05, wind: 0.8, preview: 0.32, dmg: 35, charDmg: 35, radius: 52, crater: 10, corrode: 3, drip: 2, lands: 2 },
  },
  {
    id: 'druid', name: 'Ivy', title: 'Sapling Druid', rarity: 'rare', role: 'Support',
    desc: 'A thorn that grows from one wall to the other, then bursts from both ends inwards. Near your own castle it heals every hero instead.',
    shot: { kind: 'bloom', count: 1, spread: 0, speed: 1500, gravity: 0.9, wind: 0.9, preview: 0.36, dmg: 30, charDmg: 24, radius: 60, crater: 0, heal: 52, root: 2, bursts: 4, lands: 4 },
  },
  {
    id: 'penguin', name: 'Pim', title: 'Snowball Penguin', rarity: 'rare', role: 'Siege',
    desc: 'A snowball that rolls and grows. When it strikes the foot of a keep it throws the whole thing into the air: every ground-floor room and every hero takes the landing.',
    shot: { kind: 'roller', count: 1, spread: 0, speed: 1350, gravity: 1.2, wind: 0.2, preview: 0.3, dmg: 38, charDmg: 22, radius: 46, crater: 9, knock: 8 },
  },
  {
    id: 'beekeeper', name: 'Bodil', title: 'Bear Beekeeper', rarity: 'rare', role: 'Marksman',
    desc: 'A hive that bursts into six bees. They buzz after enemy heroes and squeeze through any gap in the walls.',
    shot: { kind: 'hive', count: 1, spread: 0, speed: 1520, gravity: 1.0, wind: 0.7, preview: 0.32, dmg: 11, charDmg: 11, radius: 40, crater: 8, bursts: 6 },
  },
  {
    id: 'pyromancer', name: 'Ignatius', title: 'Imp Pyromancer', rarity: 'epic', role: 'Siege',
    desc: 'Three fireballs that twine round one another. Their fires climb, and if all three strike the same room it flashes over, setting the rooms around it ablaze.',
    shot: { kind: 'fire', count: 3, spread: 0, speed: 1600, gravity: 0.75, wind: 1.0, preview: 0.34, dmg: 14, charDmg: 13, radius: 40, crater: 10, burn: 1, wildfire: 1, braid: 30, flash: 1 },
  },
  {
    id: 'frostweaver', name: 'Yrsa', title: 'Yeti Frostweaver', rarity: 'epic', role: 'Trickster',
    desc: 'Three ice lances that skip off the ground. They freeze wheels, stun heroes, and leave rooms brittle, so that the next hit breaks more.',
    shot: { kind: 'frost', count: 3, spread: 2.6, speed: 1800, gravity: 0.4, wind: 0.3, preview: 0.3, dmg: 17, charDmg: 15, radius: 36, crater: 4, freeze: 1, skips: 1 },
  },
  {
    id: 'gale', name: 'Zephyr', title: 'Gale Djinn', rarity: 'epic', role: 'Support',
    desc: 'A whirlwind that loops its way over, then walks the length of their keep tearing the top room off every tower, and shoves it.',
    shot: { kind: 'gust', count: 1, spread: 0, speed: 1600, gravity: 0.7, wind: 1.5, preview: 0.42, dmg: 30, charDmg: 24, radius: 120, crater: 0, shove: 140, loop: 66, lands: 3 },
  },
  {
    id: 'starcaller', name: 'Mirela', title: 'Star Cat', rarity: 'epic', role: 'Siege',
    desc: 'A star that stops in mid air, crouches, and pounces on the nearest hero it can see, or else the nearest room. Then it bats about from room to room.',
    shot: { kind: 'pinball', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 25, charDmg: 20, radius: 30, crater: 8, bursts: 5, lands: 4, pounce: 1 },
  },
  {
    id: 'drakekeeper', name: 'Kaz', title: 'Drake Whelp', rarity: 'legendary', role: 'Siege',
    desc: 'An egg that cracks at the top of its arc. The hatchling flies on and rains fire along their roof, melting the walls it scorches down a material.',
    shot: { kind: 'egg', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.7, preview: 0.34, dmg: 12, charDmg: 10, radius: 34, crater: 10, burn: 1, bursts: 3, melt: 1 },
  },
  {
    id: 'stormcaller', name: 'Thora', title: 'Storm Unicorn', rarity: 'legendary', role: 'Siege',
    desc: 'A storm orb that zigzags over and calls lightning down through three floors. Its thundercloud stays, and strikes their tallest tower on your next turn.',
    shot: { kind: 'storm', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 32, charDmg: 24, radius: 32, crater: 14, zigzag: 24, cloud: 0.55 },
  },
  {
    id: 'phoenix', name: 'Ember', title: 'Little Phoenix', rarity: 'legendary', role: 'Siege',
    desc: 'A firebird that flies through two rooms, bursts, rises and strikes again. The first blow that would fell Ember only leaves it rising from its own ashes.',
    shot: { kind: 'phoenix', count: 1, spread: 0, speed: 1650, gravity: 0.45, wind: 0.4, preview: 0.32, dmg: 35, charDmg: 24, radius: 44, crater: 8, pierce: 2, burn: 1, reborn: 0.6, lands: 2 },
  },
];

const hero = (id, name, title, rarity, role, desc, shot, extra) => ({ id, name, title, rarity, role, desc, shot: { count: 1, spread: 0, ...shot }, ...extra });

HEROES.push(
  hero('joey', 'Joss', 'Boomerang Joey', 'common', 'Marksman',
    'A bladed boomerang that saws clean through every room in its way, turns, and saws through them again.',
    { kind: 'boomerang', speed: 1500, gravity: 0.55, wind: 0.5, preview: 0.3, dmg: 38, charDmg: 37, radius: 40, crater: 12, returns: 640 }, { starter: true }),
  hero('bunny', 'Clover', 'Bomb Bunny', 'common', 'Siege',
    'A carrot bomb that goes off, springs up and comes down again. Three bangs, marching across their roofs.',
    { kind: 'hopper', speed: 1380, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 26, charDmg: 23, radius: 48, crater: 16, hops: 2, lands: 2.5 }, { starter: true }),
  hero('raccoon', 'Bandit', 'Firework Raccoon', 'common', 'Siege',
    'A firework that flies dead straight, drops hard and throws off hopping crackers. Every part that hurts their keep picks their pocket of Royal Fury for you.',
    { kind: 'rocket', speed: 1000, gravity: 1.5, wind: 0.3, preview: 0.36, dmg: 30, charDmg: 24, radius: 56, crater: 30, fuel: 0.5, bursts: 6, lands: 2.5, steal: 8 }, { starter: true }),
  hero('puffer', 'Bloop', 'Pufferfish', 'rare', 'Trickster',
    'Drifts on the wind. Click, or press Space, and it puffs up, drops and bursts into spikes. Whoever it poisons does only half as much on their next turn.',
    { kind: 'puffer', speed: 1100, gravity: 0.45, wind: 1.8, preview: 0.36, dmg: 36, charDmg: 28, radius: 46, crater: 10, bursts: 8, lands: 2.5, puffs: 1, venom: 1 }),
  hero('squirrel', 'Nutmeg', 'Acorn Squirrel', 'rare', 'Siege',
    'One acorn that comes apart into three at the top of its arc. Each sticks where it lands and ticks, and all of them go off when your next turn begins.',
    { kind: 'acorn', speed: 1450, gravity: 1.05, wind: 0.6, preview: 0.32, dmg: 27, charDmg: 20, radius: 50, crater: 16, split: 3 }),
  hero('crab', 'Pinch', 'Anchor Crab', 'rare', 'Support',
    'Soars up, stops dead and drops through the roof. Then it is reeled back up, tearing through the floors above, and hauls the keep towards you.',
    { kind: 'anchor', speed: 1500, gravity: 1.1, wind: 0.4, preview: 0.32, dmg: 60, charDmg: 45, radius: 40, crater: 14, haul: 130, plunge: 1, pierce: 1, reel: 0.45 }),
  hero('bat', 'Vesper', 'Vampire Bat', 'rare', 'Marksman',
    'Three bats that swerve at anyone they can see, cling on and bite, and bring half the harm home as healing.',
    { kind: 'bats', count: 3, spread: 4, speed: 1550, gravity: 0.8, wind: 0.9, preview: 0.34, dmg: 19, charDmg: 17, radius: 26, crater: 6, drain: 0.5 }),
  hero('worm', 'Dusty', 'Sandworm', 'rare', 'Trickster',
    'Lands, burrows on underground and comes up beneath their keep, straight up through the floors.',
    { kind: 'worm', speed: 1350, gravity: 1.1, wind: 0.4, preview: 0.3, dmg: 62, charDmg: 41, radius: 58, crater: 14, tunnel: 480 }),
  hero('porcupine', 'Quill', 'Porcupine', 'rare', 'Marksman',
    'Seven quills flicked down the very same path, and after them one great barbed quill that drives on through the walls the others opened.',
    { kind: 'quill', count: 8, stream: 0.065, speed: 1650, gravity: 0.75, wind: 1.0, preview: 0.36, dmg: 10, charDmg: 12, radius: 18, crater: 9, barb: 1.6 }),
  hero('ghost', 'Wisp', 'Little Ghost', 'epic', 'Marksman',
    'Blinks in and out, drifting through walls until it finds someone hiding. Little harm to stone, plenty to heroes, and those nearby flee to the most broken room.',
    { kind: 'phantom', speed: 1250, gravity: 0.35, wind: 0.6, preview: 0.34, dmg: 47, charDmg: 96, radius: 30, crater: 0, blink: 0.1, fright: 1 }),
  hero('eel', 'Zizi', 'Spark Eel', 'epic', 'Marksman',
    'Wriggles over, strikes, and then jumps on to three more rooms or heroes close by, each jump hitting harder than the last.',
    { kind: 'chain', speed: 1600, gravity: 0.8, wind: 0.5, preview: 0.34, dmg: 33, charDmg: 29, radius: 34, crater: 8, bursts: 3, lands: 3, weave: 24, ramp: 0.22 }),
  hero('turtle', 'Shelby', 'Shield Turtle', 'epic', 'Support',
    'A bubble that shields your keep for three turns if you land it there. On the enemy it bursts, then floats home and shields you all the same, a little less.',
    { kind: 'bubble', speed: 2200, gravity: 0.75, wind: 0.6, preview: 0.32, dmg: 46, charDmg: 34, radius: 56, crater: 16, shield: 65, drag: 0.8, home: 0.7 }),
  hero('beaver', 'Timber', 'Buzzsaw Beaver', 'epic', 'Siege',
    'A saw blade that grips their wall and climbs it, cutting three rooms. Short of rooms, it hops over and saws down the next tower.',
    { kind: 'saw', speed: 1400, gravity: 1.1, wind: 0.3, preview: 0.3, dmg: 50, charDmg: 36, radius: 30, crater: 4, lands: 2.5 }),
  hero('myconid', 'Morel', 'Mushroom Witch', 'epic', 'Trickster',
    'A puffball that drifts down like a leaf. Toadstools take root where it lands, bite on their turn and creep into one more room. Repairs clear them.',
    { kind: 'spore', speed: 1400, gravity: 0.95, wind: 0.8, preview: 0.32, dmg: 13, charDmg: 13, radius: 80, crater: 0, lands: 2.5, leaf: 34, fungus: 3 }),
  hero('stargazer', 'Oona', 'Comet Owl', 'legendary', 'Siege',
    'A comet that glides like an owl and then stoops. Meteors pour down around the flare, and a last one goes for the nearest hero, straight through the roof.',
    { kind: 'comet', speed: 1620, gravity: 1.0, wind: 0.5, preview: 0.32, dmg: 11, charDmg: 9, radius: 48, crater: 22, bursts: 6, burn: 1, lands: 3, stoop: 1, seeker: 260 }),
  hero('voidjelly', 'Nox', 'Void Jelly', 'legendary', 'Siege',
    'Pulses its way over and swallows their shields and guards first. Then it opens a hole in the sky that grinds, collapses and drags the keep in.',
    { kind: 'vortex', speed: 1350, gravity: 0.7, wind: 0.4, preview: 0.34, dmg: 5, charDmg: 4, radius: 70, crater: 0, bursts: 4, lands: 6, pulse: 40, swallow: 1 }),
  hero('otter', 'Marlo', 'Otter Captain', 'epic', 'Siege',
    'Throws a ship in a bottle. Where it breaks, a ghostly galleon rises and fires three cannons straight down through the floors.',
    { kind: 'bottle', speed: 1450, gravity: 1.05, wind: 0.6, preview: 0.32, dmg: 21, charDmg: 15, radius: 40, crater: 12, bursts: 3, lands: 4 }),
  hero('anteater', 'Tansy', 'Ant Shepherd', 'epic', 'Siege',
    'Smashes a jar of fire ants on their keep. Five of them scurry to spots of their own, joins between rooms and all, and go off one after another.',
    { kind: 'jar', speed: 1420, gravity: 1.05, wind: 0.6, preview: 0.32, dmg: 18, charDmg: 13, radius: 36, crater: 8, bursts: 5, lands: 4 }),
  hero('firefly', 'Glim', 'Lamplighter', 'epic', 'Marksman',
    'Sends a lantern to sweep their keep from wall to wall. Click, or press Space, and it burns a beam straight down. A throw that falls far short just bursts.',
    { kind: 'lantern', speed: 1450, gravity: 0.9, wind: 0.3, preview: 0.3, dmg: 44, charDmg: 40, radius: 24, crater: 14 }),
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
  joey: ['walls', 'Slices', 'Returns'],
  bunny: ['walls', 'Hops', '3 bangs'],
  raccoon: ['walls', 'Rocket', 'Steals fury'],
  bombardier: ['walls', 'Fuse', 'Bounces'],
  tinker: ['walls', 'Bores in', 'Digs'],
  penguin: ['walls', 'Rolls', 'Jolts all'],
  squirrel: ['walls', 'Splits', 'Delayed'],
  worm: ['walls', 'Burrows', 'From below'],
  pyromancer: ['walls', 'Wildfire', 'Flashover'],
  starcaller: ['walls', 'Pounces', 'Pinball'],
  beaver: ['walls', 'Climbs'],
  drakekeeper: ['walls', 'Strafes', 'Melts'],
  stormcaller: ['walls', 'Lightning', 'Lingers'],
  phoenix: ['walls', 'Reborn', 'Pierces'],
  stargazer: ['walls', 'From above', 'Seeks'],
  voidjelly: ['walls', 'Eats shields', 'Pulls keeps'],
  otter: ['walls', 'From above', '3 cannons'],
  anteater: ['walls', 'Scatters', '5 blasts'],
  firefly: ['walls', 'Timed', 'Beam'],
  bowyer: ['hunter', '5 shots', 'Marks'],
  porcupine: ['hunter', 'Stream', 'Barbed'],
  fox: ['hunter', 'Longshot', 'Bullseye'],
  sharpshooter: ['hunter', 'Beam'],
  beekeeper: ['hunter', 'Swarm'],
  puffer: ['hunter', 'Timed', 'Poisons'],
  bat: ['hunter', 'Bites', 'Heals self'],
  ghost: ['hunter', 'Through walls', 'Frightens'],
  eel: ['hunter', 'Chains'],
  mason: ['healer', 'Repairs', 'Builds up'],
  druid: ['healer', 'Thorns', 'Heals'],
  turtle: ['healer', 'Shields', 'Floats home'],
  alchemist: ['control', 'Acid', 'Drips down'],
  frostweaver: ['control', 'Freezes', 'Brittle'],
  gale: ['control', 'Rips roofs', 'Pushes keeps'],
  crab: ['control', 'Plunges', 'Pulls keeps'],
  myconid: ['control', 'Spreads', 'Drifts'],
};
for (const def of HEROES) [def.kind, ...def.tags] = TAGS[def.id];

// The reason to bring each one, in a line: what they can do that the others cannot.
const PICKS = {
  cannoneer: 'Punch a shaft straight down: hit high on a tower and the floors under it go too.',
  bowyer: 'Light up a weak spot, then send your heaviest hitter after it.',
  fox: 'Snipe from far away. The longer the flight, the harder it lands.',
  joey: 'Cut a whole floor at once, twice over.',
  bunny: 'Chew up the roofs: one throw, three bangs in a row.',
  raccoon: 'Rob them of their Royal Fury while you clear what stands high.',
  mason: 'Patch your own keep and build it stronger than it started.',
  sharpshooter: 'Hit exactly what you point at, and cut clean through weak walls.',
  bombardier: 'Bank it off a wall or a hill to reach where no straight shot can.',
  tinker: 'Reach their back rooms through the front, or drop their keep into a pit.',
  alchemist: 'Soften a whole floor: everything you throw after it hurts far more.',
  druid: 'Take out a whole floor from both ends, or mend your own crew.',
  penguin: 'Shake everyone inside at once, however deep they hide.',
  beekeeper: 'Sting the heroes who think a wall will save them.',
  puffer: 'Drop it exactly where you want it, and blunt their best hero.',
  squirrel: 'Plant three blasts across their keep that they can only wait for.',
  crab: 'Drive a shaft through one tower and drag their keep into range.',
  bat: 'Heal your own heroes while you bite theirs.',
  worm: 'Come from underneath, where there is no wall to stop you.',
  porcupine: 'Open a hole with the small ones and let the great one through it.',
  pyromancer: 'Pile all three into one room and watch the whole place go up.',
  frostweaver: 'Set up the kill: frozen rooms break more easily next time.',
  gale: 'Take every roof off, and push them where you want them.',
  starcaller: 'Catch a hero who is showing, even from a clumsy angle.',
  ghost: 'Hunt a hero deep inside, and scare the rest out into the open.',
  eel: 'Punish a crowded keep: every jump hits harder.',
  turtle: 'Shield yourself and still throw at them.',
  beaver: 'Climb a tower from the ground, then down the next if it is short.',
  myconid: 'Plant a rot they must repair, or watch it spread.',
  drakekeeper: 'Strip the armour off a whole roof line.',
  stormcaller: 'One throw, two strikes.',
  phoenix: 'Strike the same place twice, and survive the first killing blow.',
  stargazer: 'Shower a wide keep, and pick off whoever stands near.',
  voidjelly: 'Tear their defences down before you grind them.',
  otter: 'Bring down a wide stretch from above, three columns at once.',
  anteater: 'Scatter holes all over, wherever you hit the keep.',
  firefly: 'Choose your column to the moment, and burn it from roof to ground.',
};
for (const def of HEROES) def.pick = PICKS[def.id];

// What one good shot does at level 3, to walls and to heroes, with everything it sets going:
// fire, acid, bounces and the rest. Measured by `node tests/balance.mjs`; run it after
// changing any shot and copy its last line here.
const RATING = {
  cannoneer: [123, 35], bowyer: [130, 23], fox: [113, 44], joey: [162, 32], bunny: [183, 18],
  raccoon: [116, 10], sharpshooter: [274, 46], bombardier: [71, 16], tinker: [154, 34], alchemist: [160, 34],
  druid: [123, 49], penguin: [102, 31], beekeeper: [74, 7], puffer: [155, 14], squirrel: [160, 37],
  crab: [153, 23], bat: [80, 14], worm: [132, 50], mason: [147, 44], pyromancer: [198, 14],
  frostweaver: [96, 12], gale: [132, 19], starcaller: [141, 50], ghost: [68, 84], eel: [89, 37],
  turtle: [100, 18], beaver: [141, 50], myconid: [108, 56], drakekeeper: [165, 1], stormcaller: [146, 61],
  phoenix: [193, 17], stargazer: [148, 20], voidjelly: [148, 16], porcupine: [155, 43],
  otter: [170, 21], anteater: [121, 22], firefly: [121, 61],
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
