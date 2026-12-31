// Quick headless matches: node tests/sim.mjs [count]
import { createBattle, resolveAll, fire, skip } from '../web/js/core/battle.js';
import { planShotNow, planDrive, applyDrive, aiLoadout } from '../web/js/core/ai.js';
import { makeRng } from '../web/js/core/rng.js';
import { HEROES } from '../web/js/core/data/heroes.js';
import { castleHealth } from '../web/js/core/castle.js';

const count = +process.argv[2] || 3;
for (let m = 0; m < count; m++) {
  const rng = makeRng(1000 + m);
  const level = 1 + m * 5;
  const me = { level, castleLevel: Math.min(35, level), rooms: Math.min(38, 4 + m * 6), walls: Array(16).fill(Math.min(11, 1 + Math.floor(level / 2))), crew: HEROES.slice(m * 6, m * 6 + 6).map((h) => ({ type: h.id, level: Math.min(15, 1 + Math.floor(level / 3)) })), perkLevels: level };
  const st = createBattle({ seed: 77 + m, sides: [{ loadout: aiLoadout(me, rng) }, { loadout: aiLoadout(me, rng) }] });
  resolveAll(st);
  const t0 = Date.now();
  let turns = 0;
  while (st.phase === 'aim' && turns++ < 80) {
    applyDrive(st, planDrive(st, { skill: 0.6, rng }));
    const a = planShotNow(st, { skill: 0.6, rng });
    if (a) fire(st, a); else skip(st);
    resolveAll(st);
  }
  console.log(st.biomeId.padEnd(9), 'phase', st.phase, 'round', st.round, JSON.stringify(st.result),
    'hp', st.sides.map((s) => Math.round(castleHealth(s.castle) * 100)).join('/'),
    'alive', st.sides.map((s) => s.crew.filter((h) => h.alive).length + '/' + s.crew.length).join(' '),
    'hits', st.sides.map((s) => s.tally.hits + '/' + s.tally.shots).join(' '),
    `${Math.round((Date.now() - t0) / Math.max(1, turns))}ms/turn`);
}
