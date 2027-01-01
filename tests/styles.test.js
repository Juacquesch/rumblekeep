// Style names are shared by every screen, so one used both for a thing of its own and as
// a variation of something else will dress one of them as the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Looks that are meant to carry over from one to the other. */
const SHARED = ['center', 'detail', 'fit-card', 'scroll', 'who'];

test('no variation shares its name with a thing of its own', () => {
  const css = readFileSync(new URL('../web/css/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const alone = new Set();
  const variations = new Set();
  for (const [, selectors] of css.matchAll(/([^{}]+)\{/g)) {
    for (const selector of selectors.split(',')) {
      const own = selector.trim().match(/^\.([\w-]+)(::?[\w-]+(\([^)]*\))?)*$/);
      if (own) alone.add(own[1]);
      for (const [compound] of selector.matchAll(/(\.[\w-]+){2,}/g)) {
        for (const name of compound.split('.').slice(2)) variations.add(name);
      }
    }
  }
  assert.deepEqual([...variations].filter((name) => alone.has(name) && !SHARED.includes(name)), []);
});
