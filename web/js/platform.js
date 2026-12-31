// The thin line between the game and the Mac app. In a plain browser everything
// still works, with saves kept in localStorage and updates switched off.
const bridge = globalThis.webkit?.messageHandlers?.bridge;
export const isNative = !!bridge;
const KEY = 'rumblekeep-save';
// In a browser (development only) creator mode is switched on and saved here.
const BENCH_KEY = 'rumblekeep-creator';
const CREATOR_KEY = 'rumblekeep-creator-mode';

const call = (cmd, args = {}) => bridge.postMessage({ cmd, ...args });

export async function loadSave() {
  if (isNative) return (await call('load')) || null;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function writeSave(json) {
  if (isNative) return call('save', { data: json });
  try {
    localStorage.setItem(KEY, json);
  } catch {
    // Storage can be unavailable; the game still runs.
  }
  return true;
}

export async function loadBench() {
  if (isNative) return (await call('loadBench')) || null;
  try {
    return localStorage.getItem(BENCH_KEY);
  } catch {
    return null;
  }
}

export async function writeBench(json) {
  if (isNative) return call('saveBench', { data: json });
  try {
    localStorage.setItem(BENCH_KEY, json);
  } catch {
    // As above.
  }
  return true;
}

export async function appInfo() {
  if (isNative) return call('info');
  let creator = false;
  try {
    creator = localStorage.getItem(CREATOR_KEY) === '1';
  } catch {
    // No storage, no switch.
  }
  return { version: 'dev', native: false, creator };
}

export async function checkUpdate() {
  if (!isNative) return { unsupported: true };
  try {
    return await call('checkUpdate');
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

export async function installUpdate(onProgress) {
  if (!isNative) return { error: 'Updates only work in the Mac app.' };
  globalThis.__updateProgress = onProgress;
  try {
    return await call('installUpdate');
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

export function toggleFullScreen() {
  if (isNative) call('fullscreen');
  else if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

export function report(message) {
  if (isNative) call('log', { message: String(message).slice(0, 2000) });
}
