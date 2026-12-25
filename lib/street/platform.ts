// A bus at its stop: whether it stands there, how far its doors are open and for
// how long. Who gets on and off is lib/street/people/doors.ts.
import { STOPS, norm, type Bus, type Pose } from './traffic';

// Where the middle of the front and of the centre doors is, along the bus.
export const ENTRY = 4.94,
  EXIT = -1.63;
const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

// `out` may be the origin itself.
export function localPose(origin: Pose, x: number, z: number, angle = 0, out: Pose = { x: 0, z: 0, angle: 0 }): Pose {
  const c = Math.cos(origin.angle),
    s = Math.sin(origin.angle);
  out.x = origin.x + x * c - z * s;
  out.z = origin.z + x * s + z * c;
  out.angle = origin.angle + angle;
  return out;
}

// Only the bus alongside the platform opens its doors, even if a second one is
// waiting behind it. `until` is how many seconds are left before it goes.
// Out in the town the driver says when they open (lib/street/physics/cars/coaches.ts).
type Boarding = { opening: number; until: number; docked: boolean };
export function platform(bus: Bus, now: number, out: Boarding = { opening: 0, until: 0, docked: false }) {
  const stop = STOPS[bus.direction], { town } = bus;
  if (town?.at) {
    out.docked = true;
    out.until = (town.closes - now) / 1000;
    out.opening = ease((now - town.opens) / 550) * ease((out.until - 0.18) / 0.58);
    return out;
  }
  const until = ((bus.departure ?? bus.due) - now) / 1000, arrived = (bus.dwell ?? 12) - until;
  out.docked = bus.docked ?? norm(bus.x - stop.x, bus.z - stop.z) < 0.01;
  out.until = until;
  out.opening = out.docked ? ease(arrived / 0.55) * ease((until - 0.18) / 0.58) : 0;
  return out;
}
