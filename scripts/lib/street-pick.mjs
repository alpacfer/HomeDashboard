// What `npm run street:look` finds out about a picture: which face of which thing is at a
// pixel, which lines of our code made that face, and who in the street knows about somebody.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { engine } from './versions.mjs';

// Where a face was made, kept on the face itself, so that a copy of it says the same.
const MADE = Symbol('made'), DEEP = 24;

// From here on every face remembers who asked for it. To be called before anything is
// built, which some models are as soon as their file is read.
export async function rememberMakers(root) {
  const { Model } = await engine('street/render/mesh.ts', root);
  for (const name of ['face', 'wire']) {
    const build = Model.prototype[name];
    Model.prototype[name] = function (...args) {
      const { mesh } = this, before = mesh.length, { stackTraceLimit } = Error;
      build.apply(this, args);
      Error.stackTraceLimit = DEEP;
      const made = new Error();
      Error.stackTraceLimit = stackTraceLimit;
      for (let i = before; i < mesh.length; i++) mesh[i][MADE] ??= made;
    };
  }
}

// The functions of ours in a stack, the innermost first, with where in the code each was: on
// ./line-by-line.mjs that is our own code already. How a wall or a box is made of faces is
// not worth a line.
const DULL = ['lib/street/render/mesh.ts', 'lib/street/street.ts', 'scripts/', '..'];
export function callers(stack, root = process.cwd()) {
  return stack.split('\n').flatMap((text) => {
    const [, name, from, line] = /^\s+at (?:(.*?) \()?((?:file:\/\/)?\/.*?):(\d+):\d+\)?$/.exec(text) ?? [];
    if (!from) return [];
    const file = path.relative(root, from.startsWith('file:') ? fileURLToPath(from) : from).split(path.sep).join('/');
    return DULL.some((dull) => file.startsWith(dull)) ? [] : [{ name: name?.replace(/^(Module|Object)\./, '') ?? '(the file itself)', file, line: Number(line) }];
  });
}
export const makersOf = (face) => (face[MADE] ? callers(face[MADE].stack) : []);

// More faces than this do not go into the lists of an actor: see lib/street/render/pack.ts.
const MOST = 8000;

// Draws one thing at a time where a picture has been drawn already, by the same code, and
// says how near it comes to the camera at one pixel. Nought: it is not there.
export class Probe {
  constructor({ Cast, drawActor, packOf }, { Raster }, lens, shades, hazeStart) {
    this.cast = Object.assign(new Cast(), { count: 1 });
    this.raster = Object.assign(new Raster(lens, new Uint32Array(lens.width * lens.height), shades), { hazeStart });
    this.stage = { lens, raster: this.raster, hidden: () => false };
    Object.assign(this, { drawActor, packOf });
  }

  // `pose` and `distance` as a cast has them. Without them the mesh lies where it was built.
  nearness(mesh, at, pose = [0, 0, 0, 0, 0, 0, 0, 0], distance = 0) {
    const { cast, raster } = this;
    raster.depth[at] = 0;
    cast.poses.set(pose);
    cast.distances[0] = distance;
    for (let from = 0; from < mesh.length; from += MOST) {
      cast.meshes[0] = mesh.length > MOST ? mesh.slice(from, from + MOST) : mesh;
      cast.packs[0] = this.packOf(cast.meshes[0]);
      this.drawActor(this.stage, raster, cast, 0);
    }
    return raster.depth[at];
  }

  // The number of the face that is in front there, found by halves.
  face(mesh, at, pose, distance) {
    const nearest = this.nearness(mesh, at, pose, distance);
    if (!nearest) return -1;
    let from = 0, to = mesh.length;
    while (to - from > 1) {
      const middle = (from + to) >> 1;
      // Of two that are as near the first one drawn stays.
      if (this.nearness(mesh.slice(from, middle), at, pose, distance) === nearest) to = middle;
      else from = middle;
    }
    return from;
  }
}

// How many pixels there are of each number in a picture of numbers, and the box around them.
export function extents(numbers, width) {
  const found = new Map();
  for (let i = 0; i < numbers.length; i++) {
    const number = numbers[i];
    if (!number) continue;
    const x = i % width, y = (i - x) / width;
    let one = found.get(number);
    if (!one) found.set(number, (one = { pixels: 0, west: x, east: x, top: y, bottom: y }));
    one.pixels++;
    if (x < one.west) one.west = x;
    if (x > one.east) one.east = x;
    one.bottom = y;
  }
  return found;
}

// Every object under some others that calls itself `key`, with the way to it: who thinks for
// somebody, and what they think.
export function traces(roots, key, deep = 7) {
  const found = [], seen = new Set(), queue = Object.entries(roots).map(([name, value]) => ({ path: name, value, depth: 0 }));
  for (let i = 0; i < queue.length; i++) {
    const { path, value, depth } = queue[i];
    if (!value || typeof value !== 'object' || ArrayBuffer.isView(value) || seen.has(value)) continue;
    seen.add(value);
    // The faces of a mesh know nobody.
    if (Array.isArray(value) && value[0]?.points) continue;
    if (value.key === key || value.id === key) found.push({ path, value });
    if (depth === deep) continue;
    const inner = value instanceof Map ? [...value].map(([name, one]) => ['.get(' + (typeof name === 'object' ? '...' : JSON.stringify(name)) + ')', one])
      : value instanceof Set ? [...value].map((one, n) => ['{' + n + '}', one])
        : Object.entries(value).map(([name, one]) => [Array.isArray(value) ? '[' + name + ']' : '.' + name, one]);
    for (const [step, one] of inner) queue.push({ path: path + step, value: one, depth: depth + 1 });
  }
  return found;
}

// Anything in the street, short enough to read: fractions to the millimetre, a mesh by its
// size, and no further down than asked.
export function brief(value, deep = 1) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000);
  if (typeof value === 'function') return 'function';
  if (value === null || typeof value !== 'object') return typeof value === 'string' ? "'" + value + "'" : String(value);
  if (ArrayBuffer.isView(value)) return value.constructor.name + '(' + value.length + ')';
  if (Array.isArray(value) && value[0]?.points) return 'mesh of ' + value.length + ' faces';
  const list = value instanceof Map || value instanceof Set ? [...value.values()] : Array.isArray(value) ? value : undefined;
  if (list) {
    if (deep <= 0 && list.some((one) => typeof one === 'object')) return list.length + ' of them';
    return '[' + list.slice(0, 12).map((one) => brief(one, deep - 1)).join(', ') + (list.length > 12 ? ', ... ' + list.length + ' in all' : '') + ']';
  }
  if (deep <= 0) return value.key ?? value.id ? "{ '" + (value.key ?? value.id) + "' }" : '{...}';
  return '{ ' + Object.entries(value).filter(([, one]) => one !== undefined && typeof one !== 'function').map(([name, one]) => name + ': ' + brief(one, deep - 1)).join(', ') + ' }';
}
