// The places off the road where a car can be left: the car park behind the corner block,
// the two fuel stations and the court of the pizzeria. Here is only what is there: the
// ground one can drive on, the bays and the pumps, and which roads pass by. How to get
// into one of them and out again is for the driver to find (./planner).
import { stations } from '@/lib/street/plan';
import { bayZ, driveway, lanes, lot, parked, parkingBay } from '@/lib/street/plan/lot';
import { pizzaBay, pizzaLot } from '@/lib/street/pizza';
import { CROSS, cycleLane, roadPose, type Pose } from '@/lib/street/traffic';
import type { Approach } from '../junctions';
import { roads, type RoadName } from './network';
import { INNER, LANE, type Foe, type Way } from './ways';

// Somewhere without lights: whoever has the right of way may come at any time.
export const free: Approach = {
  x: 0, z: 0, c: 1, s: 0, outC: 1, outS: 0, stop: 0, far: 0, deck: false, north: true, east: false, open: true,
};

// Those who come along the line through `p`, and have to be let past.
export type Stream = { p: Pose; bikes: boolean };
// A road that passes by, the lane one turns off from or into, between which two places
// along it, and who has to be let past on the way in and on the way out.
export type Link = {
  index: number; road: RoadName; lane: 0 | 1; from: number; to: number; turn: -1 | 1; out: -1 | 1; into: Stream[]; away: Stream[];
  // The middle of it: where the lane is there, and which way it goes.
  x: number; z: number; c: number; s: number; at: number;
};
export type Yard = {
  name: 'parking' | 'circle' | 'shell' | 'pizza';
  // Whether a wheel can stand there, all of it, from one corner to the other, and
  // where one comes in.
  open: (x: number, z: number) => boolean; box: readonly [number, number, number, number]; mouths: readonly Pose[];
  links: Link[];
};
// `pump` is on which side of the car one stands that is left there, if there is one: 1 is
// the right. `end` is the end of the car at which there is room to walk off, 1 for the
// nose, and the foot of the bay is there, on the side of the driver.
export type Bay = Pose & { index: number; yard: Yard; pump: -1 | 0 | 1; end: -1 | 1; footX: number; footZ: number };
export const bays: Bay[] = [];
export const links: Link[] = [];

const DOOR = 1.3, END = 2.5;
function bay(yard: Yard, { x, z, angle }: Pose, end: Bay['end'], pump: Bay['pump'] = 0) {
  const c = Math.cos(angle), s = Math.sin(angle), u = end * END;
  bays.push({ index: bays.length, yard, x, z, angle, pump, end, footX: x + u * c + DOOR * s, footZ: z + u * s - DOOR * c });
}
function link(road: RoadName, lane: 0 | 1, from: number, to: number, turn: -1 | 1, out: -1 | 1, into: Stream[], away: Stream[]): Link {
  const at = (from + to) / 2, { x, z, angle } = roads[road].pose(at, lane * LANE, { x: 0, z: 0, angle: 0 });
  const one = { index: links.length, road, lane, from, to, turn, out, into, away, x, z, c: Math.cos(angle), s: Math.sin(angle), at };
  links.push(one);
  return one;
}
type Rect = readonly [x0: number, z0: number, x1: number, z1: number];
const within = (list: readonly Rect[], x: number, z: number) => {
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (x > r[0] && z > r[1] && x < r[2] && z < r[3]) return true;
  }
  return false;
};

// Behind the corner block, over the setts from Kongelysvej.
const east: Pose = { x: -31, z: lanes.out, angle: 0 }, west: Pose = { x: -31, z: lanes.in, angle: Math.PI };
const ground: Rect[] = [
  [lot.west + 0.3, lot.north + 0.3, lot.east - 0.4, lot.south - 0.4], [driveway.west + 0.2, driveway.kerb - 1, driveway.east - 0.2, lot.north + 1],
  [-58, -99.6, -8, -92.6], [driveway.west - 0.9, -93, driveway.east + 0.9, driveway.kerb],
];
const parking: Yard = {
  name: 'parking', open: (x, z) => within(ground, x, z), box: [-58, -101, -8, -66],
  mouths: [{ x: (driveway.west + driveway.east) / 2, z: driveway.kerb, angle: Math.PI / 2 }],
  links: [
    link('farWest', 0, 20, 43, -1, -1, [{ p: east, bikes: false }], [{ p: east, bikes: false }, { p: west, bikes: false }]),
    link('farEast', 0, -43, -18, 1, 1, [], [{ p: east, bikes: false }]),
  ],
};
// Every bay in which nobody stands for good.
const taken = (x: number, z: number) => parked.some(([u, v]) => Math.hypot(u - x, v - z) < 1.3);
for (let i = 0; i < lot.bays; i++) if (!taken(parkingBay(i), bayZ)) bay(parking, { x: parkingBay(i), z: bayZ, angle: Math.PI / 2 }, 1);
// Not as far in as those who are always there: whoever comes may have a longer car.
bay(parking, { x: -37, z: -81.85, angle: -Math.PI / 2 }, -1);
for (const z of [-79.1, -76.6, -74.1]) if (!taken(-13.45, z)) bay(parking, { x: -13.75, z, angle: 0 }, -1);

// The forecourts, along Kildegårdsvej as it lies: over the pavement by one of two ways,
// and round the pumps.
const RIDERS = 7.9, KERB = INNER + LANE;
const deck = (u: number, v: number, dir: 1 | -1, turn = 0): Pose => {
  const p = roadPose(u, v);
  return { x: p.x, z: p.z, angle: p.angle + (dir > 0 ? 0 : Math.PI) + turn };
};
const dc = Math.cos(CROSS), ds = Math.sin(CROSS);
function station(name: 'circle' | 'shell', gates: readonly number[], floor: Rect, side: 1 | -1): Yard {
  const list: Rect[] = [floor, ...gates.map((u): Rect => [u - 3.4, side > 0 ? 9 : -20, u + 3.4, side > 0 ? 20 : -9])];
  const from = gates[0] - 9, to = gates[1] + 9;
  list.push([from - 12, side > 0 ? 1.4 : -10.2, to + 12, side > 0 ? 10.2 : -1.4]);
  const corners = [[from - 12, side], [to + 12, side], [from - 12, side * 45], [to + 12, side * 45]].map(([u, v]) => roadPose(u, v));
  const bikes = { p: deck(gates[0], side * RIDERS, side), bikes: true }, cars = { p: deck(gates[0], side * KERB, side), bikes: false };
  return {
    name, box: [Math.min(...corners.map((p) => p.x)), Math.min(...corners.map((p) => p.z)), Math.max(...corners.map((p) => p.x)), Math.max(...corners.map((p) => p.z))],
    open: (x, z) => within(list, x * dc + z * ds, z * dc - x * ds),
    mouths: gates.map((u) => deck(u, side * 13, side, Math.PI / 2)),
    links: [link(side > 0 ? 'east' : 'west', 1, side > 0 ? from : -to, side > 0 ? to : -from, 1, 1, [bikes], [bikes, cars])],
  };
}
// How far from the middle of an island a car stands beside it.
const BESIDE = 2.42;
const [circleK, shellCo] = stations;
{
  const { x, z, canopy, forecourt } = circleK, middle = x + forecourt[0], v = z + forecourt[1];
  const yard = station('circle', [middle + 5.2, middle + 15.4], [middle - 13, z + 1.6, middle + 21.5, -17], -1);
  for (const island of [-1, 1]) for (const side of [-1, 1] as const)
    bay(yard, deck(middle + island * canopy * 0.31 + side * BESIDE, v, 1, -Math.PI / 2), 1, side > 0 ? -1 : 1);
}
{
  const { x, z, canopy, forecourt } = shellCo, middle = x - forecourt[0], v = z - forecourt[1];
  const yard = station('shell', [middle - 10, middle + 12], [middle - 14, 14, middle + 23, z - 1.6], 1);
  // On the side of the shop there is no room beside the second one.
  for (const [island, side] of [[-1, -1], [-1, 1], [1, -1]] as const)
    bay(yard, deck(middle, v + island * canopy * 0.31 + side * BESIDE, 1), -1, side > 0 ? -1 : 1);
}

// Behind the hedges of the pizzeria, by way of Baldrianvej.
const court = (x: number, z: number) => {
  for (let i = 0; i < 4; i++) {
    const [ax, az] = pizzaLot[i], [bx, bz] = pizzaLot[(i + 1) % 4], long = Math.hypot(bx - ax, bz - az);
    if (((bx - ax) * (z - az) - (bz - az) * (x - ax)) / long < 0.7) return false;
  }
  return true;
};
const lane: Rect[] = [[-42, 42.7, -8, 49.9], [-9, 40.6, -1.9, 52], [-5.6, 29, -1.7, 66], [-26.2, 49, -19.5, 55]];
const riders = { p: { x: cycleLane(46, 1), z: 46, angle: Math.PI / 2 }, bikes: true }, others = { p: { x: -KERB + INNER, z: 46, angle: Math.PI / 2 }, bikes: false };
const pizza: Yard = {
  name: 'pizza', open: (x, z) => court(x, z) || within(lane, x, z), box: [-42, 28, 0, 86],
  mouths: [{ x: -23, z: 52.5, angle: Math.PI / 2 }],
  links: [link('south', 1, 31, 64, 1, 1, [riders], [riders, others])],
};
for (const p of [
  { x: -31.2, z: 65.54, angle: 0.29 }, { x: -20.85, z: 64.28, angle: 0.29 + Math.PI }, { x: -21.3, z: 66.88, angle: 0.29 + Math.PI }, pizzaBay,
]) bay(pizza, p, 1);

export const yards: readonly Yard[] = [parking, ...new Set(bays.map((b) => b.yard))].filter((y, i, all) => all.indexOf(y) === i);

// Let these past before going on, from somewhere after `after` metres. Without anybody to
// let past it is just the place where one turns off.
export function mind(way: Way, after: number, turn: -1 | 1, streams: readonly Stream[]) {
  const foes: Foe[] = [];
  for (const { p, bikes } of streams) {
    const c = Math.cos(p.angle), s = Math.sin(p.angle);
    let i = Math.round(after / way.step);
    while (i < way.count - 1 && Math.abs((way.z[i] - p.z) * c - (way.x[i] - p.x) * s) > 0.8) i++;
    foes.push({ at: i * way.step, x: way.x[i], z: way.z[i], c, s, bikes });
  }
  const first = foes.reduce((least, f) => Math.min(least, f.at), Infinity), last = foes.reduce((most, f) => Math.max(most, f.at), 0);
  const hold = foes.length ? first - (turn > 0 ? 1.6 : 2.3) : after + 4;
  way.gates.push({ line: hold, hold, clear: Math.max(last, hold) + 3, turn, way: free, side: 1, foes });
  way.gates.sort((a, b) => a.line - b.line);
}
// Where on the way a place is, between `from` and `to` for one that it passes twice.
export function reach(way: Way, x: number, z: number, from = 0, to = Infinity) {
  let best = Math.round(from / way.step), least = Infinity;
  for (let i = best; i < Math.min(way.count, to / way.step); i++) {
    const away = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
    if (away < least) {
      least = away;
      best = i;
    }
  }
  return best * way.step;
}
