// Who imports whom, for the rules in scripts/check-rules.mjs.
import path from 'node:path';

const IMPORT = /^(?:import|export)\b([^'"]*?)\bfrom\s+['"]([^'"]+)['"]/gm;

// The repository paths one file imports, types left out unless asked for: a
// type is gone before anything runs, so it cannot be loaded in the wrong order.
export function importsOf(file, source, { types = false } = {}) {
  const found = [];
  for (const [, what, from] of source.matchAll(IMPORT)) {
    const names = what.match(/\{([^}]*)\}/)?.[1].split(',').map(name => name.trim()).filter(Boolean) ?? [];
    const onlyTypes = /^\s*type\b/.test(what) || (/^\s*\{/.test(what) && names.length > 0 && names.every(name => name.startsWith('type ')));
    if (onlyTypes && !types) continue;
    const target = from.startsWith('@/') ? from.slice(2) : from.startsWith('.') ? path.posix.join(path.posix.dirname(file), from) : null;
    if (target) found.push(target.replace(/\.(ts|tsx)$/, ''));
  }
  return found;
}

// Groups of files that import each other in a ring. `graph` is a Map from a
// path without its extension to the paths it imports. Tarjan's algorithm.
export function cycles(graph) {
  const index = new Map(), low = new Map(), stack = [], open = new Set(), rings = [];
  const visit = node => {
    index.set(node, index.size);
    low.set(node, index.get(node));
    stack.push(node);
    open.add(node);
    for (const next of graph.get(node) ?? []) {
      if (!graph.has(next)) continue;
      if (!index.has(next)) { visit(next); low.set(node, Math.min(low.get(node), low.get(next))); }
      else if (open.has(next)) low.set(node, Math.min(low.get(node), index.get(next)));
    }
    if (low.get(node) !== index.get(node)) return;
    const ring = [];
    let member;
    do { member = stack.pop(); open.delete(member); ring.push(member); } while (member !== node);
    if (ring.length > 1 || (graph.get(node) ?? []).includes(node)) rings.push(ring.sort());
  };
  for (const node of graph.keys()) if (!index.has(node)) visit(node);
  return rings;
}
