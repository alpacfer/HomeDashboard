// Crates that have fallen off somewhere, and the crew who carry them away.
import { EAST, type Pose } from '@/lib/street/traffic';
import { helper, stroll } from './afoot';
import type { Cleanup, Load } from './jobs';

// Where somebody comes from and goes to for a crate: from the nearer edge, so that one
// in the kerb lane is not in the way of whoever is to open the other lane.
function kerb(load: Load, far: boolean): Pose {
  const west = load.x < EAST / 2, centre = west ? 0 : EAST, side = west ? 1 : -1;
  const x = centre + side * ((load.x - centre) * side > -2 !== far ? 1.75 : -10);
  return { x, z: load.z, angle: x < load.x ? 0 : Math.PI };
}
export function fetch(load: Load, since: number): Cleanup {
  const home = kerb(load, false);
  return { load, home, since, worker: helper('porter:' + load.key, home), carried: undefined };
}

// One frame of it. Returns whether the crate is off the road.
export function carry(task: Cleanup, t: number, dt: number) {
  const { worker, load } = task;
  if (task.carried === undefined) {
    // Whoever cannot get there leans over a little further in the end.
    const reach = 1.05 + Math.min(1.2, Math.max(0, t - task.since - 30) * 0.04);
    if (stroll(worker, load.x, load.z, 1.65 * dt) < reach) task.carried = t;
    return false;
  }
  if (t - task.carried < 0.6) return false;
  // Cars in the way for all this time: off to the other side, then.
  if (t - task.carried > 25) {
    task.home = kerb(load, Math.abs(task.home.x - kerb(load, false).x) < 1);
    task.carried = t - 1;
  }
  return stroll(worker, task.home.x, task.home.z, 1.15 * dt) < 0.4;
}
