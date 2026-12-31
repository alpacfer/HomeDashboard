// Where people go, and what for: the shops, the doors of the houses, the benches,
// the windows and the view from the bridge, the bus stops, and the far ends of the
// street. What somebody makes of it is ./errands.ts.
import { block, entrances, fronts, opposite, shops, visits } from '@/lib/street/plan';
import { before, climb, front as gymFront, door as gymDoor } from '@/lib/street/plan/gym';
import { pizzaDoor, pizzaHome, pizzaTables } from '@/lib/street/pizza';
import { localPose } from '@/lib/street/platform';
import { bays, spots } from '@/lib/street/physics';
import { land } from '@/lib/street/land';
import { CROSS, STOPS, roadPose, type Direction, type Halt } from '@/lib/street/traffic';
import { POSE } from '@/lib/street/who';
import { lidl, stops } from '@/lib/street/town';
import { edges, names as joints, nearest, nodes, nodeOf, townNodeOf, type Name } from './paths';
import { stationDoor } from '@/lib/street/town/rail';
import { aisles, byWing, paths, townNodes, waitingAt } from './town/net';

export type Kind = 'door' | 'seat' | 'view' | 'rest' | 'table' | 'stop' | 'bike' | 'car' | 'edge';
// What a visit is good for. Everybody runs short of each of these as time passes.
export const wants = ['food', 'goods', 'rest', 'fun', 'care', 'away'] as const;
export type Want = (typeof wants)[number];
export type Place = {
  index: number;
  name: string;
  kind: Kind;
  // Where to stand, which way to face there, and the node of the net it is reached from.
  x: number;
  z: number;
  angle: number;
  node: number;
  // Past the threshold of a door, or on the seat, and how high its floor is.
  inX: number;
  inZ: number;
  y: number;
  offers: Partial<Record<Want, number>>;
  // For how long, in seconds: at least, and how much longer at most.
  least: number;
  most: number;
  // How many can be there at once.
  room: number;
  // What they come out with, and what they do while they are there.
  gives: number;
  pose: number;
  open: boolean;
  // At which door leaves of the model somebody passes: those of a visit, or a stair door.
  visit: number;
  home: boolean;
  // Which bus one waits for there: on the square by the way it goes, and out in the town by
  // the stop.
  stop?: Direction;
  halt?: Halt;
  // The house out in the town that it belongs to, by its number in lib/street/town/homes.ts.
  house?: number;
};

export const places: Place[] = [];
type Spot = { x: number; z: number; angle: number };
function put(name: string, kind: Kind, spot: Spot, offers: Place['offers'], stay: [number, number], more: Partial<Place> = {}) {
  const { x, z, angle } = spot;
  places.push({
    index: places.length, name, kind, x, z, angle, node: nearest(x, z), inX: x, inZ: z, y: 0.15, offers,
    least: stay[0], most: stay[1], room: 1, gives: POSE.walk, pose: POSE.stand, open: false, visit: -1, home: false, ...more,
  });
}
// A door at a front: `reach` metres outside it somebody waits for it to be free.
const INSIDE = 0.7;
function door(name: string, at: Spot, reach: number, offers: Place['offers'], stay: [number, number], more: Partial<Place> = {}) {
  const { x, z, angle } = at, u = -Math.sin(angle), w = Math.cos(angle);
  put(name, 'door', { x: x + u * reach, z: z + w * reach, angle: angle - Math.PI / 2 }, offers, stay,
    { inX: x - u * INSIDE, inZ: z - w * INSIDE, room: 8, ...more });
}
const via = (name: Name) => ({ node: nodeOf(name) });

const shopAt = (i: number) => visits[i];
const names = Object.keys(shops);
const stations = visits.length - 2;
door('market', shopAt(names.indexOf('market')), 2, { goods: 1, food: 0.4 }, [14, 30], { gives: POSE.bag, visit: 0, y: 0.18, ...via('w13') });
door('salon', shopAt(names.indexOf('salon')), 1.7, { care: 1 }, [35, 50], { visit: 1, y: 0.18, ...via('a2') });
door('waxing', shopAt(names.indexOf('waxing')), 1.55, { care: 0.8 }, [30, 40], { visit: 2, y: 0.18, ...via('w9') });
door('wellness', shopAt(names.indexOf('wellness')), 1.55, { care: 0.9, rest: 0.4 }, [40, 50], { visit: 3, y: 0.18, ...via('w8') });
door('circle', shopAt(stations), 2.1, { food: 0.6, goods: 0.4 }, [10, 16], { gives: POSE.bag, visit: stations, y: 0.17, ...via('f1') });
door('shell', shopAt(stations + 1), 1.35, { food: 0.5, goods: 0.4 }, [10, 16], { gives: POSE.bag, visit: stations + 1, y: 0.17, ...via('f4') });
door('pizza', { x: pizzaDoor.x, z: pizzaDoor.z, angle: -Math.PI / 2 }, 1.45, { food: 1.1, fun: 0.2 }, [9, 14], { gives: POSE.box, y: 0.17, ...via('z1') });

// The gym: up the steps and in, and out again an hour older, which is a few minutes here. They
// come from all over, so there is room for many.
door('gym', gymFront(gymDoor.t, 0), before, { care: 1.15, fun: 0.55 }, [70, 170], { room: 24, y: climb(gymFront(gymDoor.t, 0.5).x, gymFront(gymDoor.t, 0.5).z), ...via('kd') });

// The doors of the flats, where people live. lib/street/model/crowd.ts draws their leaves.
const HOME = { rest: 1.1 }, STAY: [number, number] = [24, 60];
const stair = (front: typeof fronts.parking, u: number) => ({ ...front.at(u), angle: front.angle });
for (const u of entrances.parking) door('home', stair(fronts.parking, u), 1.7, HOME, STAY, { home: true, y: 0.2, ...via(u < 15 ? 'p0' : 'p1') });
for (const u of entrances.lyngbyvej) door('home', stair(fronts.lyngbyvej, u), 1.7, HOME, STAY, { home: true, y: 0.2, ...via('w10') });
for (const [i, u] of entrances.ellegardsvej.entries())
  door('home', stair(fronts.ellegardsvej, u), 1.8, HOME, STAY, { home: true, y: 0.2, ...via((['a4', 'a3', 'a2'] as const)[i]) });
// Across Ellegårdsvej, measured from the corner of the outline as in ./model/opposite.
const along = (from: readonly [number, number], to: readonly [number, number], u: number): Spot => {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  return { x: from[0] + u * Math.cos(angle), z: from[1] + u * Math.sin(angle), angle };
};
for (const [i, u] of [0.94, 12.51].entries())
  door('home', along(opposite.flats[1], opposite.flats[0], u), 1.7, HOME, STAY, { home: true, y: 0.2, ...via(i ? 'b3' : 'b2') });
door('rover', along(opposite.shop[1], opposite.shop[0], 6.8), 1.8, { goods: 0.9, fun: 0.5 }, [16, 30], { home: true, gives: POSE.bag, y: 0.2, ...via('r4') });
door('flat', { x: pizzaHome.x, z: pizzaHome.z, angle: -Math.PI / 2 }, 1.45, HOME, STAY, { home: true, y: 0.17, ...via('w25') });

// Benches: two on the wide pavement of Ellegårdsvej, with room for two each, and
// those in the shelters.
const bench = fronts.ellegardsvej;
for (const u of [10.2, 14.6]) for (const v of [-0.42, 0.42]) {
  const seat = bench.at(u + v, 0.65), front = bench.at(u + v, 1.3);
  put('bench', 'seat', { ...front, angle: bench.angle + Math.PI / 2 }, { rest: 0.8, fun: 0.3 }, [16, 40],
    { inX: seat.x, inZ: seat.z, pose: POSE.sit, open: true, ...via(u < 12 ? 'a4' : 'a3') });
}

// Something to look at.
for (const u of [23.1, 27.6, 32.4]) {
  const p = fronts.lyngbyvej.at(u, 1.02);
  put('window', 'view', { ...p, angle: fronts.lyngbyvej.angle - Math.PI / 2 }, { fun: 0.5 }, [4, 9], { pose: POSE.look });
}
for (const u of [24.2, 30.4]) {
  const p = fronts.ellegardsvej.at(u, 1.05);
  put('window', 'view', { ...p, angle: fronts.ellegardsvej.angle - Math.PI / 2 }, { fun: 0.5 }, [4, 9], { pose: POSE.look, ...via(u < 25 ? 'a2' : 'a1') });
}
// Over the railing, down on the motorway.
for (const [at, side] of [[17, -1], [25, -1], [27.5, -1], [18.5, 1], [24, 1], [30, 1]] as const) {
  const p = roadPose(at, side * 10.12);
  put('railing', 'view', { ...p, angle: CROSS + (side * Math.PI) / 2 }, { fun: 0.6, rest: 0.2 }, [7, 16], { open: true, ...via(side < 0 ? 'm0' : 'm1') });
}
// Somewhere to stand about: the paving in front of the market, and that by Røverkøb.
for (const [x, z, angle, name] of [
  [-11.6, -18.9, 0.9, 'a1'], [-14.6, -19.7, 0.4, 'a1'], [-14.5, 9.6, -0.8, 'r0'], [-11.2, 24.2, -1.2, 'r2'], [-15.2, 28.6, -0.6, 'r2'],
  [-10.9, 85, 0.2, 'w23'], [51.4, 14, -2.4, 'h0'],
] as const) put('square', 'rest', { x, z, angle }, { rest: 0.35, fun: 0.35 }, [8, 18], { pose: POSE.phone, open: true, ...via(name) });

// The tables of the pizzeria, for whoever comes out with a pizza.
for (const { x, z } of pizzaTables) for (const side of [-1, 1])
  put('table', 'table', { x: x + side * 0.74, z, angle: side < 0 ? 0 : Math.PI }, {}, [18, 26], { pose: POSE.eat, open: true, ...via('z1') });

// Where one waits for a bus: in a row back from the front door, and on the bench of
// the shelter behind that, which stands further `back` in Kildegårdsvej. In Ellegårdsvej
// there is only the post.
export const DOOR = 4.94;
const waiting: Record<Direction, { lane: number; seats: readonly number[]; back?: number; node: Name }> = {
  south: { lane: 2.35, seats: [4.7, 3.9, 2.2], node: 's1' },
  north: { lane: 2.35, seats: [6.9, 6.1, 4.4], node: 't0' },
  west: { lane: 3.05, seats: [], node: 'a4' },
  east: { lane: 3.05, seats: [4.7, 3.9, 2.2], back: 2.4, node: 'j7' },
};
for (const direction of ['south', 'north', 'west', 'east'] as const) {
  const stop = STOPS[direction], { lane, seats, back = 0, node } = waiting[direction], pole = { x: 0, z: 0, angle: 0 };
  for (let i = 0; i < 6; i++) {
    // Clear of the end of the shelter and of the post.
    const p = localPose(stop, 4.1 - i * 0.95 - (i > 3 ? 0.6 : 0), lane + (i === 3 || i === 5 ? 0.3 : 0), -Math.PI / 2, { ...pole });
    put('stop', 'stop', p, { away: 1 }, [40, 60], { stop: direction, pose: i & 1 ? POSE.phone : POSE.stand, ...via(node) });
  }
  for (const u of seats) {
    const front = localPose(stop, u, 2.86 + back, -Math.PI / 2, { ...pole }), seat = localPose(stop, u, 3.52 + back, 0, { ...pole });
    put('shelter', 'stop', front, { away: 1.02, rest: 0.3 }, [40, 60], { stop: direction, inX: seat.x, inZ: seat.z, pose: POSE.sit, ...via(node) });
  }
}

// Beside each place for a bicycle, for whoever has left one there.
for (const { x, z, footX, footZ } of spots)
  put('bike', 'bike', { x: footX, z: footZ, angle: Math.atan2(z - footZ, x - footX) }, {}, [0, 0]);

// Beside the driver's door in each bay and at each pump.
for (const { x, z, footX, footZ } of bays)
  put('car', 'car', { x: footX, z: footZ, angle: Math.atan2(z - footZ, x - footX) }, {}, [0, 0]);

// The houses out in the town whose people come and go: the front door, further out than its leaf
// swings, and where the path passes the car in the drive. And where one gets to a car on the car
// park of the Lidl, all along its aisles.
export type Dwelling = { house: number; door: number; drive: number };
export const dwellings: readonly Dwelling[] = paths.map(({ home: { index: house, door: { x, z, angle }, walk }, nodes: way }) => {
  const door0 = places.length, last = joints.length + way[way.length - 1], beside = Math.min(1, walk.length - 1);
  door('house', { x, z, angle: angle - Math.PI / 2 }, 1.35, {}, [40, 200], { house, node: last, room: 1 });
  put('drive', 'car', { ...walk[beside], angle: 0 }, {}, [0, 0], { house, node: joints.length + way[beside], room: 9 });
  return { house, door: door0, drive: door0 + 1 };
});
export const lot: readonly number[] = aisles.map((node) => {
  put('lot', 'car', { ...townNodes[node], angle: 0 }, {}, [0, 0], { node: joints.length + node, room: 9 });
  return places.length - 1;
});

// And where one goes over to the stand for bicycles.
put('stand', 'car', { ...nodes[townNodeOf('lidl')], angle: 0 }, {}, [0, 0], { node: townNodeOf('lidl'), room: 9 });
export const byStand = places.length - 1;

// Out in the town: the two doors, where the 164 halts, and the far ends of the roads. From
// the square nobody goes there on foot, since it is half a mile (./town/shopping).
export const town = (() => {
  const from = places.length, inTown = (name: string) => ({ node: townNodeOf(name) });
  const doorOf = (o: Spot) => ({ x: o.x, z: o.z, angle: o.angle - Math.PI / 2 });
  door('lidl', doorOf(lidl.door), 2.2, { goods: 1.3, food: 0.9 }, [130, 210], { gives: POSE.bag, y: 0.04, ...inTown('lidl') });
  door('station', doorOf(stationDoor), 1.9, { away: 1 }, [30, 60], { y: 0.04, ...inTown('station') });
  // In the wing of the Lidl: a kiosk, a bench beside it, and a pizzeria with tables outside.
  door('kiosk', byWing(4.73, 0.08), 1.5, { goods: 0.6, fun: 0.35, food: 0.35 }, [16, 40], { gives: POSE.bag, y: 0.04, ...inTown('kiosk') });
  door('lago', byWing(15.3, 0.08), 1.5, { food: 1.2, fun: 0.3 }, [24, 60], { gives: POSE.box, y: 0.04, ...inTown('lago') });
  for (const u of [9.25, 9.95]) {
    const front = byWing(u, 1.4), seat = byWing(u, 0.78);
    put('wingBench', 'seat', { ...front, angle: front.angle + Math.PI / 2 }, { rest: 1, fun: 0.25 }, [25, 60], { inX: seat.x, inZ: seat.z, y: 0.04, pose: POSE.sit, open: true, ...inTown('wingBench') });
  }
  for (const u of [15, 19, 23]) for (const side of [-1, 1]) {
    const at = byWing(u + side * 1.25, 3.7);
    put('terrace', 'seat', { ...at, angle: at.angle + (side < 0 ? 0 : Math.PI) }, {}, [30, 60], { y: 0.04, pose: POSE.eat, open: true, ...inTown(u < 18 ? 'tables' : 'lastTable') });
  }
  const node: Record<Halt, string> = { kærvangen: 'kærvangen', stationWest: 'stationWest', lidl: 'lidlStop', stationEast: 'stationEast', ellemosevej: 'ellemosevej' };
  for (const halt of Object.keys(stops) as Halt[]) for (let i = 0; i < 4; i++)
    put('halt', 'stop', waitingAt(halt, i), { away: 0.8 }, [120, 220], { halt, pose: i & 1 ? POSE.phone : POSE.stand, ...inTown(node[halt]) });
  for (const name of ['north', 'south', 'allé']) put(name, 'edge', { ...nodes[townNodeOf(name)], angle: 0 }, { away: 0.7, rest: 0.6 }, [20, 90], { ...inTown(name), room: 99 });
  return places.slice(from);
})();
export const townPlace = (name: string) => town.find((p) => p.name === name || p.halt === name)!.index;

// And out of the picture altogether.
for (const node of edges) put('edge', 'edge', { ...nodes[node], angle: 0 }, { away: 0.55 }, [20, 60], { node, room: 99 });

export const homes = places.filter((p) => p.name === 'home' || p.name === 'flat').map((p) => p.index);
export const levelOf = (p: Place) => (p.home && p.name === 'home' && p.x < -10 && p.z < -20 ? block.level - land(p.x, p.z) : 0);
