// Where a camera with nobody to hold it may go on its own: over the roofs along the avenue to
// somebody who comes the other way, up out of a garden, down into the car park. Planned from
// what goes on just now and from what is there, never from a list of what comes when.
//
// How such a camera flies is rigs/glide.ts, and along which roads ./ways.
import { land } from '@/lib/street/land';
import { along, centres, halfAt, homes, lidl, roads, type Home, type RoadName } from '@/lib/street/town';
import type { AngleName } from './angles';
import { Focus } from './focus';
import { chain, course, glide, type Move } from './rigs/glide';
import { voyage } from './rigs/voyage';
import { either, mix, part, Subject, type Offer, type Place, type Rig } from './stage';
import { Airway, at, markOf, SQUARE, way, type Mark, type Spot } from './ways';

// Somebody in the town, or on the way there: who, where, and how fast they go.
export type Mover = Spot & { vx: number; vz: number };

// How high over the road, at the beginning, on the way and at the end.
const heights = (salt: number) => {
  const a = 9 + 7 * part(salt, 31), b = 15 + 9 * part(salt, 32), c = 10 + 5 * part(salt, 33);
  return (u: number) => (u < 0.4 ? mix(a, b, smooth(u / 0.4)) : mix(b, c, smooth((u - 0.4) / 0.6)));
};
const smooth = (u: number) => u * u * (3 - 2 * u);

// How long before it is there, for whom it is worth the way, and how far they may be off the
// road that it goes along.
const LONG = [90, 230] as const, OFF = 16;
// How far it goes past the place where they are now, in case they go on.
const PAST = 60;

// From where to fly to somebody, along the road that they are on: from behind them or to meet
// them if they are slow, else to meet them. It begins where a picture can be had at once,
// if `near` knows of any such place. Nothing if they are too far off the road.
export type From = Mark & { to: number };
export function startFor(to: Mover, salt: number, near?: (x: number, z: number) => boolean, mark = markOf(to)): From | undefined {
  if (mark.away > OFF) return;
  const { road, d } = mark, { angle } = at(mark), forward = to.vx * Math.cos(angle) + to.vz * Math.sin(angle), long = roads[road].length, first = part(salt, 21);
  const side = Math.abs(forward) > 2.5 ? Math.sign(forward) : either(salt, 22);
  for (const from of Math.abs(forward) > 7 ? [side] : [side, -side]) for (let i = 0; i < 4; i++) {
    const start = clampTo(road, d + from * mix(...LONG, (first + i / 4) % 1), long), spot = at({ road, d: start });
    if (Math.abs(start - d) > LONG[0] * 0.8 && (!near || near(spot.x, spot.z))) return { road, d: start, to: clampTo(road, d - from * PAST, long) };
  }
}
const clampTo = (road: RoadName, d: number, long: number) => Math.max(road === 'avenue' ? SQUARE + 40 : 6, Math.min(long - 6, d));
export const flightFrom = ({ road, d, to }: From, salt: number) => new Airway(way({ road, d }, { road, d: to }), heights(salt));

export type Seen = { unseen?(name: AngleName): number; seen?(name: AngleName): void };
// Over the roofs to somebody, and then along with them.
export function meeting(actor: Subject['actor'], to: Mover, from: From, salt: number, seen: Seen): Rig {
  const route = flightFrom(from, salt), focus = new Focus(new Subject(actor, to.vx, to.vz)), flight = glide({ name: 'meet', way: route, to: focus, near: 34, seconds: 24 });
  return chain('meet', flight, voyage(focus, salt, { opening: 'aloft', length: 20 + 8 * part(salt, 23), from: flight.here, ...seen }), 7);
}

// Long ways along the roads, by where they begin and end, and where one looks in the end.
type Route = { name: string; from: Mark; to: Mark; aim?: Place };
const crossing = (name: keyof typeof centres): Place => ({ x: centres[name].x, z: centres[name].z, y: land(centres[name].x, centres[name].z) });
const door: Place = { x: lidl.door.x, z: lidl.door.z, y: land(lidl.door.x, lidl.door.z) + 1.5 };
const routes: readonly Route[] = [
  // Off the square, along the first houses.
  { name: 'out', from: { road: 'avenue', d: -120 }, to: { road: 'avenue', d: 215 } },
  { name: 'back', from: { road: 'avenue', d: 190 }, to: { road: 'avenue', d: -130 }, aim: { x: 2, z: 4, y: 1 } },
  { name: 'hill', from: { road: 'avenue', d: 210 }, to: { road: 'avenue', d: 545 } },
  { name: 'roofs', from: { road: 'avenue', d: 790 }, to: { road: 'avenue', d: 460 } },
  { name: 'over', from: { road: 'avenue', d: 640 }, to: { road: 'bridge', d: 40 }, aim: crossing('station') },
  // Over the railway to the Lidl, and in over the car park.
  { name: 'shop', from: { road: 'avenue', d: 800 }, to: { road: 'south', d: 24 }, aim: door },
  { name: 'allé', from: { road: 'allé', d: 285 }, to: { road: 'south', d: 14 }, aim: door },
  { name: 'south', from: { road: 'south', d: 280 }, to: { road: 'bridge', d: 90 }, aim: crossing('lidl') },
  { name: 'north', from: { road: 'north', d: 235 }, to: { road: 'avenue', d: 860 }, aim: crossing('station') },
];
export const routeNames = routes.map(({ name }) => name);
export function route(name: string, salt: number): Rig {
  const { from, to, aim } = routes.find((one) => one.name === name)!, path = new Airway(way(from, to), heights(salt));
  return glide({ name, way: path, aim, near: 26, seconds: Math.min(34, path.length / 12 + 5) });
}
// Where one of them begins, and how much there is to see there.
const HEAT = 17;
export const flights: readonly Offer[] = routes.map(({ name, from }) => {
  const { x, z } = at(from);
  return { rig: 'flight', family: 'flight', about: 'flight:' + name, heat: HEAT, where: { x, z }, make: (salt) => route(name, salt) };
});

// Up out of the front garden of a house, over its roof, until the whole road is there to see.
// Or down from there to the door, for somebody who comes home.
export function garden(home: Home, salt: number, down = false, subject?: Focus): Rig {
  const { door: d, road, at: where, side } = home, c = Math.cos(d.angle), s = Math.sin(d.angle), ground = land(d.x, d.z) + d.foot;
  const kerb = along(road, where, side * (halfAt(road, where) + 2)), way = either(salt, 5), far = along(road, where + way * 60, 0), mid = along(road, where + way * 10, -side * 2);
  const out = (metres: number, aside: number, up: number): Place => ({ x: d.x + metres * c - aside * s, z: d.z + metres * s + aside * c, y: ground + up });
  // Low over the lawn, up over the hedge, and out over the road.
  const eyes = [out(3.6, way * 1.6, 1.7), out(5.4, way * 0.8, 4.6), { x: mix(d.x + 6 * c, kerb.x, 0.6), z: mix(d.z + 6 * s, kerb.z, 0.6), y: ground + 10 }, { x: mid.x, z: mid.z, y: ground + 17 }];
  const aims = [out(0, 0, 1.3), out(0, 0, 1.2), { x: mix(d.x, far.x, 0.4), z: mix(d.z, far.z, 0.4), y: ground }, { x: far.x, z: far.z, y: land(far.x, far.z) }];
  const move: Move = { name: 'garden', eyes, aims, seconds: 15 + 4 * part(salt, 6), subject: down ? undefined : subject };
  return course(down ? { ...move, eyes: [...eyes].reverse(), aims: [...aims].reverse() } : move);
}

// Moves at places in the town that are worth a look of their own, whoever is there: x, z and
// height above the ground, from where and at what.
type Point = readonly [number, number, number];
type Sight = { name: string; eyes: readonly Point[]; aims: readonly Point[]; seconds: number };
const sights: readonly Sight[] = [
  // High over the car park as on a plan, and down along a row to the doors.
  { name: 'plan', eyes: [[-821, -612, 40], [-820, -618, 27], [-816, -616, 10], [-815, -622, 3]], aims: [[-821, -616, 0], [-821, -624, 0], [-826, -636, 0.5], [-834, -640, 2]], seconds: 22 },
  // Out from under the sign over the bays, with whoever looks for a place.
  { name: 'bays', eyes: [[-812, -646, 3], [-814, -628, 7], [-812, -604, 11]], aims: [[-818, -620, 0.6], [-824, -612, 0], [-830, -632, 1]], seconds: 17 },
  // Along the crossing at the station, over the wires.
  { name: 'wires', eyes: [[-690, -688, 12], [-716, -684, 9], [-742, -676, 11]], aims: [[-712, -708, 0], [-734, -694, 0], [-794, -656, 0]], seconds: 18 },
  // Round the crossing by the Lidl.
  { name: 'corner', eyes: [[-764, -668, 14], [-774, -644, 12], [-803, -630, 9]], aims: [[-796, -656, 0], [-798, -658, 0], [-796, -662, 0]], seconds: 18 },
  // A zebra with a refuge in it, from over the gardens to its end.
  { name: 'refuge', eyes: [[-318, -98, 15], [-330, -112, 8], [-322, -118, 3]], aims: [[-300, -108, 0], [-292, -106, 0], [-292, -106, 0.8]], seconds: 16 },
];
export const sightNames = sights.map(({ name }) => name);
export function sight(name: string, salt: number): Rig {
  const { eyes, aims, seconds } = sights.find((one) => one.name === name)!, turned = part(salt, 9) < 0.35;
  const real = (points: readonly Point[]) => points.map(([x, z, high]) => ({ x, z, y: land(x, z) + high }));
  const [a, b] = [real(eyes), real(aims)];
  return course({ name, eyes: turned ? a.reverse() : a, aims: turned ? b.reverse() : b, seconds: seconds + 3 * part(salt, 10) });
}
export const sightOffers: readonly Offer[] = sights.map(({ name, eyes }) => ({
  rig: 'sight', family: 'flight', about: 'sight:' + name, heat: HEAT - 1, where: { x: eyes[1][0], z: eyes[1][1] }, make: (salt) => sight(name, salt),
}));

export const homeAt = ({ x, z }: Spot, within = 14) => homes.find(({ door: d }) => Math.hypot(d.x - x, d.z - z) < within);
