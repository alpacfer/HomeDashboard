// What the police, an ambulance or a recovery truck has besides its body: the lights
// that flash, the cable that pulls a wreck closer, and the car on its way up to the bed
// or standing there. The vehicle itself comes from asCar() in ./vehicles, by its paint.
//
// A recovery truck lets its ramps down and pulls the car up over them. The heavier one
// lifts it over the tail with its crane, whose arms carried() draws for as long as there is
// a car: give asCar(a, true) all that time, and they are gone from its body.

import { makes, type Ride } from '@/lib/street/chassis';
import type { Cast } from '@/lib/street/physics';
import { localPose } from '@/lib/street/platform';
import type { Mesh } from '@/lib/street/render';
import type { Pose } from '@/lib/street/traffic';
import type { Actor } from './actor';
import { flashes } from './cars/beacons';
import { dark } from './materials';
import { Parts } from './parts';
import { model } from './shapes';
import { BED, CRANE } from './trucks/plans';
import { RAMP, arms, ramps, reachOf, slings } from './trucks/recovery';
import { distantCars } from './vehicles';

// Any vehicle in `garage` of lib/street/chassis. With its `ride`, what is on it leans as
// it does.
export type Unit = Pose & { paint?: number; key: string; ride?: Ride };

// The road, where everything stands that is not asked for the ground under it.
const ROAD = 0.105;

// Every mesh here belongs to a make, and is made when somebody first needs it.
const lazily = (build: (paint: number) => Mesh) => {
  const made: Mesh[] = [];
  return (paint: number) => (made[paint] ??= build(paint));
};
const shining = [-1, 1].map((hand) => lazily((paint) => model((m) => flashes(m, paint, hand))));
const straps = lazily((paint) => model((m) => slings(m, paint)));

// Something that is part of a body, and dives and leans with it. `lift` is how high it
// is over the wheels, and `step` how far ahead of the middle of the vehicle.
const assembleAboard: NonNullable<Actor['assemble']> = function (this: Actor, ground) {
  const { x, z, angle, ride, lift = 0, incline = 0, step: along = 0 } = this;
  const parts = (this.parts ??= new Parts()).clear(), part = parts.add(this.mesh);
  const pitch = ride?.pitch ?? 0, roll = ride?.roll ?? 0, c = Math.cos(angle), s = Math.sin(angle);
  // The body turns about a point over the road, and what stands on it about its own foot.
  const over = lift ? lift - 0.54 : 0, u = -pitch * over, v = -roll * over;
  part.x = x + u * c - v * s;
  part.z = z + u * s + v * c;
  part.y = ground(x - along * c, z - along * s) + lift + pitch * along;
  part.angle = angle;
  part.pitch = pitch + incline;
  part.roll = roll;
  if (lift || incline) part.pivot = 0;
  return parts.close();
};

function aboard(cast: Cast, unit: Unit, mesh: Mesh, along = 0, lift = 0, incline = 0) {
  const a = cast.place();
  localPose(unit, along, 0, 0, a);
  a.y = ROAD;
  a.mesh = mesh;
  a.parentKey = unit.key;
  a.ride = unit.ride;
  a.step = along;
  a.lift = lift;
  a.incline = incline;
  a.assemble = assembleAboard;
  return a;
}

// The lights on its roof, those on the left and on the right by turns: blue for the police
// and an ambulance, amber for a recovery truck.
export function beacon(cast: Cast, unit: Unit, seconds: number) {
  return aboard(cast, unit, shining[Math.floor(seconds * 5) & 1](unit.paint!));
}

const lifts = (truck: number) => makes[truck].style === 'crane';
// Where on a truck a car stands, with its nose over the winch and all of its wheels on the
// bed: how far ahead of the middle of the truck the middle of the car is, and how high.
export const bedPlace = (paint: number) =>
  Math.max(BED.head - 0.25 - makes[paint].length / 2, BED.tail + 0.2 + makes[paint].rear);
export const bedHeight = BED.height;
// How far *behind* the middle of the truck the car is before it goes up, standing on the road:
// its front wheels at the foot of the ramps, or its nose behind the tail.
export const pickup = (truck: number, paint: number) =>
  lifts(truck) ? 0.35 - BED.tail + makes[paint].length / 2 : RAMP - BED.tail + makes[paint].front + 0.1;

// How high the bed and its ramps are at a place along the truck.
const deck = (x: number) => BED.height * Math.min(1, Math.max(0, (x - BED.tail + RAMP) / RAMP));
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

// The car of this paint on its way up: `up` is 0 on the road behind the truck and 1 in its
// place on the bed. With it come the ramps, the cable or the arms of the crane.
export function carried(cast: Cast, unit: Unit, paint: number, up: number) {
  const truck = unit.paint!, from = -pickup(truck, paint), to = bedPlace(paint);
  if (lifts(truck)) return hoisted(cast, unit, paint, up, from, to);
  const x = from + (to - from) * up, { front, rear } = makes[paint];
  const nose = deck(x + front), tail = deck(x - rear), incline = (nose - tail) / (front + rear);
  if (up < 1) {
    aboard(cast, unit, ramps);
    cable(cast, unit, BED.head - 0.26, BED.height + 0.2, x + makes[paint].length / 2 - 0.1, nose + 0.36);
  }
  return aboard(cast, unit, distantCars[paint], x, tail + incline * rear, incline);
}

// Up behind the tail, forward over it, down, and then the arms go back to where they lie.
function hoisted(cast: Cast, unit: Unit, paint: number, up: number, from: number, to: number) {
  const x = from + (to - from) * ease((up - 0.3) / 0.45), high = BED.height + 0.16;
  const y = up < 0.75 ? high * ease(up / 0.3) : high - 0.16 * ease((up - 0.75) / 0.12);
  const away = ease((up - 0.87) / 0.13), rest = CRANE.x - CRANE.first + 0.12;
  // A van is higher than the arms would lie, and they stay over it.
  const tip = x + (rest - x) * away, height = y + reachOf(paint), low = Math.max(CRANE.y, BED.height + makes[paint].height + 0.28);
  const slope = (height + (low - height) * away - CRANE.y) / (CRANE.x - tip);
  // The second arm slides out of the first, as far as the hook has to go.
  aboard(cast, unit, arms.first, CRANE.x, CRANE.y, -slope);
  const out = CRANE.x - tip - CRANE.second;
  if (out > 0.05 - (CRANE.second - CRANE.first)) aboard(cast, unit, arms.second, CRANE.x - Math.max(0, out), CRANE.y + slope * Math.max(0, out), -slope);
  if (away < 0.2) aboard(cast, unit, straps(paint), x, y);
  return aboard(cast, unit, distantCars[paint], x, y);
}

// Cables from the middle of one end to the other, a quarter of a metre apart in length. The
// end of one that is a little long is inside the car.
const STEP = 0.25, cables = lazily((steps) => model((m) => m.wire([0, 0, 0], [-steps * STEP, 0, 0], dark)));
// From a place on the truck to one behind it.
function cable(cast: Cast, unit: Unit, x: number, y: number, u: number, v: number) {
  if (x - u < STEP) return;
  aboard(cast, unit, cables(Math.ceil((x - u) / STEP)), x, y, (y - v) / (x - u));
}

// The cable from the tail of the truck to the nearer end of a wreck that is still on its
// way to it, along the road, with the ramps down.
export function winch(cast: Cast, unit: Unit, wreck: Pose & { paint?: number; length?: number }) {
  const c = Math.cos(unit.angle), s = Math.sin(unit.angle);
  const x = unit.x + (BED.tail - 0.06) * c, z = unit.z + (BED.tail - 0.06) * s, y = BED.height - 0.06;
  const p = Math.cos(wreck.angle), q = Math.sin(wreck.angle);
  const ahead = (x - wreck.x) * p + (z - wreck.z) * q >= 0 ? 1 : -1;
  const half = (wreck.length ?? makes[wreck.paint ?? 0].length) / 2 - 0.1;
  const dx = x - wreck.x - ahead * half * p, dz = z - wreck.z - ahead * half * q, long = Math.hypot(dx, dz);
  if (!lifts(unit.paint!)) aboard(cast, unit, ramps);
  const a = cast.place();
  a.mesh = cables(Math.max(1, Math.ceil(long / STEP)));
  a.x = x;
  a.z = z;
  a.y = ROAD + y;
  a.angle = Math.atan2(dz, dx);
  a.pitch = (y - 0.42) / Math.max(STEP, long);
  a.pivot = 0;
  a.parentKey = unit.key;
  return a;
}
