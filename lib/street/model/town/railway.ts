// The railway from one end of the town to the other: a bed of stones with two tracks, the
// slope beside it up or down to the ground, and the wires over it with what carries them.
// Where all of it runs is in lib/street/town/rail.ts. What it goes under is in ./tunnel,
// and the platform between the tracks in ./platform.
//
// Heights here count from the sea, as the rails do, and not from the land beside them.
import { Model, solid, texture, type Point, type Texture } from '@/lib/street/render';
import { creases, land } from '@/lib/street/land';
import type { Corner } from '@/lib/street/plan/clip';
import { BED, brinkAt, GATE, halfAt, LENGTH, spotAt, TUNNEL, underpass } from '@/lib/street/town/rail';
import { lawn, random } from '../materials';

// Whether a place is on the tile that is being built.
export type Here = (x: number, z: number) => boolean;
// Something that is built in one go, as far as it stands on such a place.
export type Work = (m: Model, here: Here, night: boolean) => void;
const BALLAST = 0x7b6f66, SLEEPERS = 0x9a8d80, STEEL = 0x7d828a, WIRE = 0x3c3f46;
// The top of the stones and of the sleepers, under that of the rails.
export const STONES = 0.2;
const TIES = 0.06;
// Two rails on their sleepers, 0.6 m apart.
const sleepers: Texture = texture(2.4, (x, y) => (Math.abs(y - 26) < 4 || Math.abs(y - 102) < 4 ? 24 : x % 32 < 12 && y > 8 && y < 120 ? 15 : 9));

const grit = random(41), stones: Texture = texture(4, () => 13 + grit() * 6);
stones.coarse = solid.pixels;

// Whole sleepers to a piece. In the tunnel a piece is a bay between two rows of columns.
const PIECE = 14.4, BAYS = 8;
export type Piece = { from: number; to: number; bay: number };
export const pieces: readonly Piece[] = (() => {
  const all: Piece[] = [], run = (from: number, to: number) => {
    const count = Math.max(1, Math.round((to - from) / PIECE));
    for (let i = 0; i < count; i++) all.push({ from: from + (i * (to - from)) / count, to: from + ((i + 1) * (to - from)) / count, bay: -1 });
  };
  run(0, TUNNEL.from);
  const deep = (TUNNEL.to - TUNNEL.from) / BAYS;
  for (let i = 0; i < BAYS; i++) all.push({ from: TUNNEL.from + i * deep, to: TUNNEL.from + (i + 1) * deep, bay: i });
  run(TUNNEL.to, GATE.from);
  all.push({ from: GATE.from, to: LENGTH, bay: 0 });
  return all;
})();
// Where the masts are that hold the wires, along the line: one on either side.
const MASTS = 3;
const masted = ({ bay }: Piece, n: number) => n % MASTS === 0 && bay < 0;
export const mastsOf: readonly number[] = pieces.filter(masted).map(({ from }) => from);
// How much light there is left in a bay by day, from either end towards the middle.
export const daylight = (bay: number) => (bay < 0 ? 1 : [0.62, 0.4, 0.27, 0.2][Math.min(bay, BAYS - 1 - bay)]);

// A place beside the line, as a corner of a face.
const spot = { x: 0, y: 0, z: 0, angle: 0 };
export function beside(d: number, off: number, up: number): Point {
  spotAt(d, off, spot);
  return [spot.x, spot.y + up, spot.z];
}
// What heights from the sea are drawn with.
export const sea = (m: Model) => m.level(0);

// The ground without its grass: what lies between the tops of the slopes, but over the
// tunnel, and what is dug out for the people who go under the tracks.
const well = (a: readonly number[], b: readonly number[], half: number): Corner[] => {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1]), u = ((b[0] - a[0]) / far) * half, v = ((b[1] - a[1]) / far) * half;
  return [[a[0] + v, 0, a[1] - u], [b[0] + v, 0, b[1] - u], [b[0] - v, 0, b[1] + u], [a[0] - v, 0, a[1] + u]];
};
const holes: Corner[][] = [
  // Under the station house the ground would hang below the ceiling of the tunnel.
  ...pieces.filter(({ from, bay }) => bay < 2 || from >= GATE.from).map(({ from, to, bay }) =>
    ([[from, -1], [to, -1], [to, 1], [from, 1]] as const).map(([d, side]) => {
      const [x, , z] = beside(d, side * (bay < 0 ? brinkAt(d, side) : 14), 0);
      return [x, 0, z];
    })),
  well(underpass.steps[0], underpass.steps[1], underpass.half), well(underpass.path[0], underpass.path[1], underpass.half),
];
const reach = holes.map((hole) => [Math.min(...hole.map((p) => p[0])), Math.min(...hole.map((p) => p[2])), Math.max(...hole.map((p) => p[0])), Math.max(...hole.map((p) => p[2]))]);
// Those of them that are on this square of the ground.
export const dug = (x: number, z: number, side: number) => holes.filter((_, i) => reach[i][0] < x + side && reach[i][2] > x && reach[i][1] < z + side && reach[i][3] > z);

// The wires, over the rails: the one that the trains draw from, and the one that carries it,
// which sags between two masts. In the tunnel they are lower.
export const WIRE_HIGH = 5.05, WIRE_LOW = 4.8;
export const wireAt = (d: number) => {
  const near = Math.max(0, Math.min(1, Math.max(TUNNEL.from - d, d - TUNNEL.to) / 30));
  return WIRE_LOW + near * (WIRE_HIGH - WIRE_LOW);
};

// The top of the slope is a little way under the grass.
const rim = (d: number, side: 1 | -1) => beside(d, side * (brinkAt(d, side) + 0.4), 0);
// It bends wherever the ground at its top does.
function slope(deep: Model, a: Point, b: Point, c: Point, d: Point, shade: number) {
  const { across, down, slant } = creases(Math.min(c[0], d[0]), Math.max(c[0], d[0]), Math.min(c[2], d[2]), Math.max(c[2], d[2]));
  const cuts = [0, 1], cut = (from: number, to: number, lines: number[]) => {
    for (const at of lines) if ((at - from) * (at - to) < 0) cuts.push((at - from) / (to - from));
  };
  cut(c[0], d[0], across);
  cut(c[2], d[2], down);
  cut(c[0] - c[2], d[0] - d[2], slant);
  cuts.sort((p, q) => p - q);
  // Two that are almost one are one, and the ends stay where they are.
  for (let i = cuts.length - 2; i > 0; i--) if (cuts[i + 1] - cuts[i] < 0.02 || cuts[i] < 0.02) cuts.splice(i, 1);
  const low = (f: number): Point => [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])];
  const high = (f: number): Point => {
    const x = c[0] + f * (d[0] - c[0]), z = c[2] + f * (d[2] - c[2]);
    return [x, land(x, z) - 0.015, z];
  };
  for (let i = 1; i < cuts.length; i++) {
    const [f, g] = [cuts[i - 1], cuts[i]];
    deep.face([low(f), low(g), high(g), high(f)], 0x6d7f42, lawn, shade);
  }
}

export function railway(m: Model, here: Here) {
  const deep = sea(m);
  for (const [n, { from, to, bay }] of pieces.entries()) {
    const middle = beside((from + to) / 2, 0, 0);
    if (!here(middle[0], middle[2])) continue;
    const a = halfAt(from), b = halfAt(to), shade = daylight(bay);
    const flat = (a0: number, a1: number, b0: number, b1: number, up: number, colour: number, stuff: Texture) =>
      deep.face([beside(from, a0, up), beside(to, b0, up), beside(to, b1, up), beside(from, a1, up)], colour, stuff, shade);
    flat(-a - BED, a + BED, -b - BED, b + BED, -STONES, BALLAST, stones);
    for (const side of [-1, 1]) flat(side * a - 1.2, side * a + 1.2, side * b - 1.2, side * b + 1.2, -TIES, SLEEPERS, sleepers);
    const mast = masted(pieces[n], n), high = [wireAt(from), wireAt(to)], sag = [n % MASTS ? 0.5 : 1.15, (n + 1) % MASTS ? 0.5 : 1.15];
    for (const side of [-1, 1] as const) {
      if (bay < 0) slope(deep, beside(from, side * (a + BED), -STONES), beside(to, side * (b + BED), -STONES), rim(from, side), rim(to, side), side > 0 ? 0.9 : 0.8);
      deep.wire(beside(from, side * a, high[0]), beside(to, side * b, high[1]), WIRE);
      if (bay < 0) deep.wire(beside(from, side * a, high[0] + sag[0]), beside(to, side * b, high[1] + sag[1]), WIRE);
      if (!mast) continue;
      const foot = spotAt(from, side * (a + BED - 0.42)), at = deep.at(foot.x, foot.y - STONES, foot.z, foot.angle);
      at.box(-0.1, 0, -0.1, 0.2, high[0] + 1.6, 0.2, STEEL);
      const arm = (up: number, on: number) => deep.wire([foot.x, foot.y + up, foot.z], beside(from, side * a, on), STEEL);
      arm(high[0] + 1.3, high[0] + sag[0]);
      arm(high[0] + 0.35, high[0] + sag[0]);
      arm(high[0] + 0.35, high[0] + 0.05);
    }
  }
}

// By night the lamps of the platform shine on what stands under them. It lies too deep for
// the pools of light that the renderer lays on the streets, and so it says so itself.
export function underLamps(m: Model, night: boolean, draw: () => void) {
  const from = m.mesh.length;
  draw();
  if (!night) return;
  for (let i = from; i < m.mesh.length; i++) {
    const face = m.mesh[i];
    if (face.colour > 0xffffff) continue;
    face.colour |= 0x1000000;
    face.shade *= 0.5;
  }
}
