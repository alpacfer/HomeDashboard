// Give a worktree its own node_modules before anything needs it.
//
// Runs by itself as `predev` and `prebuild`. A git worktree starts without
// node_modules, and Next.js will not build through a link that leaves the
// project. `npm ci` in every worktree took the best part of a minute and wrote
// another 450 MB. The main folder already has the same files, so when both
// lockfiles agree they are cloned: on APFS and Btrfs a clone shares its blocks
// with the original until one side changes. When the lockfiles differ, or the
// main folder has nothing to clone, it falls back to `npm ci`.
//
// Lint, typecheck and tests do not need this: a worktree under
// .claude/worktrees/ finds the main folder's packages by looking upwards.

import { spawnSync } from 'node:child_process';
import { constants, existsSync, readFileSync, renameSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import path from 'node:path';
import { HERE, isLinked, mainCheckout } from './lib/checkout.mjs';

const target = path.join(HERE, 'node_modules');
if (existsSync(path.join(target, 'next'))) process.exit(0);

const main = mainCheckout(HERE);
const source = path.join(main, 'node_modules');
const lock = root => readFileSync(path.join(root, 'package-lock.json'), 'utf8');
const started = Date.now();

if (isLinked(HERE) && !existsSync(target) && existsSync(path.join(source, 'next')) && lock(HERE) === lock(main)) {
  // Under another name until it is whole, so an interrupted copy is never
  // mistaken for an install.
  const partial = path.join(HERE, '.next-deps-' + process.pid);
  const done = process.platform === 'darwin'
    ? spawnSync('cp', ['-Rc', source, partial], { stdio: 'inherit' }).status === 0
    : await cp(source, partial, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE }).then(() => true, () => false);
  if (done) {
    renameSync(partial, target);
    console.log('node_modules cloned from ' + main + ' in ' + ((Date.now() - started) / 1000).toFixed(1) + ' s');
    process.exit(0);
  }
}
console.log('Installing dependencies for this checkout...');
process.exit(spawnSync('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: HERE, stdio: 'inherit', shell: process.platform === 'win32' }).status ?? 1);
