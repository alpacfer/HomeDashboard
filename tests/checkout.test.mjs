import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allCheckouts, checkoutOf, devServer, foreignOwner, isLinked, locate, mainCheckout } from '../scripts/lib/checkout.mjs';

// Two agents in two worktrees is the ordinary case here, and each of these was
// once wrong without looking wrong. A real repository with a real worktree is
// made for them, because what is being tested is how git lays one out.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let base, main, tree;
const git = (...args) => {
  const result = spawnSync('git', ['-C', main, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
};
const serve = (root, port, pid = process.pid) => {
  mkdirSync(path.join(root, '.next/dev'), { recursive: true });
  writeFileSync(path.join(root, '.next/dev/lock'), JSON.stringify({ pid, port, hostname: '127.0.0.1', appUrl: 'http://127.0.0.1:' + port }));
};
const hook = (name, input, args = []) => spawnSync(process.execPath, [path.join(ROOT, 'scripts/hooks', name), ...args], {
  input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: main },
});

before(() => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'homedashboard-checkout-')));
  main = path.join(base, 'main');
  mkdirSync(path.join(main, 'lib'), { recursive: true });
  spawnSync('git', ['init', '-q', main]);
  writeFileSync(path.join(main, 'package-lock.json'), '{}');
  writeFileSync(path.join(main, 'lib/a.css'), '');
  git('add', '-A');
  git('commit', '-q', '-m', 'start');
  tree = path.join(main, '.claude/worktrees/one');
  git('worktree', 'add', '-q', tree);
});
after(() => rmSync(base, { recursive: true, force: true }));

test('a file belongs to the innermost checkout, whether or not it exists yet', () => {
  assert.equal(checkoutOf(path.join(tree, 'lib/a.css')), tree);
  assert.equal(checkoutOf(path.join(tree, 'new/deep/file.ts')), tree);
  assert.equal(checkoutOf(path.join(main, 'lib/a.css')), main);
  assert.deepEqual(locate(path.join(tree, 'new/deep/file.ts'), main), { root: tree, relative: 'new/deep/file.ts' });
  assert.equal(locate(path.join(base, 'elsewhere.txt'), main), null);
  assert.equal(isLinked(tree), true);
  assert.equal(isLinked(main), false);
  assert.equal(mainCheckout(tree), main);
  assert.deepEqual(allCheckouts(tree), [main, tree]);
});

test('each checkout knows its own server, and whose a port really is', () => {
  serve(main, 3000);
  assert.equal(devServer(tree), null);
  assert.equal(foreignOwner(3000, tree), main);
  assert.equal(foreignOwner(3000, main), null);
  serve(tree, 3017);
  assert.equal(devServer(tree).origin, 'http://127.0.0.1:3017');
  assert.equal(foreignOwner(3017, main), tree);
  // A lock left by a server that died says nothing.
  serve(tree, 3017, 2 ** 30);
  assert.equal(devServer(tree), null);
});

test('a generated file is guarded in a worktree as in the main folder', () => {
  for (const root of [main, tree]) {
    const file = path.join(root, 'package-lock.json');
    assert.equal(hook('guard-generated.mjs', { cwd: root, tool_input: { file_path: file } }).status, 2, root);
    assert.equal(hook('guard-bash.mjs', { cwd: root, tool_input: { command: 'echo x > ' + file } }).status, 2, root);
    assert.equal(hook('guard-bash.mjs', { cwd: path.join(root, 'lib'), tool_input: { command: 'echo x > ../package-lock.json' } }).status, 2, root);
    assert.equal(hook('guard-generated.mjs', { cwd: root, tool_input: { file_path: path.join(root, 'lib/a.css') } }).status, 0);
  }
  // Another project's lockfile is not this project's to guard.
  assert.equal(hook('guard-generated.mjs', { cwd: base, tool_input: { file_path: path.join(base, 'package-lock.json') } }).status, 0);
});

test('what a subagent writes is noted in its own ledger, in the checkout it wrote to', () => {
  const write = (root, extra) => hook('lint-changed.mjs', { session_id: 's1', cwd: main, tool_input: { file_path: path.join(root, 'lib/a.css') }, ...extra }, ['--file']);
  assert.equal(write(main, {}).status, 0);
  assert.equal(write(main, { agent_id: 'a1' }).status, 0);
  assert.equal(write(tree, { agent_id: 'a2' }).status, 0);
  const ledger = (root, name) => existsSync(path.join(root, '.cache/agent-turns', name + '.txt'));
  assert.ok(ledger(main, 's1') && ledger(main, 's1.a1') && ledger(tree, 's1.a2'));
  assert.ok(!ledger(main, 's1.a2') && !ledger(tree, 's1'));
});

test('a subagent that wrote nothing in a shared folder is not failed for someone else', () => {
  writeFileSync(path.join(main, 'half-finished.ts'), 'const x: = ;');
  assert.equal(hook('lint-changed.mjs', { session_id: 's2', agent_id: 'reader', cwd: main }, ['--stop']).status, 0);
});
