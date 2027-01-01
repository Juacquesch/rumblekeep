// Rings that drift between the castles. A shot through one uses it up, and takes on
// every ring it flies through. One marked `all` blesses the whole throw: every shot of
// it, whichever one went through.
export const FIELD_R = 40;
/** Clouds are a little smaller than rings, so there is always a way round them. */
export const fieldRadius = (type) => (FIELDS[type].good ? FIELD_R : FIELD_R * 0.8);

export const FIELDS = {
  multiply2: { name: 'Twin Ring', label: 'x2', color: '#46d8ff', good: true, weight: 5, desc: 'The shot splits in two.' },
  multiply3: { name: 'Triad Ring', label: 'x3', color: '#7dffb0', good: true, weight: 1.2, desc: 'The shot splits in three.' },
  power: { name: 'Might Ring', label: '+50%', color: '#ffb52e', good: true, all: true, weight: 3, desc: '50% more damage.' },
  giant: { name: 'Giant Ring', label: 'BIG', color: '#ff7ad9', good: true, weight: 2, desc: 'Bigger shot, bigger blast.' },
  swift: { name: 'Swift Ring', label: '>>', color: '#f4f46a', good: true, weight: 2, desc: 'The shot speeds up.' },
  blaze: { name: 'Blaze Ring', label: 'FIRE', color: '#ff6a2e', good: true, all: true, weight: 2, desc: 'Sets rooms alight.' },
  leech: { name: 'Leech Ring', label: 'LEECH', color: '#ff5d73', good: true, all: true, weight: 1.2, desc: 'A third of the harm done heals your crew.' },
  bounce: { name: 'Spring Ring', label: 'BOING', color: '#ff9ec4', good: true, weight: 1.6, desc: 'Bounces off the ground once.' },
  seek: { name: 'Hunter Ring', label: 'SEEK', color: '#b79bff', good: true, weight: 1.4, desc: 'Curves towards the nearest enemy hero.' },
  cluster: { name: 'Cluster Ring', label: 'BURST', color: '#ff8f5a', good: true, weight: 1.6, desc: 'Scatters bomblets where it lands.' },
  frost: { name: 'Frost Ring', label: 'ICE', color: '#a8e6ff', good: true, weight: 1, desc: 'Ices their wheels and freezes a bare hero.' },
  thunder: { name: 'Storm Ring', label: 'ZAP', color: '#7fa6ff', good: true, weight: 1.2, desc: 'Lightning strikes where it lands.' },
  weaken: { name: 'Hex Cloud', label: '-50%', color: '#8b6bb5', good: false, weight: 2.4, desc: 'Half damage.' },
  heavy: { name: 'Lead Cloud', label: 'HEAVY', color: '#6f7686', good: false, weight: 1.4, desc: 'The shot drops like a stone.' },
  jinx: { name: 'Jinx Wisp', label: '?!', color: '#b4ff3d', good: false, weight: 1.4, desc: 'Knocks the shot off course.' },
  mirror: { name: 'Mirror Shard', label: '<>', color: '#d8ecff', good: false, weight: 1, desc: 'Throws the shot back.' },
  tar: { name: 'Tar Cloud', label: 'SLOW', color: '#6b5a48', good: false, weight: 1.4, desc: 'Gums up the shot: it loses speed.' },
  shrink: { name: 'Pinch Cloud', label: 'TINY', color: '#a08f94', good: false, weight: 1.2, desc: 'A smaller shot and a smaller blast.' },
};
