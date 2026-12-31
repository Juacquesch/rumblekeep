// The bench as loaded, and its save. It lives beside the game's save and never in it.
import { app } from '../app.js';
import { loadBench, writeBench } from '../../platform.js';
import { repairBench } from '../../core/bench.js';
import { loadoutOf } from '../../core/profile.js';

export async function openBench() {
  if (app.bench) return app.bench;
  let raw = null;
  try {
    raw = JSON.parse(await loadBench());
  } catch {
    // Nothing saved yet, or not readable: the bench starts from the real keep.
  }
  app.bench = repairBench(raw, loadoutOf(app.profile));
  return app.bench;
}

export const saveBenchData = () => writeBench(JSON.stringify(app.bench));
