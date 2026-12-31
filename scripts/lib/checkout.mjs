// Which checkout a file, a hook or a dev server belongs to.
//
// Several agents work here at once, each in its own git worktree under
// .claude/worktrees/. Every tool used to assume there was one folder and one
// server: a capture taken from a worktree photographed port 3000, which serves
// the main folder, and the guard hooks compared a worktree's package-lock.json
// against the main folder's paths and let the edit through. Both looked like
// success. This is the one place that answers "whose is it?".
//
// Reads files only and starts no process, so a hook can afford to call it.
// Plain Node, no dependencies.

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const real = file => { try { return realpathSync(file); } catch { return path.resolve(file); } };

/** The checkout this copy of the script is in. */
export const HERE = real(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));

/** The root of the checkout holding `file`, which need not exist yet, or null. */
export function checkoutOf(file) {
  let at = path.resolve(file);
  for (;;) {
    if (existsSync(path.join(at, '.git'))) return real(at);
    const up = path.dirname(at);
    if (up === at) return null;
    at = up;
  }
}

/** True for a worktree made by `git worktree add`, whose .git is a file. */
export function isLinked(root) {
  try { return statSync(path.join(root, '.git')).isFile(); } catch { return false; }
}

/** The main folder behind a checkout: itself, unless it is a worktree. */
export function mainCheckout(root) {
  if (!isLinked(root)) return real(root);
  const gitdir = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(path.join(root, '.git'), 'utf8'))?.[1];
  const common = gitdir && /^(.*)[\\/]\.git[\\/]worktrees[\\/][^\\/]+$/.exec(path.resolve(root, gitdir))?.[1];
  return common ? real(common) : real(root);
}

/** The main folder and every worktree of it that still exists. */
export function allCheckouts(root = HERE) {
  const main = mainCheckout(root);
  const roots = [main];
  const registry = path.join(main, '.git', 'worktrees');
  for (const name of existsSync(registry) ? readdirSync(registry) : []) {
    try {
      const dir = path.dirname(readFileSync(path.join(registry, name, 'gitdir'), 'utf8').trim());
      if (existsSync(dir)) roots.push(real(dir));
    } catch { /* a worktree half removed */ }
  }
  return roots;
}

/**
 * `file` as a path inside its own checkout, with that checkout, or null when
 * it belongs to no checkout of the repository `project` is in.
 */
export function locate(file, project = HERE) {
  const root = checkoutOf(file);
  if (!root || mainCheckout(root) !== mainCheckout(project)) return null;
  // The file may not exist, so resolve the folder it would be in.
  let dir = path.dirname(path.resolve(file)), tail = path.basename(file);
  while (!existsSync(dir)) { tail = path.join(path.basename(dir), tail); dir = path.dirname(dir); }
  return { root, relative: path.relative(root, path.join(real(dir), tail)).split(path.sep).join('/') };
}

const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/** The `next dev` running in a checkout, from the lock Next.js keeps, or null. */
export function devServer(root = HERE) {
  try {
    const lock = JSON.parse(readFileSync(path.join(root, '.next', 'dev', 'lock'), 'utf8'));
    if (!Number.isInteger(lock.pid) || !Number.isInteger(lock.port) || !alive(lock.pid)) return null;
    return { pid: lock.pid, port: lock.port, origin: new URL(lock.appUrl ?? 'http://127.0.0.1:' + lock.port).origin };
  } catch { return null; }
}

/** The other checkout whose dev server holds `port`, or null. */
export function foreignOwner(port, root = HERE) {
  // Only one server can have it. A lock that a killed server left behind names a process that may
  // be something else entirely by now.
  if (devServer(root)?.port === port) return null;
  return allCheckouts(root).find(other => other !== real(root) && devServer(other)?.port === port) ?? null;
}
