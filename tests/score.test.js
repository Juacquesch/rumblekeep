import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, LOOP, STEPS, notesAt, stepSeconds, hertz } from '../web/js/audio/score.js';
import { BIOMES } from '../web/js/core/data/biomes.js';

// No rim shot and no shaker: their ticking was what grated.
const VOICES = ['keys', 'pad', 'bass', 'mallet', 'whistle', 'pluck', 'tom', 'kick', 'drum'];
const whole = (name, tense) => Array.from({ length: LOOP }, (_, i) => notesAt(name, i, tense));

test('every world and the menu has a song of its own', () => {
  for (const id of ['menu', ...BIOMES.map((b) => b.id)]) assert.ok(SONGS[id], id);
  const tunes = new Set(Object.keys(SONGS).map((id) => JSON.stringify([whole(id), stepSeconds(id)])));
  assert.equal(tunes.size, Object.keys(SONGS).length);
});

test('the songs are sound: known voices, playable notes, gentle levels, and they loop', () => {
  for (const name of Object.keys(SONGS)) {
    for (const [i, notes] of whole(name, true).entries()) {
      for (const n of notes) {
        assert.ok(VOICES.includes(n.voice), n.voice);
        assert.ok(n.len > 0 && n.gain > 0 && n.gain <= 0.2, `${name} ${i} ${n.voice} ${n.gain}`);
        if (n.midi !== undefined) assert.ok(hertz(n.midi) > 30 && hertz(n.midi) < 3000, `${name} ${i} ${n.voice} ${n.midi}`);
      }
    }
    assert.deepEqual(notesAt(name, LOOP + 5), notesAt(name, 5));
    // A minute or more before it comes round, so that it does not wear thin.
    assert.ok(LOOP * stepSeconds(name) > 75, name);
  }
});

test('the parts of a loop differ, and the closing throws add a beat', () => {
  const part = (n) => JSON.stringify(whole('menu').slice(n * 8 * STEPS, (n + 1) * 8 * STEPS));
  assert.equal(new Set([0, 1, 2, 3].map(part)).size, 4);
  const count = (tense) => whole('menu', tense).reduce((sum, notes) => sum + notes.length, 0);
  assert.ok(count(true) > count(false) * 1.3);
});
