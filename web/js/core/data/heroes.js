// The heroes, a troupe of fantasy creatures. `shot` describes what one fires:
//   count    projectiles per shot      spread   degrees between them
//   speed    launch speed at full power        gravity  arc multiplier (higher = more arch)
//   wind     how strongly wind pushes it       preview  seconds of flight shown while aiming
//   dmg      damage to castle rooms            charDmg  damage to heroes
//   radius   blast radius                      crater   terrain dug on impact
//   bursts   how many more pieces it breaks into on landing (bees, stars)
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
    shot: { kind: 'ball', count: 1, spread: 0, speed: 1520, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 68, charDmg: 52, radius: 60, crater: 38 },
  },
  {
    id: 'bowyer', name: 'Wren', title: 'Pixie', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'A spray of five motes of pixie dust. They drift on the wind and slip through gaps to whoever hides behind.',
    shot: { kind: 'pixie', count: 5, spread: 2.4, speed: 1650, gravity: 0.75, wind: 1.4, preview: 0.36, dmg: 15, charDmg: 18, radius: 18, crater: 9 },
  },
  {
    id: 'mason', name: 'Mortimer', title: 'Gnome Mason', rarity: 'common', starter: true, role: 'Support',
    desc: 'Lobs mortar. Drop it on your own keep to repair rooms, or just ahead of your wheels to throw up a rampart.',
    shot: { kind: 'mortar', count: 1, spread: 0, speed: 1480, gravity: 1.1, wind: 0.6, preview: 0.32, dmg: 30, charDmg: 22, radius: 52, crater: 30, repair: 55, mound: 80 },
  },
  {
    id: 'sharpshooter', name: 'Sela', title: 'Caped Marksman', rarity: 'rare', role: 'Marksman',
    desc: 'One unbroken beam from the eyes, dead straight. It bores into walls, and whoever stands in its way stops it. Out-level a wall and it cuts clean through.',
    shot: { kind: 'beam', count: 1, spread: 0, speed: 2500, gravity: 0, wind: 0, preview: 0.2, dmg: 60, charDmg: 52, radius: 24, crater: 13 },
  },
  {
    id: 'bombardier', name: 'Pippa', title: 'Goblin Bombardier', rarity: 'rare', role: 'Siege',
    desc: 'A bouncing powder keg with a huge blast and a huge crater. Ricochet it over walls and hills.',
    shot: { kind: 'bomb', count: 1, spread: 0, speed: 1580, gravity: 1.25, wind: 0.55, preview: 0.26, dmg: 46, charDmg: 48, radius: 80, crater: 56, bounces: 1 },
  },
  {
    id: 'tinker', name: 'Tock', title: 'Mole Tinker', rarity: 'rare', role: 'Trickster',
    desc: 'A drilling charge. Aim at the ground under enemy wheels and watch their castle drop.',
    shot: { kind: 'drill', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 52, charDmg: 30, radius: 42, crater: 0, pitWidth: 80, pitDepth: 130 },
  },
  {
    id: 'alchemist', name: 'Hemlock', title: 'Toad Alchemist', rarity: 'rare', role: 'Trickster',
    desc: 'Two flasks of bubbling acid. Corroded rooms take 60% more damage for three turns.',
    shot: { kind: 'acid', count: 2, spread: 5, speed: 1500, gravity: 1.05, wind: 0.8, preview: 0.32, dmg: 14, charDmg: 15, radius: 48, crater: 10, corrode: 3 },
  },
  {
    id: 'druid', name: 'Ivy', title: 'Sapling Druid', rarity: 'rare', role: 'Support',
    desc: 'Seed of renewal. Near your own castle it heals every hero; on the enemy it snares their wheels.',
    shot: { kind: 'bloom', count: 1, spread: 0, speed: 1500, gravity: 0.9, wind: 0.9, preview: 0.36, dmg: 26, charDmg: 24, radius: 60, crater: 0, heal: 32, root: 2 },
  },
  {
    id: 'penguin', name: 'Pim', title: 'Snowball Penguin', rarity: 'rare', role: 'Siege',
    desc: 'A snowball that lands and keeps rolling, growing as it goes. It hits keeps right at the foot, where the whole tower stands.',
    shot: { kind: 'roller', count: 1, spread: 0, speed: 1350, gravity: 1.2, wind: 0.2, preview: 0.3, dmg: 66, charDmg: 40, radius: 46, crater: 9 },
  },
  {
    id: 'beekeeper', name: 'Bodil', title: 'Bear Beekeeper', rarity: 'rare', role: 'Marksman',
    desc: 'A hive that bursts into six bees. They buzz after enemy heroes and squeeze through any gap in the walls.',
    shot: { kind: 'hive', count: 1, spread: 0, speed: 1520, gravity: 1.0, wind: 0.7, preview: 0.32, dmg: 13, charDmg: 14, radius: 40, crater: 8, bursts: 6 },
  },
  {
    id: 'pyromancer', name: 'Ignatius', title: 'Imp Pyromancer', rarity: 'epic', role: 'Siege',
    desc: 'Three gleeful fireballs that leave rooms and heroes burning for three turns.',
    shot: { kind: 'fire', count: 3, spread: 4.5, speed: 1600, gravity: 0.75, wind: 1.0, preview: 0.34, dmg: 17, charDmg: 16, radius: 44, crater: 10, burn: 3 },
  },
  {
    id: 'frostweaver', name: 'Yrsa', title: 'Yeti Frostweaver', rarity: 'epic', role: 'Trickster',
    desc: 'A fan of three icicles. Freezes enemy wheels and stuns the heroes it can reach for a turn.',
    shot: { kind: 'frost', count: 3, spread: 3.5, speed: 1720, gravity: 0.8, wind: 0.6, preview: 0.36, dmg: 17, charDmg: 15, radius: 36, crater: 4, freeze: 1 },
  },
  {
    id: 'gale', name: 'Zephyr', title: 'Gale Djinn', rarity: 'epic', role: 'Support',
    desc: 'A gust that does little damage but shoves the whole enemy castle. Push it into a crater.',
    shot: { kind: 'gust', count: 1, spread: 0, speed: 1600, gravity: 0.7, wind: 1.5, preview: 0.36, dmg: 18, charDmg: 18, radius: 120, crater: 0, shove: 140 },
  },
  {
    id: 'starcaller', name: 'Mirela', title: 'Star Cat', rarity: 'epic', role: 'Siege',
    desc: 'A wishing star marks the spot, and four more come raining down on it. Good against roofs and tall keeps.',
    shot: { kind: 'starfall', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 22, charDmg: 18, radius: 40, crater: 10, bursts: 4 },
  },
  {
    id: 'drakekeeper', name: 'Kaz', title: 'Drake Whelp', rarity: 'legendary', role: 'Siege',
    desc: 'A drake egg that cracks at the top of its arc into three burning hatchlings.',
    shot: { kind: 'egg', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.7, preview: 0.34, dmg: 19, charDmg: 21, radius: 44, crater: 22, burn: 2 },
  },
  {
    id: 'stormcaller', name: 'Thora', title: 'Storm Unicorn', rarity: 'legendary', role: 'Siege',
    desc: 'A storm orb that calls lightning straight down through the top three floors.',
    shot: { kind: 'storm', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 70, charDmg: 54, radius: 32, crater: 14 },
  },
  {
    id: 'phoenix', name: 'Ember', title: 'Little Phoenix', rarity: 'legendary', role: 'Siege',
    desc: 'A firebird that flies flat and fast, clean through two rooms before it bursts, leaving everything alight.',
    shot: { kind: 'phoenix', count: 1, spread: 0, speed: 1650, gravity: 0.45, wind: 0.4, preview: 0.32, dmg: 56, charDmg: 40, radius: 46, crater: 10, pierce: 2, burn: 2 },
  },
];

export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const MAX_HERO_LEVEL = 15;
// Cards needed to go from level n to n+1 (index n-1).
export const CARDS_PER_LEVEL = [2, 4, 8, 12, 18, 24, 32, 42, 55, 70, 90, 115, 145, 180];

export const heroPower = (level) => 1 + 0.09 * (level - 1);
export const heroToughness = (level) => 1 + 0.07 * (level - 1);
