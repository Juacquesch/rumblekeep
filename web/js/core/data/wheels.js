// Wheel sets. drive = distance per turn, grip = steepest slope climbed (rise/run),
// stability = resistance to shoves and falls.
export const WHEELS = [
  { id: 'oak', name: 'Oak Wheels', desc: 'Honest wooden wheels. Every keep starts somewhere.', drive: 140, grip: 0.6, stability: 0, cost: null },
  { id: 'iron', name: 'Iron Rims', desc: 'Faster and a little steadier all round.', drive: 190, grip: 0.75, stability: 0.15, cost: { coins: 600, diamonds: 8 } },
  { id: 'spiked', name: 'Spiked Cogs', desc: 'Bites up cliffs and banks that stop other keeps.', drive: 135, grip: 1.2, stability: 0.25, cost: { coins: 1200, diamonds: 18 } },
  { id: 'sled', name: 'Sled Runners', desc: 'Twice as far on snow and sand. Poor on steep ground.', drive: 150, grip: 0.5, stability: 0.05, slickBonus: 2, cost: { coins: 1400, diamonds: 22 } },
  { id: 'treads', name: 'Tumbler Treads', desc: 'Slow and very steady. Mud and sand do not slow them.', drive: 105, grip: 1.5, stability: 0.55, allTerrain: true, cost: { coins: 2200, diamonds: 34 } },
  { id: 'springs', name: 'Gnomish Springs', desc: 'Hops up walls that are too steep, at a higher fuel cost.', drive: 150, grip: 0.65, stability: 0.1, hop: true, cost: { coins: 2800, diamonds: 45 } },
  { id: 'mammoth', name: 'Mammoth Rollers', desc: 'Huge stone drums that flatten bumps as they go. Hard to shove.', drive: 100, grip: 0.95, stability: 0.7, paves: true, cost: { coins: 3600, diamonds: 62 } },
  { id: 'balloons', name: 'Sky Balloons', desc: 'Float over craters and liquid. Easy to blow around.', drive: 125, grip: 9, stability: -0.5, hover: true, cost: { coins: 5200, diamonds: 90 } },
];

export const WHEEL_BY_ID = Object.fromEntries(WHEELS.map((w) => [w.id, w]));
export const MAX_WHEEL_LEVEL = 10;

export function wheelStats(id, level = 1) {
  const w = WHEEL_BY_ID[id] || WHEEL_BY_ID.oak;
  const n = Math.max(1, Math.min(MAX_WHEEL_LEVEL, level)) - 1;
  return {
    id: w.id,
    level: n + 1,
    drive: Math.round(w.drive * (1 + 0.07 * n)),
    grip: +(w.grip + 0.04 * n).toFixed(2),
    stability: +(w.stability + 0.025 * n).toFixed(3),
    slickBonus: w.slickBonus || 1,
    allTerrain: !!w.allTerrain,
    hop: !!w.hop,
    paves: !!w.paves,
    hover: !!w.hover,
  };
}
