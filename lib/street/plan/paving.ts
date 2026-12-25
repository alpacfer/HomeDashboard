// How high the ground is where: the roads, the cycle tracks beside them and what is
// raised in between. The road is the lowest. A cycle track lies a kerb higher, the
// pavement another, and the islands in the middle of the road are as high as that.
//
// Every road and every cycle track is a row of convex areas here. The model lays them,
// cuts them out of whatever else is on the ground, and sets a kerb wherever one is
// higher than the other: see lib/street/model/kerbs.ts.
import {
  CROSS, EAST, JOIN, NORTH, STOPS, WEST, WEST_BEND, bridgeLane, cycleLane, islands, junctionAt, roadPose, trackWidth,
} from '../traffic';
import { straights } from '../plan';
import { turning, type Corner } from './clip';
import { streets } from './houses';
import { driveway, lot } from './lot';

// Metres above the land. What is on the road lies in layers, a few millimetres apart:
// the asphalt, the lines, the bridge over that with lines of its own, the patch where two
// roads cross, the cycle track that goes over it, its blue, and the marks on that.
export const LEVEL = {
  road: 0.02, line: 0.023, deck: 0.026, deckLine: 0.029, patch: 0.032, crossing: 0.035, paint: 0.038, over: 0.041,
  // Where cars drive over a pavement and a track, and the pavement of a side street.
  drop: 0.05, track: 0.09, side: 0.12, pavement: 0.15, island: 0.17,
} as const;

// `rank` says whose ground it is where two of them meet: an island, then a road, then a
// track or a place where cars leave the road, and last a side street. `kind` is what it
// is made of.
export type Area = {
  kind: 'island' | 'road' | 'street' | 'track' | 'deckTrack' | 'crossover' | 'setts'; rank: 0 | 1 | 2 | 3; corners: Corner[];
};

// Lyngbyvej is as wide as from the hedge over the motorway to the track on the west side,
// and from the planted bed on the east side.
export const VERGE = 2.1, BED = 37.5, KERB = 5.3;
const FAR = 270;
const kerbside = (side: number) => (side > 0 ? -KERB : EAST + KERB);

const rectangle = (x0: number, z0: number, x1: number, z1: number, y: number): Corner[] =>
  [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
const steps = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const across = (at: number, off: number, north: boolean, y: number): Corner => {
  const p = roadPose(at, off, north);
  return [p.x, y, p.z];
};

const roads: Area[] = [1, -1].map((side): Area => ({
  kind: 'road', rank: 1,
  corners: rectangle(Math.min(kerbside(side), side > 0 ? VERGE : BED), -FAR, Math.max(kerbside(side), side > 0 ? VERGE : BED), FAR, LEVEL.road),
}));
// Ellegårdsvej is narrower than the square, up to the junction.
const WIDER = -8, roadHalf = (at: number) => (at < WIDER ? 6.62 : 7.3);
// The two roads across, in pieces that follow their bends, with a pavement along either
// side: how far from the middle that starts and ends.
export const decks = [false, true].flatMap((north) => straights[north ? 'north' : 'south'].flatMap(([from, to, edge]) => {
  const round = north ? 9 : 6, wider = !north && to === 0 ? [WIDER] : [];
  const at = [from, ...[1 / 3, 2 / 3, 1].map((f) => from + f * round), ...wider, ...[1, 2 / 3, 1 / 3].map((f) => to - f * round), to];
  return at.slice(1).map((b, i) => ({ north, from: at[i], to: b, half: north ? Math.min(5.25, edge - 1.5) : roadHalf(at[i]), edge }));
}));
// Some of the width of such a piece: from one distance to the right of the middle to another.
export function lengthwise({ north, from, to }: { north: boolean; from: number; to: number }, left: number, right: number, y: number): Corner[] {
  return [across(from, left, north, y), across(to, left, north, y), across(to, right, north, y), across(from, right, north, y)];
}
for (const piece of decks) roads.push({ kind: 'road', rank: 1, corners: lengthwise(piece, -piece.half, piece.half, LEVEL.deck) });

// Where a car leaves the road for one of the fuel stations: how far along the road, and
// on which side of it.
export const crossovers = [[60.4, 66.15, -1], [70.4, 76.15, -1], [81.7, 87.45, 1], [103.7, 109.45, 1]] as const;

// A track goes down to the road where cars cross it. These are the stretches where it is
// low, and how low. It takes a metre and a bit to get there.
type Low = readonly [from: number, to: number, height: number];
const RAMP = 1.2;
function heightAt(lows: readonly Low[], at: number) {
  let height: number = LEVEL.track;
  for (const [from, to, low] of lows)
    height = Math.min(height, low + ((LEVEL.track - low) * Math.max(from - at, at - to, 0)) / RAMP);
  return height;
}
const tracks: Area[] = [];
// One track, as pieces from bend to bend and from slope to slope. `section` is a line
// across it.
function lay(kind: Area['kind'], bends: number[], lows: readonly Low[], section: (at: number, y: number) => [Corner, Corner]) {
  const all = [...bends, ...lows.flatMap(([a, b]) => [a - RAMP, a, b, b + RAMP])].sort((a, b) => a - b);
  const at = all.filter((d, i) => !i || d - all[i - 1] > 1e-6);
  for (let i = 1; i < at.length; i++) {
    const [a, b] = section(at[i - 1], heightAt(lows, at[i - 1])), [d, c] = section(at[i], heightAt(lows, at[i]));
    tracks.push({ kind, rank: 2, corners: [a, d, c, b] });
  }
}
for (const side of [1, -1]) {
  // Beside Lyngbyvej: low between the two zebras of each junction.
  const lows = [false, true].map((north): Low => {
    const { z, arms, slope } = junctionAt(side, north), centre = z - side * 6.22 * slope;
    return [centre + arms[0] + 1.3, centre + arms[1] - 1.3, LEVEL.crossing];
  });
  const stop = (side > 0 ? STOPS.south : STOPS.north).z;
  lay('track', [-FAR, ...steps(stop - 18, stop + 18, 2), FAR], lows, (z, y) => {
    const x = cycleLane(z, side), near = (side * trackWidth) / 2;
    return [[x - near, y, z], [x + near, y, z]];
  });
}
// The same beside the road across: low from one zebra to the next, on the way over
// Lyngbyvej. What is so far along the road, for a place so far to the right of its middle:
const chainOf = (x: number, off: number, angle: number) => (x + off * Math.sin(angle)) / Math.cos(angle);
const HALF = 0.88;
for (const side of [1, -1]) {
  const lane = side * 8.24, [west, east] = [1, -1].map((s) => junctionAt(s).walk - 1.3);
  const lows: Low[] = [
    [chainOf(-west, side * 7.7, WEST), chainOf(VERGE + 0.4, lane, CROSS), LEVEL.crossing],
    [chainOf(BED - 0.4, lane, CROSS), chainOf(EAST + east, lane, CROSS), LEVEL.crossing],
  ];
  for (const [from, to, hand] of crossovers) if (hand === side) lows.push([from, to, LEVEL.drop]);
  const bends = [JOIN, ...steps(WEST_BEND - 6, WEST_BEND + 6, 2), -21, -14, WIDER - 0.001, WIDER, -7, ...steps(-6, 6, 2), 14, 280];
  lay('deckTrack', bends, lows, (at, y) => {
    const p = bridgeLane(at, side), out = side * HALF;
    // From the kerb of the road, which is nearer the middle in the west.
    return [across(at, side * roadHalf(at), false, y), [p.x - out * Math.sin(p.angle), y, p.z + out * Math.cos(p.angle)]];
  });
}

const drops: Area[] = [
  ...crossovers.map(([from, to, side]): Area =>
    ({ kind: 'crossover', rank: 2, corners: lengthwise({ north: false, from, to }, side * 9.12, side * 10.78, LEVEL.drop) })),
  { kind: 'setts', rank: 2, corners: rectangle(driveway.west, NORTH + 5.25, driveway.east, lot.north, LEVEL.drop) },
];

// Where the kerbs of two roads meet on the outside of a junction they go round the corner,
// in three pieces. `u` and `v` lead away from it along the one and the other.
const ROUND = 2.4;
type Heading = readonly [x: number, z: number];
function rounded(x: number, z: number, u: Heading, v: Heading) {
  const at = (i: number): Corner => {
    const a = ROUND * (1 - Math.sin((i * Math.PI) / 6)), b = ROUND * (1 - Math.cos((i * Math.PI) / 6));
    return [x + a * u[0] + b * v[0], LEVEL.road, z + a * u[1] + b * v[1]];
  };
  return [0, 1, 2].map((i): Area => ({ kind: 'road', rank: 1, corners: [[x, LEVEL.road, z], at(i), at(i + 1)] }));
}
const bends = [1, -1].flatMap((side) => [false, true].flatMap((north) => [-1, 1].flatMap((hand) => {
  const j = junctionAt(side, north), x = kerbside(side) - side * trackWidth, angle = Math.atan(j.slope);
  // The outer edge of the track, or of the road where there is none.
  const off = north ? 5.25 : side > 0 && hand < 0 ? 8.7 : 9.12;
  const z = j.z + (x - j.x) * j.slope + (hand * off) / Math.cos(angle);
  return rounded(x, z, [-side * Math.cos(angle), -side * Math.sin(angle)], [0, hand]);
})));

const lanes = streets.map(([x, z, u, v]): Area => {
  const angle = Math.atan2(v - z, u - x), a = 3.3 * Math.sin(angle), b = 3.3 * Math.cos(angle), y = LEVEL.road;
  return { kind: 'street', rank: 3, corners: [[x + a, y, z - b], [u + a, y, v - b], [u - a, y, v + b], [x - a, y, z + b]] };
});

// The islands in the middle of the roads across, round at both ends.
const middles = islands.map(({ x, z, angle, length, width }): Area => {
  const c = Math.cos(angle), s = Math.sin(angle), u = length / 2, v = width / 2, y = LEVEL.island;
  const shape = [[u, 0.4 * v], [u - 0.6 * v, v], [0.6 * v - u, v], [-u, 0.4 * v], [-u, -0.4 * v], [0.6 * v - u, -v], [u - 0.6 * v, -v], [u, -0.4 * v]];
  return { kind: 'island', rank: 0, corners: shape.map(([a, b]) => [x + a * c - b * s, y, z + a * s + b * c]) };
});

// All of them, with their corners going round with x towards z.
export const paved: readonly Area[] = [...roads, ...bends, ...tracks, ...drops, ...lanes, ...middles].map((o) =>
  (turning(o.corners) > 0 ? o : { ...o, corners: [...o.corners].reverse() }));
