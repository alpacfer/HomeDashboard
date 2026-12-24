// What joining several agents' branches did that no test run shows.
//
//   npm run agents:merged -- <start> <branch> [<branch> ...]
//
// <start> is the commit the agents were given; the branches are theirs, already
// merged into the checkout this runs in. It reads git and changes nothing.
//
//   A file two branches wrote. Git joins them without a word when the lines do
//     not touch, and the result is code nobody has read.
//   A branch that wrote files of more than one area of AGENTS.md's table.
//   A test that is gone although no branch removed it, or back although one
//     did. Both happened to tests/street.test.mjs on 24 December 2026, and a
//     lost test is the one failure a green run cannot report.
//
// Exits 1 on any of them. Plain Node, no dependencies.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERE } from './lib/checkout.mjs';
import { rowsFor, tableOf } from './lib/ownership.mjs';

/** The titles of the tests in a source text, as written, in order. */
export function testTitles(source) {
  return [...source.matchAll(/^\s*(?:test|it)(?:\.\w+)?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/gm)].map(match => match[2]);
}

/**
 * The findings, as text. `start` and `merged` are lists of test titles, and a
 * branch is { name, files, titles }. A title is followed wherever it moves, so
 * a test taken to another file is neither lost nor new.
 */
export function mergeProblems({ start, merged, branches, table }) {
  const problems = [];
  const writers = new Map();
  for (const { name, files } of branches) for (const file of files) writers.set(file, [...(writers.get(file) ?? []), name]);
  for (const [file, names] of writers) if (names.length > 1) {
    problems.push(file + ' was written by ' + names.join(' and ') + '. Read the joined file, not the two diffs.');
  }
  for (const { name, files } of branches) {
    const touched = [...new Set(files.flatMap(file => rowsFor(file, table)).filter(row => row.agent).map(row => row.agent))];
    if (touched.length > 1) problems.push(name + ' wrote files of ' + touched.join(' and ') + '. One of those areas had another owner.');
  }
  const before = new Set(start), after = new Set(merged);
  for (const title of new Set([...start, ...branches.flatMap(branch => branch.titles)])) {
    const removedBy = before.has(title) ? branches.filter(branch => !branch.titles.includes(title)).map(branch => branch.name) : [];
    if (!removedBy.length && !after.has(title)) problems.push('test lost in the merge: "' + title + '"');
    if (removedBy.length && after.has(title)) problems.push('test back after ' + removedBy.join(' and ') + ' removed it: "' + title + '"');
  }
  return problems;
}

/** Everything mergeProblems needs, read from a repository. Throws on a name git does not know. */
export function readMerge(root, start, names) {
  const git = (...args) => {
    const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (result.status !== 0) throw new Error((result.stderr || 'git ' + args.join(' ') + ' failed').trim());
    return result.stdout;
  };
  const titles = ref => git('ls-tree', '-r', '--name-only', ref, 'tests/').split('\n').filter(file => file.endsWith('.test.mjs'))
    .flatMap(file => testTitles(git('show', ref + ':' + file)));
  git('rev-parse', '--verify', '-q', start + '^{commit}');
  const missing = names.filter(name => {
    git('rev-parse', '--verify', '-q', name + '^{commit}');
    return spawnSync('git', ['-C', root, 'merge-base', '--is-ancestor', name, 'HEAD']).status !== 0;
  });
  return {
    missing, start: titles(start), merged: titles('HEAD'), table: tableOf(root),
    branches: names.map(name => ({ name, files: git('diff', '--name-only', start + '...' + name).split('\n').filter(Boolean), titles: titles(name) })),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [start, ...names] = process.argv.slice(2);
  if (!start || start === '--help' || !names.length) {
    console.log('npm run agents:merged -- <start commit> <branch> [<branch> ...]\n\nRun it where the branches have been merged and committed.');
    process.exit(start === '--help' ? 0 : 1);
  }
  let merge;
  try { merge = readMerge(HERE, start, names); } catch (error) { console.error(error.message); process.exit(1); }
  for (const { name, files } of merge.branches) {
    const byRow = new Map();
    for (const file of files) {
      const where = rowsFor(file, merge.table)[0]?.agent ?? 'shared';
      byRow.set(where, [...(byRow.get(where) ?? []), file]);
    }
    console.log(name + (files.length ? '' : '  wrote nothing'));
    for (const [where, list] of byRow) console.log('  ' + where + ': ' + list.join(', '));
  }
  const problems = [...merge.missing.map(name => name + ' is not merged into this checkout yet.'), ...mergeProblems(merge)];
  if (problems.length) { console.error('\n' + problems.length + ' to look at:\n  ' + problems.join('\n  ')); process.exit(1); }
  console.log('\nOne writer a file, one area a branch, and all ' + merge.merged.length + ' tests accounted for.');
}
