// Looks only; nothing here changes a battle. Most are season pass exclusives.
export const PAINTS = [
  { id: 'classic', name: 'Crimson Roofs', roof: '#d2503c', roofDark: '#9c3126', trim: '#f2c14e' },
  { id: 'azure', name: 'Azure Roofs', roof: '#3f7fd6', roofDark: '#2a569b', trim: '#e9eef7' },
  { id: 'emerald', name: 'Emerald Roofs', roof: '#2fa36b', roofDark: '#1f714b', trim: '#f4e3a1' },
  { id: 'frostwake', name: 'Frostwake Crystal', roof: '#8fd6f0', roofDark: '#4f9cc4', trim: '#ffffff', season: true },
  { id: 'emberforge', name: 'Emberforge Obsidian', roof: '#3a2a36', roofDark: '#1d141c', trim: '#ff7a2f', season: true },
  { id: 'bloomtide', name: 'Bloomtide Blossom', roof: '#ee8fb4', roofDark: '#c25e86', trim: '#fff1a8', season: true },
  { id: 'sunfall', name: 'Sunfall Gold', roof: '#e9a826', roofDark: '#b0760f', trim: '#7a2f8f', season: true },
];
export const PAINT_BY_ID = Object.fromEntries(PAINTS.map((p) => [p.id, p]));

export const BANNERS = [
  { id: 'lion', name: 'Lion', color: '#c0392b', symbol: 'lion' },
  { id: 'star', name: 'North Star', color: '#2c5fb3', symbol: 'star' },
  { id: 'rose', name: 'Briar Rose', color: '#2e8b57', symbol: 'rose' },
  { id: 'moon', name: 'Crescent', color: '#4b3a8f', symbol: 'moon', season: true },
  { id: 'drake', name: 'Drake', color: '#1f6f6a', symbol: 'drake', season: true },
  { id: 'crown', name: 'Golden Crown', color: '#8a5a12', symbol: 'crown', season: true },
  { id: 'bolt', name: 'Thunder', color: '#35406e', symbol: 'bolt', season: true },
];
export const BANNER_BY_ID = Object.fromEntries(BANNERS.map((b) => [b.id, b]));

export const SEASON_THEMES = [
  { name: 'Frostwake', paint: 'frostwake', banner: 'moon', title: 'Warden of Winter' },
  { name: 'Emberforge', paint: 'emberforge', banner: 'drake', title: 'Forgemaster' },
  { name: 'Bloomtide', paint: 'bloomtide', banner: 'crown', title: 'Blossom Monarch' },
  { name: 'Sunfall', paint: 'sunfall', banner: 'bolt', title: 'Keeper of the Sun' },
];
