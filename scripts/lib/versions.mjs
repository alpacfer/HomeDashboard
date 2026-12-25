// The engine as it was at a commit, for a tool that sets the old against the new.
//
// `npm run bench` and `npm run same` used to need a file saved before the first edit,
// and whoever forgot had nothing to compare with. Git has every version there was, so
// this writes `lib/` of one of them to .cache/versions/, where neither git, eslint nor
// TypeScript looks, and a tool runs itself in that folder: `@/lib/...` is found
// through the tsconfig.json of the folder a process is started in.
//
// Not a worktree: those are for people and agents, and `npm run worktrees` lists them.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE } from './checkout.mjs';

const FOLDER = path.join(HERE, '.cache', 'versions');
// What the engine needs to run by itself, and how many versions are kept.
const PARTS = ['lib', 'tsconfig.json', 'package.json'], KEPT = 4;

const git = (args, input) => execFileSync('git', args, { cwd: HERE, input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] });

export function commitOf(ref) {
  try {
    return git(['rev-parse', '--verify', '--quiet', ref + '^{commit}']).toString().trim();
  } catch {
    throw new Error('Git knows no commit called ' + ref + '.');
  }
}

// Every file that is not as it was at a commit, new ones included. As repository paths.
export function changedSince(ref) {
  const lists = [['diff', '--name-only', '-z', commitOf(ref)], ['ls-files', '--others', '--exclude-standard', '-z']];
  return [...new Set(lists.flatMap((args) => git(args).toString().split('\0')).filter(Boolean))];
}

// What `git cat-file --batch` answers: a line with the size, that many bytes, a line end.
export function* blobs(answer) {
  for (let at = 0; at < answer.length;) {
    const end = answer.indexOf(10, at), size = Number(answer.toString('latin1', at, end).split(' ')[2]);
    if (!Number.isInteger(size)) throw new Error('Git left out ' + answer.toString('latin1', at, end));
    yield answer.subarray(end + 1, end + 1 + size);
    at = end + size + 2;
  }
}

// The folder with the engine of this commit. Written once.
export function versionAt(ref) {
  const commit = commitOf(ref), root = path.join(FOLDER, commit.slice(0, 12));
  if (existsSync(root)) {
    // The last one used is the last one thrown away.
    utimesSync(root, new Date(), new Date());
    return { commit, root };
  }
  const listed = git(['ls-tree', '-r', '-z', commit, '--', ...PARTS]).toString().split('\0').filter(Boolean).map((line) => {
    const [about, file] = line.split('\t');
    return { file, object: about.split(' ')[2] };
  });
  // Under another name until it is whole: a tool that is stopped halfway leaves no
  // version behind that lacks a file.
  const making = root + '.' + process.pid;
  const contents = blobs(git(['cat-file', '--batch'], listed.map(({ object }) => object).join('\n') + '\n'));
  for (const { file } of listed) {
    const to = path.join(making, file);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, contents.next().value);
  }
  if (existsSync(root)) rmSync(making, { recursive: true });
  else renameSync(making, root);
  tidy();
  return { commit, root };
}

function tidy() {
  const made = readdirSync(FOLDER).filter((name) => /^[0-9a-f]{12}$/.test(name)).map((name) => path.join(FOLDER, name));
  const old = made.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(KEPT);
  for (const folder of old) rmSync(folder, { recursive: true });
}

// A module of the engine in the folder this process was started in, so that one and the
// same script can play any version. Another `root` is another version beside it, for a
// process that runs on ./line-by-line.mjs.
export const engine = (file, root = '.') => import(pathToFileURL(path.resolve(root, 'lib', file)).href);
