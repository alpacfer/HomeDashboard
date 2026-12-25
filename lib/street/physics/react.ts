// Everybody's next move. Loose cargo and whatever is parked move from here; people on
// foot go on to ./walk, riders to ./bikes/riders and drivers to ./cars/pilot.
import type { StreetEvents } from '@/lib/street/events';
import { norm } from '@/lib/street/traffic';
import { now, type ObjectState } from './body';
import { rideOn } from './bikes/riders';
import { drive } from './cars/pilot';
import type { Crowd } from './cars/sight';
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

// The mood of somebody on foot: impatience and fear, which they hurry with.
function feel(o: ObjectState) {
  const { dt } = now;
  const slowed = Math.abs(o.dx) + Math.abs(o.dz) > 1 && Math.abs(o.vx) + Math.abs(o.vz) < 1;
  o.delay = Math.min(9, Math.max(0, o.delay + (slowed ? dt : -dt * 0.35)));
  o.fear = Math.max(o.shock, o.risk > 0.72 ? 0.65 : 0, o.fear - dt * 0.18);
  if (o.thinkAt <= 0) o.thinkAt = 0.14 + o.nerve * 0.08;
}

export function react(o: ObjectState, events: StreetEvents, crowd: Crowd) {
  if (!o.massInv) return;
  if (o.kind === 'crate') slide(o);
  else if (o.kind === 'walker') {
    feel(o);
    walk(o);
  } else if (o.driver) drive(o, o.driver, crowd, events);
  else if (o.cyclist) {
    if (rideOn(o, o.cyclist, crowd, events) && (o.vx || o.vz || o.yaw)) skid(o);
  } else if (o.vx || o.vz || o.yaw) skid(o);
  // Whatever nobody sits in stands where it was put, until it is hit.
}
