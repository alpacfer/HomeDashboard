// What everyone does about what they noticed. Loose cargo and whatever is parked
// move from here; people on foot go on to ./walk, drivers and riders to ./drive.
import type { StreetEvents } from '@/lib/street/events';
import { norm } from '@/lib/street/traffic';
import { now, type ObjectState } from './body';
import { drive as pilot } from './cars/pilot';
import type { Crowd } from './cars/sight';
import { drive, plan } from './drive';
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

// The mood of a trip: impatience, fear, and whether to pass or give way.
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
  if (o.priority && o.risk > 0.18 && o.delay < 2.8 - o.nerve) {
    o.yielding = Math.max(o.yielding, 0.25 + 0.45 * (1 - o.nerve));
    o.body.intent = 'yield';
  }
}

export function react(o: ObjectState, events: StreetEvents, crowd: Crowd) {
  if (!o.massInv) return;
  const { dt, grip } = now;
  const a = o.body, kind = o.kind, bike = kind === 'bike';
  if (kind === 'crate') {
    slide(o);
    return;
  }
  if (o.airborne) return;
  if (o.driver) {
    pilot(o, o.driver, crowd, events);
    return;
  }
  const parked = kind === 'parked' || o.disabled;
  if (parked && !a.cable && !o.vx && !o.vz && !o.yaw) return;
  if (!parked) decide(o);
  if (kind === 'walker') {
    walk(o);
    return;
  }
  const errorX = o.goal.x - o.dx * dt - o.x,
    errorZ = o.goal.z - o.dz * dt - o.z;
  const correction = Math.min(1.7, (bike ? 2 : 3) / Math.max(0.01, norm(errorX, errorZ)));
  let x = parked ? 0 : o.dx + errorX * correction,
    z = parked ? 0 : o.dz + errorZ * correction;
  if (a.cable) {
    const dx = a.cable.x - o.x, dz = a.cable.z - o.z;
    const length = Math.max(1, norm(dx, dz));
    const pull = Math.min(1.8, Math.max(0, length - 5.4)) / length;
    x = dx * pull;
    z = dz * pull;
  }
  // A danger holds for a moment after it is gone. Otherwise whoever brakes for one
  // pulls away in the next frame, because braking was enough. Until then they roll
  // on as fast as they go.
  o.heed = Math.max(o.risk, o.heed - 1.3 * dt);
  if (o.alarm > 0) {
    x = z = o.heed = 0;
    a.reaction = 'impact';
  } else if (o.heed > 0) {
    if (o.risk && bike && o.motorThreat) o.yielding = 0.8;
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
    if ((!blocked || (freeOther && o.canPass)) && (o.avoidX || o.avoidZ) &&
        (bike || o.canPass || (o.risk > 0.6 && pace > 4))) a.reaction = 'dodge';
  } else if (o.yielding > 0) {
    a.reaction = 'brake';
    x = 0;
    z = 0;
  }
  if (!parked) {
    plan.x = x;
    plan.z = z;
    plan.errorX = errorX;
    plan.errorZ = errorZ;
    plan.correction = correction;
    drive(o, events);
    return;
  }
  // Parked wheels dissipate an impulse.
  const change = norm(x - o.vx, z - o.vz);
  const fraction = Math.min(1, (3.5 * grip * dt) / Math.max(0.001, change));
  o.vx += (x - o.vx) * fraction;
  o.vz += (z - o.vz) * fraction;
  o.angle += o.yaw * dt;
  o.yaw *= now.settle;
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
}
