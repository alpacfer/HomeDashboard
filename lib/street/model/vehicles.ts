// Every vehicle the frame can place, made once: whole cars, cars seen from far
// off, open doors, warning lights, and asCar(), which makes a car of an actor
// each frame. The shapes come from ./cars, and by way of that from ./trucks.
//
// The number that picks a mesh is the car's paint, which is its place in the list of
// lib/street/chassis/makes.ts. Trucks, ambulances and the police are in it as well.

import { VAN, chassis, makes, steer, spring, tread } from '@/lib/street/chassis';
import type { Mesh, Model } from '@/lib/street/render';
import type { Pose } from '@/lib/street/traffic';
import { PI } from './materials';
import { model } from './shapes';
import { type Actor, asset } from './actor';
import { Parts } from './parts';
import { isTruck } from './trucks';
import { busSignals } from './buses';
import { car, door, far, hingeOf, lamps, lit, rims } from './cars';

// One mesh for each make, built when somebody first asks for it: there are eight
// kinds of them for fifty-two makes, and most streets see half. From then on it is an
// ordinary entry of the list.
function each(build: (paint: number) => Mesh): readonly Mesh[] {
  const list: Mesh[] = [];
  makes.forEach((_, paint) => Object.defineProperty(list, paint, {
    configurable: true,
    enumerable: true,
    get() {
      const value = build(paint);
      Object.defineProperty(list, paint, { value, enumerable: true });
      return value;
    },
  }));
  return list;
}
// What each stands on, for the slope of the road.
const axles = makes.map(({ front, rear, track }) => ({ front, rear: -rear, half: track }));
// How far ahead of its middle the headlights are.
const beams = (paint: number) => makes[paint].length / 2 - 0.05;

// From bridge height, silhouettes and lamp colours do most of the work.
// One rigid instance per vehicle, no suspension, tyre meshes or ground queries.
export const motorwayCars = each((paint) => Object.assign(model((m) => far(m, paint)), { beams: beams(paint) }));
// All in one with its wheels, for what is parked, carried or far away. A four-metre car
// beyond 36 m spans about 21 scene pixels on a smaller picture, where the motorway
// silhouettes do for it.
export const distantCars = each((paint) =>
  Object.assign(model((m) => car(m, paint, { near: false, open: false })), { distant: motorwayCars[paint] }));
// The same on its way somewhere, with its lamps on, and those near by, whose wheels
// are parts of their own. When nobody is in it, its lamps are off.
const passingCars = each((paint) => Object.assign(lit(distantCars[paint]), { distant: motorwayCars[paint] }));
const emptyCars = each((paint) => model((m) => car(m, paint, { near: true, open: false })));
const cars = each((paint) => Object.assign(lit(emptyCars[paint]), { beams: beams(paint) }));
// With the driver's door away. A truck keeps it, and drives on with its crane at work.
const openCars = each((paint) => {
  if (isTruck(paint) && makes[paint].style !== 'crane') return cars[paint];
  const mesh = model((m) => car(m, paint, { near: true, open: true }));
  return isTruck(paint) ? Object.assign(lit(mesh), { beams: beams(paint) }) : mesh;
});

// The driver's door, hung on a car that is built open. `a` is the door.
const doors = each((paint) => model((m) => door(m, paint)));
const hinges = makes.map((_, paint) => hingeOf(paint));
export function doorPanel(a: Actor, p: Pose, paint: number, opening: number) {
  const hinge = hinges[paint],
    c = Math.cos(p.angle),
    s = Math.sin(p.angle);
  a.mesh = doors[paint];
  a.x = p.x + hinge.x * c + hinge.z * s;
  a.z = p.z + hinge.x * s - hinge.z * c;
  a.angle = p.angle + opening;
  a.stands = true;
}

// The indicators of each car: those on the left, all four, and those on the right.
const indicators = (sides: number[]) => each((paint) => model((m) => lamps(m, paint, sides)));
export const turnSignals: readonly (readonly Mesh[])[] = [indicators([-1]), indicators([-1, 1]), indicators([1])];
// What blinks on this vehicle: -1 on its left, 1 on its right and 0 all round.
export const blinkers = ({ paint = VAN, kind, mesh }: Actor, side: -1 | 0 | 1) =>
  kind === 'bus' ? busSignals(mesh, side) : turnSignals[side + 1][paint];
// Laid over the body while they are on.
const brakes = each((paint) => model((m) => lamps(m, paint, 'brake')));
const reversing = each((paint) => model((m) => lamps(m, paint, 'reverse')));

// A car standing in a bay. With a list of assets it can be pushed.
export function parkedCar(assets: Actor[] | undefined, m: Model, paint: number) {
  if (!assets) return car(m, paint, { near: false, open: false });
  const { length, width } = makes[paint];
  asset(assets, m, 'parked', length, width, distantCars[paint]);
  assets[assets.length - 1].axles = axles[paint];
}

// Two flat silhouettes give airborne vehicles a contact reference without
// a second lighting pass. The road occludes the patch beneath a ramp.
const flightShadow = model(m => {
  m.floor(-1.75, 0.008, -0.78, 3.5, 1.56, 0x554f59);
  m.floor(-1.45, 0.01, -0.63, 2.9, 1.26, 0x46424c);
});
const underbody = each((paint) => model((m) => {
  const { length, width } = makes[paint];
  m.floor(0.4 - length / 2, 0.008, 0.12 - width / 2, length - 0.8, width - 0.24, 0x403b43);
}));

// The wheels of each, once one of them has been near.
const wheels: ReturnType<typeof rims>[] = [];
// What is under one wheel, and the way the car goes over it.
const track = { x: 0, z: 0, c: 1, s: 0, radius: 0.3, ground: (() => 0) as Parameters<NonNullable<Actor['assemble']>>[0] };
const under = (d: number) => tread(track.ground, track.x - track.c * d, track.z - track.s * d, track.c, track.s, track.radius);

// What a car is made of where it stands: a body on its springs over four wheels.
// One function for every car, which reads all it needs from the car itself.
const assembleCar: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle } = this, paint = this.paint!, ride = this.ride!;
  const lift = this.lift ?? 0, incline = this.incline ?? 0;
  const parts = (this.parts ??= new Parts()).clear();
  // Somebody is at the wheel of whatever has its headlights on.
  const driven = !!this.mesh.beams;
  if (!near) {
    const whole = parts.add((driven ? passingCars : distantCars)[paint]);
    whole.x = x;
    whole.z = z;
    whole.y = ground(x, z) + lift;
    whole.angle = angle;
    whole.pitch = incline;
    return parts.close();
  }
  const { front, rear, radius, track: half } = chassis(paint);
  const { tyre, spokes } = (wheels[paint] ??= rims(paint));
  const c = Math.cos(angle),
    s = Math.sin(angle);
  if (lift > 0.18) {
    const shadow = parts.add(flightShadow);
    shadow.x = x;
    shadow.z = z;
    shadow.y = ground(x, z);
    shadow.angle = angle;
  }
  track.c = c;
  track.s = s;
  track.ground = ground;
  track.radius = radius;
  let sum = 0,
    longitudinal = 0,
    lateral = 0,
    lowest = Infinity;
  for (let corner = 0; corner < 4; corner++) {
    const axle = corner < 2 ? -rear : front, side = corner & 1 ? 1 : -1;
    const zOffset = half * side;
    const wheelX = x + c * axle - s * zOffset,
      wheelZ = z + s * axle + c * zOffset;
    track.x = wheelX;
    track.z = wheelZ;
    const h = under(0);
    lowest = Math.min(lowest, h);
    const heading = angle + (side < 0 ? PI : 0) + (axle > 0 ? steer(ride, front + rear, zOffset) : 0);
    for (let i = 0; i < 2; i++) {
      const part = parts.add(i ? spokes : tyre);
      part.x = wheelX;
      part.z = wheelZ;
      part.y = h + radius + lift + axle * incline;
      part.angle = heading;
      if (i) part.spin = (-side * ride.distance) / radius;
    }
    const sprung = spring(h, ride.speed, under);
    sum += sprung;
    longitudinal += axle > 0 ? sprung : -sprung;
    lateral += side * sprung;
  }
  // What its driver really does shows at the back, not what the journey had planned.
  const signals = !driven ? 0 : (this.braking ? 1 : 0) + (ride.speed < -0.15 ? 2 : 0);
  for (let i = 0; i < 4; i++) {
    if (i > 1 && !(signals & (i - 1))) continue;
    const part = parts.add(i === 0 ? underbody[paint] : i === 1 ? this.mesh : i === 2 ? brakes[paint] : reversing[paint]);
    part.x = x;
    part.z = z;
    part.y = (i ? sum / 4 : lowest) + lift;
    part.angle = angle;
    part.pitch = i ? ride.pitch + incline + longitudinal / (2 * (front + rear)) : incline;
    part.roll = i ? ride.roll + lateral / (4 * half) : 0;
  }
  return parts.close();
};

// One of those on the motorway.
export function asPassing(a: Actor) {
  a.mesh = motorwayCars[a.paint!];
  a.axles = axles[a.paint!];
}

// Makes a car of an actor whose journey has said where it is, how it rides, and
// its paint. `empty` when its driver has left it, and `open` with the door open, or on a
// recovery truck with a crane while that has a car: see ./rescue.
export function asCar(a: Actor, open = false, empty = false) {
  const paint = a.paint!;
  a.mesh = (open ? openCars : empty ? emptyCars : cars)[paint];
  a.stands = true;
  a.kind = 'car';
  a.key ??= a.id ?? 'pizza-parked';
  a.length = makes[paint].length;
  a.width = makes[paint].width;
  a.open = open;
  a.axles = axles[paint];
  a.assemble = assembleCar;
}
