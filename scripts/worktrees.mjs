// Every checkout of this repository at a glance: `npm run worktrees`.
//
// Answers what an agent needs before it starts and the person needs when it
// ends: who is working where, which server is whose, what is not committed,
// and which worktrees hold nothing that main does not already have. It only
// reads. Removing one is `git worktree remove <path>`, which refuses while the
// worktree has uncommitted files.
//
//   --json    The same as one JSON array.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { HERE, allCheckouts, devServer, mainCheckout } from './lib/checkout.mjs';

const git = (root, ...args) => {
  const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trimEnd() : '';
};
const main = mainCheckout(HERE);
const base = git(main, 'rev-parse', '--verify', '-q', 'origin/main') ? 'origin/main' : 'main';

const rows = allCheckouts().map(root => {
  const [behind = 0, ahead = 0] = git(root, 'rev-list', '--left-right', '--count', base + '...HEAD').split(/\s+/).map(Number);
  // `git cherry` marks a commit whose change is already in the base with '-',
  // so a rebased or squashed-in commit does not count as unmerged work.
  const unmerged = ahead ? git(root, 'cherry', base, 'HEAD').split('\n').filter(line => line.startsWith('+')).length : 0;
  const uncommitted = git(root, 'status', '--porcelain').split('\n').filter(Boolean).length;
  return {
    path: path.relative(main, root) || '.', here: root === HERE,
    branch: git(root, 'branch', '--show-current') || '(detached)',
    last: git(root, 'log', '-1', '--format=%cs'), ahead, behind, unmerged, uncommitted,
    server: devServer(root)?.origin ?? null,
  };
});

if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 2));
else for (const row of rows) {
  const idle = !row.unmerged && !row.uncommitted && !row.server && row.path !== '.';
  console.log((row.here ? '* ' : '  ') + row.path + '  [' + row.branch + ']  ' + row.last);
  console.log('      ' + [
    row.unmerged + ' commit(s) not in ' + base, row.behind + ' behind', row.uncommitted + ' uncommitted file(s)',
    row.server ? 'serving ' + row.server : 'no dev server', ...(idle ? ['holds nothing ' + base + ' lacks'] : []),
  ].join(', '));
}
