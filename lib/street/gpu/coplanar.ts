// Faces that lie in one plane, on top of each other: a poster on a wall, or the end of a bridge in the
// wall that holds the ground back. The processor draws them one after the other, and whichever was
// first stays. The graphics chip draws all at once, and every pixel would show now one and now
// the other. So whoever comes later in the list is moved a little away from the camera, by one step more
// than what lies over it.
import { solid, type Face } from '@/lib/street/render';

// So many steps there are, and nearer than so many metres two planes are one. That is no more than
// what rounding does: the chip tells a millimetre by itself, and a paving stone that lies one above the
// next is not to be moved down into it.
export const DEEPEST = 7;
// One step is about so many metres from as far as a road is seen from above, and what lies less than that under a face
// that is moved has to go down with it: see `solidVertex` in ./shaders/solid.
const DOWN = 0.004;
const NEAR = 0.0001, SLOT = 0.02, TURN = 240;
// Two that only share an edge do not lie on each other.
const EDGE = 0.01;

// Planes are cut into squares of so many metres, and what lies in more than `MANY` of them is asked every time.
const CELL = 12, MANY = 40;
type Flat = { i: number; d: number; way: string; floor: boolean; low: [number, number]; high: [number, number]; shape: number[] };

type Plane = { cells: Map<number, Flat[]>; wide: Flat[]; all: Flat[] };
const known = new WeakMap<Face, number>();
export const stepOf = (face: Face) => known.get(face) ?? 0;

export function steps(faces: readonly Face[]): Uint8Array {
  const back = new Uint8Array(faces.length), planes = new Map<string, Plane>(), moved: Flat[] = [];
  for (const [i, face] of faces.entries()) {
    const flat = flatOf(face, i);
    if (!flat) continue;
    // Rounded a little off the round numbers, which is where the walls are.
    const { d, way } = flat, slot = Math.floor(d / SLOT + 0.31), near = d / SLOT + 0.31 - slot;
    const beside = near < NEAR / SLOT ? slot - 1 : near > 1 - NEAR / SLOT ? slot + 1 : slot;
    for (const at of new Set([slot, beside])) meet(planes.get(way + ' ' + at), flat, (other) => {
      if (back[other.i] >= back[i] && tied(other, flat)) back[i] = Math.min(DEEPEST, back[other.i] + 1);
    });
    keep(planes, way + ' ' + slot, flat);
    if (back[i]) moved.push(flat);
  }
  // Who has been moved may now be lower than what was under it. That goes down as far, and whatever
  // had only just made room for that goes on.
  for (let n = 0; n < moved.length; n++) {
    const flat = moved[n], step = back[flat.i];
    if (!flat.floor) continue;
    for (let slot = Math.floor((flat.d - DOWN * step) / SLOT + 0.31); slot <= Math.floor((flat.d + NEAR) / SLOT + 0.31); slot++) meet(planes.get(flat.way + ' ' + slot), flat, (other) => {
      const under = flat.d - other.d;
      const to = under > NEAR && under < DOWN * step && back[other.i] < step && over(flat, other) ? step : other.i > flat.i && back[other.i] <= step && tied(flat, other) ? Math.min(DEEPEST, step + 1) : 0;
      if (to <= back[other.i]) return;
      back[other.i] = to;
      moved.push(other);
    });
  }
  for (const [i, n] of back.entries()) if (n) known.set(faces[i], n);
  return back;

  function tied(first: Flat, later: Flat) {
    return Math.abs(first.d - later.d) < NEAR && !alike(faces[first.i], faces[later.i]) && over(first, later);
  }
}

function flatOf({ points }: Face, i: number): Flat | undefined {
  if (points.length < 3) return undefined;
  let nx = 0, ny = 0, nz = 0;
  for (let k = 0; k < points.length; k++) {
    const a = points[k], b = points[(k + 1) % points.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const long = Math.hypot(nx, ny, nz);
  if (long < 1e-6) return undefined;
  // It has two sides, and either may be the front.
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), main = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2, side = ([nx, ny, nz][main] < 0 ? -1 : 1) / long;
  nx *= side;
  ny *= side;
  nz *= side;
  const u = main === 0 ? 2 : 0, v = main === 1 ? 2 : 1, way = [nx, ny, nz].map((n) => Math.floor(n * TURN + 0.31)).join();
  const flat: Flat = { i, way, floor: main === 1, d: nx * points[0][0] + ny * points[0][1] + nz * points[0][2], low: [Infinity, Infinity], high: [-Infinity, -Infinity], shape: [] };
  for (const p of points) {
    flat.shape.push(p[u], p[v]);
    flat.low = [Math.min(flat.low[0], p[u]), Math.min(flat.low[1], p[v])];
    flat.high = [Math.max(flat.high[0], p[u]), Math.max(flat.high[1], p[v])];
  }
  return flat;
}

// The squares of its plane that something is in, or nothing if those are too many.
function cellsOf({ low, high }: Flat): number[] | undefined {
  const [c0, r0] = low.map((n) => Math.floor(n / CELL)), [c1, r1] = high.map((n) => Math.floor(n / CELL)), cells: number[] = [];
  if ((c1 - c0 + 1) * (r1 - r0 + 1) > MANY) return undefined;
  for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) cells.push(c * 65536 + r);
  return cells;
}
function keep(planes: Map<string, Plane>, key: string, flat: Flat) {
  let plane = planes.get(key);
  if (!plane) planes.set(key, (plane = { cells: new Map(), wide: [], all: [] }));
  plane.all.push(flat);
  const cells = cellsOf(flat);
  if (!cells) plane.wide.push(flat);
  else for (const at of cells) {
    const cell = plane.cells.get(at);
    if (cell) cell.push(flat);
    else plane.cells.set(at, [flat]);
  }
}
function meet(plane: Plane | undefined, flat: Flat, ask: (other: Flat) => void) {
  if (!plane) return;
  const cells = cellsOf(flat);
  if (!cells) return plane.all.forEach(ask);
  plane.wide.forEach(ask);
  for (const at of cells) plane.cells.get(at)?.forEach(ask);
}

// Two of one plain colour may show through each other as they like.
const alike = (a: Face, b: Face) => a.texture === b.texture && a.colour === b.colour && a.shade === b.shade && a.surface === b.surface && a.texture.pixels === solid.pixels;

const over = (a: Flat, b: Flat) => {
  for (const k of [0, 1]) if (a.high[k] <= b.low[k] + EDGE || b.high[k] <= a.low[k] + EDGE) return false;
  return !apart(a.shape, b.shape) && !apart(b.shape, a.shape);
};
// Whether one of the edges of `a` has all of `b` on its far side. Both bulge outward everywhere.
function apart(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i += 2) {
    const j = (i + 2) % a.length, ex = a[j] - a[i], ey = a[j + 1] - a[i + 1], long = Math.hypot(ex, ey);
    if (long < 1e-6) continue;
    const off = (shape: number[], n: number) => ((shape[n] - a[i]) * ey - (shape[n + 1] - a[i + 1]) * ex) / long;
    let inside = 0;
    for (let n = 0; n < a.length; n += 2) if (Math.abs(off(a, n)) > Math.abs(inside)) inside = off(a, n);
    const side = Math.sign(inside);
    let most = -Infinity;
    for (let n = 0; n < b.length; n += 2) most = Math.max(most, off(b, n) * side);
    if (most <= EDGE) return true;
  }
  return false;
}
