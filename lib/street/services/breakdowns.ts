// A car that does not go any more, because it was hit too hard or because it is old.
// Whoever drives it puts on the yellow vest, gets out and has a look under the bonnet.
// A little damage they put right themselves and drive on; for the rest somebody has to
// come with a truck.
import { chance, comeBack, type Driver } from '@/lib/street/physics';
import { locate } from '@/lib/street/physics/cars/ways';
import { helper, round, stroll, type Footprint } from './afoot';
import type { Job } from './jobs';

const WALK = 1.7;
// How far to the right of a lane there is a kerb to stand on.
const VERGE = 3.9;
const print: Footprint = { x: 0, z: 0, angle: 0, length: 0, width: 0 };
// Where a car stands. The next call writes over it.
export function foot({ state, make }: Driver) {
  print.x = state!.x;
  print.z = state!.z;
  print.angle = state!.angle;
  print.length = make.length;
  print.width = make.width;
  return print;
}
// Somebody steps out of a car by the driver's door, or on the other side.
export function getOut(car: Driver, key: string, side = -1) {
  const { x, z, angle, width } = foot(car), out = side * (width / 2 + 0.45);
  return helper(key, { x: x + 0.3 * Math.cos(angle) - out * Math.sin(angle), z: z + 0.3 * Math.sin(angle) + out * Math.cos(angle), angle }, car.key);
}
// Back to that door. Returns whether they are in.
export const getIn = (car: Driver, who: NonNullable<Job['hand']>, dt: number, side = -1, near = 0.4) =>
  round(who, foot(car), 0.3, side * (car.make.width / 2 + 0.45), WALK * dt) < near;

// One frame of it. Returns whether they have driven on.
export function mend(job: Job, t: number, dt: number) {
  const { car } = job;
  if (!car.state || job.leaving) return false;
  if (!job.hand) {
    // They sit there for a moment first.
    if (t - job.since > 2 + 2 * car.nerve && Math.abs(car.speed) < 0.05) job.hand = getOut(car, 'hand:' + car.key);
    return false;
  }
  const { hand } = job, { length, width, angle } = foot(car);
  if (job.done < t) {
    // Somebody who cannot get to that door climbs in by another.
    const waited = t - job.done;
    if (!getIn(car, hand, dt, -1, waited > 12 ? 3 : 0.4) && waited < 20) return false;
    if (comeBack(car, job.stranded)) return true;
    // It goes, but there is no road where it stands.
    job.done = Infinity;
    job.severe = job.stranded = true;
    return false;
  }
  if (car.cable || (job.severe && job.work > 5)) {
    // Out of the way, and there they wait.
    const { way } = car, { x, z } = foot(car), { at } = locate(way, x, z, car.at);
    const i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step))), aside = way.right[i] + VERGE;
    if (job.work > 5) stroll(hand, way.x[i] - aside * way.s[i], way.z[i] + aside * way.c[i], WALK * dt);
    else round(hand, foot(car), -0.6, width / 2 + 0.6, WALK * dt);
    return false;
  }
  if (round(hand, foot(car), length / 2 + 0.5, 0, WALK * dt) < 0.45 || t - job.since > 45) {
    hand.angle = angle + Math.PI;
    job.work += dt;
    if (!job.severe && job.work > job.needs) job.done = t;
  }
  return false;
}

// With their things into the truck that has come for the car.
export function board(job: Job, truck: Driver, dt: number) {
  const { hand } = job, { state } = truck;
  if (!hand || !state) return true;
  // Straight over to the truck first, and then round it.
  const far = Math.hypot(hand.x - state.x, hand.z - state.z);
  if (far > truck.make.length / 2 + 3) stroll(hand, state.x, state.z, WALK * dt);
  else if (getIn(truck, hand, dt, 1, 0.6)) job.hand = undefined;
  return !job.hand;
}

// How long it takes somebody to see to it, in seconds, and whether they can.
export const diagnosis = (car: Driver, damage: number) => {
  const severe = !car.duty && (damage ? damage > 9.5 : chance(car) < 0.45);
  return { severe, needs: 6 + 12 * chance(car) };
};
