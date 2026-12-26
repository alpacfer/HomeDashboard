// Where a camera with nobody to hold it may go on its own: over the roofs along the avenue to
// somebody who comes the other way, or up out of a garden. Planned from
// what goes on just now and from what is there, never from a list of what comes when.
//
// How such a camera flies is rigs/glide.ts, and along which roads ./ways.
import { land } from '@/lib/street/land';
import { along, halfAt, homes, roads, type Home, type RoadName } from '@/lib/street/town';
import type { AngleName } from './angles';
import { Focus } from './focus';
import { chain, course, glide, type Move } from './rigs/glide';
import { voyage } from './rigs/voyage';
import { either, mix, part, Subject, type Place, type Rig } from './stage';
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

export const homeAt = ({ x, z }: Spot, within = 14) => homes.find(({ door: d }) => Math.hypot(d.x - x, d.z - z) < within);
