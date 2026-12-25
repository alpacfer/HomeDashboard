// Which test files to run and in what order, for scripts/test.mjs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { importsOf } from './imports.mjs';

// The dearest first, by what each took last time, and a file nobody has timed before
// all of them. Started last, a file of ten seconds is ten seconds at the end in which
// one processor works and the others wait.
export const dearestFirst = (files, times) => files.toSorted((a, b) => (times[b] ?? Infinity) - (times[a] ?? Infinity) || (a < b ? -1 : 1));

// A file that opens others by their name, or starts a program, or picks its modules as
// it runs: the imports do not say everything it depends on.
const OPEN = /\bfrom\s+['"](node:)?(fs|fs\/promises|child_process|worker_threads)['"]|\bimport\s*\(|\bnew URL\(|\bimport\s+['"]/;
// Changes that reach everything: how code is compiled and what it is run with.
const EVERYWHERE = /^(package(-lock)?\.json|tsconfig\.json|\.nvmrc|scripts\/test\.mjs|scripts\/lib\/(test-files|imports)\.mjs)$/;

const bare = (file) => file.replace(/\.(ts|tsx)$/, '');

// The tests that a change to these files can reach: every one that imports one of them,
// however far round, and every one whose imports do not tell. `read` gives the text of a
// repository path, or nothing.
export function reached(tests, changed, read) {
  if (changed.some((file) => EVERYWHERE.test(file))) return tests;
  const hit = new Set(changed.map(bare)), known = new Map();
  const text = (file) => read(file) ?? read(file + '.ts') ?? read(file + '.tsx') ?? read(file + '/index.ts');
  const about = (file) => {
    if (!known.has(file)) {
      const source = text(file);
      known.set(file, source === undefined ? { open: false, imports: [] } : { open: OPEN.test(source), imports: file.endsWith('.json') ? [] : importsOf(file, source) });
    }
    return known.get(file);
  };
  return tests.filter((test) => {
    const seen = new Set([test]);
    for (const file of seen) {
      const { open, imports } = about(file);
      if (hit.has(file) || open) return true;
      for (const next of imports) seen.add(next);
    }
    return false;
  });
}

export const reader = (root) => (file) => {
  try { return readFileSync(path.join(root, file), 'utf8'); } catch { return undefined; }
};

// What a failed test has to say: the assertion and where it is, without the inside of
// Node's runner.
export function complaint(error) {
  const cause = error?.cause ?? error, said = typeof cause === 'string' ? cause : cause?.stack ?? cause?.message ?? String(cause);
  return said.split('\n').filter((line) => !/^\s+at .*(node:internal|node:async_hooks|node_modules)/.test(line)).join('\n');
}
