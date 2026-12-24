// What everyone does about what they noticed. People on foot, loose cargo and
// whatever is parked move from here; drivers and riders go on to ./drive.
import type { StreetEvents } from '@/lib/street/events';
import { norm } from '@/lib/street/traffic';
import { clamp, now, wrap, type ObjectState } from './body';
import { drive, plan } from './drive';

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

export function react(o: ObjectState, events: StreetEvents) {
  if (!o.massInv) return;
  const { dt, grip } = now;
  const a = o.body,
    kind = o.kind,
    person = kind === 'walker',
    bike = kind === 'bike';
  if (kind === 'crate') {
    slide(o);
    return;
  }
  if (o.airborne) return;
  const parked = kind === 'parked' || o.disabled;
  if (parked && !a.cable && !o.vx && !o.vz && !o.yaw) return;
  if (!parked) decide(o);
  const errorX = o.goal.x - o.dx * dt - o.x,
    errorZ = o.goal.z - o.dz * dt - o.z;
  const correction = Math.min(1.7, (person ? 1.1 : bike ? 2 : 3) / Math.max(0.01, norm(errorX, errorZ)));
  let x = parked ? 0 : o.dx + errorX * correction,
    z = parked ? 0 : o.dz + errorZ * correction;
  if (a.cable) {
    const dx = a.cable.x - o.x, dz = a.cable.z - o.z;
    const length = Math.max(1, norm(dx, dz));
    const pull = Math.min(1.8, Math.max(0, length - 5.4)) / length;
    x = dx * pull;
    z = dz * pull;
  }
  const pace = norm(x, z);
  if (o.alarm > 0) {
    x = 0;
    z = 0;
    a.reaction = 'impact';
  } else if (o.risk > 0) {
    if ((person || bike) && o.motorThreat) o.yielding = 0.8;
    const brake = Math.min(1, o.risk * 1.7);
    x *= 1 - brake;
    z *= 1 - brake;
    a.reaction = 'brake';
    const blocked = o.avoidZ * o.c - o.avoidX * o.s > 0 ? o.right : o.left;
    // Do not steer into an occupied escape lane. A post can be
    // passed on either side if the first choice is blocked.
    const freeOther = !(o.left && o.right);
    if (blocked && freeOther && !person && o.canPass) {
      o.avoidX *= -1;
      o.avoidZ *= -1;
    }
    if (
      (!blocked || (freeOther && o.canPass)) &&
      (o.avoidX || o.avoidZ) &&
      (person || bike || o.canPass || (o.risk > 0.6 && pace > 4))
    ) {
      if (person) {
        x += brake * 2.45 * o.avoidX;
        z += brake * 2.45 * o.avoidZ;
      }
      a.reaction = 'dodge';
    }
  } else if (o.yielding > 0) {
    a.reaction = 'brake';
    x = 0;
    z = 0;
  } else if (person && o.watch > 0 && o.gaze !== undefined) {
    a.intent = o.social > 3 ? 'chat' : 'observe';
    a.reaction = 'watch';
    x *= 0.35;
    z *= 0.35;
  } else if (person && o.sidestep > 0 && pace > 0.1) {
    a.intent = 'sidestep';
    x -= o.s * o.sidestep;
    z += o.c * o.sidestep;
  } else if (person && o.delay + o.fear > 0.48) {
    a.intent = 'hurry';
    const hurry = 1 + Math.min(0.55, o.delay * 0.12 + o.fear * 0.6);
    x *= hurry;
    z *= hurry;
  }
  if (!parked && (kind === 'car' || bike)) {
    plan.x = x;
    plan.z = z;
    plan.errorX = errorX;
    plan.errorZ = errorZ;
    plan.correction = correction;
    drive(o, events);
    return;
  }
  // Traction bounds the change in velocity. Late braking can overshoot
  // even a perfectly safe route. Parked wheels dissipate an impulse.
  const change = norm(x - o.vx, z - o.vz);
  const limit = parked ? 3.5 : 13;
  const fraction = Math.min(1, (limit * (person ? 1 : grip) * dt) / Math.max(0.001, change));
  o.vx += (x - o.vx) * fraction;
  o.vz += (z - o.vz) * fraction;
  const heading = person && o.gaze !== undefined ? o.gaze : parked ? o.angle : o.goal.angle;
  o.angle += clamp(wrap(heading - o.angle), 5 * dt) + o.yaw * dt;
  o.yaw *= Math.exp(-4 * dt);
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
}
