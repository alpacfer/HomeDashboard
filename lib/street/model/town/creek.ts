// The creek from close by and from afar: its bed between two slopes with reeds on them, the
// water at the bottom, the walls where it goes under the ground, the ways on either side, and
// what stands along them. Where all of it is comes from lib/street/town/creek.ts.
import { Model, solid, type Point } from '@/lib/street/render';
import { creases, land } from '@/lib/street/land';
import { benches, DEEP, HALF, lamps, onStreet, paths, RIM, runs, WATER } from '@/lib/street/town/creek';
import type { Corner } from '@/lib/street/plan/clip';
import { asphalt, brick, dark, lamp, lawn, paving, PI, white } from '../materials';
import { aside } from '../details/aside';
import { blades, rod } from '../details/kit';
import { sign } from '../signs';
import { lay } from './ground';
import { sea, type Here } from './railway';

type Spot = readonly [x: number, z: number];
type Section = { at: Spot; u: number; v: number };
// A line cut into pieces no longer than this, and at each cut the way across it, so that two
// pieces meet without a gap on the outside of a bend.
const PIECE = 11;
function sections(line: readonly Spot[]): Section[] {
  const all: Spot[] = [];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / PIECE);
    for (let k = 0; k < n; k++) all.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  all.push(line[line.length - 1]);
  const way = (i: number) => {
    const [ax, az] = all[i], [bx, bz] = all[i + 1], far = Math.hypot(bx - ax, bz - az);
    return [(bx - ax) / far, (bz - az) / far];
  };
  return all.map((at, i) => {
    const [a, b] = [way(Math.max(0, i - 1)), way(Math.min(all.length - 2, i))], c = a[0] + b[0], s = a[1] + b[1], far = Math.hypot(c, s), wide = 1 / Math.max(0.6, (a[0] * c + a[1] * s) / far);
    return { at, u: (-s / far) * wide, v: (c / far) * wide };
  });
}
const beside = ({ at, u, v }: Section, off: number): Spot => [at[0] + u * off, at[1] + v * off];
const streams = runs.map(sections), ways = Object.values(paths).map(({ kind, line }) => ({ kind, line: sections(line) }));

// The ground without its grass, a piece at a time.
const holes: Corner[][] = streams.flatMap((line) => line.slice(1).map((b, i): Corner[] => {
  const a = line[i];
  return [beside(a, -RIM), beside(b, -RIM), beside(b, RIM), beside(a, RIM)].map(([x, z]) => [x, 0, z]);
}));
const reach = holes.map((hole) => [Math.min(...hole.map((p) => p[0])), Math.min(...hole.map((p) => p[2])), Math.max(...hole.map((p) => p[0])), Math.max(...hole.map((p) => p[2]))]);
export const ditch = (x: number, z: number, side: number) => holes.filter((_, i) => reach[i][0] < x + side && reach[i][2] > x && reach[i][1] < z + side && reach[i][3] > z);

const level = ({ at: [x, z] }: Section) => land(x, z) - DEEP;
const BANK = 0x74803f, REED = [0xa3935a, 0x8c8a4a, 0xb3a266, 0x7d8a42], CONCRETE = 0xa09a8e, STEEL = 0x8b929a;

// From the water up to the grass, bent wherever the ground at its top is.
function bank(deep: Model, a: Section, b: Section, side: 1 | -1) {
  const [ax, az] = beside(a, side * RIM), [bx, bz] = beside(b, side * RIM), [px, pz] = beside(a, side * WATER), [qx, qz] = beside(b, side * WATER);
  const { across, down, slant } = creases(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)), cuts = [0, 1];
  const cut = (from: number, to: number, lines: number[]) => { for (const at of lines) if ((at - from) * (at - to) < 0) cuts.push((at - from) / (to - from)); };
  cut(ax, bx, across);
  cut(az, bz, down);
  cut(ax - az, bx - bz, slant);
  cuts.sort((p, q) => p - q);
  const low = (f: number): Point => [px + f * (qx - px), level(a) + f * (level(b) - level(a)), pz + f * (qz - pz)];
  const high = (f: number): Point => { const x = ax + f * (bx - ax), z = az + f * (bz - az); return [x, land(x, z), z]; };
  for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 0.001) deep.face([low(cuts[i - 1]), low(cuts[i]), high(cuts[i]), high(cuts[i - 1])], BANK, lawn, side > 0 ? 0.92 : 0.8);
}
// Reeds and long grass, thickest at the water.
function reeds(deep: Model, a: Section, b: Section, seed: number) {
  const far = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]), angle = Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]), n = Math.round(far / 2.4);
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const f = (i + 0.5) / n, luck = Math.abs((seed * 31 + i * 17 + side * 7) % 13) / 13, up = 0.12 + 0.45 * luck, off = side * (WATER + up * (RIM - WATER));
    const [ax, az] = beside(a, off), [bx, bz] = beside(b, off), y = level(a) + f * (level(b) - level(a)) + up * DEEP;
    deep.at(ax + f * (bx - ax), y - 0.12, az + f * (bz - az), angle + (luck - 0.5) * 0.7).wall(-1.35, 0, 0, 2.7, 0.75 + 0.75 * luck, REED[(seed + i + (side > 0 ? 2 : 0)) & 3], blades, true);
  }
}
// Where it goes under the ground: a wall of concrete with the pipe in it, and a railing.
function head(m: Model, end: Section, turned: number) {
  const [x, z] = end.at, p = m.at(x, 0, z, turned), wide = RIM + 0.35;
  p.box(-wide, -DEEP - 0.2, -0.3, 2 * wide, DEEP + 0.5, 0.32, CONCRETE);
  p.face(Array.from({ length: 8 }, (_, i): Point => [0.62 * Math.cos((i * PI) / 4 + PI / 8), 0.62 * Math.sin((i * PI) / 4 + PI / 8) - DEEP + 0.42, 0.04]), 0x23252a);
  for (let i = 0; i <= 4; i++) rod(p, [-wide + (i * wide) / 2, 0.3, -0.14], [-wide + (i * wide) / 2, 1.15, -0.14], 0.035, STEEL);
  for (const y of [0.72, 1.12]) rod(p, [-wide, y, -0.14], [wide, y, -0.14], 0.035, STEEL);
}

function parkLamp(p: Model, night: boolean) {
  p.box(-0.06, 0, -0.06, 0.12, 3.9, 0.12, 0x5d646b);
  p.box(-0.24, 3.9, -0.24, 0.48, 0.12, 0.48, night ? lamp : white);
  p.box(-0.29, 4.02, -0.29, 0.58, 0.1, 0.58, dark);
  if (night) p.light(0, 3.8, 0);
}
function bench(p: Model) {
  for (const z of [-0.2, 0, 0.2]) p.box(-0.85, 0.42, z - 0.08, 1.7, 0.05, 0.14, 0x8a6a48);
  for (const y of [0.6, 0.78]) p.box(-0.85, y, -0.32, 1.7, 0.13, 0.05, 0x8a6a48);
  for (const x of [-0.68, 0.62]) p.box(x, 0, -0.3, 0.07, 0.8, 0.5, dark);
}
// A hoop of steel over half of the way: two of them, one behind the other, let a bicycle
// through that goes slowly.
function hoop(p: Model, from: number, to: number) {
  for (const z of [from, to]) p.box(-0.03, 0, z - 0.03, 0.06, 1.05, 0.06, STEEL);
  for (const y of [0.55, 1.02]) p.box(-0.03, y, Math.min(from, to), 0.06, 0.06, Math.abs(to - from), STEEL);
}
const post = (p: Model, kind: 'shared' | 'yield', y = 2.35) => {
  p.box(-0.04, 0, -0.04, 0.08, y + 0.4, 0.08, STEEL);
  sign(p, kind, y, 0.05);
};
const angleOf = ([a, b]: readonly Spot[]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const last = (line: readonly Spot[]): readonly Spot[] => [line[line.length - 1], line[line.length - 2]];
const { head: lane, bikeNorth, bikeSouth, gravelNorth, gravelSouth } = paths;
// What stands at one end of a way: at its first place, looking along it.
const standing: readonly { ends: readonly Spot[]; build: (p: Model) => void }[] = [
  ...[lane.line, last(lane.line)].map((ends) => ({ ends, build: (p: Model) => {
    hoop(p.at(1.6, 0, 0), -HALF.head - 0.2, 0.1);
    hoop(p.at(3.3, 0, 0), -0.1, HALF.head + 0.2);
  } })),
  { ends: lane.line, build: (p) => post(p.at(0.7, 0, HALF.head + 0.45, PI / 2), 'shared') },
  ...[last(bikeNorth.line), bikeSouth.line].map((ends) => ({ ends, build: (p: Model) => {
    post(p.at(0.7, 0, HALF.bike + 0.4, PI / 2), 'shared');
    post(p.at(0.9, 0, -HALF.bike - 0.4, -PI / 2), 'yield');
    // A stone in the middle keeps the cars out.
    p.box(1.8, 0, -0.14, 0.28, 0.75, 0.28, 0xb5aea0);
  } })),
  ...[last(gravelNorth.line), gravelSouth.line].map((ends) => ({ ends, build: (p: Model) => p.box(1.4, 0, -0.12, 0.24, 0.8, 0.24, 0x6d5138) })),
];

const SURFACE = { bike: [0x827c7c, asphalt], gravel: [0xb9a888, asphalt], head: [0x8d8785, asphalt], bricks: [0xa58a76, paving] } as const;
export function creek(m: Model, here: Here, night: boolean) {
  const deep = sea(m), middle = (a: Section, b: Section) => here((a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2);
  for (const [n, line] of streams.entries()) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    if (!middle(a, b)) continue;
    const point = (s: Section, off: number): Point => { const [x, z] = beside(s, off); return [x, level(s) + 0.1, z]; };
    deep.face([point(a, -WATER - 0.2), point(b, -WATER - 0.2), point(b, WATER + 0.2), point(a, WATER + 0.2)], 0x46565a, solid, 0.95);
    bank(deep, a, b, -1);
    bank(deep, a, b, 1);
    reeds(deep, a, b, n * 40 + i);
    // It looks down the creek from either end.
    const angle = Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]);
    if (i === 1) head(m, a, angle - PI / 2);
    if (i === line.length - 1) head(m, b, angle + PI / 2);
  }
  for (const { kind, line } of ways) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], half = HALF[kind], [colour, texture] = SURFACE[kind], y = kind === 'bricks' ? 0.028 : kind === 'gravel' ? 0.02 : 0.024;
    if (Math.hypot((a.at[0] + b.at[0]) / 2 - onStreet[0], (a.at[1] + b.at[1]) / 2 - onStreet[1]) < 4) continue;
    if (middle(a, b)) lay(m, [beside(a, -half), beside(b, -half), beside(b, half), beside(a, half)].map(([x, z]): Point => [x, y, z]), colour, texture);
  }
  // On Merianvej there is a ramp on either side of it, chequered in white.
  for (const [x, z] of [[-339.6, 15.4], [-303.7, 27]]) if (here(x, z)) {
    const c = Math.cos(0.32), s = Math.sin(0.32), spot = (u: number, v: number): Point => [x + u * c - v * s, 0.03, z + u * s + v * c];
    for (let i = 0; i < 3; i++) for (let j = i % 2; j < 12; j += 2) {
      const u = i * 0.5 - 0.75, v = j * 0.48 - 2.88;
      lay(m, [spot(u, v), spot(u + 0.5, v), spot(u + 0.5, v + 0.48), spot(u, v + 0.48)], white, solid);
    }
  }
  // Along the crossing of bricks a low wall on either side, over the two ends of the creek.
  const [[ax, az], [bx, bz]] = paths.bricks.line;
  if (here(ax, az)) {
    const p = m.at(ax, 0, az, Math.atan2(bz - az, bx - ax)), long = Math.hypot(bx - ax, bz - az);
    for (const z of [-HALF.bricks - 0.3, HALF.bricks]) p.box(2.6, 0, z, long - 4.6, 0.5, 0.3, 0x9a5a48, brick);
  }
  for (const o of lamps) if (here(o.x, o.z)) aside(m.at(o.x, 0, o.z, o.angle), 0.6, 4.1, (p) => parkLamp(p, night));
  for (const o of benches) if (here(o.x, o.z)) aside(m.at(o.x, 0, o.z, o.angle), 1.8, 0.9, bench);
  for (const { ends, build } of standing) if (here(ends[0][0], ends[0][1])) build(m.at(ends[0][0], 0, ends[0][1], angleOf(ends)));
}
