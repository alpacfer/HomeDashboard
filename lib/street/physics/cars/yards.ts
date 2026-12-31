// The places off the road where a car can be left: the car park behind the corner block,
// the two fuel stations and the court of the pizzeria. Here is only what is there: the
// ground one can drive on, the bays and the pumps, and which roads pass by. How to get
// into one of them and out again is for the driver to find (./planner).
import { stations } from '@/lib/street/plan';
import { HALFWAY, ROUND, baldrianvej, crossovers, gate } from '@/lib/street/plan/paving';
import { bayZ, driveway, lanes, lot, parked, parkingBay, short, shortBay, side as lyngby, sideBay } from '@/lib/street/plan/lot';
import * as gym from '@/lib/street/plan/gym';
import { pizzaBay, pizzaLot, pizzaShed } from '@/lib/street/pizza';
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
  name: 'parking' | 'circle' | 'shell' | 'pizza' | 'gym';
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
// How near to a kerb a wheel goes.
const SHY = 0.2;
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
  // Whoever backs out of the first bay swings a front wheel over the edge.
  [lot.west - 0.5, lot.north + 0.1, lot.east - 0.1, lot.south - 0.1], [driveway.west + SHY, driveway.kerb - 1, driveway.east - SHY, lot.north + 1],
  [lot.east - 0.5, lyngby.north, lyngby.east - 0.1, lyngby.north + lyngby.bays * lyngby.bay], [driveway.west - 0.9, -93, driveway.east + 0.9, driveway.kerb],
];
// Kongelysvej between its kerbs, which bends there: its middle for every metre along it.
const FROM = -58, middle = Array.from({ length: 51 }, (_, i) => roadPose(FROM + i, 0, true).z);
const kongelysvej = (x: number, z: number) => x > FROM && x < FROM + 50 && Math.abs(z - middle[Math.floor(x - FROM)]) < 4.4;
const parking: Yard = {
  name: 'parking', open: (x, z) => within(ground, x, z) || kongelysvej(x, z), box: [FROM, -103, FROM + 50, -66],
  mouths: [{ x: (driveway.west + driveway.east) / 2, z: driveway.kerb, angle: Math.PI / 2 }],
  links: [
    link('farWest', 0, 20, 43, -1, -1, [{ p: east, bikes: false }], [{ p: east, bikes: false }, { p: west, bikes: false }]),
    link('farEast', 0, -43, -18, 1, 1, [], [{ p: east, bikes: false }]),
  ],
};
// Every bay in which nobody stands for good.
const taken = (x: number, z: number) => parked.some(([u, v]) => Math.hypot(u - x, v - z) < 1.3);
// Beside the last one stands a post of the wall, where the door would open.
for (let i = 0; i < lot.bays - 1; i++) if (!taken(parkingBay(i), bayZ)) bay(parking, { x: parkingBay(i), z: bayZ, angle: Math.PI / 2 }, 1);
// Not as far in as those who are always there: whoever comes may have a longer car.
for (const east of [false, true]) for (let i = 0; i < short.bays; i++)
  if (!taken(shortBay(i, east), short.z)) bay(parking, { x: shortBay(i, east), z: short.z + 0.15, angle: -Math.PI / 2 }, -1);
for (let i = 0; i < lyngby.bays; i++) if (!taken(lyngby.x, sideBay(i))) bay(parking, { x: lyngby.x - 0.15, z: sideBay(i), angle: 0 }, -1);

// The forecourts, along Kildegårdsvej as it lies: over the track and the pavement where the
// kerb is low, by one of two ways, and round the pumps. `SLOPE` is
// how far beside it on the track a wheel can be, where that goes up again.
const RIDERS = 7.9, KERB = INNER + LANE, SLOPE = 0.6;
const deck = (u: number, v: number, dir: 1 | -1, turn = 0): Pose => {
  const p = roadPose(u, v);
  return { x: p.x, z: p.z, angle: p.angle + (dir > 0 ? 0 : Math.PI) + turn };
};
const dc = Math.cos(CROSS), ds = Math.sin(CROSS);
function station(name: 'circle' | 'shell', floor: Rect, side: 1 | -1): Yard {
  const list: Rect[] = [floor], gates: number[] = [];
  const over = (from: number, to: number, near: number, far: number) => list.push([from, side > 0 ? near : -far, to, side > 0 ? far : -near]);
  for (const [a, b, hand] of crossovers) if (hand === side) {
    gates.push((a + b) / 2);
    over(a - SLOPE, b + SLOPE, 7, 9.2);
    over(a + SHY, b - SHY, 9, 20);
  }
  const from = gates[0] - 9, to = gates[1] + 9;
  list.push([from - 12, side > 0 ? 1.4 : -7.2, to + 12, side > 0 ? 7.2 : -1.4]);
  const corners = [[from - 12, side], [to + 12, side], [from - 12, side * 45], [to + 12, side * 45]].map(([u, v]) => roadPose(u, v));
  const bikes = { p: deck(gates[0], side * RIDERS, side), bikes: true }, cars = { p: deck(gates[0], side * KERB, side), bikes: false };
  return {
    name, box: [Math.min(...corners.map((p) => p.x)), Math.min(...corners.map((p) => p.z)), Math.max(...corners.map((p) => p.x)), Math.max(...corners.map((p) => p.z))],
    open: (x, z) => within(list, x * dc + z * ds, z * dc - x * ds),
    mouths: gates.map((u) => deck(u, side * 9, side, Math.PI / 2)),
    links: [link(side > 0 ? 'east' : 'west', 1, side > 0 ? from : -to, side > 0 ? to : -from, 1, 1, [bikes], [bikes, cars])],
  };
}
// How far from the middle of an island a car stands beside it.
const BESIDE = 2.42;
const [circleK, shellCo] = stations;
{
  const { x, z, canopy, forecourt } = circleK, middle = x + forecourt[0], v = z + forecourt[1];
  const yard = station('circle', [middle - 13, z + 1.6, middle + 21.5, -17], -1);
  for (const island of [-1, 1]) for (const side of [-1, 1] as const)
    bay(yard, deck(middle + island * canopy * 0.31 + side * BESIDE, v, 1, -Math.PI / 2), 1, side > 0 ? -1 : 1);
}
{
  const { x, z, canopy, forecourt } = shellCo, middle = x - forecourt[0], v = z - forecourt[1];
  const yard = station('shell', [middle - 14, 14, middle + 23, z - 1.6], 1);
  // On the side of the shop there is no room beside the second one.
  for (const [island, side] of [[-1, -1], [-1, 1], [1, -1]] as const)
    bay(yard, deck(middle, v + island * canopy * 0.31 + side * BESIDE, 1), -1, side > 0 ? -1 : 1);
}

// Behind the hedges of the pizzeria, by way of Baldrianvej.
const court = (x: number, z: number) => {
  for (let i = 0; i < 4; i++) {
    const [ax, az] = pizzaLot[i], [bx, bz] = pizzaLot[(i + 1) % 4], long = Math.hypot(bx - ax, bz - az);
    if (((bx - ax) * (z - az) - (bz - az) * (x - ax)) / long < 0.1) return false;
  }
  // The shed stands along one side of it.
  const c = Math.cos(pizzaShed.angle), s = Math.sin(pizzaShed.angle), dx = x - pizzaShed.x, dz = z - pizzaShed.z;
  return Math.abs(dx * c + dz * s) > pizzaShed.length / 2 + SHY || Math.abs(dz * c - dx * s) > pizzaShed.depth / 2 + SHY;
};
// The street as far as its kerbs, over the track where that is low, the lanes of Lyngbyvej,
// and the gate.
const [sx, sz, su, sv] = baldrianvej, long = Math.hypot(su - sx, sv - sz), sc = (su - sx) / long, ss = (sv - sz) / long;
const street = (x: number, z: number) => x > sx && x < su && Math.abs((z - sz) * sc - (x - sx) * ss) < HALFWAY - SHY;
const edge = -7.2, wide = HALFWAY + 1.2;
// The kerb goes round the two corners.
const corner = (x: number, z: number) => {
  const a = ROUND - (edge - x), b = ROUND - Math.abs(z - sv) + HALFWAY;
  return a > 0 && a <= ROUND && b > 0 && a * a + b * b > (ROUND + SHY) ** 2;
};
const lane: Rect[] = [[edge - 0.2, sv - wide, -5, sv + wide], [-5.3, 29, -1.7, 66], [gate.from + SHY, 48, gate.to - SHY, 55]];
const riders = { p: { x: cycleLane(46, 1), z: 46, angle: Math.PI / 2 }, bikes: true }, others = { p: { x: -KERB + INNER, z: 46, angle: Math.PI / 2 }, bikes: false };
const pizza: Yard = {
  name: 'pizza', open: (x, z) => street(x, z) || corner(x, z) || court(x, z) || within(lane, x, z), box: [-42, 28, 0, 86],
  mouths: [{ x: edge - 1.5, z: sv, angle: Math.PI }],
  links: [link('south', 1, 31, 64, 1, 1, [riders], [riders, others])],
};
for (const p of [
  { x: -31.2, z: 65.54, angle: 0.29 }, { x: -20.85, z: 64.28, angle: 0.29 + Math.PI }, { x: -21.3, z: 66.88, angle: 0.29 + Math.PI }, pizzaBay,
]) bay(pizza, p, 1);

// Round the back of the gym, over the setts from Kongelysvej: its ground without the walls
// that stand in it, and the street before it.
const inside = (x: number, z: number) => {
  let odd = false;
  for (let i = 0, j = gym.yard.length - 1; i < gym.yard.length; j = i++) {
    const [ax, az] = gym.yard[i], [bx, bz] = gym.yard[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
const START = -78, bend = Array.from({ length: 51 }, (_, i) => {
  // The middle of the street for every metre of x: it lies aslant here.
  let at = START + i;
  for (let n = 0; n < 6; n++) at += START + i - roadPose(at, 0, true).x;
  return roadPose(at, 0, true);
});
const beforeIt = (x: number, z: number) => {
  if (x < START || x > START + 50) return false;
  const p = bend[Math.floor(x - START)];
  return Math.abs((z - p.z) * Math.cos(p.angle) - (x - p.x) * Math.sin(p.angle)) < 4.4;
};
const westward: Pose = { ...roads.farWest.pose(58, 0, { x: 0, z: 0, angle: 0 }) }, eastward: Pose = { ...roads.farEast.pose(-58, 0, { x: 0, z: 0, angle: 0 }) };
const fitness: Yard = {
  name: 'gym', box: [START, -142, START + 50, -88],
  open: (x, z) => beforeIt(x, z) || inside(x, z) || (x > gym.entry.from + SHY && x < gym.entry.to - SHY && z > -106 && z < -94),
  mouths: [{ x: gym.entry.x, z: gym.entry.z, angle: -Math.PI / 2 }],
  links: [
    // The street bends right here, and a link is straight: so there is one for coming in and
    // another for going out, on either side of the setts.
    link('farWest', 0, 40, 57, 1, 1, [], [{ p: westward, bikes: false }]),
    link('farEast', 0, -80, -58, -1, -1, [{ p: westward, bikes: false }], [{ p: westward, bikes: false }, { p: eastward, bikes: false }]),
    link('farWest', 0, 60, 80, 1, 1, [], [{ p: westward, bikes: false }]),
    link('farEast', 0, -50, -29, -1, -1, [{ p: westward, bikes: false }], [{ p: westward, bikes: false }, { p: eastward, bikes: false }]),
  ],
};
for (let i = 0; i < gym.bays.west; i++) spot(gym.westBay(i));
for (let i = 0; i < gym.bays.north; i++) spot(gym.northBay(i));
function spot([x, z, angle]: readonly [number, number, number]) {
  if (!gym.staying.some(([u, v]) => Math.hypot(u - x, v - z) < 1)) bay(fitness, { x, z, angle }, -1);
}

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
