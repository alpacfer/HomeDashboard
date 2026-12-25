// The buses: every line in its colours, near and far, and asBus(), which makes one of
// an actor in each frame. The body is drawn in ./buses/body. A bus stands on its
// springs like a car, and carries its doors along.

import { spring, steer, tread } from '@/lib/street/chassis';
import { ENTRY, EXIT } from '@/lib/street/platform';
import { hull, type Mesh } from '@/lib/street/render';
import type { Bus } from '@/lib/street/traffic';
import { PI, dark, glass, gold, reflection } from './materials';
import { type Actor } from './actor';
import { Parts } from './parts';
import { model } from './shapes';
import { FLOOR, WHEELS, busBody, busLamps, busWheels } from './buses/body';
import { wheelsOf } from './cars/wheels';

type Kind = { near: Mesh; far: Mesh; brakes: Mesh; reversing: Mesh; signals: Mesh[]; wheels: ReturnType<typeof wheelsOf> };
// What is the same for every line, by generation.
const gear = [false, true].map((modern) => {
  let made: Omit<Kind, 'near' | 'far'> | undefined;
  return () => (made ??= {
    brakes: model((m) => busLamps(m, modern, 'brake')),
    reversing: model((m) => busLamps(m, modern, 'reverse')),
    signals: [[-1], [-1, 1], [1]].map((hands) => model((m) => busLamps(m, modern, hands))),
    wheels: wheelsOf(WHEELS.radius, modern ? 'aero' : 'steel'),
  });
});

export const lines: readonly string[] = ['184', '150S', '164'];
// The fast line has nothing but new ones. On the others it goes by the way they are
// heading, so that both can meet at the crossing.
export const isModern = (line: string, direction: Bus['direction']) => line === '150S' || (line === '184') === (direction === 'south');
// The old one of a line and the new one, made when the first of them comes along. A
// mesh leads back to its kind.
const kinds = new Map<string, (Kind | undefined)[]>(lines.map((line) => [line, []])), kindOf = new Map<Mesh, Kind>();
export function busOf(line: string, modern: boolean) {
  const made = kinds.get(line), known = made?.[Number(modern)];
  if (!made || known) return known;
  const [near, far] = [true, false].map((close) => Object.assign(model((m) => {
    hull(m.mesh, FLOOR, () => busBody(m, { line, modern }, close));
    if (!close) busWheels(m);
  }), { beams: 6 }));
  const kind = { near, far, ...gear[Number(modern)]() };
  made[Number(modern)] = kind;
  kindOf.set(near, kind);
  return kind;
}

// What blinks on this bus: on its left, all round, or on its right.
export const busSignals = (mesh: Mesh, side: -1 | 0 | 1) => kindOf.get(mesh)!.signals[side + 1];

// Half of a door. Two of them slide apart in each doorway.
export const busLeaf = model((m) => {
  m.box(-0.334, 0.34, 0, 0.668, 2.47, 0.04, dark);
  m.wall(-0.278, 0.6, 0.044, 0.556, 1.98, glass, reflection);
  m.wall(-0.29, 1.31, 0.047, 0.58, 0.068, gold);
});
export const LEAF = 1.37;
export const leafAt = (i: number, opening: number) => (i < 2 ? ENTRY : EXIT) + (i & 1 ? 1 : -1) * (0.334 + opening * 0.65);
const shadow = model((m) => m.floor(-5.9, 0.008, -1.24, 11.8, 2.48, 0x35313a));

const axles = { front: WHEELS.front, rear: WHEELS.rear, half: WHEELS.track };
const track = { x: 0, z: 0, c: 1, s: 0, ground: (() => 0) as Parameters<NonNullable<Actor['assemble']>>[0] };
const under = (d: number) => tread(track.ground, track.x - track.c * d, track.z - track.s * d, track.c, track.s, WHEELS.radius);

const assembleBus: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle, ride, step: opening = 0 } = this, kind = kindOf.get(this.mesh)!;
  const parts = (this.parts ??= new Parts()).clear(), c = Math.cos(angle), s = Math.sin(angle);
  const { rear, front, radius, track: half } = WHEELS, base = front - rear;
  let height = ground(x, z), pitch = 0, roll = 0;
  if (near) {
    const flat = parts.add(shadow);
    flat.x = x;
    flat.z = z;
    flat.y = height;
    flat.angle = angle;
    track.c = c;
    track.s = s;
    track.ground = ground;
    let sum = 0, longitudinal = 0, lateral = 0;
    for (let corner = 0; corner < 4; corner++) {
      const axle = corner < 2 ? rear : front, side = corner & 1 ? 1 : -1, across = half * side;
      track.x = x + c * axle - s * across;
      track.z = z + s * axle + c * across;
      const h = under(0);
      const heading = angle + (side < 0 ? PI : 0) + (axle > 0 && ride ? steer(ride, base, across) : 0);
      for (let i = 0; i < 2; i++) {
        const part = parts.add(i ? kind.wheels.spokes : kind.wheels.tyre);
        part.x = track.x;
        part.z = track.z;
        part.y = h + radius;
        part.angle = heading;
        if (i && ride) part.spin = (-side * ride.distance) / radius;
      }
      const sprung = spring(h, ride?.speed ?? 0, under);
      sum += sprung;
      longitudinal += axle > 0 ? sprung : -sprung;
      lateral += side * sprung;
    }
    height = sum / 4;
    pitch = (ride?.pitch ?? 0) + longitudinal / (2 * base);
    roll = (ride?.roll ?? 0) + lateral / (4 * half);
  }
  // The body, the lamps that are on, and the four leaves of its doors, all leaning alike.
  const backwards = (ride?.speed ?? 0) < -0.15;
  for (let i = 0; i < 7; i++) {
    if ((i === 1 && !this.braking) || (i === 2 && !backwards)) continue;
    const part = parts.add(i === 0 ? (near ? kind.near : kind.far) : i === 1 ? kind.brakes : i === 2 ? kind.reversing : busLeaf);
    const u = i > 2 ? leafAt(i - 3, opening) : 0, v = i > 2 ? LEAF : 0;
    part.x = x + u * c - v * s;
    part.z = z + u * s + v * c;
    part.y = height + pitch * u + roll * v;
    part.angle = angle;
    part.pitch = pitch;
    part.roll = roll;
  }
  return parts.close();
};

// Makes a bus of an actor that is where `trip` is. Its `ride`, if it has one, says how it
// leans and how fast its wheels turn, and `opening` how far the doors are open: from 0 to
// 1, kept as the `step` of the actor. The line has to be one of `lines`.
export function asBus(a: Actor, trip: Bus, opening = 0) {
  a.mesh = busOf(trip.line, isModern(trip.line, trip.direction))!.near;
  a.kind = 'bus';
  a.length = 12;
  a.width = 2.7;
  a.x = trip.x;
  a.z = trip.z;
  a.stands = true;
  a.angle = trip.angle;
  a.step = opening;
  a.axles = axles;
  a.assemble = assembleBus;
}
