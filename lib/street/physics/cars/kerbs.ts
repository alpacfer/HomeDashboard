// What a kerb does to a car. A wheel that comes up against one has to be lifted over it,
// and with it a quarter of the car. That takes speed, or an engine that pulls, and part of
// it comes back when the wheel drops off again. Too slow, and the car stands against it.
//
// The lanes have no kerb in them, so this is only for somebody who is beside them.
import { tread } from '@/lib/street/chassis';
import { now } from '../body';
import type { Driver } from './driver';
import { LANE } from './ways';

const G = 9.81;
// The tyre and the springs take a part of the blow, and give less of it back.
const LIFTED = 0.55, DROPPED = 0.22;
// How fast somebody takes a kerb on purpose, in metres a second.
export const MOUNTS = 2.1;

// How far to the side somebody may keep in their lane before a wheel can touch a kerb.
export const ASTRIDE = 0.5;

// Whether a wheel may be off the lanes: too far to the side of them, or across.
// Out in the town nobody drives over one.
export function astray({ way, at, off, askew, nudge, make }: Driver) {
  if (way.town) return false;
  const i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step))), room = LANE / 2 - make.width / 2 + 0.1;
  return off > way.right[i] + room || off < -way.left[i] - room || Math.abs(askew) > 0.5 || Math.abs(nudge) > ASTRIDE;
}

// How high the four wheels stand with the back axle at (x, z), and how far that tips the car.
type Stand = { height: number; nose: number; side: number };
function measure(d: Driver, x: number, z: number, c: number, s: number, into: Stand) {
  const { rear, front, track, radius } = d.make, base = rear + front, ground = now.surface;
  const u = track * s, v = track * c;
  const a = tread(ground, x + u, z - v, c, s, radius), b = tread(ground, x - u, z + v, c, s, radius);
  const p = tread(ground, x + base * c + u, z + base * s - v, c, s, radius);
  const q = tread(ground, x + base * c - u, z + base * s + v, c, s, radius);
  into.height = (a + b + p + q) / 4;
  into.nose = (p + q - a - b) / (2 * base);
  into.side = (b + q - a - p) / (4 * track);
}
const next: Stand = { height: 0, nose: 0, side: 0 };
// What is left of the square of the speed after going up or down so far.
const left = (d: Driver, up: number) => d.speed * d.speed - 2 * G * (up > 0 ? LIFTED : DROPPED) * up;

// Take the car over whatever its four wheels stand on after the last step, in which it
// went `far` metres. Its back axle is at (x, z). Returns whether it got there: if not it
// has to stay where it was.
export function roll(d: Driver, x: number, z: number, c: number, s: number, far: number) {
  d.steep = 0;
  if (!astray(d)) {
    d.wheels = undefined;
    return true;
  }
  measure(d, x, z, c, s, next);
  const was = d.wheels;
  if (!was) {
    d.wheels = { ...next };
    return true;
  }
  let up = next.height - was.height;
  // Somebody may have pushed them up there sideways, and then the step is behind them.
  if (left(d, up) <= 0) {
    measure(d, x - c * far, z - s * far, c, s, was);
    up = next.height - was.height;
  }
  if (Math.abs(up) > 1e-4) {
    const rest = left(d, up);
    if (rest <= 0) {
      d.speed = 0;
      // As hard as it would have to pull to get up from here.
      d.steep = 5;
      return false;
    }
    d.speed = Math.sign(d.speed) * Math.sqrt(rest);
    if (up > 0) d.steep = Math.min(5, (G * LIFTED * up) / Math.max(0.004, Math.abs(far)));
  }
  // The body goes on for a moment, on its springs.
  d.dive += (next.nose - was.nose) * 2.6;
  d.sway += (next.side - was.side) * 2.6;
  Object.assign(was, next);
  return true;
}

// How far it is from the front wheels to the next kerb that they would have to climb, for
// somebody who is on their way to `off` metres beside the way. Infinity if there is none.
const LOOKS = 16;
export function kerbAhead(d: Driver, off: number) {
  const { way, make } = d, ground = now.surface, first = d.at + make.rear + make.front;
  const own = d.off + Math.sign(off - d.off) * make.track, goal = off + Math.sign(off - d.off) * make.track;
  let last = NaN;
  for (let ahead = 0; ahead < LOOKS; ahead += 0.5) {
    const i = Math.max(0, Math.min(way.count - 1, Math.round((first + way.gear * ahead) / way.step)));
    // Over to the side in about the length of a car.
    const beside = own + (goal - own) * Math.min(1, ahead / 7);
    const height = ground(way.x[i] - beside * way.s[i] * way.gear, way.z[i] + beside * way.c[i] * way.gear);
    if (height > last + 0.05) return ahead;
    last = height;
  }
  return Infinity;
}
