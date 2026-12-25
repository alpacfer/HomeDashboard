// What `npm run street:profile` makes of V8's samples: whose time it was, by part of the
// engine, by function and by line. Pure, but for `placed`, which asks for the source maps.
import { findSourceMap } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Not work of ours, or no work at all.
const OUTSIDE = new Set(['(root)', '(program)', '(idle)']);
const COLLECTOR = '(garbage collector)';

// Where in our own code a line of what runs is.
export function placed(url, line, root = process.cwd()) {
  if (!url.startsWith('file:')) return { file: url || '(V8)', line };
  const entry = findSourceMap(url)?.findEntry(line - 1, 10_000), file = path.relative(root, fileURLToPath(url)).split(path.sep).join('/');
  return { file, line: entry?.originalLine === undefined ? line : entry.originalLine + 1 };
}

// Which part of the engine a file is: the folder or module under lib/street/, and for the
// two large ones what is inside.
export function partOf(file) {
  // An older version of the engine is kept in a folder of its own: see ./versions.mjs.
  const own = file.replace(/^\.cache\/versions\/[^/]+\//, ''), [, page, rest] = /^lib\/([^/]+)\/(.*)\.ts$/.exec(own) ?? [];
  if (!rest) return own.startsWith('lib/') ? 'lib' : 'outside';
  if (page !== 'street') return page;
  const [first, second, third] = rest.split('/');
  if (first === 'physics' && third) return 'physics/' + second;
  if (first === 'render') return third ? 'render/plates' : 'render/' + second;
  return first;
}

// The tree of a V8 profile as a list: every node with its function, the one that called
// it, and `self`, what was sampled in it alone. `keep` says which samples count: it gets
// the moment of each, in microseconds of the profile's own clock.
export function treeOf({ nodes, samples, timeDeltas, startTime }, keep = () => true) {
  const byId = new Map(nodes.map((node) => [node.id, { ...node.callFrame, ticks: node.positionTicks ?? [], self: 0, all: 0 }]));
  for (const { id, children = [] } of nodes) for (const child of children) byId.get(child).parent = byId.get(id);
  let at = startTime;
  samples.forEach((id, i) => {
    at += timeDeltas[i];
    const node = byId.get(id);
    node.all++;
    if (keep(at)) node.self += timeDeltas[i];
  });
  return [...byId.values()].filter(({ functionName }) => !OUTSIDE.has(functionName));
}

// The same of a heap profile, where a node carries the bytes it asked for.
export function heapTree(head) {
  const list = [];
  const walk = ({ callFrame, selfSize, children }, parent) => {
    const node = { ...callFrame, ticks: [], self: selfSize, all: 0, parent };
    list.push(node);
    for (const child of children) walk(child, node);
  };
  walk(head);
  return list.filter(({ functionName }) => !OUTSIDE.has(functionName));
}

const nameOf = (node) => node.functionName || '(anonymous)';
// Everything a node stands in, itself first.
function* above(node) {
  for (let at = node; at; at = at.parent) yield at;
}
export const inside = (node, name, file) => {
  for (const at of above(node)) if (at.functionName === name && at.url.endsWith(file)) return true;
  return false;
};

// Add up a tree: by part of the engine, and by function its own share and that of all it
// calls. `place` is `placed`, or something simpler for a test.
export function shares(tree, place = placed) {
  const parts = new Map(), functions = new Map();
  let total = 0;
  const known = new Map();
  const where = (node) => {
    const key = node.url + ':' + node.lineNumber + ':' + node.columnNumber;
    if (!known.has(key)) {
      const { file, line } = place(node.url, node.lineNumber + 1);
      known.set(key, { name: nameOf(node), file, line, self: 0, total: 0 });
    }
    return known.get(key);
  };
  for (const sampled of tree) {
    if (!sampled.self) continue;
    // What is built into the language, a sort or a fill, is the work of whoever asked for it.
    let node = sampled;
    if (nameOf(node) !== COLLECTOR) while (!node.url && node.parent) node = node.parent;
    total += sampled.self;
    const own = where(node), part = nameOf(node) === COLLECTOR ? 'garbage collector' : partOf(own.file);
    parts.set(part, (parts.get(part) ?? 0) + sampled.self);
    own.self += sampled.self;
    // A function that calls itself is counted once.
    const seen = new Set();
    for (const at of above(node)) {
      if (!at.url && at !== node) continue;
      const one = where(at);
      if (!seen.has(one)) one.total += sampled.self;
      seen.add(one);
      functions.set(one, one);
    }
  }
  return { total, parts: [...parts].sort((a, b) => b[1] - a[1]), functions: [...functions.values()].sort((a, b) => b.self - a.self) };
}

// What each line of the functions with this name took, in the unit of the tree: V8 counts
// how often it found itself on each. `start` is the line that the function begins on.
export function linesOf(tree, name, place = placed) {
  const lines = new Map();
  for (const { functionName, url, lineNumber, ticks, self, all } of tree) {
    if (functionName !== name || !self || !all) continue;
    const { line: start } = place(url, lineNumber + 1);
    for (const { line, ticks: count } of ticks) {
      const { file, line: at } = place(url, line), key = file + ':' + start + ':' + at;
      lines.set(key, { file, start, line: at, self: (lines.get(key)?.self ?? 0) + (count / all) * self });
    }
  }
  return [...lines.values()].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.start - b.start || a.line - b.line));
}

// The last line of a function that begins on this one, by how far in its end stands. A line
// outside it is no line of its own: V8 builds small functions into the one that calls them,
// and gives the number of their line without saying of which file.
export function endOf(source, start) {
  const depth = source[start - 1].search(/\S/);
  for (let line = start + 1; line <= source.length; line++) {
    const text = source[line - 1], at = text.search(/\S/);
    if (at >= 0 && at <= depth) return '})]'.includes(text[at]) ? line : line - 1;
  }
  return source.length;
}

// When the profiler's clock says what ours does: the first moment it saw a function of ours
// that began at `began`, less that. The two need not count from the same start.
export function apart({ nodes, samples, timeDeltas, startTime }, name, began) {
  const ids = new Set(nodes.filter((node) => node.callFrame.functionName === name).map((node) => node.id));
  let at = startTime;
  for (let i = 0; i < samples.length; i++) {
    at += timeDeltas[i];
    if (ids.has(samples[i])) return at - began;
  }
  throw new Error('The profiler never saw ' + name + '.');
}

// A piece of source with what each line took, and dots for the lines far from any that
// took something. `spent` gives the number for a line.
export function listing(source, spent, hot, near = 2) {
  const shown = [];
  let skipped = false;
  for (let line = 1; line <= source.length; line++) {
    let close = false;
    for (let at = line - near; at <= line + near && !close; at++) close = spent(at) > 0;
    if (!close) { skipped = shown.length > 0; continue; }
    if (skipped) shown.push(''.padStart(13) + '...');
    skipped = false;
    const took = spent(line) ?? 0;
    shown.push((took >= 0.5 ? took.toFixed(0) : '').padStart(6) + (took >= hot ? ' *' : '  ') + String(line).padStart(5) + '  ' + source[line - 1]);
  }
  return shown;
}

// The frames that took longest, as stretches of time: `frames` are [from, to], and `share`
// of them are wanted.
export function slowest(frames, share) {
  const count = Math.max(1, Math.round(frames.length * share));
  return frames.toSorted((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, count).sort((a, b) => a[0] - b[0]);
}
// Whether a moment is in one of these stretches, which are in order. Asked for moments in
// order too.
export function within(stretches) {
  let i = 0;
  return (at) => {
    while (i < stretches.length && at > stretches[i][1]) i++;
    return i < stretches.length && at >= stretches[i][0];
  };
}
