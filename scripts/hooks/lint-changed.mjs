// Claude Code hook that keeps the working tree lint-clean without waiting for
// `npm run check`. Two modes, both wired in .claude/settings.json:
//
//   --file   PostToolUse on Edit/Write: lint the one file just written, and
//            note it in this session's ledger.
//   --stop   Stop: lint every file this session wrote, typecheck if any
//            TypeScript changed, run the tests if lib/ or tests/ changed, and
//            run the project's own rule and documentation checks. A failure
//            exits 2, which keeps the turn open with the output shown, so the
//            problem is fixed before the work is handed over.
//
// The ledger is what makes --stop a check of THIS session's work. It used to
// diff the whole tree against HEAD, which had two failure modes: a turn that
// ended with a commit was checked against nothing, and in a folder shared by
// two sessions one session's half-finished file failed the other's turn.
// Each --file appends its path to .cache/agent-turns/<session id>; --stop reads
// that list, and removes it once the checks pass. Without a session id (an
// older harness, a hand-run) it falls back to the whole tree.
//
// Subagents. One that works in its own worktree writes files the session's
// project folder never sees, and the Stop hook does not fire for it, so its
// work used to be handed back unchecked. Now every path is taken from the
// checkout the file is in, SubagentStop runs --stop too, and a subagent keeps
// its own ledger, so agents sharing a folder do not fail each other's turn.
//
// eslint reads code, so it only ever sees LINTABLE files. But the rules that
// catch a :hover in a stylesheet, an unpaired keyframe, or a documentation
// link pointing at a file that no longer exists live in check-rules.mjs and
// check-docs.mjs, and a stylesheet-only turn used to end with none of them
// run: the hook could not see a .css file at all. WATCHED is what the project
// checks, LINTABLE is the subset eslint and tsc can read.
//
// Fast by construction: eslint on a handful of files, tsc incremental, two
// checks that only read files, and all of it side by side with the tests, which
// take the longest. Skips itself when there is nothing to check, and when the
// Stop hook has already run once for this stop (stop_hook_active).

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { checkoutOf, isLinked, locate, mainCheckout } from '../lib/checkout.mjs';
import { run as start } from '../lib/jobs.mjs';

const project = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const mode = process.argv[2];
const LINTABLE = /\.(ts|tsx|mjs|js)$/;
const WATCHED = /\.(ts|tsx|mjs|js|css|md|json|ya?ml)$/;
const IGNORED = /^(node_modules|\.next|out|dist|\.cache)\//;

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { /* no stdin */ }

const id = value => typeof value === 'string' && /^[\w-]+$/.test(value) ? value : null;
const session = id(input.session_id);
const agent = id(input.agent_id);

// The checkout this run is about: where the written file is, or where whoever
// is stopping has been working. Anywhere else, the project folder.
const here = mode === '--file' ? null : checkoutOf(input.cwd ?? project);
const written = mode === '--file' && input.tool_input?.file_path ? locate(path.resolve(input.cwd ?? project, input.tool_input.file_path), project) : null;
const root = written?.root ?? (here && mainCheckout(here) === mainCheckout(project) ? here : project);

const LEDGERS = path.join(root, '.cache', 'agent-turns');
const ledger = session ? path.join(LEDGERS, session + (agent ? '.' + agent : '') + '.txt') : null;

// A subagent that was cut off never ran its own --stop. Once its ledger has
// been quiet for ten minutes the session that started it answers for it.
const ABANDONED_MS = 10 * 60_000;
function abandoned() {
  if (!session || agent || !existsSync(LEDGERS)) return [];
  return readdirSync(LEDGERS).filter(name => name.startsWith(session + '.') && name !== session + '.txt')
    .map(name => path.join(LEDGERS, name)).filter(file => Date.now() - statSync(file).mtimeMs > ABANDONED_MS);
}

async function run(label, command, args) {
  const { ok, out, err } = await start(command, args, { cwd: root });
  if (!ok) console.error('--- ' + label + ' failed ---\n' + out + err);
  return ok;
}

// A worktree may have no node_modules of its own; the main folder above it does.
const bin = name => {
  for (const base of [root, mainCheckout(root)]) {
    const local = path.join(base, 'node_modules', '.bin', name);
    if (existsSync(local)) return local;
  }
  return name;
};

// Every file the tree has changed against HEAD, plus what is untracked: the
// fallback when no ledger says what this session touched.
function wholeTree() {
  const changed = spawnSync('git', ['diff', '--name-only', 'HEAD'], { cwd: root, encoding: 'utf8' });
  const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  return (changed.stdout + '\n' + untracked.stdout).split('\n');
}

let files = [];
if (mode === '--file') {
  const target = input.tool_input?.file_path;
  if (!target) process.exit(0);
  const relative = written?.relative ?? path.relative(root, path.resolve(root, target)).split(path.sep).join('/');
  // A file outside the repository -- a scratchpad script, a note in /tmp -- is
  // not this project's to lint. eslint reports one as a warning ("ignored
  // because outside of base path"), --max-warnings 0 made that exit 2, and
  // every scratch write was answered with "fix the problems above".
  if (relative.startsWith('..') || path.isAbsolute(relative)) process.exit(0);
  if (!WATCHED.test(relative) || IGNORED.test(relative)) process.exit(0);
  if (ledger) {
    try { mkdirSync(LEDGERS, { recursive: true }); appendFileSync(ledger, relative + '\n'); } catch { /* the ledger is a convenience; the whole-tree fallback still runs */ }
  }
  if (!LINTABLE.test(relative) || !existsSync(path.join(root, relative))) process.exit(0);
  files = [relative];
} else if (mode === '--stop') {
  if (input.stop_hook_active) process.exit(0);
  let listed = null;
  for (const file of [ledger, ...abandoned()]) {
    if (!file || !existsSync(file)) continue;
    try { listed = [...(listed ?? []), ...readFileSync(file, 'utf8').split('\n')]; } catch { /* checked as the whole tree below */ }
  }
  // A subagent that wrote nothing in a folder it shares has nothing to answer
  // for. In a worktree of its own the whole tree is its work.
  if (!listed && agent && !isLinked(root)) process.exit(0);
  if (!listed) console.error('lint-changed: no ledger for this session, so checking the whole working tree.');
  files = [...new Set((listed ?? wholeTree()).map(line => line.trim()).filter(Boolean))]
    .filter(file => WATCHED.test(file) && !IGNORED.test(file) && existsSync(path.join(root, file)));
} else {
  console.error('usage: lint-changed.mjs --file | --stop');
  process.exit(1);
}

if (!files.length) process.exit(0);
const lintable = files.filter(file => LINTABLE.test(file));
const checks = [];
if (lintable.length) checks.push(run('eslint ' + lintable.join(' '), bin('eslint'), ['--max-warnings', '0', ...lintable]));
if (mode === '--stop') {
  if (files.some(file => /\.tsx?$/.test(file))) checks.push(run('tsc --noEmit', bin('tsc'), ['--noEmit']));
  // A checkout from before scripts/test.mjs has only Node's own runner.
  const tests = existsSync(path.join(root, 'scripts/test.mjs')) ? ['scripts/test.mjs'] : ['--test', 'tests/*.test.mjs'];
  if (files.some(file => /^(lib|tests)\//.test(file))) checks.push(run('npm test', 'node', ['--import', 'tsx', ...tests]));
  // Both only read files, so they are cheap enough to run whenever anything
  // they cover moved. check-rules is the only thing that looks at a
  // stylesheet; check-docs is the only thing that notices a link left behind
  // by a renamed file.
  checks.push(run('npm run check:rules', 'node', ['scripts/check-rules.mjs']), run('npm run docs:check', 'node', ['scripts/check-docs.mjs']));
}
const ok = (await Promise.all(checks)).every(Boolean);
if (mode === '--stop') {
  // A clean stop closes the ledger; a failing one keeps it, so the turn that
  // fixes the problem is checked against the same files.
  if (ok) for (const file of [ledger, ...abandoned()]) { try { if (file) rmSync(file, { force: true }); } catch { /* left for the next stop */ } }
}
if (!ok) {
  console.error('\nFix the problems above before finishing. Rules: AGENTS.md.');
  process.exit(2);
}
