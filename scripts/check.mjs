// Everything that has to be right before work is handed over, side by side.
//
//   npm run check              Lint, types, tests, documentation, rules and the build.
//                              What CI runs, one after another.
//   npm run check -- --quick   The same for your uncommitted work alone, for while you
//                              are at it: lint of the files you changed, the tests they
//                              can reach, and no build.
//
// Every part runs to its end, so that one run names all there is to put right. The build
// comes last and by itself: it wants all the processors, and so do the tests. Exits 1 if
// any part failed, with what it said below.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { HERE, mainCheckout } from './lib/checkout.mjs';
import { ROOM, run } from './lib/jobs.mjs';
import { changedSince } from './lib/versions.mjs';

const { values: options } = parseArgs({ options: { quick: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
if (options.help) { await printHelp(import.meta.url); process.exit(0); }

// A worktree has no node_modules of its own; the main folder has.
const bin = (name) => [HERE, mainCheckout(HERE)].map((root) => path.join(root, 'node_modules', '.bin', name)).find(existsSync) ?? name;
const changed = options.quick ? changedSince('HEAD').filter((file) => /\.(ts|tsx|js|mjs)$/.test(file) && existsSync(path.join(HERE, file))) : ['.'];
// The linter and the compiler need a processor too.
const tests = ['--import', 'tsx', 'scripts/test.mjs', '--at-once', String(Math.max(1, ROOM - 1)), ...(options.quick ? ['--changed'] : [])];

const rounds = [[
  changed.length && ['lint', bin('eslint'), ['--max-warnings', '0', ...changed]],
  ['typecheck', bin('tsc'), ['--noEmit']],
  ['test', process.execPath, tests],
  ['docs', process.execPath, ['scripts/check-docs.mjs']],
  ['rules', process.execPath, ['scripts/check-rules.mjs']],
], [
  !options.quick && ['build', 'npm', ['run', 'build']],
]];

const failed = [];
for (const round of rounds) await Promise.all(round.filter(Boolean).map(async ([name, command, args]) => {
  const { ok, out, err, ms } = await run(command, args, { cwd: HERE });
  // The tests say in their last line how many there were.
  const said = name === 'test' ? '  ' + (out.trim().split('\n').at(-1) ?? '') : '';
  console.log((ok ? 'ok      ' : 'FAILED  ') + name.padEnd(10) + (ms / 1000).toFixed(1).padStart(6) + ' s' + said);
  if (!ok) failed.push({ name, said: (out + err).trim() });
}));
for (const { name, said } of failed) console.log('\n--- ' + name + ' ---\n' + said);
process.exitCode = failed.length ? 1 : 0;
