// Rings that drift between the castles. A shot through one uses it up.
export const FIELD_R = 40;
/** Clouds are a little smaller than rings, so there is always a way round them. */
export const fieldRadius = (type) => (FIELDS[type].good ? FIELD_R : FIELD_R * 0.8);

export const FIELDS = {
  multiply2: { name: 'Twin Ring', label: 'x2', color: '#46d8ff', good: true, weight: 5, desc: 'The shot splits in two.' },
  multiply3: { name: 'Triad Ring', label: 'x3', color: '#7dffb0', good: true, weight: 1.2, desc: 'The shot splits in three.' },
  power: { name: 'Might Ring', label: '+50%', color: '#ffb52e', good: true, weight: 3, desc: '50% more damage.' },
  giant: { name: 'Giant Ring', label: 'BIG', color: '#ff7ad9', good: true, weight: 2, desc: 'Bigger shot, bigger blast.' },
  swift: { name: 'Swift Ring', label: '>>', color: '#f4f46a', good: true, weight: 2, desc: 'The shot speeds up.' },
  blaze: { name: 'Blaze Ring', label: 'FIRE', color: '#ff6a2e', good: true, weight: 2, desc: 'Sets rooms alight.' },
  weaken: { name: 'Hex Cloud', label: '-50%', color: '#8b6bb5', good: false, weight: 2.4, desc: 'Half damage.' },
  heavy: { name: 'Lead Cloud', label: 'HEAVY', color: '#6f7686', good: false, weight: 1.4, desc: 'The shot drops like a stone.' },
  jinx: { name: 'Jinx Wisp', label: '?!', color: '#b4ff3d', good: false, weight: 1.4, desc: 'Knocks the shot off course.' },
  mirror: { name: 'Mirror Shard', label: '<>', color: '#d8ecff', good: false, weight: 1, desc: 'Throws the shot back.' },
};
