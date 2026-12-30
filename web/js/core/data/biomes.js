// Eight fantasy worlds. `friction` multiplies the fuel cost of driving, `slick` marks
// surfaces that sled runners love, `liquid` is what fills the low ground.
export const BIOMES = [
  {
    id: 'vale', name: 'Verdant Vale', blurb: 'Sunlit meadows under ancient oaks.',
    sky: ['#5fb8f2', '#a9e0ff', '#eaf9ff'], far: '#7fa9c9', mid: '#5f9e74',
    ground: { top: '#62c24a', topDark: '#3f9a35', soil: '#9a6a3f', deep: '#63422a', speck: '#c59a68' },
    liquid: { type: 'water', color: '#2f8fd8', foam: '#c9eeff' },
    decor: 'oak', ambient: 'leaves', friction: 1, slick: false, gravity: 1, windMax: 90,
    shapes: { rolling: 4, mountain: 2, valley: 2, plateaus: 2, flat: 1 }, rocks: [0, 1], bouncers: 0, crystals: 0,
  },
  {
    id: 'frost', name: 'Frostfang Reach', blurb: 'Frozen peaks beneath the northern lights.',
    sky: ['#0d1b3f', '#24518a', '#8cc7de'], far: '#8fb4d6', mid: '#6b8fb8',
    ground: { top: '#f4fbff', topDark: '#bcdcef', soil: '#8298b5', deep: '#4d5f80', speck: '#dbeefa' },
    liquid: { type: 'water', color: '#3a6fa8', foam: '#e8f7ff' },
    decor: 'pine', ambient: 'snow', friction: 0.85, slick: true, gravity: 1, windMax: 110,
    shapes: { mountain: 3, jagged: 2, rolling: 2, chasm: 2 }, rocks: [0, 1], bouncers: 0, crystals: 0,
  },
  {
    id: 'ember', name: 'Emberfall Crags', blurb: 'Smoking cliffs above rivers of fire.',
    sky: ['#1c0b14', '#6e1f24', '#f0813a'], far: '#5a2330', mid: '#3b1a22',
    ground: { top: '#5b4a4a', topDark: '#3b2e31', soil: '#47303a', deep: '#2a1a22', speck: '#ff8a3d' },
    liquid: { type: 'lava', color: '#ff6a1f', foam: '#ffd66b' },
    decor: 'deadtree', ambient: 'embers', friction: 1.1, slick: false, gravity: 1, windMax: 80,
    shapes: { chasm: 3, jagged: 3, stairs: 2, mountain: 1 }, rocks: [0, 2], bouncers: 0, crystals: 0,
  },
  {
    id: 'glowcap', name: 'Glowcap Hollow', blurb: 'Giant mushrooms that bounce whatever lands on them.',
    sky: ['#14082b', '#3a1d5e', '#7b4a93'], far: '#3b2a63', mid: '#2b1d4a',
    ground: { top: '#41d6a8', topDark: '#1f9d86', soil: '#55386a', deep: '#2f1f47', speck: '#8ff5d2' },
    liquid: { type: 'water', color: '#3b2f9e', foam: '#a6f5ff' },
    decor: 'mushroom', ambient: 'spores', friction: 1, slick: false, gravity: 0.95, windMax: 60,
    shapes: { rolling: 3, valley: 3, stairs: 2, plateaus: 1 }, rocks: [0, 0], bouncers: 3, crystals: 0,
  },
  {
    id: 'depths', name: 'Amethyst Depths', blurb: 'A vast cavern where crystals throw shots back.',
    sky: ['#0a0716', '#1d1640', '#40306b'], far: '#2c2255', mid: '#1f1840',
    ground: { top: '#a98ad8', topDark: '#7b5cb0', soil: '#46386a', deep: '#261e3e', speck: '#e3c8ff' },
    liquid: { type: 'water', color: '#5b3fb5', foam: '#d9c6ff' },
    decor: 'crystal', ambient: 'sparkles', friction: 1, slick: false, gravity: 1, windMax: 30,
    shapes: { valley: 2, jagged: 2, plateaus: 2, chasm: 2 }, rocks: [1, 2], bouncers: 0, crystals: 2,
  },
  {
    id: 'skyreach', name: 'Skyreach Isles', blurb: 'Islands adrift above the clouds. Light air, strong wind.',
    sky: ['#3a7bd5', '#8ec5ff', '#ffe6c4'], far: '#b7cdee', mid: '#8fb6e3',
    ground: { top: '#8fd46a', topDark: '#5fae4c', soil: '#b08a62', deep: '#7c6047', speck: '#e7cfa5' },
    liquid: { type: 'cloud', color: '#eef5ff', foam: '#ffffff' },
    decor: 'bonsai', ambient: 'petals', friction: 1, slick: false, gravity: 0.82, windMax: 160,
    shapes: { plateaus: 3, chasm: 3, rolling: 1 }, rocks: [2, 3], bouncers: 0, crystals: 0,
  },
  {
    id: 'dunes', name: 'Sunscar Dunes', blurb: 'Half-buried ruins under a blazing sun.',
    sky: ['#e2793f', '#f8b762', '#ffe9b0'], far: '#d39a66', mid: '#bd7c4b',
    ground: { top: '#f4d488', topDark: '#d9b265', soil: '#c79455', deep: '#8d6238', speck: '#fff0c4' },
    liquid: { type: 'quicksand', color: '#b9873f', foam: '#e9c983' },
    decor: 'ruins', ambient: 'sand', friction: 1.3, slick: true, gravity: 1, windMax: 130,
    shapes: { rolling: 4, mountain: 2, stairs: 2, flat: 1 }, rocks: [0, 1], bouncers: 0, crystals: 0,
  },
  {
    id: 'mire', name: 'Moonwillow Mire', blurb: 'Fireflies, willows and ground that clings to your wheels.',
    sky: ['#07131f', '#14384a', '#3f7568'], far: '#1f4a4a', mid: '#173833',
    ground: { top: '#6f8f3d', topDark: '#4b6a2c', soil: '#4c3f2c', deep: '#2b241a', speck: '#a7bd66' },
    liquid: { type: 'swamp', color: '#3f6b3a', foam: '#9fc26b' },
    decor: 'willow', ambient: 'fireflies', friction: 1.35, slick: false, gravity: 1, windMax: 50,
    shapes: { flat: 2, rolling: 3, valley: 2, chasm: 1 }, rocks: [0, 1], bouncers: 1, crystals: 0,
  },
];

export const BIOME_BY_ID = Object.fromEntries(BIOMES.map((b) => [b.id, b]));
