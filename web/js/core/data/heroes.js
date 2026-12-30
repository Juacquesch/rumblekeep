// The thirteen heroes. `shot` describes what a hero fires:
//   speed    launch speed at full power        gravity  arc multiplier (higher = more arch)
//   wind     how strongly wind pushes it       preview  seconds of flight shown while aiming
//   dmg      damage to castle rooms            charDmg  damage to heroes
//   radius   blast radius                      crater   terrain dug on impact
export const RARITIES = {
  common: { name: 'Common', color: '#b9c2cc', unlockCards: 0, dropWeight: 10 },
  rare: { name: 'Rare', color: '#4ea8ff', unlockCards: 4, dropWeight: 5 },
  epic: { name: 'Epic', color: '#c26bff', unlockCards: 6, dropWeight: 2 },
  legendary: { name: 'Legendary', color: '#ffb52e', unlockCards: 8, dropWeight: 0.7 },
};

export const HEROES = [
  {
    id: 'cannoneer', name: 'Brom', title: 'Cannoneer', rarity: 'common', starter: true, role: 'Siege',
    desc: 'A heavy iron ball on a high arc. The most reliable way to open a wall.',
    look: { skin: '#e8b48a', cloth: '#b8462f', hat: 'helmet', weapon: 'cannon' },
    shot: { kind: 'ball', count: 1, spread: 0, speed: 1520, gravity: 1.15, wind: 0.5, preview: 0.3, dmg: 68, charDmg: 52, radius: 60, crater: 38 },
  },
  {
    id: 'bowyer', name: 'Wren', title: 'Bowyer', rarity: 'common', starter: true, role: 'Marksman',
    desc: 'Three arrows in a tight fan. They slip through broken walls to reach whoever hides behind.',
    look: { skin: '#f1c6a0', cloth: '#3f8f4f', hat: 'hood', weapon: 'bow' },
    shot: { kind: 'arrow', count: 3, spread: 3.2, speed: 1650, gravity: 0.85, wind: 1.2, preview: 0.36, dmg: 26, charDmg: 30, radius: 20, crater: 9 },
  },
  {
    id: 'mason', name: 'Mortimer', title: 'Mason', rarity: 'common', starter: true, role: 'Support',
    desc: 'Lobs mortar. Land it on your own castle to repair rooms, or on open ground to raise a mound that blocks wheels.',
    look: { skin: '#d9a178', cloth: '#8a7a5c', hat: 'cap', weapon: 'trowel' },
    shot: { kind: 'mortar', count: 1, spread: 0, speed: 1480, gravity: 1.1, wind: 0.6, preview: 0.32, dmg: 30, charDmg: 22, radius: 52, crater: 0, repair: 55, mound: 80 },
  },
  {
    id: 'sharpshooter', name: 'Sela', title: 'Sharpshooter', rarity: 'rare', role: 'Marksman',
    desc: 'A flat, fast bolt with a long aim line. It punches through one wall and hurts the hero behind it.',
    look: { skin: '#c98f66', cloth: '#2f4a7a', hat: 'feather', weapon: 'crossbow' },
    shot: { kind: 'bolt', count: 1, spread: 0, speed: 2250, gravity: 0.38, wind: 0.3, preview: 0.5, dmg: 52, charDmg: 94, radius: 14, crater: 6, pierce: 1 },
  },
  {
    id: 'bombardier', name: 'Pippa', title: 'Bombardier', rarity: 'rare', role: 'Siege',
    desc: 'A bouncing powder keg with a huge blast and a huge crater. Ricochet it over walls and hills.',
    look: { skin: '#f0c09a', cloth: '#d9772b', hat: 'goggles', weapon: 'bomb' },
    shot: { kind: 'bomb', count: 1, spread: 0, speed: 1580, gravity: 1.25, wind: 0.55, preview: 0.26, dmg: 38, charDmg: 40, radius: 80, crater: 56, bounces: 1 },
  },
  {
    id: 'tinker', name: 'Tock', title: 'Tinker', rarity: 'rare', role: 'Trickster',
    desc: 'A drilling charge. Aim at the ground under enemy wheels and watch their castle drop.',
    look: { skin: '#e0ad84', cloth: '#6b6f7d', hat: 'goggles', weapon: 'drill' },
    shot: { kind: 'drill', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.6, preview: 0.32, dmg: 52, charDmg: 30, radius: 42, crater: 0, pitWidth: 80, pitDepth: 130 },
  },
  {
    id: 'alchemist', name: 'Hemlock', title: 'Alchemist', rarity: 'rare', role: 'Trickster',
    desc: 'Acid flask. Corroded rooms take 60% more damage for three turns.',
    look: { skin: '#d7c2a8', cloth: '#5a7d2a', hat: 'mask', weapon: 'flask' },
    shot: { kind: 'acid', count: 1, spread: 0, speed: 1500, gravity: 1.05, wind: 0.8, preview: 0.32, dmg: 24, charDmg: 26, radius: 64, crater: 16, corrode: 3 },
  },
  {
    id: 'druid', name: 'Ivy', title: 'Druid', rarity: 'rare', role: 'Support',
    desc: 'Seed of renewal. Near your own castle it heals every hero; on the enemy it snares their wheels.',
    look: { skin: '#b9805a', cloth: '#2f7d68', hat: 'antlers', weapon: 'staff' },
    shot: { kind: 'bloom', count: 1, spread: 0, speed: 1500, gravity: 0.9, wind: 0.9, preview: 0.36, dmg: 26, charDmg: 24, radius: 60, crater: 0, heal: 32, root: 2 },
  },
  {
    id: 'pyromancer', name: 'Ignatius', title: 'Pyromancer', rarity: 'epic', role: 'Siege',
    desc: 'Fireball that leaves rooms and heroes burning for three turns.',
    look: { skin: '#c47f5a', cloth: '#a3242f', hat: 'wizard', weapon: 'staff' },
    shot: { kind: 'fire', count: 1, spread: 0, speed: 1600, gravity: 0.75, wind: 1.0, preview: 0.34, dmg: 34, charDmg: 32, radius: 66, crater: 20, burn: 3 },
  },
  {
    id: 'frostweaver', name: 'Yrsa', title: 'Frostweaver', rarity: 'epic', role: 'Trickster',
    desc: 'Ice shard. Freezes enemy wheels and stuns heroes it can reach for a turn.',
    look: { skin: '#f3d3bd', cloth: '#4f9fd6', hat: 'crown', weapon: 'shard' },
    shot: { kind: 'frost', count: 1, spread: 0, speed: 1720, gravity: 0.8, wind: 0.6, preview: 0.36, dmg: 40, charDmg: 34, radius: 58, crater: 10, freeze: 1 },
  },
  {
    id: 'gale', name: 'Zephyr', title: 'Gale Witch', rarity: 'epic', role: 'Support',
    desc: 'A gust that does little damage but shoves the whole enemy castle. Push it into a crater.',
    look: { skin: '#e9c1a5', cloth: '#7b63c9', hat: 'wizard', weapon: 'broom' },
    shot: { kind: 'gust', count: 1, spread: 0, speed: 1600, gravity: 0.7, wind: 1.5, preview: 0.36, dmg: 18, charDmg: 18, radius: 120, crater: 0, shove: 140 },
  },
  {
    id: 'drakekeeper', name: 'Kaz', title: 'Drake Keeper', rarity: 'legendary', role: 'Siege',
    desc: 'A drake egg that cracks at the top of its arc into three burning hatchlings.',
    look: { skin: '#a9714d', cloth: '#1f6f6a', hat: 'horns', weapon: 'egg' },
    shot: { kind: 'egg', count: 1, spread: 0, speed: 1500, gravity: 1.0, wind: 0.7, preview: 0.34, dmg: 19, charDmg: 21, radius: 44, crater: 22, burn: 2 },
  },
  {
    id: 'stormcaller', name: 'Thora', title: 'Stormcaller', rarity: 'legendary', role: 'Siege',
    desc: 'A storm orb that calls lightning straight down through the top three floors.',
    look: { skin: '#e6bb98', cloth: '#394a9e', hat: 'winged', weapon: 'hammer' },
    shot: { kind: 'storm', count: 1, spread: 0, speed: 1560, gravity: 0.95, wind: 0.5, preview: 0.34, dmg: 70, charDmg: 54, radius: 32, crater: 14 },
  },
];

export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const MAX_HERO_LEVEL = 15;
// Cards needed to go from level n to n+1 (index n-1).
export const CARDS_PER_LEVEL = [2, 4, 8, 12, 18, 24, 32, 42, 55, 70, 90, 115, 145, 180];

export const heroPower = (level) => 1 + 0.09 * (level - 1);
export const heroToughness = (level) => 1 + 0.07 * (level - 1);
