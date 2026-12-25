// Where somebody who goes through the town comes past a place that one can film them from: a
// lamp post, a roof, the verge, their own doorstep, their own car. See rigs/perch.ts.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { halfAt, homes, lampsOf, roads, type RoadName } from '@/lib/street/town';
import { lamps as parkLamps } from '@/lib/street/town/carpark';
import { inFront, lights } from '@/lib/street/town/forecourt';
import type { Clearance } from './clearance';
import { staysInSight, type Post } from './rigs/perch';
import { clamp, either, part, turn, type Place } from './stage';
import { at, markOf, type Spot } from './ways';

export type Mover = Spot & { vx: number; vz: number };
const place = (x: number, z: number, high: number): Place => ({ x, z, y: land(x, z) + high });

// Under the lamp, on its arm over the road, and on those in the car park.
const LAMP = 6.7;
const lamps: readonly Place[] = [
  ...(Object.keys(roads) as RoadName[]).flatMap((name) => lampsOf(roads[name])).map(({ x, z, angle }) => place(x + 0.9 * Math.cos(angle), z + 0.9 * Math.sin(angle), LAMP)),
  ...parkLamps.map(([x, z]) => place(x + 0.7, z, 5.6)),
  // And on the low ones in front of the station, on the side of the house.
  ...lights.map(([u, v]) => inFront(u, v + 0.8)).map(({ x, z }) => place(x, z, 3.3)),
];

// Whether they come past a place before long: neither too near nor too far, and ahead of them
// if they go anywhere.
function comes({ x, z, vx, vz }: Mover, spot: Spot, [least, most]: readonly [number, number], aside: number) {
  const dx = spot.x - x, dz = spot.z - z, far = Math.hypot(dx, dz), speed = Math.hypot(vx, vz);
  if (far < least || far > most) return false;
  if (speed < 0.5) return true;
  const ahead = (dx * vx + dz * vz) / speed;
  return ahead > 0.6 * least && Math.abs(dz * vx - dx * vz) / speed < aside;
}
const nearestTo = <T extends Spot>({ x, z }: Spot, list: readonly T[]) =>
  list.reduce<T | undefined>((best, one) => (!best || Math.hypot(one.x - x, one.z - z) < Math.hypot(best.x - x, best.z - z) ? one : best), undefined);

// Under the lamp that they come past next.
export function lampPost(who: Mover, salt: number): Post | undefined {
  const fast = Math.hypot(who.vx, who.vz) > 3, spot = nearestTo(who, lamps.filter((lamp) => comes(who, lamp, fast ? [24, 85] : [7, 30], 16)));
  return spot && { name: 'lamp', spot, tele: [0.95, 2.4], length: 12 + 6 * part(salt, 1), far: 95 };
}
// The ridge of a roof beside the road, the nearest one with no other roof in front of it.
const houses = homes.map(({ house }) => house);
export function ridge(who: Mover, salt: number, space: Clearance): Post | undefined {
  const fast = Math.hypot(who.vx, who.vz) > 3;
  for (let near = houses.filter((house) => comes(who, house, fast ? [26, 80] : [12, 34], 34)), n = 0; near.length && n < 4; n++) {
    const { x, z } = nearestTo(who, near)!, spot = { x, z, y: space.roof(x, z, 3) + 0.9 };
    if (staysInSight(space, spot, who)) return { name: 'ridge', spot, tele: [1, 2.4], length: 13 + 6 * part(salt, 2), far: 95 };
    near = near.filter((house) => house.x !== x || house.z !== z);
  }
}
// On a pair of steps on the pavement far down the road, over whatever is parked there, with a
// long lens, as they come on and on.
export function longLens(who: Mover, salt: number): Post | undefined {
  const mark = markOf(who), here = at(mark), speed = Math.hypot(who.vx, who.vz), forward = Math.sign(who.vx * Math.cos(here.angle) + who.vz * Math.sin(here.angle));
  if (mark.away > 9 || speed < 2.5 || mark.road === 'bridge') return;
  const long = roads[mark.road].length, d = mark.d + forward * clamp(speed * 7, 34, 92);
  if (d < 12 || d > long - 26) return;
  // On the side they come along, for whoever stays on the pavement.
  const side = forward * either(salt, 4), off = halfAt(roads[mark.road], d) + 0.7, { x, z, angle } = at({ road: mark.road, d }, side * off);
  const spot = place(x, z, 2.7 + 1.3 * part(salt, 5)), on = forward * 1.4;
  return { name: 'lens', spot, to: { ...spot, x: x + on * Math.cos(angle), z: z + on * Math.sin(angle) }, tele: [0.9, 3.1], length: 11 + 4 * part(salt, 6), far: 110 };
}
// From the front door of somebody, over the lawn to the drive and the road. Whoever walks off is
// behind a hedge as soon as they are out at the gate.
const GATE = 12;
export function doorstep(who: Mover, door: { x: number; z: number; angle: number }, salt: number): Post | undefined {
  const far = Math.hypot(who.x - door.x, who.z - door.z);
  if (far < 4 || far > 42) return;
  if (far > GATE && (who.x - door.x) * who.vx + (who.z - door.z) * who.vz > 0.4 * far) return;
  const c = Math.cos(door.angle), s = Math.sin(door.angle), side = either(salt, 7), eye = (out: number, aside: number, high: number) => place(door.x + out * c - aside * s, door.z + out * s + aside * c, high);
  return { name: 'doorstep', spot: eye(1.3, side * 1.7, 1.7), to: eye(1.9, side * 1.1, 1.55), tele: [0.85, 1.7], length: 15 + 5 * part(salt, 8), far: 46 };
}

// Out of their own car, which stands there and waits for them: through the windscreen, or out
// of the boot, whichever side they are on.
const SEEN = 1.05, AWAY = [4.5, 34] as const;
export function fromTheirCar(who: Mover, car: Actor, salt: number): Post | undefined {
  const dx = who.x - car.x, dz = who.z - car.z, far = Math.hypot(dx, dz), length = car.length ?? 4.5;
  if (far < AWAY[0] || far > AWAY[1] || length < 3) return;
  const round = Math.abs(turn(Math.atan2(dz, dx) - car.angle)), front = round < SEEN;
  if (!front && round < Math.PI - SEEN) return;
  const c = Math.cos(car.angle), s = Math.sin(car.angle), y = land(car.x, car.z) + car.y, seat = (ahead: number, aside: number, high: number) => ({ x: car.x + ahead * c - aside * s, z: car.z + ahead * s + aside * c, y: y + high });
  const post = { tele: [0.8, 1.5] as const, length: 14 + 4 * part(salt, 9), far: 40, inside: car };
  return front
    ? { ...post, name: 'windscreen', spot: seat(-0.25, -0.34, 1.24), overlay: 'wheel' }
    : { ...post, name: 'boot', spot: seat(-length / 2 + 0.75, 0.1, 0.95), to: seat(-length / 2 + 0.55, -0.1, 0.98), overlay: 'boot' };
}

// All that there is for somebody just now.
export function postsOf(who: Mover, salt: number, space: Clearance): Post[] {
  return [lampPost(who, salt), ridge(who, salt, space), longLens(who, salt)].filter((post) => !!post);
}
