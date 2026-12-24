// A car that does not go any more, because it was hit too hard or because it is old.
// Whoever drives it puts on the yellow vest, gets out and has a look under the bonnet.
// A little damage they put right themselves and drive on; for the rest somebody has to
// come with a truck. How they walk there and back is ./crew.ts.
import { besides, type Scene } from '@/lib/street/people';
import { chance, comeBack, type Driver } from '@/lib/street/physics';
import { locate } from '@/lib/street/physics/cars/ways';
import type { Pose } from '@/lib/street/traffic';
import { DOES, afoot, createHand, seated, tend, vehicleOf, workplace } from './crew';
import type { Job } from './jobs';

// How far to the right of a lane there is a kerb to stand on.
const VERGE = 3.9;
// Whoever has not got to the engine after so many seconds sees to it from the seat, or
// from where they are.
const LONG = 50;
// Where somebody has to be next, for as long as it takes to read it.
const goalpost: Pose = { x: 0, z: 0, angle: 0 };

// Out of the way: at the kerb, looking at their car.
function kerb(job: Job, scene: Scene) {
  const { car, hand } = job, { goal } = hand!;
  if (!job.settled || hand!.tries > 1) {
    const { way, state } = car, { at } = locate(way, state!.x, state!.z, car.at);
    const i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step))), aside = way.right[i] + VERGE;
    goalpost.x = way.x[i] - aside * way.s[i];
    goalpost.z = way.z[i] + aside * way.c[i];
    // Anywhere there with room. If there is no getting to it they stay where they are.
    if (job.settled || !besides(goalpost, state!, 0.2, scene, undefined, hand!.body.key, goal)) {
      goal.x = hand!.x;
      goal.z = hand!.z;
    }
    goal.angle = Math.atan2(state!.z - goal.z, state!.x - goal.x);
    hand!.tries = 0;
    job.settled = true;
  }
  return goal;
}

// One frame of it. Returns whether they have driven on.
export function mend(job: Job, t: number, scene: Scene) {
  const { car, since } = job;
  if (!car.state || job.leaving) return false;
  if (!job.hand) {
    // They sit there for a moment first.
    if (t - since < 2 + 2 * car.nerve || Math.abs(car.speed) > 0.05) return false;
    job.hand = createHand('hand:' + car.key, car.key, car.paint * 7 + car.key.length);
  }
  // Put right, and nobody on the way to see how they are.
  const { hand } = job, fixed = !job.severe && job.work > job.needs;
  if (fixed && t > job.medic) job.done = true;
  const waits = !!car.cable || fixed || (job.severe && job.work > 5);
  // Not from the seat to the kerb: they have to be out of it first.
  const goal = job.done ? undefined : waits && afoot(hand) ? kerb(job, scene) : workplace(hand, vehicleOf(car), scene, goalpost);
  const there = tend(hand, vehicleOf(car), goal, scene);
  hand.does = goal && there && !waits ? DOES.work : DOES.nothing;
  if (goal) {
    if (waits) return false;
    if (there || t - since > LONG) job.work += scene.dt;
    return false;
  }
  // Nobody drives off without the driver.
  if (!there) return false;
  if (comeBack(car, job.stranded)) return true;
  // It goes, but there is no road where it stands.
  job.done = false;
  job.severe = job.stranded = true;
  return false;
}

// With their things into the truck that has come for the car. Returns whether they are in.
export function board(job: Job, truck: Driver, scene: Scene) {
  const { hand, car } = job;
  // Whoever has stayed in their car goes along in that.
  if (hand && truck.state && !(seated(hand) && hand.body.ownerOf === car.key)) {
    hand.body.ownerOf = truck.key;
    hand.does = DOES.nothing;
    if (!tend(hand, vehicleOf(truck), undefined, scene)) return false;
  }
  job.hand = undefined;
  return true;
}

// How long it takes somebody to see to it, in seconds, and whether they can.
export const diagnosis = (car: Driver, damage: number) => {
  const severe = !car.duty && (damage ? damage > 9.5 : chance(car) < 0.45);
  return { severe, needs: 6 + 12 * chance(car) };
};
