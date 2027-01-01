// The screens are not loaded by the other tests, so this makes sure that every module at
// least parses and that everything it imports is really there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../web/js', import.meta.url));
const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(root, f));

test('every module parses', () => {
  for (const file of files) execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
});

const exportsOf = (source) => new Set([
  ...[...source.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([\w$]+)/gm)].map((m) => m[1]),
  ...[...source.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap((m) => m[1].split(',').map((n) => n.trim().split(/\s+as\s+/).pop())),
]);

test('every import names something that exists', () => {
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const [, names, from] of source.matchAll(/^import\s*(?:\{([^}]*)\}\s*from\s*)?'(\.[^']*)'/gm)) {
      const target = join(dirname(file), from);
      assert.ok(existsSync(target), `${file} imports missing file ${from}`);
      const there = exportsOf(readFileSync(target, 'utf8'));
      for (const name of (names || '').split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        assert.ok(there.has(name), `${file} imports ${name}, which ${from} does not export`);
      }
    }
  }
});
