// Every vehicle the frame can place, made once: whole cars, cars seen from far
// off, open doors, warning lights, and asCar(), which makes a car of an actor
// each frame. The shapes come from ./cars and ./trucks.
//
// The number that picks a mesh is the car's paint: 0 to 15 are cars, as listed
// in ./cars. motorwayCars goes on with 16, the goods vehicle, and 17, the
// ambulance; a new one is 18 and makes that list longer. lib/street/agents.ts
// decides how often each drives by.

import { chassis, steer, spring } from '@/lib/street/chassis';
import { Model, type Mesh } from '@/lib/street/render';
import type { Pose } from '@/lib/street/traffic';
import { PI, turn, white, dark, glass, lamp } from './materials';
import { model } from './shapes';
import { type Actor, asset } from './actor';
import { Parts } from './parts';
import { paints, bodyShape, car, doors, wheels } from './cars';
import { ambulance, commercial } from './trucks';

// From bridge height, silhouettes and lamp colours do most of the work.
// One rigid instance per vehicle, no suspension, tyre meshes or ground queries.
export const motorwayCars = Array.from({ length: 18 }, (_, i) =>
  model((m) => {
    if (i === 17) return ambulance(m, false);
    if (i === 16) return commercial(m);
    const compact = i % 5 === 2,
      van = i === 15;
    const colour = i >= 14 ? white : paints[i % paints.length];
    const rear = compact ? -1.66 : -2,
      nose = compact ? 1.87 : 2.13;
    const height = van ? 2.06 : i % 5 === 3 ? 1.26 : i % 5 === 4 ? 1.7 : 1.52;
    const back = van ? rear : i % 5 === 0 ? -1.78 : -1.22;
    m.box(rear, 0.22, -0.87, nose - rear, 0.65, 1.74, colour);
    m.box(back, 0.87, -0.76, 0.84 - back, height - 0.87, 1.52, glass);
    m.floor(back, height + 0.01, -0.76, 0.6 - back, 1.52, colour);
    if (i === 14) m.box(-0.2, height + 0.02, -0.53, 0.22, 0.13, 1.06, 0x13796ff);
    for (const side of [-1, 1]) {
      const flank = m.at(0, 0, side * 0.88, side > 0 ? 0 : PI);
      for (const axle of [rear + 0.65, nose - 0.71]) {
        const x = side * axle;
        // A single convex face keeps the motorway batch inexpensive.
        flank.face([[x-0.31,0.17,0],[x-0.14,0,0],[x+0.14,0,0],[x+0.31,0.17,0],
          [x+0.31,0.42,0],[x+0.14,0.59,0],[x-0.14,0.59,0],[x-0.31,0.42,0]],dark);
      }
      m.at(nose + 0.01, 0, side * 0.59, -turn).wall(-0.17, 0.58, 0, 0.34, 0.15, lamp);
      m.at(rear - 0.01, 0, side * 0.59, turn).wall(-0.17, 0.53, 0, 0.34, 0.18, 0x1de3928);
    }
  }),
);

export const distantCars = Array.from({ length: 16 }, (_, i) => model((m) => car(m, i)));
const brakingCars = Array.from({ length: 16 }, (_, i) => model((m) => car(m, i, true, true)));
const cars = Array.from({ length: 16 }, (_, i) => model((m) => car(m, i, false, true)));
// The same cars with nobody in them. Whoever drives has the headlights on.
const emptyCars = cars.map((mesh) => [...mesh] as Mesh);
for (const [i, mesh] of [...cars, ...brakingCars, ...motorwayCars].entries())
  mesh.beams = i === 48 ? 4.35 : i === 49 ? 3.09 : bodyShape(i % 16).nose;
// How long each is, and where along it the driver's door hangs.
const lengths = distantCars.map((_, i) => (bodyShape(i).compact ? 3.62 : 4.24));
const hinges = distantCars.map((_, i) => bodyShape(i).hinge);
const openCars = distantCars.map((_, i) => model((m) => car(m, i, false, true, true)));
// A four-metre car beyond 36 m spans about 21 scene pixels. Reuse
// the motorway silhouettes for parked cars and distant moving cars.
for (const [i, mesh] of distantCars.entries()) mesh.distant = motorwayCars[i];

// The driver's door, hung on a car that is built open. `a` is the door.
export function doorPanel(a: Actor, p: Pose, paint: number, opening: number) {
  const hinge = hinges[paint],
    c = Math.cos(p.angle),
    s = Math.sin(p.angle);
  a.mesh = doors[paint];
  a.x = p.x + hinge * c + 0.87 * s;
  a.z = p.z + hinge * s - 0.87 * c;
  a.angle = p.angle + opening;
  a.y = 0.08;
}

// The indicators of each car, round the corner beside its lamps, so that they show
// from the side as well: all four, and those on the right, where a car turns off.
const indicators = (sides: number[]) => paints.map((_, i) => model((m) => {
  const { nose, tail, belt } = bodyShape(i);
  for (const side of sides) for (const x of [nose - 0.17, tail - 0.045])
    m.box(x, belt - 0.265, side * 0.85 - 0.065, 0.215, 0.18, 0.13, 0x1ffac27);
}));
const allFour = indicators([-1, 1]), onTheRight = indicators([1]);
const anyLong = lengths.findIndex((l) => l > 4), anyCompact = lengths.findIndex((l) => l < 4);
// What blinks on this vehicle. One without a paint of its own is told by its length.
export const blinkers = ({ paint, length }: Actor, warns: boolean) =>
  (warns ? allFour : onTheRight)[paint !== undefined && paint < paints.length ? paint : length! < 4 ? anyCompact : anyLong];
export const turnSignals: readonly Mesh[] = onTheRight;

// A car standing in a bay. With a list of assets it can be pushed.
export function parkedCar(assets: Actor[] | undefined, m: Model, paint: number) {
  if (!assets) return car(m, paint);
  asset(assets, m, 'parked', lengths[paint], 1.86, distantCars[paint]);
}

// Two flat silhouettes give airborne vehicles a contact reference without
// a second lighting pass. The road occludes the patch beneath a ramp.
const flightShadow = model(m => {
  m.floor(-1.75, 0.008, -0.78, 3.5, 1.56, 0x554f59);
  m.floor(-1.45, 0.01, -0.63, 2.9, 1.26, 0x46424c);
});
const underbody = model((m) => m.floor(-1.54, 0.008, -0.74, 3.12, 1.48, 0x403b43));

// The wheels of each.
const wheelsOf = distantCars.map((_, i) => wheels.get(chassis(i).radius)!);
// What is under one wheel, and the way the car goes over it.
const track = { x: 0, z: 0, c: 1, s: 0, ground: (() => 0) as Parameters<NonNullable<Actor['assemble']>>[0] };
const under = (d: number) => track.ground(track.x - track.c * d, track.z - track.s * d);

// What a car is made of where it stands: a body on its springs over four wheels.
// One function for every car, which reads all it needs from the car itself.
const assembleCar: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle } = this, paint = this.paint!, ride = this.ride!;
  const lift = this.lift ?? 0, incline = this.incline ?? 0;
  const parts = (this.parts ??= new Parts()).clear();
  if (!near) {
    const whole = parts.add(distantCars[paint]);
    whole.x = x;
    whole.z = z;
    whole.y = ground(x, z) + lift;
    whole.angle = angle;
    whole.pitch = incline;
    return parts.close();
  }
  const { front, rear, radius, track: half } = chassis(paint);
  const { tyre, spokes } = wheelsOf[paint];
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
  let sum = 0,
    longitudinal = 0,
    lateral = 0,
    lowest = Infinity;
  for (let corner = 0; corner < 4; corner++) {
    const axle = corner < 2 ? -rear : front, side = corner & 1 ? 1 : -1;
    const zOffset = half * side;
    const wheelX = x + c * axle - s * zOffset,
      wheelZ = z + s * axle + c * zOffset;
    const h = ground(wheelX, wheelZ);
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
    track.x = wheelX;
    track.z = wheelZ;
    const sprung = spring(h, ride.speed, under);
    sum += sprung;
    longitudinal += axle > 0 ? sprung : -sprung;
    lateral += side * sprung;
  }
  // What its driver really does shows at the back, not what the journey had planned.
  const driven = this.mesh === cars[paint] || this.mesh === brakingCars[paint];
  const body = driven ? (this.braking ? brakingCars : cars)[paint] : this.mesh;
  for (let i = 0; i < 2; i++) {
    const part = parts.add(i ? body : underbody);
    part.x = x;
    part.z = z;
    part.y = (i ? sum / 4 : lowest) + lift;
    part.angle = angle;
    part.pitch = i ? ride.pitch + incline + longitudinal / (2 * (front + rear)) : incline;
    part.roll = i ? ride.roll + lateral / (4 * half) : 0;
  }
  return parts.close();
};

// Makes a car of an actor whose journey has said where it is, how it rides, and
// its paint. `empty` when its driver has left it.
export function asCar(a: Actor, open = false, empty = false) {
  const paint = a.paint!;
  a.mesh = (open ? openCars : empty ? emptyCars : a.braking ? brakingCars : cars)[paint];
  a.y = 0.105;
  a.kind = 'car';
  a.key ??= a.id ?? 'pizza-parked';
  a.length = lengths[paint];
  a.width = 1.86;
  a.open = open;
  a.assemble = assembleCar;
}
