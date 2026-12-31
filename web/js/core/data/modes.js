// How a siege that runs out of rounds is judged. Knocking a side out ends it in every mode.
export const MODES = [
  {
    id: 'conquest',
    name: 'Conquest',
    brief: 'most destroyed',
    short: 'After round 28, whoever destroyed more wins. Healing only keeps you alive.',
    desc: 'If both keeps still stand after the last round, whoever destroyed more of the other side wins. Healing keeps you alive, but takes nothing off their score.',
    bell: 'The last round is over: the greater destroyer takes it.',
  },
  {
    id: 'crowns',
    name: 'Three Crowns',
    brief: 'two of castle, crew and destruction',
    short: 'Castle, crew, destruction: whoever leads in two of the three wins.',
    desc: 'A crown each for the healthier castle, the stronger crew and the most destruction. After the last round, two crowns win.',
    bell: 'The last round is over: the crowns decide it.',
  },
  {
    id: 'laststand',
    name: 'Last Stand',
    brief: 'no healing from round 23, healthier keep',
    short: 'From round 23 nothing heals. After round 28, the healthier castle wins.',
    desc: 'From round 23 nothing heals or repairs. If both keeps still stand after the last round, the healthier castle wins.',
    bell: 'The last round is over: the healthier castle takes it.',
  },
];

export const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));
export const DEFAULT_MODE = 'conquest';
export const cleanMode = (id) => (Object.hasOwn(MODE_BY_ID, id) ? id : DEFAULT_MODE);

export const CROWNS = [
  { id: 'castle', name: 'Castle', desc: 'The healthier castle' },
  { id: 'crew', name: 'Crew', desc: 'More heroes standing, then more health between them' },
  { id: 'destroyed', name: 'Destruction', desc: 'The most destroyed of the other side' },
];
