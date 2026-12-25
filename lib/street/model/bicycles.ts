// Bicycles and the people on them. The frame and rider are one mesh for each of
// 16 pedal positions, and for a foot on the ground or an arm held out; the wheels,
// spokes and fork are placed on their own, so that they can turn and steer: see
// ./bicycles/wheels. From across the square all of it is one mesh, of ./bicycles/far.
// asBicycle() makes one of an actor each frame.

import { localPose } from '@/lib/street/platform';
import { steer } from '@/lib/street/chassis';
import type { Mesh } from '@/lib/street/render';
import type { Pose } from '@/lib/street/traffic';
import { metal, dark } from './materials';
import { levels, model } from './shapes';
import type { Actor } from './actor';
import { Parts } from './parts';
import { SEATS } from '@/lib/street/who';
import { pizzaBox, shoppingBag } from './people/carry';
import { cyclist, cyclists, luggage } from './people/cyclists';
import { farBicycle, farCyclist, farSeat } from './bicycles/far';
import { WHIRLS, bar, cycleRim, fork, spokes, whirling } from './bicycles/wheels';
import { UMBRELLA, piece } from './people/shape';

// In the colour of whoever it belongs to.
const frame = piece('bicycle', (m) => {
  // Front and rear triangles meet at the crank. The steering column
  // stays on the frame, with the fork and bars pivoting around it.
  for (const [x, y, a, b] of [
    [-0.54, 0.35, 0, 0.32],
    [-0.54, 0.35, -0.15, 0.76],
    [-0.15, 0.76, 0, 0.32],
    [0, 0.32, 0.413, 0.725],
    [-0.15, 0.76, 0.386, 0.83],
    [0.42, 0.69, 0.38, 0.86],
  ])
    bar(m, x, y, a, b, 0, 0.026, UMBRELLA);
  bar(m, -0.15, 0.76, -0.21, 0.94, 0, 0.019, metal);
  m.box(-0.334, 0.904, -0.086, 0.26, 0.068, 0.172, dark);
  m.box(-0.255, 0.829, -0.036, 0.069, 0.058, 0.072, 0x1ff3427);
  for (const sign of [-1, 1]) bar(m, -0.54, 0.35 + sign * 0.038, 0, 0.32 + sign * 0.084, 0.063, 0.011, metal);
  m.box(-0.053, 0.267, -0.087, 0.106, 0.106, 0.174, dark);
});

// A bicycle faces +x. The cranks are half a turn apart and the knee
// follows the moving pedal, including the stationary pose at a signal.
// Whoever rides is in ./people/cyclists.
export const riders = cyclists.map((one) =>
  Array.from({ length: 16 }, (_, step): Mesh => Object.assign([...frame, ...cyclist(one, step)], { dyes: one.dyes })),
);
// Nobody on it. The far one has its wheels: see `assembleBike`.
const empty = (rider: number, load: Mesh = []) =>
  levels(Object.assign([...frame, ...load], { dyes: cyclists[rider].dyes }), undefined, farBicycle(cyclists[rider]));
export const parkedBike = empty(0);
// The other pictures of a rider are made the first time that somebody needs one, and so
// is the bicycle that they get off.
const others: Mesh[] = [], afar: Mesh[] = [], alone: Mesh[] = [];
export const seated = (rider: number, seat: number) =>
  seat < 16 ? riders[rider][seat]
    : (others[rider * SEATS + seat] ??= Object.assign([...frame, ...cyclist(cyclists[rider], seat)], { dyes: cyclists[rider].dyes }));
export const left = (rider: number) => (alone[rider] ??= empty(rider, luggage(cyclists[rider])));
const seatedFar = (rider: number, seat: number) =>
  (afar[rider * SEATS + farSeat(seat)] ??= farCyclist(cyclists[rider], farSeat(seat)));

// What somebody takes home from here: on a carrier over the back wheel, or on the bar.
export const carrier = model((m) => {
  m.box(-0.88, 0.78, -0.23, 0.6, 0.052, 0.46, metal);
  m.box(-0.73, 0.5, -0.037, 0.04, 0.3, 0.074, dark);
});
export const bikeOrder = model((m) => pizzaBox(m.at(-0.62, 0.84, 0)));
export const bikeBag = model((m) => shoppingBag(m.at(0.36, 0, 0.3), [0, 0.98, 0]));
const bikeShadow = model((m) => m.floor(-0.83, 0.006, -0.072, 1.66, 0.144, 0x43414a));

// What a bicycle is made of where it stands: the frame with whoever is on it,
// what it carries, and two wheels. From `far` on it is one mesh and what it carries.
const axles = { front: 0.56, rear: -0.54, half: 0 };
const rear: Pose = { x: 0, z: 0, angle: 0 }, front: Pose = { x: 0, z: 0, angle: 0 };
const assembleBike: NonNullable<Actor['assemble']> = function (this: Actor, ground, near, far) {
  const { ride, rider: style, cargo } = this;
  const parts = (this.parts ??= new Parts()).clear();
  const roll = ride?.roll ?? 0;
  localPose(this, -0.54, 0, 0, rear);
  localPose(localPose(this, 0.36, 0, ride ? steer(ride, 1.1, 0) : 0, front), 0.2, 0, 0, front);
  const back = ground(rear.x, rear.z),
    nose = ground(front.x, front.z);
  const height = back + ((nose - back) * 0.54) / 1.1, pitch = (nose - back) / 1.1;
  // Where the pedals are is known only after the physics has moved them.
  const ridden = style !== undefined && this.step !== undefined;
  const rider = ridden ? (far ? seatedFar : seated)(style, this.step!) : (far && this.mesh.distant) || this.mesh;
  for (let i = far ? 1 : 0; i < 2 + (cargo ? cargo.length : 0); i++) {
    const part = parts.add(i === 0 ? bikeShadow : i === 1 ? rider : cargo![i - 2]);
    part.x = this.x;
    part.z = this.z;
    part.y = height;
    part.angle = this.angle;
    part.pitch = pitch;
    part.roll = i ? roll : 0;
    part.pivot = 0;
  }
  if (far) return parts.close();
  const aside = -0.35 * Math.sin(roll), up = 0.35 * Math.cos(roll);
  for (let axle = 0; axle < 2; axle++) {
    const hub = axle ? front : rear, y = (axle ? nose : back) + up;
    localPose(hub, 0, aside, 0, hub);
    for (let i = 0; i < 2 + axle; i++) {
      if (i === 1 && !near) continue;
      const part = parts.add(i === 0 ? cycleRim : i === 1 ? (Math.abs(ride?.speed ?? 0) > WHIRLS ? whirling : spokes) : fork);
      part.x = hub.x;
      part.z = hub.z;
      part.y = y;
      part.angle = hub.angle;
      part.roll = roll;
      part.pivot = 0;
      if (i === 1) part.spin = -(ride?.distance ?? 0) / 0.35;
    }
  }
  return parts.close();
};

// Makes a bicycle of an actor whose journey has said where it is and how it
// rides. `rider` is who sits on it, for whom there are more poses than `mesh`.
export function asBicycle(a: Actor, mesh: Mesh, rider?: number, cargo?: Mesh[]) {
  a.mesh = mesh;
  a.stands = true;
  a.kind = 'bike';
  a.key ??= a.id;
  a.length = 1.8;
  a.width = 0.54;
  a.rider = rider;
  a.cargo = cargo;
  a.axles = axles;
  a.assemble = assembleBike;
}
