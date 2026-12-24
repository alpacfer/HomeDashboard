// What everyone does about what they noticed. Loose cargo and whatever is parked
// move from here; people on foot go on to ./walk, riders to ./ride and drivers to
// ./cars/pilot.
import type { StreetEvents } from '@/lib/street/events';
import { norm } from '@/lib/street/traffic';
import { now, type ObjectState } from './body';
import { drive } from './cars/pilot';
import type { Crowd } from './cars/sight';
import { plan, ride } from './ride';
import { walk } from './walk';

// Loose cargo keeps its displacement. Sleep after rolling to a stop.
function slide(o: ObjectState) {
  const { dt, grip } = now;
  const drag = Math.max(0, 1 - dt * 1.65 * grip);
  o.vx *= drag;
  o.vz *= drag;
  o.yaw *= drag;
  o.angle += o.yaw * dt;
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
  if (Math.abs(o.vx) + Math.abs(o.vz) < 0.04) o.vx = o.vz = o.yaw = 0;
}

// Wheels that are locked bring a car to rest again.
function skid(o: ObjectState) {
  const { dt, grip } = now, left = Math.max(0, 1 - (3.5 * grip * dt) / Math.max(0.001, norm(o.vx, o.vz)));
  o.vx *= left;
  o.vz *= left;
  o.angle += o.yaw * dt;
  o.yaw *= now.settle;
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
}

// The mood of a trip: impatience, fear, and whether to pass.
function decide(o: ObjectState) {
  const { dt } = now;
  const slowed = Math.abs(o.dx) + Math.abs(o.dz) > 1 && Math.abs(o.vx) + Math.abs(o.vz) < 1;
  o.delay = Math.min(9, Math.max(0, o.delay + (slowed ? dt : -dt * 0.35)));
  o.fear = Math.max(o.shock, o.risk > 0.72 ? 0.65 : 0, o.fear - dt * 0.18);
  if (o.thinkAt <= 0) {
    o.thinkAt = 0.14 + o.nerve * 0.08;
    if (!o.passLane || o.fear > 0.5) o.lane = 0;
    else if (!o.lane && !o.recovery && o.leader && !o.blocked && !o.retry &&
        (o.obstacle || o.nerve + o.delay * 0.22 > 0.54)) {
      o.lane = o.passLane;
      o.passing = o.leader;
    }
  }
  if (!o.passLane) o.lane = 0;
  if (o.lane) o.body.intent = 'pass';
}

export function react(o: ObjectState, events: StreetEvents, crowd: Crowd) {
  if (!o.massInv) return;
  const { dt } = now, a = o.body, { kind } = o;
  if (kind === 'crate') {
    slide(o);
    return;
  }
  if (o.airborne) return;
  if (o.driver) {
    drive(o, o.driver, crowd, events);
    return;
  }
  // A car that nobody sits in stands where it was put, until it is hit.
  if (kind === 'parked' || kind === 'car' || o.disabled) {
    if (o.vx || o.vz || o.yaw) skid(o);
    return;
  }
  decide(o);
  if (kind === 'walker') {
    walk(o);
    return;
  }
  const errorX = o.goal.x - o.dx * dt - o.x,
    errorZ = o.goal.z - o.dz * dt - o.z;
  const correction = Math.min(1.7, 2 / Math.max(0.01, norm(errorX, errorZ)));
  let x = o.dx + errorX * correction,
    z = o.dz + errorZ * correction;
  // A danger holds for a moment after it is gone. Otherwise whoever brakes for one
  // pulls away in the next frame, because braking was enough. Until then they roll
  // on as fast as they go.
  o.heed = Math.max(o.risk, o.heed - 1.3 * dt);
  if (o.alarm > 0) {
    x = z = o.heed = 0;
    a.reaction = 'impact';
  } else if (o.heed > 0) {
    if (o.risk && o.motorThreat) o.yielding = 0.8;
    const pace = norm(x, z);
    const brake = o.risk ? Math.min(1, o.heed * 1.7) : 1 - Math.min(1, norm(o.vx, o.vz) / Math.max(0.01, pace));
    x *= 1 - brake;
    z *= 1 - brake;
    a.reaction = 'brake';
    const blocked = o.avoidZ * o.c - o.avoidX * o.s > 0 ? o.right : o.left;
    // Do not steer into an occupied escape lane. A post can be
    // passed on either side if the first choice is blocked.
    const freeOther = !(o.left && o.right);
    if (blocked && freeOther && o.canPass) {
      o.avoidX *= -1;
      o.avoidZ *= -1;
    }
    if ((!blocked || (freeOther && o.canPass)) && (o.avoidX || o.avoidZ)) a.reaction = 'dodge';
  } else if (o.yielding > 0) {
    a.reaction = 'brake';
    x = 0;
    z = 0;
  }
  plan.x = x;
  plan.z = z;
  plan.errorX = errorX;
  plan.errorZ = errorZ;
  plan.correction = correction;
  ride(o, events);
}
