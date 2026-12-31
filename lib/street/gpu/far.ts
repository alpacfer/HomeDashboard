// What can still be seen from how far away. The triangles of a plot are sorted by that, those that one
// sees from farthest first, so from any distance the beginning of the list is all there is to draw: a
// window frame of five centimetres is a third of a pixel wide from a hundred metres on, and a
// flower bed that has gone need not be sent through the chip to find that out.
import { SHARPER } from './reach';

// Distances in steps of half as far again, or nearly. A plot is drawn as from the one before its own.
export const BANDS: readonly number[] = Array.from({ length: 13 }, (_, i) => 10 * 2 ** (i / 2));
// How many corners of triangles there are to draw beyond none of the bands, beyond the first, and so
// on: of what is whole, and of what has holes in it or comes and goes.
export const COUNTS = BANDS.length + 1;
export type Counts = { whole: number[]; cut: number[] };
// Thinner than so much of a pixel of a picture of 1280, whose lens has so many of them to a metre a metre
// away, nobody misses it.
const THIN = 0.35, LENS = 772;
const WIRE = 8;

// Which of the counts is that of a distance.
export function bandOf(away: number) {
  let band = 0;
  while (band < BANDS.length && BANDS[band] <= away) band++;
  return band;
}

// Sorts the triangles of a plot where they are, and counts them. The corners are those of ./vertex, one
// every `stride` bytes, and `reaches` is from where to where each of the fades is there.
export function nearestLast({ vertices, indices, runs }: { vertices: ArrayBuffer; indices: Uint32Array; runs: readonly number[] }, reaches: readonly (readonly [number, number])[], stride: number): Counts {
  const whole = runs[0], first = indices.length - runs[runs.length - 1], floats = new Float32Array(vertices), bytes = new Uint8Array(vertices), signed = new Int8Array(vertices), wide = stride / 4;
  // How thin a triangle is: its height over its longest side.
  const thin = (at: number) => {
    const a = indices[at] * wide, b = indices[at + 1] * wide, c = indices[at + 2] * wide;
    const ux = floats[b] - floats[a], uy = floats[b + 1] - floats[a + 1], uz = floats[b + 2] - floats[a + 2];
    const vx = floats[c] - floats[a], vy = floats[c + 1] - floats[a + 1], vz = floats[c + 2] - floats[a + 2];
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz));
    return long ? Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / long : 0;
  };
  // A wire is as wide as can be seen from anywhere, and has no width of its own yet.
  const sight = (at: number) => (bytes[indices[at] * stride + 26] & WIRE ? Infinity : (thin(at) * LENS) / THIN);
  const reach = (at: number) => {
    const fade = signed[indices[at] * stride + 31];
    return fade > 0 ? reaches[fade][1] * SHARPER : Infinity;
  };
  return { whole: sorted(indices.subarray(0, whole), sight), cut: sorted(indices.subarray(first), (at) => reach(first + at)) };
}

function sorted(list: Uint32Array, farthest: (at: number) => number): number[] {
  const many = list.length / 3, order = Array.from({ length: many }, (_, i) => ({ i, far: farthest(i * 3) })), old = list.slice();
  // Those that are seen from equally far stay as they were.
  order.sort((a, b) => (a.far === b.far ? a.i - b.i : b.far - a.far));
  order.forEach(({ i }, k) => list.set(old.subarray(i * 3, i * 3 + 3), k * 3));
  let left = many;
  return [0, ...BANDS].map((away) => {
    while (left && order[left - 1].far <= away) left--;
    return left * 3;
  });
}
