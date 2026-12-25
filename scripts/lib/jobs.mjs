// Work that several processes can do at once. A tool that has independent parts
// hands them over here instead of doing them one after another, and no more of
// them run at a time than the computer has room for.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

// One processor is left for whoever is using the computer.
export const ROOM = Math.max(1, availableParallelism() - 1);

// Do every job, `size` of them at a time and in the order given, and answer in that
// order. A job is a function that returns a promise. The first that fails is thrown
// once those that are running have come to an end, so none is left behind.
export async function pool(jobs, size = ROOM) {
  const results = new Array(jobs.length);
  let next = 0, failed;
  const hand = async () => {
    while (next < jobs.length && !failed) {
      const at = next++;
      try { results[at] = await jobs[at](); } catch (error) { failed ??= { error }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, hand));
  if (failed) throw failed.error;
  return results;
}

// Run a command to its end: how it ended, all it said, and for how many milliseconds.
export function run(command, args, { cwd, env } = {}) {
  const began = performance.now();
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { out += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { err += text; });
    const end = (ok, code) => resolve({ ok, code, out, err, ms: performance.now() - began });
    child.on('error', (error) => { err += error.message; end(false, null); });
    child.on('close', (code) => end(code === 0, code));
  });
}

// The same for a script of ours that writes JSON. `loader` is what reads our TypeScript.
export async function ask(script, args, { loader = 'tsx', ...options } = {}) {
  const { ok, out, err } = await run(process.execPath, ['--import', loader, script, ...args], options);
  if (!ok) throw new Error(script + ' ' + args.join(' ') + ' did not finish.\n' + err + out);
  return JSON.parse(out);
}
