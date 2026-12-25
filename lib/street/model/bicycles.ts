// Bicycles and the people on them. The frame and rider are one mesh for each of
// 16 pedal positions, and for a foot on the ground or an arm held out; the wheels,
// spokes and fork are placed on their own, so that they can turn and steer.
// asBicycle() makes one of an actor each frame.

import { localPose } from '@/lib/street/platform';
import { steer } from '@/lib/street/chassis';
import { Model, type Mesh, type Point } from '@/lib/street/render';
import type { Pose } from '@/lib/street/traffic';
import { PI, metal, dark, gold } from './materials';
import { model } from './shapes';
import type { Actor } from './actor';
import { Parts } from './parts';
import { SEATS } from '@/lib/street/who';
import { pizzaBox, shoppingBag } from './people/carry';
import { cyclist, cyclists, luggage } from './people/cyclists';
import { UMBRELLA, piece } from './people/shape';

function bar(m: Model, x: number, y: number, u: number, v: number, z: number, r: number, colour: number) {
  const angle = Math.atan2(v - y, u - x),
    a = -r * Math.sin(angle),
    b = r * Math.cos(angle);
  m.face(
    [
      [x + a, y + b, z],
      [u + a, v + b, z],
      [u - a, v - b, z],
      [x - a, y - b, z],
    ],
    colour,
  );
  m.face(
    [
      [x, y, z - r],
      [u, v, z - r],
      [u, v, z + r],
      [x, y, z + r],
    ],
    colour,
  );
}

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
export const parkedBike: Mesh = Object.assign([...frame], { dyes: cyclists[0].dyes });
// The other pictures of a rider are made the first time that somebody needs one, and so
// is the bicycle that they get off.
const others: Mesh[] = [], empty: Mesh[] = [];
export const seated = (rider: number, seat: number) =>
  seat < 16 ? riders[rider][seat]
    : (others[rider * SEATS + seat] ??= Object.assign([...frame, ...cyclist(cyclists[rider], seat)], { dyes: cyclists[rider].dyes }));
export const left = (rider: number) =>
  (empty[rider] ??= Object.assign([...frame, ...luggage(cyclists[rider])], { dyes: cyclists[rider].dyes }));

const cycleRim = model((m) => {
  // A sealed cross section. The inner barrel is visible through the
  // spokes when a wheel is seen nearly edge-on.
  const segments = 24;
  for (let i = 0; i < segments; i++) {
    const a = (2 * PI * i) / segments,
      b = (2 * PI * (i + 1)) / segments;
    const point = (angle: number, r: number, z: number): Point => [r * Math.cos(angle), r * Math.sin(angle), z];
    const strip = (r: number, z: number, R: number, Z: number, colour: number) =>
      m.face([point(a, r, z), point(b, r, z), point(b, R, Z), point(a, R, Z)], colour);
    for (const side of [-1, 1]) {
      strip(0.35, 0.026 * side, 0.307, 0.026 * side, 0x191921);
      strip(0.307, 0.026 * side, 0.293, 0.018 * side, 0xc0c4c6);
    }
    strip(0.35, -0.026, 0.35, 0.026, 0x23222a);
    strip(0.293, -0.018, 0.293, 0.018, 0x838991);
    m.wire(point(a, 0.33, 0), point(b, 0.33, 0), 0x191921);
  }
  m.box(-0.035, -0.035, -0.064, 0.07, 0.07, 0.128, metal);
});
const spoke = (m: Model, a: number, side: number, colour = 0x8e979e) =>
  m.wire([0, 0, 0.035 * side], [0.304 * Math.cos(a), 0.304 * Math.sin(a), 0], colour);
const spokes = model((m) => {
  for (let i = 0; i < 8; i++) spoke(m, (PI * i) / 4, i % 2 ? 1 : -1);
  m.box(0.2, -0.013, -0.012, 0.062, 0.026, 0.024, gold);
});
// Eight spokes that come round by more than half the way to the next one between two
// pictures seem to turn backwards. So a fast wheel shows what the eye makes of one: a
// shimmer of rings, and a bundle of spokes on one side with the reflector in it, which
// is unlike the rest of the wheel and can be followed all the way round.
const WHIRLS = 2.5;
const whirling = model((m) => {
  for (const r of [0.11, 0.19, 0.26]) for (let i = 0; i < 12; i++) {
    const a = (PI * i) / 6, b = a + PI / 6;
    m.wire([r * Math.cos(a), r * Math.sin(a), 0], [r * Math.cos(b), r * Math.sin(b), 0], 0x6d747a);
  }
  for (const [i, a] of [-0.5, -0.22, 0, 0.22, 0.5].entries()) spoke(m, a, i % 2 ? 1 : -1, i === 2 ? 0xdfe4e6 : 0xa7afb5);
  spoke(m, PI, 1);
  m.box(0.17, -0.03, -0.014, 0.09, 0.06, 0.028, gold);
});
const fork = model((m) => {
  for (const side of [-1, 1]) {
    bar(m, 0, 0, -0.137, 0.351, side * 0.046, 0.02, metal);
    m.box(-0.236, 0.69, side * 0.224 - 0.051, 0.071, 0.056, 0.102, dark);
  }
  bar(m, -0.137, 0.351, -0.2, 0.72, 0, 0.024, metal);
  m.box(-0.217, 0.696, -0.265, 0.035, 0.038, 0.53, metal);
  m.box(-0.165, 0.526, -0.043, 0.08, 0.077, 0.086, 0x1fffed4);
});
// What somebody takes home from here: on a carrier over the back wheel, or on the bar.
export const carrier = model((m) => {
  m.box(-0.88, 0.78, -0.23, 0.6, 0.052, 0.46, metal);
  m.box(-0.73, 0.5, -0.037, 0.04, 0.3, 0.074, dark);
});
export const bikeOrder = model((m) => pizzaBox(m.at(-0.62, 0.84, 0)));
export const bikeBag = model((m) => shoppingBag(m.at(0.36, 0, 0.3), [0, 0.98, 0]));
const bikeShadow = model((m) => m.floor(-0.83, 0.006, -0.072, 1.66, 0.144, 0x43414a));

// What a bicycle is made of where it stands: the frame with whoever is on it,
// what it carries, and two wheels.
const rear: Pose = { x: 0, z: 0, angle: 0 }, front: Pose = { x: 0, z: 0, angle: 0 };
const assembleBike: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { ride, rider: style, cargo } = this;
  const parts = (this.parts ??= new Parts()).clear();
  const roll = ride?.roll ?? 0;
  localPose(this, -0.54, 0, 0, rear);
  localPose(localPose(this, 0.36, 0, ride ? steer(ride, 1.1, 0) : 0, front), 0.2, 0, 0, front);
  const back = ground(rear.x, rear.z),
    nose = ground(front.x, front.z);
  const height = back + ((nose - back) * 0.54) / 1.1, pitch = (nose - back) / 1.1;
  // Where the pedals are is known only after the physics has moved them.
  const rider = style !== undefined && this.step !== undefined ? seated(style, this.step) : this.mesh;
  for (let i = 0; i < 2 + (cargo ? cargo.length : 0); i++) {
    const part = parts.add(i === 0 ? bikeShadow : i === 1 ? rider : cargo![i - 2]);
    part.x = this.x;
    part.z = this.z;
    part.y = height;
    part.angle = this.angle;
    part.pitch = pitch;
    part.roll = i ? roll : 0;
    part.pivot = 0;
  }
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
  a.assemble = assembleBike;
}
